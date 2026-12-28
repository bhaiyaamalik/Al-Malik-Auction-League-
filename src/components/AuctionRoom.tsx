import { useEffect, useMemo, useState } from 'react';
import { Gavel, Pause, Play, SkipForward, Trophy, Wallet } from 'lucide-react';
import type { AuctionLot, Player, SafeUser, Team } from '../types';
import { GENERATED_MEDIA, formatCr, formatShortTime } from '../lib/format';
import { apiRequest } from '../lib/api';
import { SafeImage } from './SafeImage';

interface AuctionRoomProps {
  auction: AuctionLot;
  players: Player[];
  teams: Team[];
  user: SafeUser | null;
  onOpenAuth: (defaultRole?: 'owner' | 'developer') => void;
}

export function AuctionRoom({
  auction,
  players,
  teams,
  user,
  onOpenAuth,
}: AuctionRoomProps) {
  const [mode, setMode] = useState<'live' | 'game'>('live');
  const [nowMs, setNowMs] = useState(Date.now());
  const [bidError, setBidError] = useState('');
  const [bidding, setBidding] = useState(false);
  const [selectedNextId, setSelectedNextId] = useState('');
  const [customBidCr, setCustomBidCr] = useState('');

  // Local tick only to render remaining seconds from server-authoritative auction.endsAt
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const currentPlayer = useMemo(
    () => players.find((p) => p.id === auction.currentPlayerId) || null,
    [players, auction.currentPlayerId]
  );

  const userTeam = useMemo(
    () => (user?.teamId ? teams.find((t) => t.id === user.teamId) || null : null),
    [teams, user]
  );

  const availablePlayers = useMemo(
    () => players.filter((p) => p.status === 'Available'),
    [players]
  );

  const secondsLeft =
    auction.status === 'LIVE' && auction.endsAt
      ? Math.max(0, Math.ceil((auction.endsAt - nowMs) / 1000))
      : 0;

  const minNextBid = auction.highestBidderTeamId
    ? auction.currentBid + auction.minIncrement
    : auction.currentBid;

  // Interactive leaderboard of top bidders derived from teams + completed lots
  const topBidders = useMemo(() => {
    return [...teams]
      .map((t) => {
        const boughtCount = players.filter((p) => p.teamId === t.id).length;
        const avgProjection = boughtCount
          ? Math.round(
              players
                .filter((p) => p.teamId === t.id)
                .reduce((acc, p) => acc + p.projectionScore, 0) / boughtCount
            )
          : 0;
        return { ...t, boughtCount, avgProjection };
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [teams, players]);

  const placeBid = async (amount: number) => {
    if (!user) {
      onOpenAuth('owner');
      return;
    }
    setBidError('');
    setBidding(true);
    try {
      await apiRequest('/api/auction/bid', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      setCustomBidCr('');
    } catch (err) {
      setBidError(err instanceof Error ? err.message : 'Bid rejected');
    } finally {
      setBidding(false);
    }
  };

  const controlAuction = async (action: 'start' | 'pause' | 'resume' | 'hammer' | 'next') => {
    setBidError('');
    try {
      await apiRequest('/api/auction/control', {
        method: 'POST',
        body: JSON.stringify({
          action,
          playerId: action === 'start' && selectedNextId ? selectedNextId : undefined,
        }),
      });
    } catch (err) {
      setBidError(err instanceof Error ? err.message : 'Auction control failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
            {mode === 'live' ? 'Live Auction Room' : 'Practice Auction Game'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {mode === 'live'
              ? 'Server-synchronized bidding across connected franchise owners with virtual currency purses.'
              : 'Interactive solo training game to learn how base price, increments, anti-snipe timers, and purse math work.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'live'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Live Auction
          </button>
          <button
            type="button"
            onClick={() => setMode('game')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'game'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Learn Bidding Game
          </button>
        </div>
      </div>

      {mode === 'game' ? (
        <PracticeAuctionGame players={players} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Auction Stage */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Podium backdrop header */}
              <div className="relative h-32 bg-slate-950 overflow-hidden">
                <img
                  src={GENERATED_MEDIA.auctionHall}
                  alt="Auction podium hall"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 px-5 py-3 flex items-end justify-between text-white">
                  <div>
                    <div className="text-xs text-slate-300">
                      Round {auction.roundNumber} · {auction.status}
                    </div>
                    <div className="font-display text-2xl font-bold tracking-tight">
                      {currentPlayer ? currentPlayer.name : 'No Active Lot'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-300">Hammer Timer</div>
                    <div
                      className={`font-mono text-2xl font-bold tabular-nums ${
                        auction.status === 'LIVE' && secondsLeft <= 8
                          ? 'text-red-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {auction.status === 'LIVE'
                        ? `00:${String(secondsLeft).padStart(2, '0')}`
                        : auction.status}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {auction.lastHammerMessage && (
                  <div className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                    {auction.lastHammerMessage}
                  </div>
                )}

                {currentPlayer ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                    <div className="sm:col-span-4">
                      <SafeImage
                        src={currentPlayer.photoUrl}
                        alt={currentPlayer.name}
                        className="w-full aspect-square object-cover rounded-lg border border-slate-200"
                      />
                    </div>
                    <div className="sm:col-span-8 space-y-4">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 font-mono">
                          {currentPlayer.id} · {currentPlayer.sport} · {currentPlayer.role}
                        </div>
                        <div className="text-sm text-slate-600">{currentPlayer.bio}</div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100">
                        <div>
                          <div className="text-[11px] text-slate-500">Base Price</div>
                          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                            {formatCr(currentPlayer.basePrice)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Current Bid</div>
                          <div className="font-mono text-lg font-bold tabular-nums text-teal-700">
                            {formatCr(auction.currentBid)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Leading Team</div>
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {auction.highestBidderTeamName || 'Open Lot'}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="text-slate-500 block">{currentPlayer.stats.primaryStatLabel}</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {currentPlayer.stats.primaryStatValue.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Projection</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {currentPlayer.projectionScore}/100
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Fitness</span>
                          <span className="font-semibold text-slate-900">
                            {currentPlayer.injuryStatus}
                          </span>
                        </div>
                      </div>

                      {/* Owner Bidding Action Bar */}
                      {bidError && (
                        <div className="text-xs text-red-600 font-medium">{bidError}</div>
                      )}

                      <div className="space-y-3 pt-1">
                        {userTeam && (
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Wallet className="w-3.5 h-3.5 text-teal-700" />
                              {userTeam.name} Purse
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {formatCr(userTeam.purseRemaining)} remaining
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={auction.status !== 'LIVE' || bidding}
                            onClick={() => placeBid(minNextBid)}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 cursor-pointer"
                          >
                            <Gavel className="w-4 h-4" />
                            Bid {formatCr(minNextBid)}
                          </button>
                          <button
                            type="button"
                            disabled={auction.status !== 'LIVE' || bidding}
                            onClick={() => placeBid(minNextBid + auction.minIncrement)}
                            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                          >
                            +{formatCr(auction.minIncrement * 2)}
                          </button>
                          <div className="flex items-center gap-1.5 ml-auto">
                            <input
                              type="number"
                              step="0.25"
                              min="0.1"
                              value={customBidCr}
                              onChange={(e) => setCustomBidCr(e.target.value)}
                              placeholder="Custom Cr"
                              className="w-24 px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={auction.status !== 'LIVE' || bidding || !customBidCr}
                              onClick={() => placeBid(Math.round(Number(customBidCr) * 10000000))}
                              className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
                            >
                              Submit
                            </button>
                          </div>
                        </div>

                        {!user && (
                          <div className="text-xs text-slate-500">
                            Sign in as a{' '}
                            <button
                              type="button"
                              onClick={() => onOpenAuth('owner')}
                              className="underline font-semibold text-teal-700 cursor-pointer"
                            >
                              Team Owner
                            </button>{' '}
                            to place live bids with a ₹100 Cr virtual currency purse.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-slate-500">
                    No player is currently on the block. Waiting for the Auctioneer to start the next lot.
                  </div>
                )}

                {/* Developer Auctioneer Podium Controls */}
                {user?.role === 'developer' && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-semibold text-slate-900">
                      Developer Auctioneer Controls
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedNextId}
                        onChange={(e) => setSelectedNextId(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Default queued player</option>
                        {availablePlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sport} · {formatCr(p.basePrice)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => controlAuction('start')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Lot
                      </button>
                      {auction.status === 'LIVE' ? (
                        <button
                          type="button"
                          onClick={() => controlAuction('pause')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" /> Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => controlAuction('resume')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" /> Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => controlAuction('hammer')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-700 text-white hover:bg-red-800 cursor-pointer"
                      >
                        <Gavel className="w-3.5 h-3.5" /> Drop Hammer
                      </button>
                      <button
                        type="button"
                        onClick={() => controlAuction('next')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" /> Next Lot
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Live Bidding History & Top Bidders Leaderboard */}
            <div className="lg:col-span-4 space-y-5">
              {/* Live Bidding History */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Live Bidding History
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {auction.recentBids.length} bids
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {auction.recentBids.slice(0, 12).map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{b.teamName}</div>
                        <div className="text-slate-500 truncate">
                          {b.playerName} · {formatShortTime(b.timestamp)}
                        </div>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-teal-700 shrink-0">
                        {formatCr(b.amount)}
                      </span>
                    </div>
                  ))}
                  {auction.recentBids.length === 0 && (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Bids placed during live lots appear here instantly.
                    </div>
                  )}
                </div>
              </div>

              {/* Top Bidders Leaderboard */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Trophy className="w-4 h-4 text-amber-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Top Bidders Leaderboard
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {topBidders.map((t, idx) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-slate-400 w-4 tabular-nums">
                          {idx + 1}
                        </span>
                        <div
                          className="w-2.5 h-6 rounded-sm shrink-0"
                          style={{ backgroundColor: t.color }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{t.name}</div>
                          <div className="text-slate-500">
                            {t.boughtCount} players · Purse {formatCr(t.purseRemaining)}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                        {formatCr(t.totalSpent)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Completed Lots Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Completed Lots</h3>
              <span className="text-xs text-slate-500">{auction.completedLots.length} finalized</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Player ID</th>
                    <th className="py-2.5 px-4 font-medium">Player</th>
                    <th className="py-2.5 px-4 font-medium">Sport</th>
                    <th className="py-2.5 px-4 font-medium">Franchise</th>
                    <th className="py-2.5 px-4 font-medium">Outcome</th>
                    <th className="py-2.5 px-4 font-medium text-right">Final Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auction.completedLots.map((lot) => (
                    <tr key={`${lot.playerId}-${lot.completedAt}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-500">{lot.playerId}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{lot.playerName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{lot.sport}</td>
                      <td className="py-2.5 px-4 text-slate-700">{lot.soldToTeamName || '—'}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{lot.outcome}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {lot.soldPrice ? formatCr(lot.soldPrice) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Solo interactive training game teaching real-time auction mechanics step by step
function PracticeAuctionGame({ players }: { players: Player[] }) {
  const pool = useMemo(() => players.slice(0, 6), [players]);
  const [lotIdx, setLotIdx] = useState(0);
  const [purse, setPurse] = useState(300000000); // ₹30 Cr practice purse
  const [wonSquad, setWonSquad] = useState<{ player: Player; price: number }[]>([]);
  const [currentBid, setCurrentBid] = useState(pool[0]?.basePrice || 10000000);
  const [leader, setLeader] = useState<'You' | 'Practice Bot' | null>(null);
  const [timer, setTimer] = useState(15);
  const [phase, setPhase] = useState<'ready' | 'running' | 'sold' | 'finished'>('ready');
  const [tip, setTip] = useState('Press Start Round to practice bidding against a timed rule-based Practice Bot.');
  const [log, setLog] = useState<string[]>([]);

  const player = pool[lotIdx];
  const stepInc = (player?.basePrice || 10000000) >= 15000000 ? 2500000 : 1000000;

  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          setPhase('sold');
          if (leader === 'You' && player) {
            setPurse((prev) => prev - currentBid);
            setWonSquad((prev) => [...prev, { player, price: currentBid }]);
            setTip(`SOLD to You for ${formatCr(currentBid)}! Value vs projection: ${player.projectionScore}/100.`);
            setLog((l) => [`Hammer dropped: ${player.name} SOLD to You (${formatCr(currentBid)})`, ...l]);
          } else if (player) {
            setTip(`Going twice... SOLD to Practice Bot for ${formatCr(currentBid)}. Save purse for the next star.`);
            setLog((l) => [`Hammer dropped: ${player.name} SOLD to Practice Bot (${formatCr(currentBid)})`, ...l]);
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, leader, player, currentBid]);

  // Rule-based practice counter-bid when user leads (clearly labeled Practice Bot)
  useEffect(() => {
    if (phase !== 'running' || leader !== 'You' || !player) return;
    const ceiling = Math.round(player.basePrice * (2.6 + (player.projectionScore - 80) * 0.12));
    if (currentBid + stepInc > ceiling) return;
    const timeout = setTimeout(() => {
      setCurrentBid((b) => {
        const next = b + stepInc;
        setLog((l) => [`Practice Bot raised to ${formatCr(next)}`, ...l.slice(0, 12)]);
        return next;
      });
      setLeader('Practice Bot');
      setTimer((t) => Math.max(t, 8)); // teaches anti-snipe reset!
      setTip('Anti-snipe rule triggered: timer reset to at least 8s after a late counter-bid.');
    }, 1600);
    return () => clearTimeout(timeout);
  }, [phase, leader, currentBid, player, stepInc]);

  const startRound = () => {
    if (!player) return;
    setCurrentBid(player.basePrice);
    setLeader(null);
    setTimer(15);
    setPhase('running');
    setTip(`Rule 1: Opening bid starts at Base Price (${formatCr(player.basePrice)}). Tap Raise Bid before time hits 0.`);
    setLog([`Lot ${lotIdx + 1} opened: ${player.name} at ${formatCr(player.basePrice)}`]);
  };

  const userBid = () => {
    if (phase !== 'running' || !player) return;
    const next = leader ? currentBid + stepInc : currentBid;
    if (next > purse) {
      setTip('Insufficient practice purse for that raise. Pass and save funds.');
      return;
    }
    setCurrentBid(next);
    setLeader('You');
    setTimer((t) => Math.max(t, 8));
    setTip(
      timer <= 8
        ? 'Great timing! Bidding inside the final 8 seconds extends the clock so everyone gets a fair chance.'
        : 'You hold the highest bid! Watch if the Practice Bot counters before the gavel drops.'
    );
    setLog((l) => [`You bid ${formatCr(next)}`, ...l.slice(0, 12)]);
  };

  const nextLot = () => {
    if (lotIdx + 1 >= pool.length) {
      setPhase('finished');
      return;
    }
    const nextIdx = lotIdx + 1;
    setLotIdx(nextIdx);
    setCurrentBid(pool[nextIdx].basePrice);
    setLeader(null);
    setTimer(15);
    setPhase('ready');
    setTip('New lot queued. Balance squad depth against your remaining practice purse.');
  };

  const resetGame = () => {
    setLotIdx(0);
    setPurse(300000000);
    setWonSquad([]);
    setCurrentBid(pool[0]?.basePrice || 10000000);
    setLeader(null);
    setTimer(15);
    setPhase('ready');
    setLog([]);
    setTip('Practice reset! You have ₹30.00 Cr to draft from 6 real athletes.');
  };

  if (phase === 'finished') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <h3 className="font-display text-3xl font-bold text-slate-900">Practice Auction Complete</h3>
        <p className="text-sm text-slate-600">
          You drafted {wonSquad.length} players with {formatCr(purse)} remaining in your practice purse.
        </p>
        <div className="flex flex-wrap justify-center gap-3 max-w-xl mx-auto">
          {wonSquad.map((w) => (
            <div key={w.player.id} className="px-3 py-2 border border-slate-200 rounded-lg text-xs text-left">
              <div className="font-semibold">{w.player.name}</div>
              <div className="font-mono text-slate-500">{formatCr(w.price)}</div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={resetGame}
          className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
        >
          Play Again
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="text-xs text-slate-500">
            Solo Training Simulator · Lot {lotIdx + 1} of {pool.length}
          </div>
          <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
            Practice Purse: {formatCr(purse)}
          </div>
        </div>

        <div className="text-xs text-teal-800 bg-teal-50 border border-teal-100 rounded-lg px-3.5 py-2.5">
          {tip}
        </div>

        {player && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-4">
              <SafeImage
                src={player.photoUrl}
                alt={player.name}
                className="w-full aspect-square object-cover rounded-lg border border-slate-200"
              />
            </div>
            <div className="sm:col-span-8 space-y-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {player.id} · {player.sport} · {player.role}
                </div>
                <h3 className="font-display text-3xl font-bold text-slate-900">{player.name}</h3>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100">
                <div>
                  <div className="text-[11px] text-slate-500">Current Bid</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-teal-700">
                    {formatCr(currentBid)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Leader</div>
                  <div className="text-sm font-semibold text-slate-900">{leader || '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Countdown</div>
                  <div className={`font-mono text-lg font-bold tabular-nums ${timer <= 5 ? 'text-red-600' : 'text-slate-900'}`}>
                    {timer}s
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {phase === 'ready' && (
                  <button
                    type="button"
                    onClick={startRound}
                    className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                  >
                    Start Round
                  </button>
                )}
                {phase === 'running' && (
                  <>
                    <button
                      type="button"
                      disabled={leader === 'You'}
                      onClick={userBid}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      {leader ? `Raise to ${formatCr(currentBid + stepInc)}` : `Open at ${formatCr(currentBid)}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('sold');
                        setTip('You passed on this player to preserve purse flexibility.');
                      }}
                      className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Pass
                    </button>
                  </>
                )}
                {phase === 'sold' && (
                  <button
                    type="button"
                    onClick={nextLot}
                    className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Next Practice Lot
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h4 className="font-display text-lg font-bold text-slate-900 mb-2">Auction Rules Guide</h4>
          <ul className="space-y-2 text-xs text-slate-600 list-disc pl-4">
            <li>Every lot opens at the athlete’s <strong>Base Price</strong>.</li>
            <li>Raises follow fixed increments until the countdown hits zero.</li>
            <li><strong>Anti-Snipe Rule:</strong> A bid placed inside the final 8–12s resets the clock.</li>
            <li>Watch your remaining purse to cover every sport slot in your franchise.</li>
          </ul>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h4 className="font-display text-lg font-bold text-slate-900 mb-2">Practice Bid Log</h4>
          <div className="space-y-1.5 text-xs text-slate-600 max-h-48 overflow-y-auto">
            {log.map((item, i) => (
              <div key={i} className="py-1 border-b border-slate-100 last:border-0">
                {item}
              </div>
            ))}
            {log.length === 0 && <div className="text-slate-400">Start a round to see live bid events.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
