import type { ScoreboardTheme, Sport } from '../types';

export const SPORTS_LIST: Sport[] = [
  'Cricket',
  'Tennis Cricket',
  'Football',
  'Handball',
  'Kho Kho',
  'Kabaddi',
];

export const GENERATED_MEDIA = {
  stadium: '/src/assets/images/hero_stadium_broadcast_1798464112239.jpg',
  auctionHall: '/src/assets/images/auction_podium_hall_1798464112261.jpg',
  cricket: '/src/assets/images/player_cricket_action_1798464113215.jpg',
  football: '/src/assets/images/player_football_action_1798464112941.jpg',
  kabaddi: '/src/assets/images/player_kabaddi_action_1798464112873.jpg',
  logo: '/src/assets/images/league_emblem_crest_1798464113251.jpg',
};

export function formatCr(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0.00 Cr';
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)} L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function getEmbedStreamUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return null;
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}?rel=0&modestbranding=1`;
    }
    if (u.hostname === 'youtu.be' && u.pathname.length > 1) {
      return `https://www.youtube.com/embed${u.pathname}?rel=0&modestbranding=1`;
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
    if (u.pathname.endsWith('.mp4') || u.pathname.endsWith('.webm')) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface ScoreboardThemeConfig {
  id: ScoreboardTheme;
  label: string;
  container: string;
  headerBg: string;
  scoreText: string;
  mutedText: string;
  divider: string;
  accentBar: string;
  statBox: string;
}

export const SCOREBOARD_THEMES: Record<ScoreboardTheme, ScoreboardThemeConfig> = {
  'broadcast-dark': {
    id: 'broadcast-dark',
    label: 'Broadcast Dark',
    container: 'bg-[#0c121e] text-slate-50 border-slate-800',
    headerBg: 'bg-slate-900/90 border-slate-800',
    scoreText: 'text-white',
    mutedText: 'text-slate-400',
    divider: 'border-slate-800',
    accentBar: 'bg-emerald-500',
    statBox: 'bg-slate-900/70 border-slate-800',
  },
  'stadium-led': {
    id: 'stadium-led',
    label: 'Stadium LED',
    container: 'bg-[#0a0a0a] text-amber-50 border-amber-500/30',
    headerBg: 'bg-zinc-950 border-amber-500/20',
    scoreText: 'text-amber-300',
    mutedText: 'text-zinc-400',
    divider: 'border-zinc-800',
    accentBar: 'bg-amber-400',
    statBox: 'bg-zinc-900/90 border-amber-500/20',
  },
  'heritage-pavilion': {
    id: 'heritage-pavilion',
    label: 'Heritage Pavilion',
    container: 'bg-[#f4f1ea] text-[#17281f] border-[#d2cbbd]',
    headerBg: 'bg-[#173326] text-[#f5f0e6] border-[#173326]',
    scoreText: 'text-[#12261c]',
    mutedText: 'text-[#5b6359]',
    divider: 'border-[#d6cfc0]',
    accentBar: 'bg-[#1f5c3f]',
    statBox: 'bg-[#ebe6da] border-[#d6cfc0]',
  },
  'floodlight-midnight': {
    id: 'floodlight-midnight',
    label: 'Floodlight Midnight',
    container: 'bg-[#081326] text-sky-50 border-sky-900',
    headerBg: 'bg-[#0d1e3b] border-sky-900',
    scoreText: 'text-sky-100',
    mutedText: 'text-sky-300/70',
    divider: 'border-sky-900/80',
    accentBar: 'bg-sky-400',
    statBox: 'bg-[#0d1d38] border-sky-900/80',
  },
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}
