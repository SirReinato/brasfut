import { describe, expect, it } from 'vitest';
import {
  computeTournamentStandings,
  generateParallelTournamentRounds,
  resolveTournamentOutcome,
} from '../../src/shared/tournament.js';
import type { TournamentFixture } from '../../src/shared/types.js';

const PLAYERS_4 = [
  { userId: 1, displayName: 'Renato' },
  { userId: 2, displayName: 'Ana' },
  { userId: 3, displayName: 'Carlos' },
  { userId: 4, displayName: 'Lucas' },
];

const PLAYERS_5 = [...PLAYERS_4, { userId: 5, displayName: 'Marina' }];

describe('Campeonato com Rodadas Paralelas e Desempates', () => {
  it('gera 3 rodadas com 2 jogos simultâneos para 4 jogadores (6 jogos)', () => {
    const fixtures = generateParallelTournamentRounds([1, 2, 3, 4], 'ABCD');
    expect(fixtures).toHaveLength(6);

    const rounds = new Set(fixtures.map((f) => f.roundNumber));
    expect(rounds.size).toBe(3);

    for (const r of rounds) {
      const roundFixtures = fixtures.filter((f) => f.roundNumber === r);
      expect(roundFixtures).toHaveLength(2);
    }
  });

  it('gera 5 rodadas com 2 jogos simultâneos e 1 folga por rodada para 5 jogadores (10 jogos)', () => {
    const fixtures = generateParallelTournamentRounds([1, 2, 3, 4, 5], 'EFGH');
    expect(fixtures).toHaveLength(10);

    const rounds = new Set(fixtures.map((f) => f.roundNumber));
    expect(rounds.size).toBe(5);

    for (const r of rounds) {
      const roundFixtures = fixtures.filter((f) => f.roundNumber === r);
      expect(roundFixtures).toHaveLength(2);
    }
  });

  it('calcula pontuação 3/1/0, contabiliza W.O. (3-0) e dispara Final Decisiva em empate duplo no 1º', () => {
    const fixtures: TournamentFixture[] = [
      { matchId: '1', roundNumber: 1, blueUserId: 1, whiteUserId: 2, blueScore: 1, whiteScore: 1, status: 'finished', isForfeit: false },
      { matchId: '2', roundNumber: 1, blueUserId: 3, whiteUserId: 4, blueScore: 0, whiteScore: 2, status: 'finished', isForfeit: false },
      { matchId: '3', roundNumber: 2, blueUserId: 1, whiteUserId: 3, blueScore: 3, whiteScore: 0, status: 'finished', isForfeit: true },
      { matchId: '4', roundNumber: 2, blueUserId: 2, whiteUserId: 4, blueScore: 3, whiteScore: 0, status: 'finished', isForfeit: false },
      { matchId: '5', roundNumber: 3, blueUserId: 1, whiteUserId: 4, blueScore: 2, whiteScore: 0, status: 'finished', isForfeit: false },
      { matchId: '6', roundNumber: 3, blueUserId: 2, whiteUserId: 3, blueScore: 2, whiteScore: 0, status: 'finished', isForfeit: false },
    ];

    const standings = computeTournamentStandings(PLAYERS_4, fixtures, 'ROOM1');
    expect(standings[0].points).toBe(7);
    expect(standings[1].points).toBe(7);
    expect(standings[0].goalDifference).toBe(5);
    expect(standings[1].goalDifference).toBe(5);

    const outcome = resolveTournamentOutcome(PLAYERS_4, fixtures, 'ROOM1');
    expect(outcome.needsTiebreakerFinal).toBe(true);
    if (outcome.needsTiebreakerFinal) {
      expect(outcome.finalists.sort()).toEqual([1, 2]);
    }
  });

  it('resolve empate triplo circular deterministicamente sem criar chaves extras', () => {
    const players3 = PLAYERS_5.slice(0, 3);
    const fixtures: TournamentFixture[] = [
      { matchId: '1', roundNumber: 1, blueUserId: 1, whiteUserId: 2, blueScore: 2, whiteScore: 1, status: 'finished', isForfeit: false },
      { matchId: '2', roundNumber: 2, blueUserId: 2, whiteUserId: 3, blueScore: 2, whiteScore: 1, status: 'finished', isForfeit: false },
      { matchId: '3', roundNumber: 3, blueUserId: 3, whiteUserId: 1, blueScore: 2, whiteScore: 1, status: 'finished', isForfeit: false },
    ];

    const outcomeA = resolveTournamentOutcome(players3, fixtures, 'TRIPLO');
    const outcomeB = resolveTournamentOutcome(players3, fixtures, 'TRIPLO');
    expect(outcomeA.needsTiebreakerFinal).toBe(false);
    expect(outcomeA).toEqual(outcomeB);
  });
});
