import { useMemo, useState } from 'react';
import { Calendar, Check, Play, Trophy } from 'lucide-react';
import type { FantasySquad, Player, SafeUser, Sport, Team, UpcomingEvent } from '../types';
import { SPORTS_LIST } from '../lib/format';
import { apiRequest } from '../lib/api';

interface FantasyAndEventsProps {
  players: Player[];
  teams: Team[];
  fantasySquads: FantasySquad[];
  events: UpcomingEvent[];
  user: SafeUser | null;
  onOpenAuth: (role?: 'owner' | 'player' | 'developer') => void;
}

interface SimResult {
  sport: Sport;
  homeTeam: { id: string; name: string; powerRating: number; projectedScore: string };
  awayTeam: { id: string; name: string; powerRating: number; projectedScore: string };
  homeWinProbability: number;
  awayWinProbability: number;
  projectedWinner: string;
  insight: string;
}

export function FantasyAndEvents({
  players,
  teams,
  fantasySquads,
  events,
  user,
  onOpenAuth,
}: FantasyAndEventsProps) {
  const [tab, setTab] = useState<'fantasy' | 'simulator' | 'events'>('fantasy');

  // Fantasy state
  const existingSquad = useMemo(
    () => (user ? fantasySquads.find((s) => s.userId === user.id) : undefined),
    [fantasySquads, user]
  );
  const [teamName, setTeamName] = useState(existingSquad?.teamName || '');
  const [selectedIds, setSelectedIds] = useState<string[]>(
    existingSquad?.playerIds || players.slice(0, 5).map((p) => p.id)
  );
  const [captainId, setCaptainId] = useState<string>(existingSquad?.captainId || players[0]?.id || '');
  const [viceCaptainId, setViceCaptainId] = useState<string>(existingSquad?.viceCaptainId || players[1]?.id || '');
  const [savingSquad, setSavingSquad] = useState(false);
  const [squadMsg, setSquadMsg] = useState('');

  // Simulator state
  const [homeTeamId, setHomeTeamId] = useState(teams[0]?.id || '');
  const [awayTeamId, setAwayTeamId] = useState(teams[1]?.id || '');
  const [simSport, setSimSport] = useState<Sport>('Cricket');
  const [simResult, setSimResult] = useState<SimResult | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState('');

  const leaderboard = useMemo(
    () => [...fantasySquads].sort((a, b) => b.totalPoints - a.totalPoints),
    [fantasySquads]
  );

  const togglePlayer = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 11) return prev;
      return [...prev, id];
    });
  };

  const handleSaveSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth('owner');
      return;
    }
    setSavingSquad(true);
    setSquadMsg('');
    try {
      await apiRequest('/api/fantasy/squad', {
        method: 'POST',
        body: JSON.stringify({
          teamName: teamName || `${user.name}'s Fantasy XI`,
          playerIds: selectedIds,
          captainId,
          viceCaptainId,
        }),
      });
      setSquadMsg('Fantasy squad saved & leaderboard updated.');
    } catch (err) {
      setSquadMsg(err instanceof Error ? err.message : 'Failed to save squad');
    } finally {
      setSavingSquad(false);
    }
  };

  const runSimulation = async () => {
    setSimulating(true);
    setSimError('');
    try {
      const res = await apiRequest<SimResult>('/api/matches/simulate', {
        method: 'POST',
        body: JSON.stringify({ homeTeamId, awayTeamId, sport: simSport }),
      });
      setSimResult(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setSimulating(false);
    }
  };

  const toggleRsvp = async (eventId: string) => {
    if (!user) {
      onOpenAuth('player');
      return;
    }
    try {
      await apiRequest(`/api/events/${eventId}/rsvp`, { method: 'POST' });
    } catch {
      // handled silently
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
            {tab === 'fantasy'
              ? 'Fantasy League'
              : tab === 'simulator'
              ? 'Match Simulator'
              : 'Upcoming Sports Events'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {tab === 'fantasy'
              ? 'Draft multi-sport dream squads, assign Captain (2x) & Vice-Captain (1.5x), and compete on live leaderboards.'
              : tab === 'simulator'
              ? 'Run 100 statistical iterations driven by real squad ratings, historical efficiency, and injury clearance.'
              : 'Upcoming fixtures and tournaments across Cricket, Tennis Cricket, Football, Kabaddi, Kho Kho, and Handball.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              ['fantasy', 'Fantasy League'],
              ['simulator', 'Simulator'],
              ['events', 'Upcoming Events'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'fantasy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveSquad}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Your Fantasy Team Name (e.g., Malik All-Stars)"
                className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                Selected: {selectedIds.length}/11
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
              {players.map((p) => {
                const active = selectedIds.includes(p.id);
                const isCap = captainId === p.id;
                const isVc = viceCaptainId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`border rounded-lg p-3 flex items-center justify-between gap-2 text-xs transition-colors ${
                      active ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.sport} · Rtg {p.stats.rating} · {p.injuryStatus}
                      </div>
                    </button>

                    {active && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCaptainId(p.id)}
                          className={`px-2 py-1 text-[10px] font-bold rounded cursor-pointer ${
                            isCap
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          C
                        </button>
                        <button
                          type="button"
                          onClick={() => setViceCaptainId(p.id)}
                          className={`px-2 py-1 text-[10px] font-bold rounded cursor-pointer ${
                            isVc
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          VC
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-600">
                {squadMsg || 'Pick 3–11 players. Captain earns 2× points, Vice-Captain earns 1.5× points.'}
              </div>
              <button
                type="submit"
                disabled={savingSquad || selectedIds.length < 3}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 cursor-pointer"
              >
                {savingSquad ? 'Saving...' : user ? 'Save Fantasy Squad' : 'Sign In to Save'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Trophy className="w-4 h-4 text-amber-600" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                Fantasy Leaderboard
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {leaderboard.map((sq, idx) => (
                <div key={sq.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-slate-400 w-4 tabular-nums">{idx + 1}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{sq.teamName}</div>
                      <div className="text-slate-500 truncate">
                        {sq.ownerName} · {sq.playerIds.length} players
                      </div>
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-teal-700 shrink-0">
                    {sq.totalPoints} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'simulator' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Sport</span>
              <select
                value={simSport}
                onChange={(e) => setSimSport(e.target.value as Sport)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {SPORTS_LIST.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Home Team</span>
              <select
                value={homeTeamId}
                onChange={(e) => setHomeTeamId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Away Team</span>
              <select
                value={awayTeamId}
                onChange={(e) => setAwayTeamId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={simulating}
              onClick={runSimulation}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer h-[38px]"
            >
              <Play className="w-3.5 h-3.5" />
              {simulating ? 'Simulating...' : 'Run 100 Simulations'}
            </button>
          </div>

          {simError && <div className="text-xs text-red-600">{simError}</div>}

          {simResult && (
            <div className="border-t border-slate-100 pt-5 space-y-4">
              <div className="grid grid-cols-3 items-center text-center gap-4">
                <div>
                  <div className="text-xs text-slate-500">Power {simResult.homeTeam.powerRating}</div>
                  <div className="font-display text-2xl font-bold text-slate-900">
                    {simResult.homeTeam.name}
                  </div>
                  <div className="font-mono text-3xl font-bold text-teal-700 tabular-nums">
                    {simResult.homeTeam.projectedScore}
                  </div>
                  <div className="text-xs font-mono text-slate-600">
                    {simResult.homeWinProbability}% win odds
                  </div>
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  {simResult.sport}
                  <div className="text-base font-bold text-slate-700 mt-1">VS</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Power {simResult.awayTeam.powerRating}</div>
                  <div className="font-display text-2xl font-bold text-slate-900">
                    {simResult.awayTeam.name}
                  </div>
                  <div className="font-mono text-3xl font-bold text-amber-700 tabular-nums">
                    {simResult.awayTeam.projectedScore}
                  </div>
                  <div className="text-xs font-mono text-slate-600">
                    {simResult.awayWinProbability}% win odds
                  </div>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="bg-teal-700 h-full transition-all"
                  style={{ width: `${simResult.homeWinProbability}%` }}
                />
                <div
                  className="bg-amber-600 h-full flex-1"
                />
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <strong className="text-slate-900">Projected Winner: {simResult.projectedWinner}.</strong>{' '}
                {simResult.insight}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((evt) => {
            const rsvped = user ? evt.rsvpUserIds.includes(user.id) : false;
            return (
              <article
                key={evt.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{evt.sport} · {evt.format}</span>
                  <span className="font-mono text-slate-700 font-semibold">{evt.prizePool}</span>
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 leading-tight">
                  {evt.title}
                </h3>
                <div className="text-xs text-slate-600 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{evt.date} · {evt.time}</span>
                  </div>
                  <div className="text-slate-500">{evt.venue}</div>
                </div>
                <div className="pt-2 mt-auto flex items-center justify-between border-t border-slate-100">
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {evt.rsvpUserIds.length} interested
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRsvp(evt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      rsvped
                        ? 'bg-teal-50 text-teal-800 border border-teal-600'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {rsvped && <Check className="w-3.5 h-3.5" />}
                    {rsvped ? 'Saved' : 'Set Reminder'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
