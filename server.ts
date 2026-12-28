import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  INITIAL_AUCTION,
  INITIAL_BRANDING,
  INITIAL_EVENTS,
  INITIAL_FANTASY,
  INITIAL_MATCHES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PLAYERS,
  INITIAL_TEAMS,
} from './server/seed';
import type {
  AuctionLot,
  BootstrapState,
  FantasySquad,
  InjuryStatus,
  LeagueNotification,
  LiveMatch,
  PlatformBranding,
  Player,
  SafeUser,
  ScoreboardTheme,
  Sport,
  Team,
  UpcomingEvent,
  UserRole,
  WalletTransaction,
  WsMessage,
} from './src/types';

dotenv.config();

interface StoredUser extends SafeUser {
  passwordHash: string; // salt:scryptHex
}

interface StoreData {
  branding: PlatformBranding;
  users: StoredUser[];
  developerClaimed: boolean;
  matches: LiveMatch[];
  players: Player[];
  teams: Team[];
  auction: AuctionLot;
  transactions: WalletTransaction[];
  fantasySquads: FantasySquad[];
  events: UpcomingEvent[];
  notifications: LeagueNotification[];
  playerSeq: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'almalik_store.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoreData;
      return {
        ...parsed,
        branding: { ...INITIAL_BRANDING, ...(parsed.branding || {}) },
        users: Array.isArray(parsed.users) ? parsed.users : [],
        matches: Array.isArray(parsed.matches) ? parsed.matches : INITIAL_MATCHES,
        players: Array.isArray(parsed.players) ? parsed.players : INITIAL_PLAYERS,
        teams: Array.isArray(parsed.teams) ? parsed.teams : INITIAL_TEAMS,
        auction: parsed.auction || INITIAL_AUCTION,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        fantasySquads: Array.isArray(parsed.fantasySquads) ? parsed.fantasySquads : INITIAL_FANTASY,
        events: Array.isArray(parsed.events) ? parsed.events : INITIAL_EVENTS,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : INITIAL_NOTIFICATIONS,
        playerSeq: typeof parsed.playerSeq === 'number' ? parsed.playerSeq : 1050,
      };
    }
  } catch (err) {
    console.error('Failed to read store file, initializing fresh store:', err);
  }
  return {
    branding: { ...INITIAL_BRANDING },
    users: [],
    developerClaimed: false,
    matches: structuredClone(INITIAL_MATCHES),
    players: structuredClone(INITIAL_PLAYERS),
    teams: structuredClone(INITIAL_TEAMS),
    auction: structuredClone(INITIAL_AUCTION),
    transactions: [],
    fantasySquads: structuredClone(INITIAL_FANTASY),
    events: structuredClone(INITIAL_EVENTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    playerSeq: 1050,
  };
}

const store: StoreData = loadStore();

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving store:', err);
    }
  }, 150);
}

// Crypto helpers
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function safeCompareSecret(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function toSafeUser(u: StoredUser): SafeUser {
  const { passwordHash: _ignored, ...safe } = u;
  return safe;
}

const sessions = new Map<string, { userId: string; createdAt: number }>();

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, createdAt: Date.now() });
  return token;
}

function getUserFromRequest(req: Request): StoredUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  // Expire tokens after 7 days
  if (Date.now() - session.createdAt > 7 * 24 * 60 * 60 * 1000) {
    sessions.delete(token);
    return null;
  }
  return store.users.find((u) => u.id === session.userId) || null;
}

const SPORTS: Sport[] = [
  'Cricket',
  'Tennis Cricket',
  'Football',
  'Handball',
  'Kho Kho',
  'Kabaddi',
];

const SPORT_CODES: Record<Sport, string> = {
  Cricket: 'CRK',
  'Tennis Cricket': 'TCK',
  Football: 'FTB',
  Handball: 'HBL',
  'Kho Kho': 'KKH',
  Kabaddi: 'KBD',
};

const SCOREBOARD_THEMES: ScoreboardTheme[] = [
  'broadcast-dark',
  'stadium-led',
  'heritage-pavilion',
  'floodlight-midnight',
];

function isValidSafeUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.startsWith('/api/uploads/') || raw.startsWith('/src/assets/images/')) return true;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function generateUniquePlayerId(sport: Sport): string {
  store.playerSeq += 1;
  const code = SPORT_CODES[sport] || 'GEN';
  let candidate = `AML-${code}-${store.playerSeq}`;
  while (store.players.some((p) => p.id === candidate)) {
    store.playerSeq += 1;
    candidate = `AML-${code}-${store.playerSeq}`;
  }
  return candidate;
}

function pushNotification(
  type: LeagueNotification['type'],
  title: string,
  message: string,
  sport?: Sport
) {
  const notif: LeagueNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    type,
    title,
    message,
    sport,
    timestamp: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  if (store.notifications.length > 40) {
    store.notifications = store.notifications.slice(0, 40);
  }
  broadcast({ type: 'notification:new', payload: notif });
  scheduleSave();
}

function getDeveloperEnvPasscode(): string {
  return (process.env.DEVELOPER_PASSCODE || '').trim();
}

function isDeveloperClaimed(): boolean {
  return store.developerClaimed || store.users.some((u) => u.role === 'developer');
}

function buildBootstrapState(): BootstrapState {
  return {
    branding: store.branding,
    developerClaimed: isDeveloperClaimed(),
    developerEnvConfigured: getDeveloperEnvPasscode().length > 0,
    matches: store.matches,
    players: store.players,
    teams: store.teams,
    auction: store.auction,
    fantasySquads: store.fantasySquads,
    events: store.events,
    notifications: store.notifications,
    connectedUsersCount: wss ? wss.clients.size : 1,
  };
}

