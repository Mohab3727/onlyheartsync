export type Plan = {
  id: string; name: string; priceCents: number; cadence: string; blurb: string;
  features: string[]; recommended?: boolean;
};

export type User = {
  id: string; email: string; displayName: string; createdAt: string; plan: string;
  ageVerified: boolean;
  ageAssurance: null | {
    verified: boolean; level: string; method: string; verifiedAt: string; birthYear: number;
    documentType: string; expiresAt?: string;
  };
  emailNotifications?: boolean;
};

export type Persona = {
  id: string; slug: string; name: string; age: number; city: string; country: string;
  region: 'us' | 'eu'; regionLabel: string; archetype: string; tagline: string; bio: string;
  personality: string; interests: string[]; commStyle: { pace: string; tone: string; style: string };
  work: string; avatarUrl: string; gallery: string[]; isAI: boolean; disclosure: string;
  loves?: string[]; dislikes?: string[]; quirks?: string[]; dream?: string; starters?: string[]; vibe?: string;
};

export type Region = { key: 'us' | 'eu'; label: string; subtitle: string; flag: string };

export type CursorMeta = {
  mode: 'cloud' | 'local'; provider: string; model: string; disclosure: string;
};

export type BillingStatus = {
  configured: boolean; provider: string; mode: string; webhookConfigured: boolean; missing: string[];
};

export type ConversationSummary = {
  id: string; persona: Persona | null; createdAt: string; updatedAt: string;
  messageCount: number; unread: number; blocked?: boolean;
  lastMessage: null | { role: 'user' | 'assistant'; content: string; createdAt: string };
};

export type Message = {
  id: string; role: 'user' | 'assistant'; content: string; createdAt: string; engine?: string | null;
};

export class ApiError extends Error {
  status: number; code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message); this.name = 'ApiError'; this.status = status; this.code = code;
  }
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Accept: 'application/json',
      ...(init.headers || {})
    }
  });
  let data: any = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const message = data?.error || (res.status === 401 ? 'Please sign in to continue.' : 'Something went wrong. Please try again.');
    throw new ApiError(message, res.status, data?.code);
  }
  return data as T;
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

export function priceLabel(cents: number): string {
  return cents === 0 ? 'Free' : `$${(cents / 100).toFixed(2)}`;
}
