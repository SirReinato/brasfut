import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AllowedDuration, HistoricTag, MatchMode, TeamSide, UserPublic, UserRole } from '../shared/types.js';
import { hashPassword } from './auth.js';

let dbInstance: DatabaseSync | null = null;

export interface DbUserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

export interface LeaderboardEntry {
  userId: number;
  username: string;
  displayName: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface HistoricMatchEntry {
  id: number;
  mode: MatchMode;
  blueDisplayName: string;
  whiteDisplayName: string;
  blueScore: number;
  whiteScore: number;
  historicTags: HistoricTag[];
  playedAt: string;
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return dbInstance;
}

export function initDb(customPath?: string): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = customPath ?? process.env.SQLITE_DB_PATH ?? './data/brasfut.db';
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'player')) DEFAULT 'player',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL CHECK (mode IN ('solo', 'pvp_1v1', 'tournament', 'tournament_final')),
      round_number INTEGER,
      blue_user_id INTEGER REFERENCES users(id),
      white_user_id INTEGER REFERENCES users(id),
      blue_score INTEGER NOT NULL,
      white_score INTEGER NOT NULL,
      winner_side TEXT NOT NULL CHECK (winner_side IN ('blue', 'white', 'draw')),
      max_deficit_overcome INTEGER NOT NULL DEFAULT 0,
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes IN (5, 7, 10)),
      is_forfeit INTEGER NOT NULL DEFAULT 0,
      historic_tags TEXT NOT NULL DEFAULT '[]',
      played_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (
        (mode = 'solo' AND ((blue_user_id IS NULL AND white_user_id IS NOT NULL) OR (blue_user_id IS NOT NULL AND white_user_id IS NULL)))
        OR
        (mode != 'solo' AND blue_user_id IS NOT NULL AND white_user_id IS NOT NULL)
      )
    );
  `);

  dbInstance = db;
  seedInitialAdmin(db);
  return db;
}

function seedInitialAdmin(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };
  if (row.total > 0) return;

  const adminUser = process.env.INITIAL_ADMIN_USER?.trim();
  const adminPass = process.env.INITIAL_ADMIN_PASS?.trim();
  if (!adminUser || !adminPass) {
    console.error('[brasfut-db] Tabela users vazia e INITIAL_ADMIN_USER/INITIAL_ADMIN_PASS ausentes no .env.');
    process.exit(1);
  }

  db.prepare(
    'INSERT INTO users (username, display_name, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
  ).run(adminUser, 'Administrador', hashPassword(adminPass), 'admin');
}

export function findUserByUsername(username: string): DbUserRow | null {
  const row = getDb()
    .prepare('SELECT id, username, display_name, password_hash, role, is_active, created_at FROM users WHERE username = ?')
    .get(username) as DbUserRow | undefined;
  return row ?? null;
}

export function listAllUsers(): Array<UserPublic & { createdAt: string }> {
  const rows = getDb()
    .prepare('SELECT id, username, display_name, role, is_active, created_at FROM users ORDER BY id ASC')
    .all() as Array<{
      id: number;
      username: string;
      display_name: string;
      role: UserRole;
      is_active: number;
      created_at: string;
    }>;

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    role: r.role,
    isActive: r.is_active === 1,
    createdAt: r.created_at,
  }));
}

export function createUserRecord(
  username: string,
  displayName: string,
  password: string,
  role: UserRole,
): UserPublic {
  const info = getDb()
    .prepare('INSERT INTO users (username, display_name, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)')
    .run(username, displayName, hashPassword(password), role);
  return {
    id: Number(info.lastInsertRowid),
    username,
    displayName,
    role,
    isActive: true,
  };
}

export function updateUserPassword(userId: number, newPassword: string): boolean {
  const info = getDb()
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(hashPassword(newPassword), userId);
  return info.changes > 0;
}

export function updateUserStatus(userId: number, isActive: boolean): boolean {
  const db = getDb();
  const info = db
    .prepare('UPDATE users SET is_active = ? WHERE id = ?')
    .run(isActive ? 1 : 0, userId);
  if (!isActive) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
  return info.changes > 0;
}

export function createSessionRecord(sessionIdHash: string, userId: number, expiresAt: string): void {
  getDb()
    .prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .run(sessionIdHash, userId, expiresAt);
}

export function deleteSessionById(sessionIdHash: string): void {
  getDb().prepare('DELETE FROM sessions WHERE id = ?').run(sessionIdHash);
}

export function deleteExpiredSessions(): void {
  getDb().prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
}

export function findSessionUserById(sessionIdHash: string): UserPublic | null {
  const row = getDb()
    .prepare(`
      SELECT u.id, u.username, u.display_name, u.role, u.is_active
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > datetime('now') AND u.is_active = 1
    `)
    .get(sessionIdHash) as
    | { id: number; username: string; display_name: string; role: UserRole; is_active: number }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active === 1,
  };
}

export function recordMatchResult(params: {
  mode: MatchMode;
  roundNumber?: number | null;
  blueUserId: number | null;
  whiteUserId: number | null;
  blueScore: number;
  whiteScore: number;
  winnerSide: TeamSide | 'draw';
  maxDeficitOvercome: number;
  durationMinutes: AllowedDuration;
  isForfeit: boolean;
  historicTags: HistoricTag[];
}): number {
  const info = getDb()
    .prepare(`
      INSERT INTO matches (
        mode, round_number, blue_user_id, white_user_id,
        blue_score, white_score, winner_side, max_deficit_overcome,
        duration_minutes, is_forfeit, historic_tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      params.mode,
      params.roundNumber ?? null,
      params.blueUserId,
      params.whiteUserId,
      params.blueScore,
      params.whiteScore,
      params.winnerSide,
      params.maxDeficitOvercome,
      params.durationMinutes,
      params.isForfeit ? 1 : 0,
      JSON.stringify(params.historicTags),
    );
  return Number(info.lastInsertRowid);
}