// Express app setup
const app = express();
app.use(express.json({ limit: '4mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: store.branding.platformName });
});

// Serve validated uploaded images safely
app.get('/api/uploads/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(safeName)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found' });
    return;
  }
  const ext = path.extname(safeName).slice(1).toLowerCase();
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// Image upload endpoint (safe base64 validation + magic bytes)
app.post('/api/uploads/image', (req, res) => {
  const { dataUrl } = req.body || {};
  if (typeof dataUrl !== 'string') {
    res.status(400).json({ error: 'Image payload required.' });
    return;
  }
  const match = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are supported.' });
    return;
  }
  const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
  const buffer = Buffer.from(match[3], 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 2 MB.' });
    return;
  }
  // Verify basic magic bytes
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpg) || (ext === 'webp' && !isWebp)) {
    res.status(400).json({ error: 'Invalid image file signature.' });
    return;
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const dest = path.resolve(UPLOADS_DIR, filename);
  if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload path.' });
    return;
  }
  fs.writeFileSync(dest, buffer);
  res.json({ url: `/api/uploads/${filename}` });
});

// Middleware
interface AuthRequest extends Request {
  authUser?: StoredUser;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const user = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({
        error: `Access restricted to ${roles.join(' or ')} accounts.`,
      });
      return;
    }
    req.authUser = user;
    next();
  };
}

// Public bootstrap state
app.get('/api/bootstrap', (_req, res) => {
  res.json(buildBootstrapState());
});

// Auth routes
app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: toSafeUser(req.authUser!) });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    sessions.delete(authHeader.slice(7).trim());
  }
  res.json({ ok: true });
});

// One-time atomic first-run Developer claim when DEVELOPER_PASSCODE env var is unset
app.post('/api/auth/claim-developer', (req, res) => {
  if (getDeveloperEnvPasscode()) {
    res.status(400).json({
      error: 'Developer passcode is configured via environment settings. Use Developer Login.',
    });
    return;
  }
  if (isDeveloperClaimed()) {
    res.status(409).json({
      error: 'Developer account has already been claimed. Please sign in with your credentials.',
    });
    return;
  }
  const email = clampString(req.body?.email, 120).toLowerCase();
  const name = clampString(req.body?.name, 80) || 'A. Malik Bagwan';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Enter a valid email and a password of at least 6 characters.' });
    return;
  }
  const devUser: StoredUser = {
    id: `usr-dev-${crypto.randomUUID().slice(0, 8)}`,
    email,
    name,
    role: 'developer',
    walletBalance: 0,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  store.users.push(devUser);
  store.developerClaimed = true;
  scheduleSave();

  const token = createSession(devUser.id);
  res.status(201).json({ token, user: toSafeUser(devUser) });
});

// Register Owner or Player account
app.post('/api/auth/register', (req, res) => {
  const email = clampString(req.body?.email, 120).toLowerCase();
  const name = clampString(req.body?.name, 80);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = req.body?.role;
  if (requestedRole !== 'owner' && requestedRole !== 'player') {
    res.status(400).json({ error: 'Registration is available for Owner and Player accounts.' });
    return;
  }
  if (!name || !email.includes('@') || password.length < 6) {
    res.status(400).json({
      error: 'Provide your name, a valid email, and a password of at least 6 characters.',
    });
    return;
  }
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  let teamId: string | undefined;
  let walletBalance = 0;

  if (requestedRole === 'owner') {
    const teamName = clampString(req.body?.teamName, 60) || `${name}'s XI`;
    const city = clampString(req.body?.city, 40) || 'Mumbai';
    const colors = ['#0f766e', '#b45309', '#1d4ed8', '#be123c', '#0e7490', '#3f6212'];
    const color =
      typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color)
        ? req.body.color
        : colors[store.teams.length % colors.length];
    const shortName =
      teamName
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 3) || 'TMX';

    const newTeam: Team = {
      id: `team-${crypto.randomUUID().slice(0, 8)}`,
      name: teamName,
      shortName,
      ownerName: name,
      color,
      purseTotal: 1000000000, // ₹100 Cr virtual currency
      purseRemaining: 1000000000,
      totalSpent: 0,
      wins: 0,
      losses: 0,
      fantasyPoints: 0,
      city,
    };
    const newUserId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    newTeam.ownerUserId = newUserId;
    teamId = newTeam.id;
    walletBalance = newTeam.purseRemaining;

    const newUser: StoredUser = {
      id: newUserId,
      email,
      name,
      role: 'owner',
      teamId,
      walletBalance,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    store.teams.push(newTeam);
    store.users.push(newUser);
    store.transactions.unshift({
      id: `txn-${crypto.randomUUID().slice(0, 8)}`,
      userId: newUserId,
      teamId,
      type: 'credit',
      amount: 1000000000,
      description: 'Opening season virtual franchise purse credited',
      timestamp: new Date().toISOString(),
    });
    broadcast({ type: 'team:updated', payload: store.teams });
    scheduleSave();

    const token = createSession(newUser.id);
    res.status(201).json({ token, user: toSafeUser(newUser), team: newTeam });
    return;
  }

  // Player account
  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email,
    name,
    role: 'player',
    walletBalance: 0,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  store.users.push(newUser);
  scheduleSave();

  const token = createSession(newUser.id);
  res.status(201).json({ token, user: toSafeUser(newUser) });
});

