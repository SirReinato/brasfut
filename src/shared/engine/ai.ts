import {
  ATHLETE_BASE_SPEED,
  ATHLETE_RADIUS,
  BALL_RADIUS,
  DRIBBLE_CONTACT_RADIUS,
  FIXED_DT,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PASS_ASSIST_MAX_TICKS,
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
import { clampInput, getAttackDirection, rollingDistance } from './physics.js';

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

function laneClearance(
  from: { x: number; y: number },
  to: { x: number; y: number },
  opponents: AthleteState[],
): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  return opponents.reduce((clearance, opponent) => {
    const projection = lengthSquared === 0 ? 0 : ((opponent.x - from.x) * dx + (opponent.y - from.y) * dy) / lengthSquared;
    const t = Math.max(0, Math.min(1, projection));
    return Math.min(clearance, Math.hypot(opponent.x - from.x - dx * t, opponent.y - from.y - dy * t));
  }, 120);
}

function findSupport(
  owner: AthleteState,
  candidates: AthleteState[],
  opponents: AthleteState[],
  attackDir: 1 | -1,
) {
  if (opponents.every((a) => Math.hypot(a.x - owner.x, a.y - owner.y) > 95)) return;
  let best: { athlete: AthleteState; x: number; y: number; score: number } | undefined;
  for (const offset of [-80, 80]) {
    const x = Math.max(ATHLETE_RADIUS, Math.min(PITCH_WIDTH - ATHLETE_RADIUS, owner.x + attackDir * 42));
    const y = Math.max(ATHLETE_RADIUS, Math.min(PITCH_HEIGHT - ATHLETE_RADIUS, owner.y + offset));
    const clearance = laneClearance(owner, { x, y }, opponents);
    for (const athlete of candidates) {
      if (athlete.id === owner.id) continue;
      const distance = Math.hypot(athlete.x - x, athlete.y - y);
      if (distance > 180) continue;
      const score = clearance * 2 - distance;
      if (!best || score > best.score || (score === best.score && athlete.id < best.athlete.id)) {
        best = { athlete, x, y, score };
      }
    }
  }
  return best;
}

function planInterception(state: MatchEngineState, candidates: AthleteState[]) {
  const { ball, tick } = state;
  const flight = ball.passFlight;
  if (!flight) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed === 0) return;

  const remainingTicks = Math.min(PASS_ASSIST_MAX_TICKS, flight.expiresAtTick - tick);
  for (let frames = 1; frames <= remainingTicks; frames++) {
    const distance = rollingDistance(speed, frames);
    const x = ball.x + ball.vx / speed * distance;
    const y = ball.y + ball.vy / speed * distance;
    if (x < 0 || x > PITCH_WIDTH || y < BALL_RADIUS || y > PITCH_HEIGHT - BALL_RADIUS) break;
    const reach = DRIBBLE_CONTACT_RADIUS + ATHLETE_BASE_SPEED * FIXED_DT * frames;
    let best: { athlete: AthleteState; distance: number } | undefined;
    for (const athlete of candidates) {
      const gap = Math.hypot(athlete.x - x, athlete.y - y);
      if (gap > reach) continue;
      if (!best || gap < best.distance || (gap === best.distance && athlete.id < best.athlete.id)) {
        best = { athlete, distance: gap };
      }
    }
    if (best) return { id: best.athlete.id, x, y };
  }
}

function moveTo(athlete: AthleteState, x: number, y: number, threshold = 8): PlayerInput {
  return {
    ...clampInput(undefined),
    dx: toAxis(x - athlete.x, threshold),
    dy: toAxis(y - athlete.y, threshold),
  };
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
  const flight = state.ball.passFlight;
  const ownFlight = flight?.team === team ? flight : undefined;
  const teamHasBall = owner?.team === team || ownFlight !== undefined;

  // Define qual jogador de linha da IA pressiona a bola
  const outfieldAi = teamAthletes.filter(
    (a) => a.role !== 'GK' && (!skipControlledAthlete || !a.isControlled),
  );
  const support = owner?.team === team ? findSupport(owner, outfieldAi, opponents, attackDir) : undefined;
  const interception = teamHasBall ? undefined : planInterception(state, outfieldAi);
  let presserId = interception?.id ?? null;
  if (!teamHasBall && !interception && outfieldAi.length > 0) {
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
        const mate = support?.athlete ?? findForwardMate(athlete, state.athletes, attackDir);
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

    if (ownFlight?.receiverId === athlete.id) {
      result[athlete.id] = moveTo(athlete, ownFlight.targetX, ownFlight.targetY);
      continue;
    }

    if (ownFlight?.passerId === athlete.id) {
      const advance = Math.max(ATHLETE_RADIUS, Math.min(PITCH_WIDTH - ATHLETE_RADIUS, ownFlight.passerX + attackDir * 42));
      const target = { x: advance, y: ownFlight.passerY };
      result[athlete.id] = laneClearance(athlete, target, opponents) > DRIBBLE_CONTACT_RADIUS
        ? moveTo(athlete, target.x, target.y) : clampInput(undefined);
      continue;
    }

    if (support?.athlete.id === athlete.id) {
      result[athlete.id] = moveTo(athlete, support.x, support.y);
      continue;
    }

    // Jogador que pressiona a bola ou contesta a linha do passe.
    if (athlete.id === interception?.id) {
      result[athlete.id] = moveTo(athlete, interception.x, interception.y, 4);
      continue;
    }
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
