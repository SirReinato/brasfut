import {
  ATHLETE_RADIUS,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PENALTY_AREA_WIDTH,
  PENALTY_AREA_Y_MAX,
  PENALTY_AREA_Y_MIN,
  PITCH_HEIGHT,
  PITCH_WIDTH,
} from '../constants.js';
import type {
  AthleteRole,
  AthleteState,
  MatchEngineState,
  PlayerInput,
  TeamSide,
} from '../types.js';
import { getAttackDirection } from './physics.js';

const ANCHOR_X: Record<AthleteRole, number> = {
  GK: 55,
  DEF: 260,
  ALA_N: 480,
  ALA_S: 480,
  ATA: 680,
};

const ANCHOR_Y: Record<AthleteRole, number> = {
  GK: 350,
  DEF: 350,
  ALA_N: 155,
  ALA_S: 545,
  ATA: 350,
};

function toAxis(delta: number, threshold = 8): -1 | 0 | 1 {
  if (Math.abs(delta) <= threshold) return 0;
  return delta > 0 ? 1 : -1;
}

function getZoneAnchor(
  role: AthleteRole,
  attackDir: 1 | -1,
  ballX: number,
  teamHasBall: boolean,
): { x: number; y: number } {
  const baseX = attackDir === 1 ? ANCHOR_X[role] : PITCH_WIDTH - ANCHOR_X[role];
  const shift = role === 'GK' ? 0 : (teamHasBall ? 120 : -90) * attackDir;
  const ballFollow = role === 'GK' ? 0 : (ballX - PITCH_WIDTH / 2) * 0.2;
  const x = Math.max(40, Math.min(PITCH_WIDTH - 40, baseX + shift + ballFollow));
  return { x, y: ANCHOR_Y[role] };
}

