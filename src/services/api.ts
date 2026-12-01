import type { UserPublic, UserRole } from '../shared/types';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(res.status, data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ user: UserPublic }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: UserPublic }>('/api/auth/me'),
  listUsers: () =>
    request<{ users: Array<UserPublic & { createdAt: string }> }>('/api/admin/users'),
  createUser: (payload: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
  }) =>
    request<{ user: UserPublic }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetPassword: (id: number, password: string) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}/reset-password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    }),
  setUserStatus: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  getStatsSummary: () =>
    request<{
      pvpLeaderboard: Array<{
        userId: number;
        username: string;
        displayName: string;
        matches: number;
        wins: number;
        draws: number;
        losses: number;
        goalsFor: number;
        goalsAgainst: number;
      }>;
      soloLeaderboard: Array<{
        userId: number;
        username: string;
        displayName: string;
        matches: number;
        wins: number;
        draws: number;
        losses: number;
        goalsFor: number;
        goalsAgainst: number;
      }>;
      goalRecords: Array<{ displayName: string; maxGoalsInMatch: number; mode: 'pvp' | 'solo' }>;
      historicMatches: Array<{
        id: number;
        mode: string;
        blueDisplayName: string;
        whiteDisplayName: string;
        blueScore: number;
        whiteScore: number;
        historicTags: string[];
        playedAt: string;
      }>;
    }>('/api/stats/summary'),
};
