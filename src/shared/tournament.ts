import type { TournamentFixture, TournamentStanding } from './types.js';

function deterministicSeedHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Gera rodadas paralelas via Circle Method para 3, 4 ou 5 jogadores.
 * - 3 jogadores: 3 rodadas (1 partida por rodada + 1 folga)
 * - 4 jogadores: 3 rodadas (2 partidas simultâneas por rodada)
 * - 5 jogadores: 5 rodadas (2 partidas simultâneas por rodada + 1 folga)
 */
export function generateParallelTournamentRounds(
  participantIds: number[],
  roomCode: string,
): TournamentFixture[] {
  if (participantIds.length < 3 || participantIds.length > 5) {
    throw new Error('Campeonato exige entre 3 e 5 jogadores');
  }

  const list: Array<number | null> = [...participantIds];
  if (list.length % 2 === 1) {
    list.push(null); // bye
  }

  const n = list.length;
  const totalRounds = n - 1;
  const fixtures: TournamentFixture[] = [];
  let matchCounter = 1;

  for (let round = 1; round <= totalRounds; round += 1) {
    for (let i = 0; i < n / 2; i += 1) {
      const p1 = list[i];
      const p2 = list[n - 1 - i];
      if (p1 !== null && p2 !== null) {
        const flip = (round + i) % 2 === 0;
        fixtures.push({
          matchId: `${roomCode}-R${round}-M${matchCounter}`,
          roundNumber: round,
          blueUserId: flip ? p1 : p2,
          whiteUserId: flip ? p2 : p1,
          blueScore: null,
          whiteScore: null,
          status: 'pending',
          isForfeit: false,
        });
        matchCounter += 1;
      }
    }

    // Rotaciona mantendo o primeiro elemento fixo (Circle Method)
    const fixed = list[0];
    const last = list.pop()!;
    list.splice(1, 0, last);
    list[0] = fixed;
  }

  return fixtures;
}

function buildStandingsMap(
  participants: Array<{ userId: number; displayName: string }>,
  fixtures: TournamentFixture[],
  subsetIds?: Set<number>,
): Map<number, TournamentStanding> {
  const map = new Map<number, TournamentStanding>();

  for (const p of participants) {
    if (subsetIds && !subsetIds.has(p.userId)) continue;
    map.set(p.userId, {
      userId: p.userId,
      displayName: p.displayName,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
    });
  }

  for (const f of fixtures) {
    if (f.status !== 'finished' || f.blueScore === null || f.whiteScore === null) continue;
    if (subsetIds && (!subsetIds.has(f.blueUserId) || !subsetIds.has(f.whiteUserId))) continue;

    const blue = map.get(f.blueUserId);
    const white = map.get(f.whiteUserId);
    if (!blue || !white) continue;

    blue.played += 1;
    white.played += 1;
    blue.goalsFor += f.blueScore;
    blue.goalsAgainst += f.whiteScore;
    white.goalsFor += f.whiteScore;
    white.goalsAgainst += f.blueScore;

    if (f.blueScore > f.whiteScore) {
      blue.wins += 1;
      blue.points += 3;
      white.losses += 1;
    } else if (f.whiteScore > f.blueScore) {
      white.wins += 1;
      white.points += 3;
      blue.losses += 1;
    } else {
      blue.draws += 1;
      white.draws += 1;
      blue.points += 1;
      white.points += 1;
    }
  }

  for (const s of map.values()) {
    s.goalDifference = s.goalsFor - s.goalsAgainst;
  }

  return map;
}

function getHeadToHeadPoints(userA: number, userB: number, fixtures: TournamentFixture[]): number {
  let diff = 0;
  for (const f of fixtures) {
    if (f.status !== 'finished' || f.blueScore === null || f.whiteScore === null) continue;
    if (f.blueUserId === userA && f.whiteUserId === userB) {
      if (f.blueScore > f.whiteScore) diff += 1;
      else if (f.whiteScore > f.blueScore) diff -= 1;
    } else if (f.blueUserId === userB && f.whiteUserId === userA) {
      if (f.whiteScore > f.blueScore) diff += 1;
      else if (f.blueScore > f.whiteScore) diff -= 1;
    }
  }
  return diff;
}

export function computeTournamentStandings(
  participants: Array<{ userId: number; displayName: string }>,
  fixtures: TournamentFixture[],
  roomCode: string,
): TournamentStanding[] {
  const standings = Array.from(buildStandingsMap(participants, fixtures).values());

  standings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;

    const h2h = getHeadToHeadPoints(b.userId, a.userId, fixtures);
    if (h2h !== 0) return h2h;

    if (a.losses !== b.losses) return a.losses - b.losses;

    return (
      deterministicSeedHash(`${roomCode}:${a.userId}`) -
      deterministicSeedHash(`${roomCode}:${b.userId}`)
    );
  });

  return standings;
}

export type TournamentOutcome =
  | { needsTiebreakerFinal: true; finalists: [number, number] }
  | { needsTiebreakerFinal: false; winnerUserId: number };

export function resolveTournamentOutcome(
  participants: Array<{ userId: number; displayName: string }>,
  fixtures: TournamentFixture[],
  roomCode: string,
): TournamentOutcome {
  const standings = computeTournamentStandings(participants, fixtures, roomCode);
  if (standings.length === 0) {
    throw new Error('Campeonato sem participantes');
  }

  const top = standings[0];
  const tiedAtTop = standings.filter(
    (s) =>
      s.points === top.points &&
      s.goalDifference === top.goalDifference &&
      s.goalsFor === top.goalsFor,
  );

  // Empate duplo em 1º lugar (mesmo após confrontos diretos empatados): Final Decisiva
  if (tiedAtTop.length === 2) {
    const h2h = getHeadToHeadPoints(tiedAtTop[0].userId, tiedAtTop[1].userId, fixtures);
    if (h2h === 0) {
      return {
        needsTiebreakerFinal: true,
        finalists: [tiedAtTop[0].userId, tiedAtTop[1].userId],
      };
    }
    return {
      needsTiebreakerFinal: false,
      winnerUserId: h2h > 0 ? tiedAtTop[1].userId : tiedAtTop[0].userId,
    };
  }

  // Empate triplo ou maior: mini-tabela entre empatados -> menos derrotas -> seed determinístico
  if (tiedAtTop.length >= 3) {
    const subsetIds = new Set(tiedAtTop.map((s) => s.userId));
    const miniStandings = Array.from(buildStandingsMap(participants, fixtures, subsetIds).values());
    miniStandings.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
      if (a.losses !== b.losses) return a.losses - b.losses;
      return (
        deterministicSeedHash(`${roomCode}:${a.userId}`) -
        deterministicSeedHash(`${roomCode}:${b.userId}`)
      );
    });
    return { needsTiebreakerFinal: false, winnerUserId: miniStandings[0].userId };
  }

  return { needsTiebreakerFinal: false, winnerUserId: top.userId };
}