// Login route (Developer / Owner / Player)
app.post('/api/auth/login', (req, res) => {
  const email = clampString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const roleHint = req.body?.role as UserRole | undefined;

  // Support env-configured DEVELOPER_PASSCODE override
  const envDevPasscode = getDeveloperEnvPasscode();
  if (roleHint === 'developer' && envDevPasscode && safeCompareSecret(password, envDevPasscode)) {
    let devUser = store.users.find((u) => u.role === 'developer');
    if (!devUser) {
      devUser = {
        id: 'usr-dev-env',
        email: email || 'developer@almalik.league',
        name: 'A. Malik Bagwan (Lead Developer)',
        role: 'developer',
        walletBalance: 0,
        passwordHash: '',
        createdAt: new Date().toISOString(),
      };
      store.users.push(devUser);
      scheduleSave();
    }
    const token = createSession(devUser.id);
    res.json({ token, user: toSafeUser(devUser) });
    return;
  }

  const user = store.users.find((u) => u.email === email);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (roleHint && user.role !== roleHint) {
    res.status(403).json({
      error: `This account is registered as a ${user.role}. Switch to the ${user.role} login tab.`,
    });
    return;
  }

  const token = createSession(user.id);
  res.json({ token, user: toSafeUser(user) });
});

// Developer-Only: Platform Branding & Stream Settings
app.put('/api/settings/branding', requireRole('developer'), (req: AuthRequest, res) => {
  const body = req.body || {};
  const platformName = clampString(body.platformName, 64) || store.branding.platformName;
  const tagline = clampString(body.tagline, 140);
  const logoUrl = clampString(body.logoUrl, 300);
  const liveStreamUrl = clampString(body.liveStreamUrl, 300);
  const streamTitle = clampString(body.streamTitle, 100);
  const announcement = clampString(body.announcement, 220);
  const accentColor =
    typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)
      ? body.accentColor
      : store.branding.accentColor;
  const defaultScoreboardTheme = SCOREBOARD_THEMES.includes(body.defaultScoreboardTheme)
    ? (body.defaultScoreboardTheme as ScoreboardTheme)
    : store.branding.defaultScoreboardTheme;

  if (!isValidSafeUrl(logoUrl)) {
    res.status(400).json({ error: 'Logo URL must be an uploaded asset or valid http/https URL.' });
    return;
  }
  if (!isValidSafeUrl(liveStreamUrl)) {
    res.status(400).json({ error: 'Live stream URL must be a valid https:// URL.' });
    return;
  }

  store.branding = {
    platformName,
    tagline,
    logoUrl: logoUrl || store.branding.logoUrl,
    accentColor,
    liveStreamUrl,
    streamTitle: streamTitle || store.branding.streamTitle,
    defaultScoreboardTheme,
    announcement,
    updatedAt: new Date().toISOString(),
    updatedBy: req.authUser!.name,
  };
  broadcast({ type: 'branding:updated', payload: store.branding });
  pushNotification('system', 'Platform Updated', `Branding updated by ${req.authUser!.name}.`);
  scheduleSave();
  res.json({ branding: store.branding });
});

// Live Matches: Create (Developer) & Score Events (Developer)
app.post('/api/matches', requireRole('developer'), (req: AuthRequest, res) => {
  const body = req.body || {};
  const sport: Sport = SPORTS.includes(body.sport) ? body.sport : 'Cricket';
  const homeName = clampString(body.homeName, 40) || 'Malik Royals XI';
  const awayName = clampString(body.awayName, 40) || 'Deccan Titans';
  const venue = clampString(body.venue, 80) || 'Al Malik Arena';
  const tournament = clampString(body.tournament, 60) || 'Al Malik Championship';
  const streamUrl = clampString(body.streamUrl, 300);
  if (!isValidSafeUrl(streamUrl)) {
    res.status(400).json({ error: 'Stream URL must be a valid http/https URL.' });
    return;
  }

  const newMatch: LiveMatch = {
    id: `match-${crypto.randomUUID().slice(0, 8)}`,
    sport,
    tournament,
    venue,
    status: 'LIVE',
    homeTeam: {
      name: homeName,
      shortName: homeName.slice(0, 3).toUpperCase(),
      score: clampString(body.homeScore, 16) || '0',
      subScore: clampString(body.homeSub, 24) || '',
      color: '#0f766e',
      stats: [{ label: 'Rating', value: '—' }],
    },
    awayTeam: {
      name: awayName,
      shortName: awayName.slice(0, 3).toUpperCase(),
      score: clampString(body.awayScore, 16) || '0',
      subScore: clampString(body.awaySub, 24) || '',
      color: '#b45309',
      stats: [{ label: 'Rating', value: '—' }],
    },
    clockLabel: '00:00',
    periodLabel: 'Just Started',
    streamUrl: streamUrl || undefined,
    winProbabilityHome: 50,
    events: [],
    startsAt: new Date().toISOString(),
  };
  store.matches.unshift(newMatch);
  broadcast({ type: 'match:updated', payload: store.matches });
  pushNotification('system', `Live ${sport} Match`, `${homeName} vs ${awayName} is now live.`, sport);
  scheduleSave();
  res.status(201).json({ match: newMatch });
});

