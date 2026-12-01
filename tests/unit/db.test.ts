import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/server/auth.js';
import {
  createUserRecord,
  getStatsSummary,
  initDb,
  recordMatchResult,
} from '../../src/server/db.js';

describe('SQLite (node:sqlite) e Segurança de Autenticação', () => {
  it('hashea e verifica senhas com scryptSync', () => {
    const hash = hashPassword('secreta123');
    expect(verifyPassword('secreta123', hash)).toBe(true);
    expect(verifyPassword('errada', hash)).toBe(false);
  });

  it('permite partidas Solo com usuário no time Branco (blue_user_id NULL) e separa rankings PvP vs Solo', () => {
    process.env.INITIAL_ADMIN_USER = 'admin';
    process.env.INITIAL_ADMIN_PASS = 'Conta.admin@22';
    initDb(':memory:');

    const player = createUserRecord('renato', 'Renato', 'pass1234', 'player');

    // Solo jogando de Branco (blue_user_id = null)
    recordMatchResult({
      mode: 'solo',
      blueUserId: null,
      whiteUserId: player.id,
      blueScore: 1,
      whiteScore: 4,
      winnerSide: 'white',
      maxDeficitOvercome: 0,
      durationMinutes: 5,
      isForfeit: false,
      historicTags: [],
    });

    const summary = getStatsSummary();
    expect(summary.soloLeaderboard).toHaveLength(1);
    expect(summary.soloLeaderboard[0].wins).toBe(1);
    expect(summary.pvpLeaderboard).toHaveLength(0);
  });
});
