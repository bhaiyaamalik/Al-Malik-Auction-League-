import { useMemo, useState } from 'react';
import { BarChart3, Plus, Search, Upload, X } from 'lucide-react';
import type { InjuryStatus, Player, SafeUser, Sport, Team } from '../types';
import { SPORTS_LIST, fileToDataUrl, formatCr } from '../lib/format';
import { apiRequest } from '../lib/api';
import { SafeImage } from './SafeImage';

interface PlayerLibraryProps {
  players: Player[];
  teams: Team[];
  user: SafeUser | null;
}

export function PlayerLibrary({ players, teams, user }: PlayerLibraryProps) {
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');
  const [search, setSearch] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [showRegister, setShowRegister] = useState(false);

  const filtered = useMemo(() => {
    return players.filter((p) => {
      if (sportFilter !== 'All' && p.sport !== sportFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q) ||
          p.nationality.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [players, sportFilter, search]);

  const comparedPlayers = useMemo(
    () => compareIds.map((id) => players.find((p) => p.id === id)).filter(Boolean) as Player[],
    [compareIds, players]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const getTeamName = (teamId?: string) =>
    teamId ? teams.find((t) => t.id === teamId)?.name || 'Assigned' : 'Auction Pool';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
            Player Library & Unique ID Registry
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Historical stats, medical injury reports, projections, side-by-side comparison, and athlete registration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={compareIds.length < 2}
            onClick={() => setShowCompare(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Compare ({compareIds.length}/3)
          </button>
          <button
            type="button"
            onClick={() => setShowRegister(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Register Player
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['All', ...SPORTS_LIST] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSportFilter(sp)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sportFilter === sp
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sp}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or AML ID..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      </div>

      {/* Player Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((player) => {
          const isCompared = compareIds.includes(player.id);
          return (
            <article
              key={player.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-start gap-3">
                <SafeImage
                  src={player.photoUrl}
                  alt={player.name}
                  className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {player.id}
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 leading-tight truncate">
                    {player.name}
                  </h3>
                  <div className="text-xs text-slate-500 truncate">
                    {player.sport} · {player.role}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 block">{player.stats.primaryStatLabel}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {player.stats.primaryStatValue.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Rating</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {player.stats.rating}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Base / Sold</span>
                  <span className="font-mono font-semibold tabular-nums text-teal-700">
                    {formatCr(player.soldPrice || player.basePrice)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {player.injuryStatus} · {getTeamName(player.teamId)}
                </span>
                <span className="font-mono font-semibold text-slate-700">
                  Proj {player.projectionScore}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1 mt-auto">
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(player)}
                  className="flex-1 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  onClick={() => toggleCompare(player.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    isCompared
                      ? 'bg-teal-50 border-teal-600 text-teal-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {isCompared ? 'Added' : 'Compare'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No players match your filter. Register a new athlete to generate a unique Player ID.
        </div>
      )}

      {/* Detailed Player Profile Modal */}
      {selectedPlayer && (
        <PlayerDetailModal
          player={selectedPlayer}
          teamName={getTeamName(selectedPlayer.teamId)}
          isDeveloper={user?.role === 'developer'}
          onClose={() => setSelectedPlayer(null)}
        />
      )}

      {/* Comparison Modal */}
      {showCompare && comparedPlayers.length >= 2 && (
        <PlayerCompareModal
          players={comparedPlayers}
          onClose={() => setShowCompare(false)}
        />
      )}

      {/* Registration Modal */}
      {showRegister && (
        <PlayerRegisterModal
          onClose={() => setShowRegister(false)}
          onCreated={(p) => {
            setShowRegister(false);
            setSelectedPlayer(p);
          }}
        />
      )}
    </div>
  );
}

function PlayerDetailModal({
  player,
  teamName,
  isDeveloper,
  onClose,
}: {
  player: Player;
  teamName: string;
  isDeveloper: boolean;
  onClose: () => void;
}) {
  const [injuryStatus, setInjuryStatus] = useState<InjuryStatus>(player.injuryStatus);
  const [injuryReport, setInjuryReport] = useState(player.injuryReport);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const maxSeason = Math.max(
    1,
    ...player.stats.historicalSeasons.map((s) => s.value)
  );

  const saveInjury = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await apiRequest(`/api/players/${player.id}/injury`, {
        method: 'PUT',
        body: JSON.stringify({ injuryStatus, injuryReport }),
      });
      setSavedMsg('Injury report updated live.');
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-mono text-teal-700 font-semibold">{player.id}</div>
            <h3 className="font-display text-2xl font-bold text-slate-900">{player.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-col sm:flex-row gap-5">
            <SafeImage
              src={player.photoUrl}
              alt={player.name}
              className="w-32 h-32 rounded-xl object-cover shrink-0 border border-slate-200"
            />
            <div className="space-y-2 text-sm text-slate-600">
              <div className="text-xs text-slate-500">
                {player.sport} · {player.role} · {player.nationality} · Age {player.age}
              </div>
              <p>{player.bio}</p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <span>
                  <strong className="text-slate-900">Status:</strong> {player.status}
                </span>
                <span>
                  <strong className="text-slate-900">Franchise:</strong> {teamName}
                </span>
                <span>
                  <strong className="text-slate-900">Projected Value:</strong>{' '}
                  <span className="font-mono">{formatCr(player.projectedValue)}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-100 text-xs">
            <div>
              <span className="text-slate-500 block">Matches</span>
              <span className="font-mono text-base font-bold tabular-nums">{player.stats.matches}</span>
            </div>
            <div>
              <span className="text-slate-500 block">{player.stats.primaryStatLabel}</span>
              <span className="font-mono text-base font-bold tabular-nums">
                {player.stats.primaryStatValue.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">{player.stats.secondaryStatLabel}</span>
              <span className="font-mono text-base font-bold tabular-nums">
                {player.stats.secondaryStatValue}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">{player.stats.tertiaryStatLabel}</span>
              <span className="font-mono text-base font-bold tabular-nums">
                {player.stats.tertiaryStatValue}
              </span>
            </div>
          </div>

          {/* Historical Seasons SVG Bar Chart */}
          <div>
            <h4 className="text-xs font-semibold text-slate-900 mb-3">
              Historical Output by Season ({player.stats.primaryStatLabel})
            </h4>
            <div className="flex items-end gap-4 h-32 px-2 pt-2 border-b border-slate-200">
              {player.stats.historicalSeasons.map((s) => {
                const pct = Math.max(12, Math.round((s.value / maxSeason) * 100));
                return (
                  <div key={s.season} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-mono tabular-nums text-slate-700 font-medium">
                      {s.value}
                    </span>
                    <div
                      className="w-full max-w-[52px] rounded-t bg-teal-700 transition-all"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex gap-4 px-2 pt-1.5">
              {player.stats.historicalSeasons.map((s) => (
                <div key={s.season} className="flex-1 text-center text-[11px] font-mono text-slate-500">
                  {s.season}
                </div>
              ))}
            </div>
          </div>

          {/* Injury Report & Projection */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">Medical & Injury Report</span>
              <span className="font-mono font-semibold text-slate-700">
                {player.injuryStatus} · Projection {player.projectionScore}/100
              </span>
            </div>
            <p className="text-xs text-slate-600">{player.injuryReport}</p>

            {isDeveloper && (
              <form onSubmit={saveInjury} className="pt-3 mt-2 border-t border-slate-200 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={injuryStatus}
                    onChange={(e) => setInjuryStatus(e.target.value as InjuryStatus)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  >
                    <option value="Fit">Fit</option>
                    <option value="Minor Niggle">Minor Niggle</option>
                    <option value="Recovering">Recovering</option>
                    <option value="Doubtful">Doubtful</option>
                  </select>
                  <input
                    value={injuryReport}
                    onChange={(e) => setInjuryReport(e.target.value)}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1.5 text-xs font-semibold rounded bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Update Report'}
                  </button>
                </div>
                {savedMsg && <div className="text-[11px] text-teal-700">{savedMsg}</div>}
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerCompareModal({
  players,
  onClose,
}: {
  players: Player[];
  onClose: () => void;
}) {
  const metrics = [
    { label: 'Overall Rating', get: (p: Player) => p.stats.rating, max: 100 },
    { label: 'Projection Score', get: (p: Player) => p.projectionScore, max: 100 },
    { label: 'Efficiency Index', get: (p: Player) => p.stats.efficiencyIndex, max: 100 },
  ];
  const barColors = ['#0f766e', '#b45309', '#1d4ed8'];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-2xl font-bold text-slate-900">Player Comparison Tool</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {players.map((p, idx) => (
              <div key={p.id} className="border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: barColors[idx] }}
                  />
                  <span className="font-mono text-[11px] text-slate-500">{p.id}</span>
                </div>
                <div className="font-display text-xl font-bold text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500">{p.sport} · {p.injuryStatus}</div>
                <div className="font-mono text-xs font-semibold text-teal-700 pt-1">
                  {formatCr(p.soldPrice || p.basePrice)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            {metrics.map((m) => (
              <div key={m.label} className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">{m.label}</div>
                <div className="space-y-1.5">
                  {players.map((p, idx) => {
                    const val = m.get(p);
                    return (
                      <div key={p.id} className="flex items-center gap-3 text-xs">
                        <span className="w-28 truncate text-slate-600">{p.name}</span>
                        <div className="flex-1 h-2.5 rounded bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded transition-all"
                            style={{ width: `${(val / m.max) * 100}%`, backgroundColor: barColors[idx] }}
                          />
                        </div>
                        <span className="font-mono font-semibold tabular-nums w-8 text-right">{val}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left">Metric</th>
                  {players.map((p) => (
                    <th key={p.id} className="py-2 px-3 text-right">{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 px-3 text-slate-600">Matches Played</td>
                  {players.map((p) => (
                    <td key={p.id} className="py-2 px-3 text-right font-mono tabular-nums">{p.stats.matches}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-slate-600">Projected Season Value</td>
                  {players.map((p) => (
                    <td key={p.id} className="py-2 px-3 text-right font-mono tabular-nums">{formatCr(p.projectedValue)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-slate-600">Age</td>
                  {players.map((p) => (
                    <td key={p.id} className="py-2 px-3 text-right font-mono tabular-nums">{p.age}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerRegisterModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (p: Player) => void;
}) {
  const [form, setForm] = useState({
    name: '',
    sport: 'Cricket' as Sport,
    role: 'All-Rounder',
    nationality: 'India',
    age: '22',
    basePriceCr: '0.5',
    matches: '24',
    rating: '78',
    primaryStatValue: '580',
    secondaryStatValue: '34',
    tertiaryStatValue: '12',
    injuryStatus: 'Fit' as InjuryStatus,
    injuryReport: 'Cleared for full tournament participation.',
    bio: '',
    photoUrl: '',
  });
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setForm((p) => ({ ...p, photoUrl: res.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{ player: Player }>('/api/players/register', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          age: Number(form.age),
          basePriceCr: Number(form.basePriceCr),
          matches: Number(form.matches),
          rating: Number(form.rating),
          primaryStatValue: Number(form.primaryStatValue),
          secondaryStatValue: Number(form.secondaryStatValue),
          tertiaryStatValue: Number(form.tertiaryStatValue),
        }),
      });
      onCreated(res.player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-2xl font-bold text-slate-900">Register New Player</h3>
            <p className="text-xs text-slate-500">
              Platform automatically assigns a unique Player ID (e.g., AML-CRK-1051).
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && <div className="text-red-600 font-medium">{error}</div>}

          <div className="flex items-center gap-4">
            <SafeImage
              src={form.photoUrl}
              alt="Player preview"
              fallbackLabel={form.name || 'PL'}
              className="w-20 h-20 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Upload Player Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <div className="text-[11px] text-slate-500">PNG, JPEG, or WebP · Max 2 MB</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Full Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                placeholder="e.g. Rohan Shinde"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Sport</span>
              <select
                value={form.sport}
                onChange={(e) => setForm((p) => ({ ...p, sport: e.target.value as Sport }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {SPORTS_LIST.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Role / Position</span>
              <input
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">City / Country</span>
              <input
                value={form.nationality}
                onChange={(e) => setForm((p) => ({ ...p, nationality: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Age</span>
              <input
                type="number"
                value={form.age}
                onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Base Auction Price (₹ Cr)</span>
              <input
                type="number"
                step="0.1"
                value={form.basePriceCr}
                onChange={(e) => setForm((p) => ({ ...p, basePriceCr: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Career Matches</span>
              <input
                type="number"
                value={form.matches}
                onChange={(e) => setForm((p) => ({ ...p, matches: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Self-Assessed Rating (40-99)</span>
              <input
                type="number"
                value={form.rating}
                onChange={(e) => setForm((p) => ({ ...p, rating: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Primary Stat (Runs/Goals/Pts)</span>
              <input
                type="number"
                value={form.primaryStatValue}
                onChange={(e) => setForm((p) => ({ ...p, primaryStatValue: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Fitness Status</span>
              <select
                value={form.injuryStatus}
                onChange={(e) => setForm((p) => ({ ...p, injuryStatus: e.target.value as InjuryStatus }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Fit">Fit</option>
                <option value="Minor Niggle">Minor Niggle</option>
                <option value="Recovering">Recovering</option>
                <option value="Doubtful">Doubtful</option>
              </select>
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">Player Bio & Achievements</span>
            <textarea
              rows={2}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              placeholder="Recent tournament awards, playing style, records..."
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-4 py-2 font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Generating ID...' : 'Register & Issue Unique ID'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