app.post('/api/matches/:id/event', requireRole('developer'), (req: AuthRequest, res) => {
  const match = store.matches.find((m) => m.id === req.params.id);
  if (!match) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  const body = req.body || {};
  if (typeof body.homeScore === 'string') match.homeTeam.score = clampString(body.homeScore, 20);
  if (typeof body.awayScore === 'string') match.awayTeam.score = clampString(body.awayScore, 20);
  if (typeof body.homeSub === 'string') match.homeTeam.subScore = clampString(body.homeSub, 24);
  if (typeof body.awaySub === 'string') match.awayTeam.subScore = clampString(body.awaySub, 24);
  if (typeof body.clockLabel === 'string') match.clockLabel = clampString(body.clockLabel, 20);
  if (typeof body.periodLabel === 'string') match.periodLabel = clampString(body.periodLabel, 40);
  if (body.status === 'LIVE' || body.status === 'UPCOMING' || body.status === 'FINAL') {
    match.status = body.status;
  }
  if (body.winProbabilityHome !== undefined) {
    match.winProbabilityHome = clampNumber(body.winProbabilityHome, 5, 95, match.winProbabilityHome);
  }
  if (typeof body.streamUrl === 'string' && isValidSafeUrl(body.streamUrl.trim())) {
    match.streamUrl = body.streamUrl.trim() || undefined;
  }

  const eventTitle = clampString(body.eventTitle, 80);
  if (eventTitle) {
    const allowedTypes = ['goal', 'wicket', 'boundary', 'raid', 'all-out', 'card', 'info'];
    const evType = allowedTypes.includes(body.eventType) ? body.eventType : 'info';
    const teamSide =
      body.teamSide === 'home' || body.teamSide === 'away' ? body.teamSide : 'neutral';
    const ev = {
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      minuteOrOver: match.clockLabel,
      teamSide,
      type: evType,
      title: eventTitle,
      detail: clampString(body.eventDetail, 180) || `${match.homeTeam.shortName} vs ${match.awayTeam.shortName}`,
      timestamp: new Date().toISOString(),
    };
    match.events.unshift(ev);
    if (match.events.length > 25) match.events = match.events.slice(0, 25);

    pushNotification(
      evType === 'wicket' ? 'wicket' : evType === 'goal' || evType === 'boundary' || evType === 'raid' ? 'goal' : 'system',
      `${match.sport}: ${eventTitle}`,
      `${match.homeTeam.shortName} ${match.homeTeam.score} — ${match.awayTeam.score} ${match.awayTeam.shortName}`,
      match.sport
    );
  }

  broadcast({ type: 'match:updated', payload: store.matches });
  scheduleSave();
  res.json({ match });
});

// Real-Time Server-Authoritative Auction Engine
function finalizeCurrentLot(forcedOutcome?: 'SOLD' | 'UNSOLD') {
  const a = store.auction;
  const player = store.players.find((p) => p.id === a.currentPlayerId);
  if (!player) {
    a.status = 'IDLE';
    a.endsAt = null;
    broadcast({ type: 'auction:updated', payload: a });
    scheduleSave();
    return;
  }

  const hasBidder = Boolean(a.highestBidderTeamId && a.highestBidderTeamName);
  const outcome: 'SOLD' | 'UNSOLD' = forcedOutcome || (hasBidder ? 'SOLD' : 'UNSOLD');

  if (outcome === 'SOLD' && hasBidder) {
    const team = store.teams.find((t) => t.id === a.highestBidderTeamId);
    if (team && team.purseRemaining >= a.currentBid) {
      team.purseRemaining -= a.currentBid;
      team.totalSpent += a.currentBid;
      player.teamId = team.id;
      player.soldPrice = a.currentBid;
      player.status = 'Sold';

      const ownerUser = store.users.find((u) => u.id === a.highestBidderUserId);
      if (ownerUser) {
        ownerUser.walletBalance = team.purseRemaining;
      }

      store.transactions.unshift({
        id: `txn-${crypto.randomUUID().slice(0, 8)}`,
        userId: a.highestBidderUserId || team.ownerUserId || 'system',
        teamId: team.id,
        type: 'debit',
        amount: a.currentBid,
        description: `Won auction for ${player.name} (${player.id})`,
        timestamp: new Date().toISOString(),
      });

      a.lastHammerMessage = `SOLD! ${player.name} (${player.id}) sold to ${team.name} for ₹${(a.currentBid / 10000000).toFixed(2)} Cr.`;
      pushNotification('auction', 'SOLD at Auction', a.lastHammerMessage, player.sport);
      broadcast({ type: 'team:updated', payload: store.teams });
    } else {
      player.status = 'Unsold';
      a.lastHammerMessage = `UNSOLD: Insufficient remaining purse for ${player.name}.`;
    }
  } else {
    player.status = 'Unsold';
    a.lastHammerMessage = `UNSOLD: ${player.name} (${player.id}) passed without a winning bid.`;
    pushNotification('auction', 'Lot Unsold', a.lastHammerMessage, player.sport);
  }

  a.status = outcome;
  a.endsAt = null;
  a.completedLots.unshift({
    playerId: player.id,
    playerName: player.name,
    sport: player.sport,
    soldToTeamName: outcome === 'SOLD' ? a.highestBidderTeamName : null,
    soldPrice: outcome === 'SOLD' ? a.currentBid : 0,
    outcome,
    completedAt: new Date().toISOString(),
  });
  if (a.completedLots.length > 30) a.completedLots = a.completedLots.slice(0, 30);

  broadcast({ type: 'player:updated', payload: player });
  broadcast({ type: 'auction:updated', payload: a });
  scheduleSave();
}

