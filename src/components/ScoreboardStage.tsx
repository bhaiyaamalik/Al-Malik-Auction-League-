import { useState } from 'react';
import { Bell, Radio, Volume2 } from 'lucide-react';
import type { LiveMatch, ScoreboardTheme, UserRole } from '../types';
import { GENERATED_MEDIA, SCOREBOARD_THEMES, getEmbedStreamUrl } from '../lib/format';
import { apiRequest } from '../lib/api';

interface ScoreboardStageProps {
  match: LiveMatch;
  globalStreamUrl?: string;
  streamTitle?: string;
  theme: ScoreboardTheme;
  onThemeChange: (t: ScoreboardTheme) => void;
  userRole?: UserRole;
  onEnablePush: () => void;
  pushEnabled: boolean;
}

export function ScoreboardStage({
  match,
  globalStreamUrl,
  streamTitle,
  theme,
  onThemeChange,
  userRole,
  onEnablePush,
  pushEnabled,
}: ScoreboardStageProps) {
  const cfg = SCOREBOARD_THEMES[theme] || SCOREBOARD_THEMES['broadcast-dark'];
  const effectiveStream = getEmbedStreamUrl(match.streamUrl || globalStreamUrl);
  const [updating, setUpdating] = useState(false);
  const [devForm, setDevForm] = useState({
    homeScore: match.homeTeam.score,
    awayScore: match.awayTeam.score,
    clockLabel: match.clockLabel,
    eventType: 'goal' as 'goal' | 'wicket' | 'boundary' | 'raid' | 'all-out' | 'info',
    eventTitle: '',
    teamSide: 'home' as 'home' | 'away',
  });
  const [devError, setDevError] = useState('');
  const [showDevPanel, setShowDevPanel] = useState(false);

  const handleDevPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdating(true);
    setDevError('');
    try {
      await apiRequest(`/api/matches/${match.id}/event`, {
        method: 'POST',
        body: JSON.stringify({
          homeScore: devForm.homeScore,
          awayScore: devForm.awayScore,
          clockLabel: devForm.clockLabel,
          eventType: devForm.eventType,
          eventTitle: devForm.eventTitle || `${match.sport} Score Update`,
          teamSide: devForm.teamSide,
        }),
      });
      setDevForm((prev) => ({ ...prev, eventTitle: '' }));
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className={`rounded-xl border overflow-hidden ${cfg.container}`}>
      {/* Theme switcher & broadcast header */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b ${cfg.headerBg}`}>
        <div className="flex items-center gap-2 text-xs min-w-0">
          {match.status === 'LIVE' && (
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-red-400 whitespace-nowrap shrink-0">
              <Radio className="w-3.5 h-3.5" />
              LIVE
            </span>
          )}
          <span className="font-medium truncate">
            {match.tournament} · {match.sport}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-black/20 p-0.5 rounded-md">
            {(Object.keys(SCOREBOARD_THEMES) as ScoreboardTheme[]).map((tid) => (
              <button
                key={tid}
                type="button"
                onClick={() => onThemeChange(tid)}
                className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  theme === tid
                    ? 'bg-white text-slate-900'
                    : theme === 'heritage-pavilion'
                    ? 'text-[#ebe6da] hover:text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {SCOREBOARD_THEMES[tid].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onEnablePush}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-current/20 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="w-3 h-3" />
            {pushEnabled ? 'Alerts On' : 'Goal Alerts'}
          </button>

          {userRole === 'developer' && (
            <button
              type="button"
              onClick={() => {
                setDevForm({
                  homeScore: match.homeTeam.score,
                  awayScore: match.awayTeam.score,
                  clockLabel: match.clockLabel,
                  eventType: match.sport === 'Cricket' ? 'boundary' : match.sport === 'Kabaddi' ? 'raid' : 'goal',
                  eventTitle: '',
                  teamSide: 'home',
                });
                setShowDevPanel((v) => !v);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-amber-500 text-slate-950 rounded hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showDevPanel ? 'Hide Controls' : 'Live Score Control'}
            </button>
          )}
        </div>
      </div>

      {/* Live Stream Video Stage */}
      <div className="relative aspect-[16/7] min-h-[220px] bg-slate-950 overflow-hidden">
        {effectiveStream ? (
          effectiveStream.endsWith('.mp4') || effectiveStream.endsWith('.webm') ? (
            <video
              src={effectiveStream}
              controls
              autoPlay
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <iframe
              src={effectiveStream}
              title={streamTitle || match.tournament}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          )
        ) : (
          <>
            <img
              src={GENERATED_MEDIA.stadium}
              alt={`${match.venue} live stadium feed`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/30" />
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 text-white/90 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Volume2 className="w-3.5 h-3.5" />
                {streamTitle || 'Arena Live Broadcast'}
              </span>
              <span className="font-mono">{match.venue}</span>
            </div>
          </>
        )}

        {/* Broadcast Scoreboard Overlay Bar */}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
          <div className={`grid grid-cols-3 items-center gap-2 rounded-lg border px-4 py-3 backdrop-blur-md ${cfg.container} bg-opacity-90`}>
            {/* Home */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-2.5 h-10 rounded-sm shrink-0"
                style={{ backgroundColor: match.homeTeam.color }}
              />
              <div className="min-w-0">
                <div className={`text-xs font-medium truncate ${cfg.mutedText}`}>
                  {match.homeTeam.name}
                </div>
                <div className={`font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums ${cfg.scoreText}`}>
                  {match.homeTeam.score}
                  {match.homeTeam.subScore && (
                    <span className={`ml-2 text-xs font-mono font-normal ${cfg.mutedText}`}>
                      {match.homeTeam.subScore}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Clock / Period */}
            <div className="text-center border-x px-2 border-current/10">
              <div className={`font-mono text-sm sm:text-base font-semibold tabular-nums ${cfg.scoreText}`}>
                {match.clockLabel}
              </div>
              <div className={`text-[11px] truncate ${cfg.mutedText}`}>{match.periodLabel}</div>
            </div>

            {/* Away */}
            <div className="flex items-center justify-end gap-3 text-right min-w-0">
              <div className="min-w-0">
                <div className={`text-xs font-medium truncate ${cfg.mutedText}`}>
                  {match.awayTeam.name}
                </div>
                <div className={`font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums ${cfg.scoreText}`}>
                  {match.awayTeam.subScore && (
                    <span className={`mr-2 text-xs font-mono font-normal ${cfg.mutedText}`}>
                      {match.awayTeam.subScore}
                    </span>
                  )}
                  {match.awayTeam.score}
                </div>
              </div>
              <div
                className="w-2.5 h-10 rounded-sm shrink-0"
                style={{ backgroundColor: match.awayTeam.color }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Win probability & team stats strip */}
      <div className={`p-4 border-t ${cfg.divider} space-y-4`}>
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium tabular-nums">
              {match.homeTeam.shortName} Win Prob · {match.winProbabilityHome}%
            </span>
            <span className={`font-medium tabular-nums ${cfg.mutedText}`}>
              {match.awayTeam.shortName} · {100 - match.winProbabilityHome}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden bg-current/10 flex">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${match.winProbabilityHome}%`,
                backgroundColor: match.homeTeam.color,
              }}
            />
            <div
              className="h-full flex-1"
              style={{ backgroundColor: match.awayTeam.color, opacity: 0.7 }}
            />
          </div>
        </div>

        {/* Team Statistics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className={`rounded-lg border p-3 ${cfg.statBox}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold">{match.homeTeam.name}</span>
              <span className={`text-[11px] font-mono ${cfg.mutedText}`}>{match.homeTeam.shortName}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {match.homeTeam.stats.map((st) => (
                <div key={st.label}>
                  <div className={`text-[11px] ${cfg.mutedText}`}>{st.label}</div>
                  <div className="text-sm font-mono font-semibold tabular-nums">{st.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-lg border p-3 ${cfg.statBox}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold">{match.awayTeam.name}</span>
              <span className={`text-[11px] font-mono ${cfg.mutedText}`}>{match.awayTeam.shortName}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {match.awayTeam.stats.map((st) => (
                <div key={st.label}>
                  <div className={`text-[11px] ${cfg.mutedText}`}>{st.label}</div>
                  <div className="text-sm font-mono font-semibold tabular-nums">{st.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent match commentary events */}
        {match.events.length > 0 && (
          <div className={`pt-3 border-t ${cfg.divider}`}>
            <div className={`text-xs font-medium mb-2 ${cfg.mutedText}`}>Live Play-by-Play</div>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {match.events.slice(0, 5).map((ev) => (
                <div key={ev.id} className="flex items-start gap-3 text-xs">
                  <span className="font-mono font-semibold tabular-nums w-12 shrink-0 opacity-75">
                    {ev.minuteOrOver}
                  </span>
                  <div className="min-w-0">
                    <span className="font-semibold">{ev.title}</span>
                    <span className={`mx-1.5 ${cfg.mutedText}`}>·</span>
                    <span className={cfg.mutedText}>{ev.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Developer Live Score Broadcast Editor */}
        {userRole === 'developer' && showDevPanel && (
          <form onSubmit={handleDevPost} className={`pt-3 border-t ${cfg.divider} space-y-3`}>
            <div className="text-xs font-semibold text-amber-400">
              Developer Live Broadcast Control (pushes live to all viewers + goal notifications)
            </div>
            {devError && <div className="text-xs text-red-400">{devError}</div>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                value={devForm.homeScore}
                onChange={(e) => setDevForm((p) => ({ ...p, homeScore: e.target.value }))}
                placeholder="Home Score"
                className="px-2.5 py-1.5 text-xs rounded bg-black/30 border border-current/20 font-mono"
              />
              <input
                value={devForm.awayScore}
                onChange={(e) => setDevForm((p) => ({ ...p, awayScore: e.target.value }))}
                placeholder="Away Score"
                className="px-2.5 py-1.5 text-xs rounded bg-black/30 border border-current/20 font-mono"
              />
              <input
                value={devForm.clockLabel}
                onChange={(e) => setDevForm((p) => ({ ...p, clockLabel: e.target.value }))}
                placeholder="Clock / Over"
                className="px-2.5 py-1.5 text-xs rounded bg-black/30 border border-current/20 font-mono"
              />
              <select
                value={devForm.eventType}
                onChange={(e) =>
                  setDevForm((p) => ({
                    ...p,
                    eventType: e.target.value as typeof devForm.eventType,
                  }))
                }
                className="px-2.5 py-1.5 text-xs rounded bg-black/40 border border-current/20"
              >
                <option value="goal">Goal</option>
                <option value="boundary">Boundary / Six</option>
                <option value="wicket">Wicket</option>
                <option value="raid">Super Raid</option>
                <option value="all-out">All-Out</option>
                <option value="info">Commentary</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={devForm.eventTitle}
                onChange={(e) => setDevForm((p) => ({ ...p, eventTitle: e.target.value }))}
                placeholder="Notification headline (e.g., GOAL by Mbappe!)"
                className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs rounded bg-black/30 border border-current/20"
              />
              <button
                type="submit"
                disabled={updating}
                className="px-4 py-1.5 text-xs font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                {updating ? 'Broadcasting...' : 'Push Live Update'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
