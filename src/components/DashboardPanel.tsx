import { useEffect, useMemo, useState } from 'react';
import { Lock, Plus, Settings, Upload, Wallet } from 'lucide-react';
import type {
  PlatformBranding,
  Player,
  SafeUser,
  ScoreboardTheme,
  Sport,
  Team,
  WalletTransaction,
} from '../types';
import {
  SCOREBOARD_THEMES,
  SPORTS_LIST,
  fileToDataUrl,
  formatCr,
  formatShortTime,
} from '../lib/format';
import { apiRequest } from '../lib/api';
import { SafeImage } from './SafeImage';

interface DashboardPanelProps {
  branding: PlatformBranding;
  players: Player[];
  teams: Team[];
  user: SafeUser | null;
  onOpenAuth: (role?: 'owner' | 'developer' | 'player') => void;
}

export function DashboardPanel({
  branding,
  players,
  teams,
  user,
  onOpenAuth,
}: DashboardPanelProps) {
  const [section, setSection] = useState<'team' | 'analytics' | 'developer'>('team');
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [topupCr, setTopupCr] = useState('10');
  const [topupMsg, setTopupMsg] = useState('');

  // Developer Branding Editor state
  const [brandForm, setBrandForm] = useState<PlatformBranding>(branding);
  const [savingBrand, setSavingBrand] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [brandMsg, setBrandMsg] = useState('');

  // Create live match (Developer)
  const [newMatch, setNewMatch] = useState({
    sport: 'Cricket' as Sport,
    tournament: 'Al Malik Gold Series',
    venue: 'Al Malik Stadium',
    homeName: 'Malik Royals XI',
    awayName: 'Sultan Strikers',
    streamUrl: '',
  });
  const [matchMsg, setMatchMsg] = useState('');

  useEffect(() => {
    setBrandForm(branding);
  }, [branding]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ transactions: WalletTransaction[] }>('/api/wallet/transactions')
      .then((res) => setTransactions(res.transactions))
      .catch(() => {});
  }, [user, teams]);

  const ownerTeam = useMemo(() => {
    if (user?.teamId) return teams.find((t) => t.id === user.teamId) || null;
    return teams[0] || null;
  }, [teams, user]);

  const squad = useMemo(
    () => (ownerTeam ? players.filter((p) => p.teamId === ownerTeam.id) : []),
    [players, ownerTeam]
  );

  // Analytics metrics by sport
  const sportBreakdown = useMemo(() => {
    const map = new Map<Sport, { count: number; spent: number; avgRating: number }>();
    for (const sp of SPORTS_LIST) {
      map.set(sp, { count: 0, spent: 0, avgRating: 0 });
    }
    for (const p of players) {
      const entry = map.get(p.sport);
      if (!entry) continue;
      entry.count += 1;
      entry.spent += p.soldPrice || 0;
      entry.avgRating += p.stats.rating;
    }
    return SPORTS_LIST.map((sp) => {
      const e = map.get(sp)!;
      return {
        sport: sp,
        count: e.count,
        spent: e.spent,
        avgRating: e.count ? Math.round(e.avgRating / e.count) : 0,
      };
    });
  }, [players]);

  const maxSportSpend = Math.max(1, ...sportBreakdown.map((s) => s.spent));

  const handleTopup = async () => {
    if (!user) {
      onOpenAuth('owner');
      return;
    }
    setTopupMsg('');
    try {
      await apiRequest('/api/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({ amountCr: Number(topupCr), teamId: ownerTeam?.id }),
      });
      setTopupMsg(`Added ₹${topupCr} Cr virtual purse.`);
    } catch (err) {
      setTopupMsg(err instanceof Error ? err.message : 'Top-up failed');
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setBrandMsg('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setBrandForm((prev) => ({ ...prev, logoUrl: res.url }));
    } catch (err) {
      setBrandMsg(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    setBrandMsg('');
    try {
      await apiRequest('/api/settings/branding', {
        method: 'PUT',
        body: JSON.stringify(brandForm),
      });
      setBrandMsg('Platform branding & live stream settings saved globally.');
    } catch (err) {
      setBrandMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingBrand(false);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMatchMsg('');
    try {
      await apiRequest('/api/matches', {
        method: 'POST',
        body: JSON.stringify(newMatch),
      });
      setMatchMsg('New live match published to scoreboard stream.');
    } catch (err) {
      setMatchMsg(err instanceof Error ? err.message : 'Could not create match');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
            {section === 'team'
              ? 'Team Management & Wallet'
              : section === 'analytics'
              ? 'Performance Analytics'
              : 'Developer Platform Settings'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {section === 'team'
              ? 'Manage franchise rosters, remaining virtual currency purses, and auction transaction history.'
              : section === 'analytics'
              ? 'Multi-sport expenditure breakdown, average athlete ratings, and projected ROI trends.'
              : 'Restricted strictly to Developer Login — edit platform name, logo, stream feed, and live matches.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSection('team')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'team' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Team & Wallet
          </button>
          <button
            type="button"
            onClick={() => setSection('analytics')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'analytics' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Analytics
          </button>
          <button
            type="button"
            onClick={() => setSection('developer')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'developer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Lock className="w-3 h-3" />
            Developer Settings
          </button>
        </div>
      </div>

      {section === 'team' && (
        <div className="space-y-6">
          {/* KPI strip */}
          {ownerTeam && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Franchise</div>
                <div className="font-display text-2xl font-bold text-slate-900 truncate mt-0.5">
                  {ownerTeam.name}
                </div>
                <div className="text-[11px] text-slate-500">{ownerTeam.city}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Virtual Purse Remaining</div>
                <div className="font-mono text-2xl font-bold text-teal-700 tabular-nums mt-0.5">
                  {formatCr(ownerTeam.purseRemaining)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Total {formatCr(ownerTeam.purseTotal)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Spent at Auction</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatCr(ownerTeam.totalSpent)}
                </div>
                <div className="text-[11px] text-slate-500">{squad.length} signed players</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Season Record</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {ownerTeam.wins}W – {ownerTeam.losses}L
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {ownerTeam.fantasyPoints} Fantasy pts
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Roster Table */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Signed Squad Roster
                </h3>
                <span className="text-xs text-slate-500">{squad.length} athletes</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Player ID</th>
                      <th className="py-2.5 px-4 font-medium">Athlete</th>
                      <th className="py-2.5 px-4 font-medium">Sport</th>
                      <th className="py-2.5 px-4 font-medium">Fitness</th>
                      <th className="py-2.5 px-4 font-medium text-right">Acquired</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {squad.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{p.id}</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-2.5 px-4 text-slate-600">{p.sport}</td>
                        <td className="py-2.5 px-4 text-slate-700">{p.injuryStatus}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatCr(p.soldPrice || p.basePrice)}
                        </td>
                      </tr>
                    ))}
                    {squad.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No players drafted yet. Visit the Live Auction Room to bid!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Virtual Wallet Top-Up & Ledger */}
            <div className="lg:col-span-4 space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-teal-700" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Virtual Currency Wallet
                  </h3>
                </div>
                {user && (user.role === 'owner' || user.role === 'developer') ? (
                  <>
                    <div className="flex gap-2">
                      <select
                        value={topupCr}
                        onChange={(e) => setTopupCr(e.target.value)}
                        className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      >
                        <option value="5">+ ₹5.00 Cr</option>
                        <option value="10">+ ₹10.00 Cr</option>
                        <option value="25">+ ₹25.00 Cr</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleTopup}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                      >
                        Add Funds
                      </button>
                    </div>
                    {topupMsg && <div className="text-xs text-teal-700">{topupMsg}</div>}
                  </>
                ) : (
                  <div className="text-xs text-slate-500">
                    Sign in with an{' '}
                    <button
                      type="button"
                      onClick={() => onOpenAuth('owner')}
                      className="underline font-semibold text-teal-700 cursor-pointer"
                    >
                      Owner account
                    </button>{' '}
                    to manage wallet funds and view your ledger.
                  </div>
                )}

                <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto pt-2 border-t border-slate-100">
                  {transactions.slice(0, 10).map((txn) => (
                    <div key={txn.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-slate-700 truncate">{txn.description}</div>
                        <div className="text-[11px] text-slate-400">{formatShortTime(txn.timestamp)}</div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          txn.type === 'credit' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {txn.type === 'credit' ? '+' : '-'}{formatCr(txn.amount)}
                      </span>
                    </div>
                  ))}
                  {transactions.length === 0 && (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Transactions appear after signing in and bidding.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-xl font-bold text-slate-900">
              Auction Expenditure by Sport
            </h3>
            <div className="space-y-3">
              {sportBreakdown.map((item) => (
                <div key={item.sport} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {item.sport} · {item.count} athletes
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-700">
                      {formatCr(item.spent)} · Avg Rtg {item.avgRating}
                    </span>
                  </div>
                  <div className="h-2.5 rounded bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded transition-all"
                      style={{ width: `${Math.max(item.spent ? 6 : 0, (item.spent / maxSportSpend) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-slate-900">
              Franchise Valuation Standings
            </h3>
            <div className="divide-y divide-slate-100">
              {teams.map((t) => {
                const squadVal = players
                  .filter((p) => p.teamId === t.id)
                  .reduce((acc, p) => acc + p.projectedValue, 0);
                const roi = t.totalSpent > 0 ? Math.round(((squadVal - t.totalSpent) / t.totalSpent) * 100) : 0;
                return (
                  <div key={t.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{t.name}</div>
                      <div className="text-slate-500">
                        Spent {formatCr(t.totalSpent)} · Proj {formatCr(squadVal)}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        roi >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {roi >= 0 ? '+' : ''}{roi}% ROI
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {section === 'developer' && (
        user?.role !== 'developer' ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <Lock className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="font-display text-2xl font-bold text-slate-900">
              Developer Access Required
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Only the authorized Lead Developer account can modify the platform name, logo, live broadcast stream URL, scoreboard defaults, or publish new matches.
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('developer')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              Developer Login
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveBranding}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Settings className="w-4 h-4 text-teal-700" />
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Platform Branding & Stream Configuration
                </h3>
              </div>

              <div className="flex items-center gap-4">
                <SafeImage
                  src={brandForm.logoUrl}
                  alt="Platform logo preview"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="space-y-1.5 flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingLogo ? 'Uploading...' : 'Upload New Logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    value={brandForm.logoUrl}
                    onChange={(e) => setBrandForm((p) => ({ ...p, logoUrl: e.target.value }))}
                    placeholder="Or paste logo image URL"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Platform Name</span>
                  <input
                    value={brandForm.platformName}
                    onChange={(e) => setBrandForm((p) => ({ ...p, platformName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Default Scoreboard Theme</span>
                  <select
                    value={brandForm.defaultScoreboardTheme}
                    onChange={(e) =>
                      setBrandForm((p) => ({
                        ...p,
                        defaultScoreboardTheme: e.target.value as ScoreboardTheme,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(SCOREBOARD_THEMES) as ScoreboardTheme[]).map((tid) => (
                      <option key={tid} value={tid}>
                        {SCOREBOARD_THEMES[tid].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">Tagline</span>
                <input
                  value={brandForm.tagline}
                  onChange={(e) => setBrandForm((p) => ({ ...p, tagline: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">
                  Live Broadcast Stream URL (YouTube / Vimeo / .mp4 https://)
                </span>
                <input
                  value={brandForm.liveStreamUrl}
                  onChange={(e) => setBrandForm((p) => ({ ...p, liveStreamUrl: e.target.value }))}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">League Banner Announcement</span>
                <input
                  value={brandForm.announcement}
                  onChange={(e) => setBrandForm((p) => ({ ...p, announcement: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>

              <div className="flex items-center justify-between pt-2">
                <span className="text-teal-700 font-medium">{brandMsg}</span>
                <button
                  type="submit"
                  disabled={savingBrand}
                  className="px-4 py-2 font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                >
                  {savingBrand ? 'Saving...' : 'Save Platform Changes'}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleCreateMatch}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Plus className="w-4 h-4 text-teal-700" />
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Launch New Live Match
                </h3>
              </div>
              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">Sport</span>
                <select
                  value={newMatch.sport}
                  onChange={(e) => setNewMatch((p) => ({ ...p, sport: e.target.value as Sport }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {SPORTS_LIST.map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">Tournament Name</span>
                <input
                  value={newMatch.tournament}
                  onChange={(e) => setNewMatch((p) => ({ ...p, tournament: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">Home Team</span>
                  <input
                    value={newMatch.homeName}
                    onChange={(e) => setNewMatch((p) => ({ ...p, homeName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">Away Team</span>
                  <input
                    value={newMatch.awayName}
                    onChange={(e) => setNewMatch((p) => ({ ...p, awayName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">Venue</span>
                <input
                  value={newMatch.venue}
                  onChange={(e) => setNewMatch((p) => ({ ...p, venue: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-medium text-slate-700">Match Stream URL (optional)</span>
                <input
                  value={newMatch.streamUrl}
                  onChange={(e) => setNewMatch((p) => ({ ...p, streamUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </label>
              {matchMsg && <div className="text-teal-700 font-medium">{matchMsg}</div>}
              <button
                type="submit"
                className="w-full py-2 font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                Publish Live Match
              </button>
            </form>
          </div>
        )
      )}
    </div>
  );
}