// Server countdown check for live auction lot
setInterval(() => {
  if (store.auction.status === 'LIVE' && store.auction.endsAt && Date.now() >= store.auction.endsAt) {
    finalizeCurrentLot();
  }
}, 500);

// Owner/Developer places a real-time bid
app.post('/api/auction/bid', requireRole('owner', 'developer'), (req: AuthRequest, res) => {
  const user = req.authUser!;
  const a = store.auction;
  if (a.status !== 'LIVE' || !a.currentPlayerId) {
    res.status(400).json({ error: 'The auction lot is not currently accepting bids.' });
    return;
  }
  const team =
    user.role === 'developer' && typeof req.body?.teamId === 'string'
      ? store.teams.find((t) => t.id === req.body.teamId)
      : store.teams.find((t) => t.id === user.teamId);

  if (!team) {
    res.status(400).json({ error: 'No team linked to your account. Register as a team owner first.' });
    return;
  }

  const bidAmount = Number(req.body?.amount);
  const minimumRequired = a.highestBidderTeamId ? a.currentBid + a.minIncrement : a.currentBid;
  if (!Number.isFinite(bidAmount) || bidAmount < minimumRequired) {
    res.status(400).json({
      error: `Minimum valid bid is ₹${(minimumRequired / 10000000).toFixed(2)} Cr.`,
    });
    return;
  }
  if (team.purseRemaining < bidAmount) {
    res.status(400).json({
      error: `Insufficient wallet purse. Remaining: ₹${(team.purseRemaining / 10000000).toFixed(2)} Cr.`,
    });
    return;
  }
  if (a.highestBidderTeamId === team.id) {
    res.status(400).json({ error: 'Your team already holds the highest bid.' });
    return;
  }

  const player = store.players.find((p) => p.id === a.currentPlayerId);
  if (!player) {
    res.status(404).json({ error: 'Current player lot not found.' });
    return;
  }

  a.currentBid = bidAmount;
  a.highestBidderTeamId = team.id;
  a.highestBidderTeamName = team.name;
  a.highestBidderUserId = user.id;

  // Anti-snipe: extend clock to at least 12s remaining on late bids
  if (a.endsAt && a.endsAt - Date.now() < 12000) {
    a.endsAt = Date.now() + 12000;
  }

  const bid = {
    id: `bid-${crypto.randomUUID().slice(0, 8)}`,
    playerId: player.id,
    playerName: player.name,
    teamId: team.id,
    teamName: team.name,
    ownerName: user.name,
    amount: bidAmount,
    timestamp: new Date().toISOString(),
  };
  a.recentBids.unshift(bid);
  if (a.recentBids.length > 50) a.recentBids = a.recentBids.slice(0, 50);

  a.lastHammerMessage = `${team.name} bid ₹${(bidAmount / 10000000).toFixed(2)} Cr for ${player.name}.`;
  broadcast({ type: 'auction:updated', payload: a });
  scheduleSave();
  res.json({ auction: a, bid });
});

// Developer auction controls
app.post('/api/auction/control', requireRole('developer'), (req: AuthRequest, res) => {
  const { action, playerId, lotDurationSec } = req.body || {};
  const a = store.auction;

  if (action === 'start') {
    const targetPlayer =
      (typeof playerId === 'string' && store.players.find((p) => p.id === playerId)) ||
      store.players.find((p) => p.id === a.currentPlayerId) ||
      store.players.find((p) => p.status === 'Available' || p.status === 'In Auction');
    if (!targetPlayer) {
      res.status(400).json({ error: 'No available player to put on the auction block.' });
      return;
    }
    const duration = clampNumber(lotDurationSec, 15, 120, a.lotDurationSec || 30);
    // Return previous active player if different
    if (a.currentPlayerId && a.currentPlayerId !== targetPlayer.id) {
      const prev = store.players.find((p) => p.id === a.currentPlayerId);
      if (prev && prev.status === 'In Auction') {
        prev.status = 'Available';
        broadcast({ type: 'player:updated', payload: prev });
      }
    }
    targetPlayer.status = 'In Auction';
    a.status = 'LIVE';
    a.currentPlayerId = targetPlayer.id;
    a.currentBid = targetPlayer.basePrice;
    a.minIncrement = targetPlayer.basePrice >= 15000000 ? 2500000 : 1000000;
    a.highestBidderTeamId = null;
    a.highestBidderTeamName = null;
    a.highestBidderUserId = null;
    a.lotDurationSec = duration;
    a.endsAt = Date.now() + duration * 1000;
    a.roundNumber += 1;
    a.lastHammerMessage = `LIVE NOW: ${targetPlayer.name} (${targetPlayer.id}) starting at ₹${(targetPlayer.basePrice / 10000000).toFixed(2)} Cr.`;

    pushNotification('auction', 'Auction Lot Live', a.lastHammerMessage, targetPlayer.sport);
    broadcast({ type: 'player:updated', payload: targetPlayer });
    broadcast({ type: 'auction:updated', payload: a });
    scheduleSave();
    res.json({ auction: a });
    return;
  }

  if (action === 'pause') {
    if (a.status === 'LIVE') {
      a.status = 'PAUSED';
      a.endsAt = null;
      a.lastHammerMessage = 'Auction paused by the Auctioneer.';
      broadcast({ type: 'auction:updated', payload: a });
      scheduleSave();
    }
    res.json({ auction: a });
    return;
  }

  if (action === 'resume') {
    if (a.status === 'PAUSED' && a.currentPlayerId) {
      a.status = 'LIVE';
      a.endsAt = Date.now() + (a.lotDurationSec || 30) * 1000;
      a.lastHammerMessage = 'Auction resumed — clock reset!';
      broadcast({ type: 'auction:updated', payload: a });
      scheduleSave();
    }
    res.json({ auction: a });
    return;
  }

  if (action === 'hammer') {
    if (a.status === 'LIVE' || a.status === 'PAUSED') {
      finalizeCurrentLot();
    }
    res.json({ auction: a });
    return;
  }

  if (action === 'next') {
    const nextPlayer = store.players.find(
      (p) => p.status === 'Available' && p.id !== a.currentPlayerId
    );
    if (!nextPlayer) {
      res.status(400).json({ error: 'No more available players in the auction pool.' });
      return;
    }
    nextPlayer.status = 'In Auction';
    a.status = 'LIVE';
    a.currentPlayerId = nextPlayer.id;
    a.currentBid = nextPlayer.basePrice;
    a.minIncrement = nextPlayer.basePrice >= 15000000 ? 2500000 : 1000000;
    a.highestBidderTeamId = null;
    a.highestBidderTeamName = null;
    a.highestBidderUserId = null;
    a.endsAt = Date.now() + (a.lotDurationSec || 30) * 1000;
    a.roundNumber += 1;
    a.lastHammerMessage = `Next Lot: ${nextPlayer.name} (${nextPlayer.id}) at ₹${(nextPlayer.basePrice / 10000000).toFixed(2)} Cr.`;
    pushNotification('auction', 'Next Lot Open', a.lastHammerMessage, nextPlayer.sport);
    broadcast({ type: 'player:updated', payload: nextPlayer });
    broadcast({ type: 'auction:updated', payload: a });
    scheduleSave();
    res.json({ auction: a });
    return;
  }

  res.status(400).json({ error: 'Unknown auction control action.' });
});