export function getStatsSummary(): {
  pvpLeaderboard: LeaderboardEntry[];
  soloLeaderboard: LeaderboardEntry[];
  goalRecords: Array<{ displayName: string; maxGoalsInMatch: number; mode: 'pvp' | 'solo' }>;
  historicMatches: HistoricMatchEntry[];
} {
  const db = getDb();

  const users = db
    .prepare('SELECT id, username, display_name FROM users')
    .all() as Array<{ id: number; username: string; display_name: string }>;
  const userMap = new Map(users.map((u) => [u.id, u]));

  const matchRows = db
    .prepare('SELECT * FROM matches ORDER BY played_at DESC, id DESC')
    .all() as Array<{
      id: number;
      mode: MatchMode;
      blue_user_id: number | null;
      white_user_id: number | null;
      blue_score: number;
      white_score: number;
      winner_side: TeamSide | 'draw';
      is_forfeit: number;
      historic_tags: string;
      played_at: string;
    }>;

  const pvpMap = new Map<number, LeaderboardEntry>();
  const soloMap = new Map<number, LeaderboardEntry>();
  const maxGoalsPvp = new Map<number, number>();
  const maxGoalsSolo = new Map<number, number>();
  const historicMatches: HistoricMatchEntry[] = [];

  const ensureEntry = (map: Map<number, LeaderboardEntry>, userId: number): LeaderboardEntry | null => {
    const existing = map.get(userId);
    if (existing) return existing;
    const u = userMap.get(userId);
    if (!u) return null;
    const created: LeaderboardEntry = {
      userId,
      username: u.username,
      displayName: u.display_name,
      matches: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
    };
    map.set(userId, created);
    return created;
  };

  for (const m of matchRows) {
    const tags = JSON.parse(m.historic_tags) as HistoricTag[];
    if (tags.length > 0 && m.mode !== 'solo') {
      historicMatches.push({
        id: m.id,
        mode: m.mode,
        blueDisplayName: m.blue_user_id ? (userMap.get(m.blue_user_id)?.display_name ?? 'Jogador') : 'Bot',
        whiteDisplayName: m.white_user_id ? (userMap.get(m.white_user_id)?.display_name ?? 'Jogador') : 'Bot',
        blueScore: m.blue_score,
        whiteScore: m.white_score,
        historicTags: tags,
        playedAt: m.played_at,
      });
    }

    if (m.mode === 'solo') {
      const humanId = m.blue_user_id ?? m.white_user_id;
      if (!humanId) continue;
      const entry = ensureEntry(soloMap, humanId);
      if (!entry) continue;
      const humanIsBlue = m.blue_user_id !== null;
      const gf = humanIsBlue ? m.blue_score : m.white_score;
      const ga = humanIsBlue ? m.white_score : m.blue_score;
      entry.matches += 1;
      entry.goalsFor += gf;
      entry.goalsAgainst += ga;
      if (gf > ga) entry.wins += 1;
      else if (gf < ga) entry.losses += 1;
      else entry.draws += 1;
      maxGoalsSolo.set(humanId, Math.max(maxGoalsSolo.get(humanId) ?? 0, gf));
      continue;
    }

    // PvP: W.O. não entra em recordes individuais de gols, mas entra no histórico de vitórias/derrotas
    if (m.blue_user_id && m.white_user_id) {
      const blue = ensureEntry(pvpMap, m.blue_user_id);
      const white = ensureEntry(pvpMap, m.white_user_id);
      if (blue && white) {
        blue.matches += 1;
        white.matches += 1;
        if (m.is_forfeit === 0) {
          blue.goalsFor += m.blue_score;
          blue.goalsAgainst += m.white_score;
          white.goalsFor += m.white_score;
          white.goalsAgainst += m.blue_score;
          maxGoalsPvp.set(m.blue_user_id, Math.max(maxGoalsPvp.get(m.blue_user_id) ?? 0, m.blue_score));
          maxGoalsPvp.set(m.white_user_id, Math.max(maxGoalsPvp.get(m.white_user_id) ?? 0, m.white_score));
        }
        if (m.winner_side === 'blue') {
          blue.wins += 1;
          white.losses += 1;
        } else if (m.winner_side === 'white') {
          white.wins += 1;
          blue.losses += 1;
        } else {
          blue.draws += 1;
          white.draws += 1;
        }
      }
    }
  }

  const sortBoard = (arr: LeaderboardEntry[]) =>
    arr.sort((a, b) => b.wins - a.wins || (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst));

  const goalRecords: Array<{ displayName: string; maxGoalsInMatch: number; mode: 'pvp' | 'solo' }> = [];
  for (const [uid, maxG] of maxGoalsPvp.entries()) {
    const u = userMap.get(uid);
    if (u) goalRecords.push({ displayName: u.display_name, maxGoalsInMatch: maxG, mode: 'pvp' });
  }
  for (const [uid, maxG] of maxGoalsSolo.entries()) {
    const u = userMap.get(uid);
    if (u) goalRecords.push({ displayName: u.display_name, maxGoalsInMatch: maxG, mode: 'solo' });
  }
  goalRecords.sort((a, b) => b.maxGoalsInMatch - a.maxGoalsInMatch);

  return {
    pvpLeaderboard: sortBoard(Array.from(pvpMap.values())),
    soloLeaderboard: sortBoard(Array.from(soloMap.values())),
    goalRecords,
    historicMatches,
  };
}