function findForwardMate(carrier: AthleteState, athletes: AthleteState[], attackDir: 1 | -1): AthleteState | null {
  const mates = athletes.filter((a) => a.team === carrier.team && a.id !== carrier.id && a.role !== 'GK');
  let best: AthleteState | null = null;
  let bestScore = -Infinity;

  for (const mate of mates) {
    const progress = (mate.x - carrier.x) * attackDir;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (progress > 40 && dist < 500) {
      const score = progress - dist * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
  }
  return best;
}

export function computeAiInputs(
  state: MatchEngineState,
  team: TeamSide,
  skipControlledAthlete = true,
): Record<string, PlayerInput> {
  const result: Record<string, PlayerInput> = {};
  const attackDir = getAttackDirection(team, state.attackSideFlipped);
  const targetGoalX = attackDir === 1 ? PITCH_WIDTH : 0;
  const targetGoalY = PITCH_HEIGHT / 2;

  const teamAthletes = state.athletes.filter((a) => a.team === team);
  const opponents = state.athletes.filter((a) => a.team !== team);
  const owner = state.athletes.find((a) => a.id === state.ball.ownerId) ?? null;
  const teamHasBall = owner?.team === team;

  // Define qual jogador de linha da IA pressiona a bola
  const outfieldAi = teamAthletes.filter(
    (a) => a.role !== 'GK' && (!skipControlledAthlete || !a.isControlled),
  );
  let presserId: string | null = null;
  if (!teamHasBall && outfieldAi.length > 0) {
    let minDist = Infinity;
    for (const a of outfieldAi) {
      const d = Math.hypot(a.x - state.ball.x, a.y - state.ball.y);
      if (d < minDist) {
        minDist = d;
        presserId = a.id;
      }
    }
  }

  for (const athlete of teamAthletes) {
    if (skipControlledAthlete && athlete.isControlled && athlete.role !== 'GK') {
      continue;
    }

    const isOwner = owner?.id === athlete.id;

    // Comportamento do Goleiro (GK)
    if (athlete.role === 'GK') {
      if (isOwner) {
        const mate = findForwardMate(athlete, state.athletes, attackDir);
        const dx = mate ? toAxis(mate.x - athlete.x) : attackDir;
        const dy = mate ? toAxis(mate.y - athlete.y) : 0;
        result[athlete.id] = {
          dx,
          dy,
          pass: Boolean(mate),
          shootCharge: 0,
          lob: !mate,
          sprint: false,
          tackle: false,
        };
        continue;
      }

      const gkX = attackDir === 1 ? 45 : PITCH_WIDTH - 45;
      const areaMinX = attackDir === 1 ? ATHLETE_RADIUS : PITCH_WIDTH - PENALTY_AREA_WIDTH + ATHLETE_RADIUS;
      const areaMaxX = attackDir === 1 ? PENALTY_AREA_WIDTH - ATHLETE_RADIUS : PITCH_WIDTH - ATHLETE_RADIUS;
      const clampedBallY = Math.max(GOAL_Y_MIN - 10, Math.min(GOAL_Y_MAX + 10, state.ball.y));
      const ballInArea =
        state.ball.x >= areaMinX - ATHLETE_RADIUS &&
        state.ball.x <= areaMaxX + ATHLETE_RADIUS &&
        state.ball.y >= PENALTY_AREA_Y_MIN &&
        state.ball.y <= PENALTY_AREA_Y_MAX;
      const targetX = ballInArea
        ? Math.max(areaMinX, Math.min(areaMaxX, state.ball.x))
        : gkX;
      const targetY = ballInArea
        ? Math.max(PENALTY_AREA_Y_MIN + ATHLETE_RADIUS, Math.min(PENALTY_AREA_Y_MAX - ATHLETE_RADIUS, state.ball.y))
        : clampedBallY;

      result[athlete.id] = {
        dx: toAxis(targetX - athlete.x, 4),
        dy: toAxis(targetY - athlete.y, 4),
        pass: false,
        shootCharge: 0,
        lob: false,
        sprint: ballInArea,
        tackle: false,
      };
      continue;
    }

    // Atleta da IA com a posse da bola
    if (isOwner) {
      const distToGoal = Math.hypot(targetGoalX - athlete.x, targetGoalY - athlete.y);
      const nearestOppDist = opponents.reduce(
        (min, opp) => Math.min(min, Math.hypot(opp.x - athlete.x, opp.y - athlete.y)),
        Infinity,
      );

      if (distToGoal < 350) {
        result[athlete.id] = {
          dx: toAxis(targetGoalX - athlete.x),
          dy: toAxis(targetGoalY - athlete.y),
          pass: false,
          shootCharge: 0.8,
          lob: false,
          sprint: false,
          tackle: false,
        };
        continue;
      }

      if (nearestOppDist < 65) {
        const mate = findForwardMate(athlete, state.athletes, attackDir);
        if (mate) {
          result[athlete.id] = {
            dx: toAxis(mate.x - athlete.x),
            dy: toAxis(mate.y - athlete.y),
            pass: true,
            shootCharge: 0,
            lob: false,
            sprint: false,
            tackle: false,
          };
          continue;
        }
      }

      result[athlete.id] = {
        dx: toAxis(targetGoalX - athlete.x),
        dy: toAxis(targetGoalY - athlete.y, 24),
        pass: false,
        shootCharge: 0,
        lob: false,
        sprint: nearestOppDist > 110,
        tackle: false,
      };
      continue;
    }

    // Jogador que pressiona a bola
    if (athlete.id === presserId) {
      const distToBall = Math.hypot(state.ball.x - athlete.x, state.ball.y - athlete.y);
      const canTackle = owner !== null && distToBall < 48 && athlete.tackleCooldown <= 0;
      result[athlete.id] = {
        dx: toAxis(state.ball.x - athlete.x, 4),
        dy: toAxis(state.ball.y - athlete.y, 4),
        pass: false,
        shootCharge: 0,
        lob: false,
        sprint: distToBall > 90,
        tackle: canTackle,
      };
      continue;
    }

    // Demais jogadores mantêm âncora posicional
    const anchor = getZoneAnchor(athlete.role, attackDir, state.ball.x, teamHasBall);
    result[athlete.id] = {
      dx: toAxis(anchor.x - athlete.x, 12),
      dy: toAxis(anchor.y - athlete.y, 12),
      pass: false,
      shootCharge: 0,
      lob: false,
      sprint: false,
      tackle: false,
    };
  }

  return result;
}