// Player Registration (assigns unique platform Player ID AML-SPORT-XXXX)
app.post('/api/players/register', (req: AuthRequest, res) => {
  const user = getUserFromRequest(req);
  const body = req.body || {};
  const name = clampString(body.name, 70);
  const sport: Sport = SPORTS.includes(body.sport) ? body.sport : 'Cricket';
  const role = clampString(body.role, 40) || 'All-Rounder';
  const nationality = clampString(body.nationality, 40) || 'India';
  const age = clampNumber(body.age, 14, 55, 22);
  const basePriceCr = clampNumber(body.basePriceCr, 0.1, 30, 0.5);
  const basePrice = Math.round(basePriceCr * 10000000);
  const photoUrl = clampString(body.photoUrl, 300);
  const injuryStatusAllowed: InjuryStatus[] = ['Fit', 'Minor Niggle', 'Recovering', 'Doubtful'];
  const injuryStatus: InjuryStatus = injuryStatusAllowed.includes(body.injuryStatus)
    ? body.injuryStatus
    : 'Fit';
  const injuryReport =
    clampString(body.injuryReport, 220) || 'Medical check self-declared at registration.';
  const bio = clampString(body.bio, 300) || `Registered ${sport} athlete in the Al Malik Auction League.`;

  if (!name) {
    res.status(400).json({ error: 'Player full name is required.' });
    return;
  }
  if (!isValidSafeUrl(photoUrl)) {
    res.status(400).json({ error: 'Invalid player photo URL.' });
    return;
  }

  const matches = clampNumber(body.matches, 0, 1500, 24);
  const rating = clampNumber(body.rating, 40, 99, 76);
  const primaryValue = clampNumber(body.primaryStatValue, 0, 50000, 420);
  const secondaryValue = clampNumber(body.secondaryStatValue, 0, 5000, 32);
  const tertiaryValue = clampNumber(body.tertiaryStatValue, 0, 1000, 12);

  const sportLabels: Record<Sport, [string, string, string]> = {
    Cricket: ['Runs', 'Average', 'Wickets'],
    'Tennis Cricket': ['Runs', 'Sixes', 'Strike Rate'],
    Football: ['Goals', 'Assists', 'Key Passes'],
    Handball: ['Goals', 'Assists', 'Shot %'],
    'Kho Kho': ['Attack Pts', 'Sky Dives', 'Avg Def (s)'],
    Kabaddi: ['Raid Pts', 'Tackle Pts', 'Super 10s'],
  };
  const [pLabel, sLabel, tLabel] = sportLabels[sport];

  const uniqueId = generateUniquePlayerId(sport);
  const projectionScore = Math.min(99, Math.round(rating * 0.92 + (injuryStatus === 'Fit' ? 6 : -3)));
  const newPlayer: Player = {
    id: uniqueId,
    name,
    sport,
    role,
    nationality,
    age,
    photoUrl: photoUrl || '/src/assets/images/player_cricket_action_1798464113215.jpg',
    basePrice,
    status: 'Available',
    injuryStatus,
    injuryReport,
    projectionScore,
    projectedValue: Math.round(basePrice * (1.2 + rating / 100)),
    bio,
    stats: {
      matches,
      rating,
      primaryStatLabel: pLabel,
      primaryStatValue: primaryValue,
      secondaryStatLabel: sLabel,
      secondaryStatValue: secondaryValue,
      tertiaryStatLabel: tLabel,
      tertiaryStatValue: tertiaryValue,
      efficiencyIndex: Math.min(98, Math.round(rating * 0.96)),
      historicalSeasons: [
        { season: '2023', value: Math.round(primaryValue * 0.2), rating: Math.max(50, rating - 5) },
        { season: '2024', value: Math.round(primaryValue * 0.35), rating: Math.max(52, rating - 2) },
        { season: '2025', value: Math.round(primaryValue * 0.45), rating },
      ],
    },
    registeredByUserId: user?.id,
    createdAt: new Date().toISOString(),
  };

  store.players.unshift(newPlayer);
  if (user && user.role === 'player' && !user.playerId) {
    user.playerId = uniqueId;
  }

  broadcast({ type: 'player:added', payload: newPlayer });
  pushNotification('system', 'New Player Registered', `${name} assigned ID ${uniqueId} (${sport}).`, sport);
  scheduleSave();
  res.status(201).json({ player: newPlayer });
});

