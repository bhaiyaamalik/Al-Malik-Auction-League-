export type Sport =
  | 'Cricket'
  | 'Tennis Cricket'
  | 'Football'
  | 'Handball'
  | 'Kho Kho'
  | 'Kabaddi';

export type UserRole = 'developer' | 'owner' | 'player';

export type ScoreboardTheme =
  | 'broadcast-dark'
  | 'stadium-led'
  | 'heritage-pavilion'
  | 'floodlight-midnight';

export type InjuryStatus = 'Fit' | 'Minor Niggle' | 'Recovering' | 'Doubtful';

export interface PlatformBranding {
  platformName: string;
  tagline: string;
  logoUrl: string;
  accentColor: string;
  liveStreamUrl: string;
  streamTitle: string;
  defaultScoreboardTheme: ScoreboardTheme;
  announcement: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  teamId?: string;
  playerId?: string;
  walletBalance: number;
  createdAt: string;
}

export interface PlayerStats {
  matches: number;
  rating: number;
  primaryStatLabel: string;
  primaryStatValue: number;
  secondaryStatLabel: string;
  secondaryStatValue: number;
  tertiaryStatLabel: string;
  tertiaryStatValue: number;
  efficiencyIndex: number;
  historicalSeasons: { season: string; value: number; rating: number }[];
}

export interface Player {
  id: string; // Unique platform Player ID e.g. AML-CRK-1001
  name: string;
  sport: Sport;
  role: string;
  nationality: string;
  age: number;
  photoUrl: string;
  basePrice: number; // Virtual currency (₹ units)
  soldPrice?: number;
  teamId?: string;
  status: 'Available' | 'In Auction' | 'Sold' | 'Unsold';
  injuryStatus: InjuryStatus;
  injuryReport: string;
  projectionScore: number; // Projected season index 0-100
  projectedValue: number;
  bio: string;
  stats: PlayerStats;
  registeredByUserId?: string;
  createdAt: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  ownerUserId?: string;
  ownerName: string;
  color: string;
  purseTotal: number;
  purseRemaining: number;
  totalSpent: number;
  wins: number;
  losses: number;
  fantasyPoints: number;
  city: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  teamId?: string;
  type: 'credit' | 'debit' | 'refund';
  amount: number;
  description: string;
  timestamp: string;
}

export interface MatchEvent {
  id: string;
  minuteOrOver: string;
  teamSide: 'home' | 'away' | 'neutral';
  type: 'goal' | 'wicket' | 'boundary' | 'raid' | 'all-out' | 'card' | 'info';
  title: string;
  detail: string;
  timestamp: string;
}

export interface LiveMatch {
  id: string;
  sport: Sport;
  tournament: string;
  venue: string;
  status: 'LIVE' | 'UPCOMING' | 'FINAL';
  homeTeam: {
    name: string;
    shortName: string;
    score: string;
    subScore: string;
    color: string;
    stats: { label: string; value: string }[];
  };
  awayTeam: {
    name: string;
    shortName: string;
    score: string;
    subScore: string;
    color: string;
    stats: { label: string; value: string }[];
  };
  clockLabel: string;
  periodLabel: string;
  streamUrl?: string;
  winProbabilityHome: number;
  events: MatchEvent[];
  startsAt: string;
}

export interface AuctionBid {
  id: string;
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  ownerName: string;
  amount: number;
  timestamp: string;
}

export interface AuctionLot {
  status: 'IDLE' | 'LIVE' | 'PAUSED' | 'SOLD' | 'UNSOLD';
  currentPlayerId: string | null;
  currentBid: number;
  minIncrement: number;
  highestBidderTeamId: string | null;
  highestBidderTeamName: string | null;
  highestBidderUserId: string | null;
  endsAt: number | null; // epoch ms from server clock
  roundNumber: number;
  lotDurationSec: number;
  recentBids: AuctionBid[];
  completedLots: {
    playerId: string;
    playerName: string;
    sport: Sport;
    soldToTeamName: string | null;
    soldPrice: number;
    outcome: 'SOLD' | 'UNSOLD';
    completedAt: string;
  }[];
  lastHammerMessage: string | null;
}

export interface FantasySquad {
  id: string;
  userId: string;
  ownerName: string;
  leagueName: string;
  teamName: string;
  playerIds: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  totalPoints: number;
  updatedAt: string;
}

export interface UpcomingEvent {
  id: string;
  title: string;
  sport: Sport;
  venue: string;
  date: string;
  time: string;
  prizePool: string;
  format: string;
  rsvpUserIds: string[];
}

export interface LeagueNotification {
  id: string;
  type: 'goal' | 'wicket' | 'auction' | 'system' | 'injury';
  title: string;
  message: string;
  sport?: Sport;
  timestamp: string;
}

export interface BootstrapState {
  branding: PlatformBranding;
  developerClaimed: boolean;
  developerEnvConfigured: boolean;
  matches: LiveMatch[];
  players: Player[];
  teams: Team[];
  auction: AuctionLot;
  fantasySquads: FantasySquad[];
  events: UpcomingEvent[];
  notifications: LeagueNotification[];
  connectedUsersCount: number;
}

export interface WsMessage {
  type:
    | 'state:sync'
    | 'branding:updated'
    | 'match:updated'
    | 'auction:updated'
    | 'player:added'
    | 'player:updated'
    | 'team:updated'
    | 'fantasy:updated'
    | 'event:updated'
    | 'notification:new'
    | 'presence:update';
  payload: unknown;
}
