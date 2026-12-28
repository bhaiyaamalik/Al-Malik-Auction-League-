import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, LogOut, Menu, Radio, X } from 'lucide-react';
import type {
  BootstrapState,
  LeagueNotification,
  Player,
  SafeUser,
  ScoreboardTheme,
  Sport,
  Team,
  UserRole,
  WsMessage,
} from './types';
import { SPORTS_LIST, formatCr, formatShortTime } from './lib/format';
import { apiRequest, setAuthToken } from './lib/api';
import { SafeImage } from './components/SafeImage';
import { ScoreboardStage } from './components/ScoreboardStage';
import { AuctionRoom } from './components/AuctionRoom';
import { PlayerLibrary } from './components/PlayerLibrary';
import { FantasyAndEvents } from './components/FantasyAndEvents';
import { DashboardPanel } from './components/DashboardPanel';
import { AuthModal } from './components/AuthModal';

type NavView = 'live' | 'auctions' | 'players' | 'fantasy' | 'dashboard';

export default function App() {
  const [state, setState] = useState<BootstrapState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<NavView>('live');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<UserRole>('owner');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [sportFilter, setSportFilter] = useState<'All' | Sport>('All');
  const [scoreboardTheme, setScoreboardTheme] =
    useState<ScoreboardTheme>('broadcast-dark');
  const [pushEnabled, setPushEnabled] = useState(false);
  const [toast, setToast] = useState<LeagueNotification | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((notif: LeagueNotification) => {
    setToast(notif);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(notif.title, { body: notif.message });
      } catch {
        // Ignore blocked browser notification contexts inside iframes
      }
    }
  }, []);

  const handleEnablePush = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          setPushEnabled(true);
          showToast({
            id: 'local-push',
            type: 'system',
            title: 'Live Alerts Enabled',
            message: 'You will receive real-time alerts for goals, wickets, and auction drops.',
            timestamp: new Date().toISOString(),
          });
          return;
        }
      } catch {
        // Fallback to in-app alert banner
      }
    }
    setPushEnabled(true);
    showToast({
      id: 'local-push-inapp',
      type: 'system',
      title: 'In-App Live Alerts Active',
      message: 'Live goal and auction alerts will appear at the top right.',
      timestamp: new Date().toISOString(),
    });
  };

  // Initial fetch
  useEffect(() => {
    apiRequest<BootstrapState>('/api/bootstrap')
      .then((data) => {
        setState(data);
        setScoreboardTheme(data.branding.defaultScoreboardTheme || 'broadcast-dark');
        if (data.matches[0]) setSelectedMatchId(data.matches[0].id);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Unable to connect to league server.');
        setLoading(false);
      });
  }, []);

  // Keep browser document title synced with developer-editable platform name
  useEffect(() => {
    if (state?.branding.platformName) {
      document.title = state.branding.platformName;
    }
  }, [state?.branding.platformName]);

  // Real-time WebSocket connection with automatic reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as WsMessage;
          if (msg.type === 'state:sync') {
            const sync = msg.payload as BootstrapState;
            setState(sync);
            setSelectedMatchId((prev) => prev || sync.matches[0]?.id || '');
            return;
          }
          if (msg.type === 'branding:updated') {
            const branding = msg.payload as BootstrapState['branding'];
            setState((prev) => (prev ? { ...prev, branding } : prev));
            setScoreboardTheme(branding.defaultScoreboardTheme);
            return;
          }
          if (msg.type === 'match:updated') {
            setState((prev) =>
              prev ? { ...prev, matches: msg.payload as BootstrapState['matches'] } : prev
            );
            return;
          }
          if (msg.type === 'auction:updated') {
            setState((prev) =>
              prev ? { ...prev, auction: msg.payload as BootstrapState['auction'] } : prev
            );
            return;
          }
          if (msg.type === 'player:added') {
            const incoming = msg.payload as Player;
            setState((prev) => {
              if (!prev) return prev;
              if (prev.players.some((p) => p.id === incoming.id)) return prev;
              return { ...prev, players: [incoming, ...prev.players] };
            });
            return;
          }
          if (msg.type === 'player:updated') {
            const updated = msg.payload as Player;
            setState((prev) =>
              prev
                ? {
                    ...prev,
                    players: prev.players.map((p) => (p.id === updated.id ? updated : p)),
                  }
                : prev
            );
            return;
          }
          if (msg.type === 'team:updated') {
            const nextTeams = msg.payload as Team[];
            setState((prev) => (prev ? { ...prev, teams: nextTeams } : prev));
            return;
          }
          if (msg.type === 'fantasy:updated') {
            setState((prev) =>
              prev
                ? {
                    ...prev,
                    fantasySquads: msg.payload as BootstrapState['fantasySquads'],
                  }
                : prev
            );
            return;
          }
          if (msg.type === 'event:updated') {
            setState((prev) =>
              prev ? { ...prev, events: msg.payload as BootstrapState['events'] } : prev
            );
            return;
          }
          if (msg.type === 'notification:new') {
            const notif = msg.payload as LeagueNotification;
            setState((prev) => {
              if (!prev) return prev;
              if (prev.notifications.some((n) => n.id === notif.id)) return prev;
              return { ...prev, notifications: [notif, ...prev.notifications].slice(0, 40) };
            });
            showToast(notif);
            return;
          }
          if (msg.type === 'presence:update') {
            setState((prev) =>
              prev ? { ...prev, connectedUsersCount: Number(msg.payload) || 1 } : prev
            );
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [showToast]);

  const openAuth = (role: UserRole = 'owner') => {
    setAuthDefaultRole(role);
    setAuthOpen(true);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local state regardless
    }
    setAuthToken(null);
    setUser(null);
  };

  const filteredMatches = useMemo(() => {
    if (!state) return [];
    return state.matches.filter((m) =>
      sportFilter === 'All' ? true : m.sport === sportFilter
    );
  }, [state, sportFilter]);

  const activeMatch = useMemo(() => {
    if (!state) return null;
    return (
      state.matches.find((m) => m.id === selectedMatchId) ||
      filteredMatches[0] ||
      state.matches[0] ||
      null
    );
  }, [state, selectedMatchId, filteredMatches]);

  const totalAuctionSpent = useMemo(() => {
    if (!state) return 0;
    return state.teams.reduce((acc, t) => acc + t.totalSpent, 0);
  }, [state]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f9] text-slate-600 text-sm">
        Loading Al Malik Auction League...
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f9] p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md text-center space-y-2">
          <h1 className="font-display text-2xl font-bold text-slate-900">Connection Issue</h1>
          <p className="text-sm text-slate-600">{loadError || 'Unable to load league data.'}</p>
        </div>
      </div>
    );
  }

  const navItems: { id: NavView; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'auctions', label: 'Auctions' },
    { id: 'players', label: 'Players' },
    { id: 'fantasy', label: 'Fantasy' },
    { id: 'dashboard', label: 'Dashboard' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f7f9] text-slate-900">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand mark (developer-editable logo & name) */}
          <button
            type="button"
            onClick={() => setView('live')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <SafeImage
              src={state.branding.logoUrl}
              alt={state.branding.platformName}
              fallbackLabel="AM"
              className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
            />
            <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              {state.branding.platformName}
            </span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  view === item.id
                    ? 'border-teal-700 text-slate-950 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView('dashboard')}
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{user.name.split(' ')[0]}</span>
                  <span className="text-slate-400">·</span>
                  <span className="capitalize text-teal-700">{user.role}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('owner')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-slate-200 bg-white px-4 py-2 flex flex-wrap gap-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  view === item.id
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Live Push Notification Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] bg-slate-950 text-white border border-slate-800 rounded-xl p-3.5 shadow-lg flex items-start gap-3"
        >
          <Bell className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 text-xs">
            <div className="font-semibold text-white">{toast.title}</div>
            <div className="text-slate-300 mt-0.5">{toast.message}</div>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {view === 'live' && (
          <div className="space-y-8">
            {/* Compact Announcement & Sport Filter Bar */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-none">
                  Live Matches & Broadcast Center
                </h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  {state.branding.announcement || state.branding.tagline}
                </p>
              </div>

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
            </div>

            {/* Live Stage Split Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8">
                {activeMatch ? (
                  <ScoreboardStage
                    match={activeMatch}
                    globalStreamUrl={state.branding.liveStreamUrl}
                    streamTitle={state.branding.streamTitle}
                    theme={scoreboardTheme}
                    onThemeChange={setScoreboardTheme}
                    userRole={user?.role}
                    onEnablePush={handleEnablePush}
                    pushEnabled={pushEnabled}
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    No live matches found for this sport.
                  </div>
                )}
              </div>

              {/* Match Selector List & Recent Goal Alerts */}
              <div className="lg:col-span-4 space-y-5">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Match Schedule
                    </h2>
                    <span className="text-[11px] font-mono text-slate-500">
                      {filteredMatches.length} fixtures
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {filteredMatches.map((m) => {
                      const selected = activeMatch?.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMatchId(m.id)}
                          className={`w-full text-left py-3 px-2 rounded-lg transition-colors cursor-pointer ${
                            selected ? 'bg-slate-100' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                            <span>
                              {m.sport} · {m.clockLabel}
                            </span>
                            {m.status === 'LIVE' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                                <Radio className="w-3 h-3" /> Live
                              </span>
                            ) : (
                              <span>{m.status}</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                            <span className="truncate">{m.homeTeam.name}</span>
                            <span className="font-mono tabular-nums ml-2">{m.homeTeam.score}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mt-0.5">
                            <span className="truncate">{m.awayTeam.name}</span>
                            <span className="font-mono tabular-nums ml-2">{m.awayTeam.score}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Push Alerts History */}
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Match & Auction Alerts
                    </h2>
                    <button
                      type="button"
                      onClick={handleEnablePush}
                      className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      {pushEnabled ? 'Enabled' : 'Enable Push'}
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {state.notifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">{n.title}</span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {formatShortTime(n.timestamp)}
                          </span>
                        </div>
                        <p className="text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column League Snapshot */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Live Broadcasts</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {state.matches.filter((m) => m.status === 'LIVE').length}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Across 6 sports</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Registered Players</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {state.players.length}
                </div>
                <button
                  type="button"
                  onClick={() => setView('players')}
                  className="text-[11px] text-teal-700 font-semibold hover:underline mt-0.5 cursor-pointer"
                >
                  Open Player Library
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Auction Purse Spent</div>
                <div className="font-mono text-2xl font-bold text-teal-700 tabular-nums mt-1">
                  {formatCr(totalAuctionSpent)}
                </div>
                <button
                  type="button"
                  onClick={() => setView('auctions')}
                  className="text-[11px] text-teal-700 font-semibold hover:underline mt-0.5 cursor-pointer"
                >
                  Enter Auction Room
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Upcoming Events</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {state.events.length}
                </div>
                <button
                  type="button"
                  onClick={() => setView('fantasy')}
                  className="text-[11px] text-teal-700 font-semibold hover:underline mt-0.5 cursor-pointer"
                >
                  Fantasy & Events
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'auctions' && (
          <AuctionRoom
            auction={state.auction}
            players={state.players}
            teams={state.teams}
            user={user}
            onOpenAuth={(role) => openAuth(role)}
          />
        )}

        {view === 'players' && (
          <PlayerLibrary players={state.players} teams={state.teams} user={user} />
        )}

        {view === 'fantasy' && (
          <FantasyAndEvents
            players={state.players}
            teams={state.teams}
            fantasySquads={state.fantasySquads}
            events={state.events}
            user={user}
            onOpenAuth={(role) => openAuth(role)}
          />
        )}

        {view === 'dashboard' && (
          <DashboardPanel
            branding={state.branding}
            players={state.players}
            teams={state.teams}
            user={user}
            onOpenAuth={(role) => openAuth(role)}
          />
        )}
      </main>

      {/* Clean Editorial Footer with Required Credits */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <div className="space-y-0.5 text-center sm:text-left">
            <div className="font-semibold text-slate-900">
              {state.branding.platformName}
            </div>
            <div>
              Developed by <strong>BhaiyaaMalik&apos;s 07 Studios</strong> · Lead Developer:{' '}
              <strong>A.Malik Bagwan ( Bhaiyaa Malik )</strong>
            </div>
          </div>
          <div className="text-center sm:text-right text-slate-500">
            <div>© {new Date().getFullYear()} Bhaiyaamalik&apos;s 07 Studios. All rights reserved.</div>
            <button
              type="button"
              onClick={() => openAuth('developer')}
              className="text-[11px] text-slate-500 hover:text-slate-900 underline mt-0.5 cursor-pointer"
            >
              Developer Login
            </button>
          </div>
        </div>
      </footer>

      {/* Auth Modal */}
      {authOpen && (
        <AuthModal
          initialRole={authDefaultRole}
          developerClaimed={state.developerClaimed}
          developerEnvConfigured={state.developerEnvConfigured}
          onClose={() => setAuthOpen(false)}
          onAuthenticated={(u) => {
            setUser(u);
            if (u.role === 'developer') setView('dashboard');
          }}
        />
      )}
    </div>
  );
}