// Developer updates player injury report / projection
app.put('/api/players/:id/injury', requireRole('developer'), (req: AuthRequest, res) => {
  const player = store.players.find((p) => p.id === req.params.id);
  if (!player) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }
  const allowed: InjuryStatus[] = ['Fit', 'Minor Niggle', 'Recovering', 'Doubtful'];
  if (allowed.includes(req.body?.injuryStatus)) {
    player.injuryStatus = req.body.injuryStatus;
  }
  if (typeof req.body?.injuryReport === 'string') {
    player.injuryReport = clampString(req.body.injuryReport, 240);
  }
  if (req.body?.projectionScore !== undefined) {
    player.projectionScore = clampNumber(req.body.projectionScore, 30, 99, player.projectionScore);
  }
  broadcast({ type: 'player:updated', payload: player });
  pushNotification('injury', `Injury Report: ${player.name}`, `${player.injuryStatus} — ${player.injuryReport}`, player.sport);
  scheduleSave();
  res.json({ player });
});

// Virtual Wallet & Team Management
app.get('/api/wallet/transactions', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const items =
    user.role === 'developer'
      ? store.transactions.slice(0, 50)
      : store.transactions.filter((t) => t.userId === user.id || (user.teamId && t.teamId === user.teamId));
  res.json({ transactions: items });
});

app.post('/api/wallet/topup', requireRole('owner', 'developer'), (req: AuthRequest, res) => {
  const user = req.authUser!;
  const amountCr = clampNumber(req.body?.amountCr, 1, 50, 10);
  const amount = Math.round(amountCr * 10000000);
  const targetTeamId = user.role === 'developer' && req.body?.teamId ? req.body.teamId : user.teamId;
  const team = store.teams.find((t) => t.id === targetTeamId);
  if (!team) {
    res.status(404).json({ error: 'Team not found.' });
    return;
  }
  team.purseTotal += amount;
  team.purseRemaining += amount;
  if (user.teamId === team.id) {
    user.walletBalance = team.purseRemaining;
  }
  const txn: WalletTransaction = {
    id: `txn-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    teamId: team.id,
    type: 'credit',
    amount,
    description: `Virtual purse top-up (+₹${amountCr.toFixed(2)} Cr)`,
    timestamp: new Date().toISOString(),
  };
  store.transactions.unshift(txn);
  broadcast({ type: 'team:updated', payload: store.teams });
  scheduleSave();
  res.json({ team, transaction: txn });
});

app.put('/api/team/me', requireRole('owner'), (req: AuthRequest, res) => {
  const team = store.teams.find((t) => t.id === req.authUser!.teamId);
  if (!team) {
    res.status(404).json({ error: 'No team found for this owner.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    team.name = clampString(req.body.name, 50);
    team.shortName =
      team.name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 3) || team.shortName;
  }
  if (typeof req.body?.city === 'string' && req.body.city.trim()) {
    team.city = clampString(req.body.city, 40);
  }
  if (typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color)) {
    team.color = req.body.color;
  }
  broadcast({ type: 'team:updated', payload: store.teams });
  scheduleSave();
  res.json({ team });
});

// Fantasy League Squad Save
app.post('/api/fantasy/squad', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const teamName = clampString(req.body?.teamName, 50) || `${user.name}'s Fantasy XI`;
  const leagueName = clampString(req.body?.leagueName, 60) || 'Al Malik Global Fantasy';
  const rawIds: unknown[] = Array.isArray(req.body?.playerIds) ? req.body.playerIds : [];
  const validIds: string[] = Array.from(
    new Set(rawIds.filter((id): id is string => typeof id === 'string'))
  )
    .filter((id) => store.players.some((p) => p.id === id))
    .slice(0, 11);

  if (validIds.length < 3) {
    res.status(400).json({ error: 'Select at least 3 players for your fantasy squad.' });
    return;
  }
  const captainId = validIds.includes(req.body?.captainId) ? req.body.captainId : validIds[0];
  const viceCaptainId =
    validIds.includes(req.body?.viceCaptainId) && req.body.viceCaptainId !== captainId
      ? req.body.viceCaptainId
      : validIds[1] || null;

  // Deterministic fantasy points calculation from live player stats & projections
  let points = 0;
  for (const id of validIds) {
    const p = store.players.find((pl) => pl.id === id);
    if (!p) continue;
    const basePts = p.stats.rating * 1.4 + p.projectionScore * 0.6 + (p.injuryStatus === 'Fit' ? 12 : -8);
    const mult = id === captainId ? 2 : id === viceCaptainId ? 1.5 : 1;
    points += basePts * mult;
  }
  const totalPoints = Math.round(points);

  const existing = store.fantasySquads.find((s) => s.userId === user.id);
  if (existing) {
    existing.teamName = teamName;
    existing.leagueName = leagueName;
    existing.playerIds = validIds;
    existing.captainId = captainId;
    existing.viceCaptainId = viceCaptainId;
    existing.totalPoints = totalPoints;
    existing.updatedAt = new Date().toISOString();
  } else {
    store.fantasySquads.unshift({
      id: `fsq-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      ownerName: user.name,
      leagueName,
      teamName,
      playerIds: validIds,
      captainId,
      viceCaptainId,
      totalPoints,
      updatedAt: new Date().toISOString(),
    });
  }

  broadcast({ type: 'fantasy:updated', payload: store.fantasySquads });
  scheduleSave();
  res.json({ fantasySquads: store.fantasySquads });
});

// Upcoming Events RSVP toggle
app.post('/api/events/:id/rsvp', requireAuth, (req: AuthRequest, res) => {
  const evt = store.events.find((e) => e.id === req.params.id);
  if (!evt) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  const uid = req.authUser!.id;
  if (evt.rsvpUserIds.includes(uid)) {
    evt.rsvpUserIds = evt.rsvpUserIds.filter((id) => id !== uid);
  } else {
    evt.rsvpUserIds.push(uid);
  }
  broadcast({ type: 'event:updated', payload: store.events });
  scheduleSave();
  res.json({ event: evt });
});

// Match Simulator based on actual player/team stats
app.post('/api/matches/simulate', (req, res) => {
  const { homeTeamId, awayTeamId, sport } = req.body || {};
  const home = store.teams.find((t) => t.id === homeTeamId) || store.teams[0];
  const away = store.teams.find((t) => t.id === awayTeamId) || store.teams[1];
  if (!home || !away || home.id === away.id) {
    res.status(400).json({ error: 'Pick two distinct teams to simulate.' });
    return;
  }
  const simSport: Sport = SPORTS.includes(sport) ? sport : 'Cricket';
  const getTeamPower = (teamId: string) => {
    const roster = store.players.filter((p) => p.teamId === teamId);
    const sportMatched = roster.filter((p) => p.sport === simSport);
    const pool = sportMatched.length ? sportMatched : roster;
    if (!pool.length) return 78;
    const avg =
      pool.reduce(
        (acc, p) =>
          acc + p.stats.rating * 0.55 + p.projectionScore * 0.45 + (p.injuryStatus === 'Fit' ? 4 : -6),
        0
      ) / pool.length;
    return Math.round(avg);
  };

  const homePower = getTeamPower(home.id);
  const awayPower = getTeamPower(away.id);
  const homeWinPct = Math.round(
    Math.max(15, Math.min(85, 50 + (homePower - awayPower) * 2.2))
  );

  // Run 100 statistical iterations
  let homeWins = 0;
  let totalHomeScore = 0;
  let totalAwayScore = 0;
  const baseScale =
    simSport === 'Cricket'
      ? 172
      : simSport === 'Tennis Cricket'
      ? 112
      : simSport === 'Football'
      ? 2.2
      : simSport === 'Kabaddi'
      ? 35
      : simSport === 'Kho Kho'
      ? 40
      : 27;

  const spread =
    simSport === 'Football' ? 1.4 : simSport === 'Cricket' || simSport === 'Tennis Cricket' ? 28 : 8;

  for (let i = 0; i < 100; i++) {
    const hNoise = (Math.random() - 0.5) * 2 * spread;
    const aNoise = (Math.random() - 0.5) * 2 * spread;
    const hVal = Math.max(0, baseScale + (homePower - 82) * (baseScale * 0.015) + hNoise);
    const aVal = Math.max(0, baseScale + (awayPower - 82) * (baseScale * 0.015) + aNoise);
    totalHomeScore += hVal;
    totalAwayScore += aVal;
    if (hVal >= aVal) homeWins += 1;
  }

  const avgH =
    simSport === 'Football'
      ? (totalHomeScore / 100).toFixed(1)
      : Math.round(totalHomeScore / 100).toString();
  const avgA =
    simSport === 'Football'
      ? (totalAwayScore / 100).toFixed(1)
      : Math.round(totalAwayScore / 100).toString();

  res.json({
    sport: simSport,
    homeTeam: { id: home.id, name: home.name, powerRating: homePower, projectedScore: avgH },
    awayTeam: { id: away.id, name: away.name, powerRating: awayPower, projectedScore: avgA },
    homeWinProbability: homeWins,
    awayWinProbability: 100 - homeWins,
    baseWinProbability: homeWinPct,
    projectedWinner: homeWins >= 50 ? home.name : away.name,
    insight: `${homeWins >= 50 ? home.name : away.name} holds a ${Math.abs(homePower - awayPower)} rating edge factoring player fitness and historical efficiency.`,
  });
});

// HTTP + WebSocket Server setup on port 3000
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

function broadcast(msg: WsMessage) {
  const payload = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'state:sync', payload: buildBootstrapState() }));
  broadcast({ type: 'presence:update', payload: wss.clients.size });

  ws.on('message', (raw) => {
    try {
      const parsed = JSON.parse(raw.toString()) as { type?: string };
      if (parsed.type === 'ping') {
        ws.send(JSON.stringify({ type: 'presence:update', payload: wss.clients.size }));
      }
    } catch {
      // Ignore malformed packets
    }
  });

  ws.on('close', () => {
    broadcast({ type: 'presence:update', payload: wss.clients.size });
  });
});

// Vite dev middleware or production static serving
const isProd = process.env.NODE_ENV === 'production';

async function start() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Al Malik Auction League server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
