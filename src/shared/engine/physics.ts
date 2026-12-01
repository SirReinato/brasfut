import {
  AIR_FRICTION,
  ATHLETE_ACCELERATION,
  ATHLETE_BASE_SPEED,
  ATHLETE_BRAKING,
  ATHLETE_DRIBBLE_PENALTY,
  ATHLETE_RADIUS,
  ATHLETE_SPRINT_MULTIPLIER,
  BALL_BOUNCE_Z,
  BALL_RADIUS,
  CORNER_TIMER_SEC,
  DRIBBLE_CONTACT_RADIUS,
  DRIBBLE_LOSS_RADIUS,
  DRIBBLE_RETOUCH_SPEED,
  DRIBBLE_SPRINT_BOOST,
  DRIBBLE_SPRINT_STRIDE,
  DRIBBLE_WALK_BOOST,
  DRIBBLE_WALK_STRIDE,
  FIRST_TOUCH_INPUT_TICKS,
  FIXED_DT,
  FREE_KICK_TIMER_SEC,
  GOAL_CELEBRATION_SEC,
  GOAL_HEIGHT_Z,
  GOAL_KICK_TIMER_SEC,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  GRAVITY_Z,
  GROUND_FRICTION,
  HALFTIME_SEC,
  LOB_SPEED_XY,
  LOB_SPEED_Z,
  PASS_ASSIST_CONTACT_MARGIN,
  PASS_ASSIST_MAX_DISTANCE,
  PASS_ASSIST_MAX_TICKS,
  PASS_ASSIST_MIN_ALIGNMENT,
  PASS_ASSIST_MOVING_SPEED,
  PASS_ASSIST_SPEED_PER_UNIT,
  PASS_RECEIVER_FLIGHT_TICKS,
  PASS_SPEED,
  PAUSE_DEAD_BALL_TIMEOUT_SEC,
  PENALTY_AREA_WIDTH,
  PENALTY_AREA_Y_MAX,
  PENALTY_AREA_Y_MIN,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  RECEPTION_LOOSE_RETAIN,
  RECEPTION_MAX_HEIGHT,
  RECEPTION_MAX_IMPACT,
  RECEPTION_MAX_TOUCH_SPEED,
  RECEPTION_OPPOSED_PENALTY,
  RECEPTION_RECOVERY_TICKS,
  RECEPTION_TOUCH_SPEED,
  SHOT_MAX_SPEED,
  SHOT_MAX_Z,
  SHOT_MIN_SPEED,
  SIDE_WALL_RESTITUTION,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_MAX,
  STAMINA_REGEN_PER_SEC,
  TACKLE_COOLDOWN_SEC,
  TACKLE_DURATION_SEC,
  TACKLE_KNOCKBACK,
  TACKLE_SPEED,
} from '../constants.js';
import type {
  AllowedDuration,
  AthleteRole,
  AthleteProfile,
  AthleteState,
  BallContactKind,
  BallState,
  MatchEngineState,
  MatchMode,
  MatchPhase,
  MatchSnapshot,
  PlayerInput,
  TeamSide,
} from '../types.js';

type AthleteInputs = Record<string, Partial<PlayerInput>>;

const kickerLockMap = new WeakMap<MatchEngineState, { id: string; timer: number }>();

const ROLES: AthleteRole[] = ['GK', 'DEF', 'ALA_N', 'ALA_S', 'ATA'];

const BASE_POSITIONS: Record<AthleteRole, { x: number; y: number }> = {
  GK: { x: 60, y: 350 },
  DEF: { x: 240, y: 350 },
  ALA_N: { x: 400, y: 165 },
  ALA_S: { x: 400, y: 535 },
  ATA: { x: 520, y: 350 },
};

export function clampInput(raw: Partial<PlayerInput> | undefined): PlayerInput {
  const clampAxis = (v: unknown): -1 | 0 | 1 => {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) return 0;
    return n > 0 ? 1 : -1;
  };
  const clampCharge = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value)) : 0;

  return {
    dx: clampAxis(raw?.dx),
    dy: clampAxis(raw?.dy),
    pass: Boolean(raw?.pass),
    switchPlayer: Boolean(raw?.switchPlayer),
    shootCharge: clampCharge(raw?.shootCharge),
    ...(raw?.passCharge !== undefined && { passCharge: clampCharge(raw.passCharge) }),
    ...(raw?.placedShot === true && { placedShot: true }),
    ...(raw?.fakeShot === true && { fakeShot: true }),
    ...(raw?.superCancel === true && { superCancel: true }),
    ...(raw?.pressure === true && { pressure: true }),
    ...(raw?.secondPressure === true && { secondPressure: true }),
    lob: Boolean(raw?.lob),
    sprint: Boolean(raw?.sprint),
    tackle: Boolean(raw?.tackle),
  };
}

export function getAttackDirection(team: TeamSide, attackSideFlipped: boolean): 1 | -1 {
  const normal: 1 | -1 = team === 'blue' ? 1 : -1;
  return attackSideFlipped ? ((normal * -1) as 1 | -1) : normal;
}

const BASE_PROFILES: Record<AthleteRole, Omit<AthleteProfile, 'condition'>> = {
  GK: { balance: 81, topSpeed: 67, shotPower: 72 },
  DEF: { balance: 94, topSpeed: 72, shotPower: 74 },
  ALA_N: { balance: 71, topSpeed: 94, shotPower: 76 },
  ALA_S: { balance: 76, topSpeed: 85, shotPower: 79 },
  ATA: { balance: 91, topSpeed: 87, shotPower: 95 },
};

function effectiveAttribute(profile: AthleteProfile | undefined, stat: keyof Omit<AthleteProfile, 'condition'>): number {
  return profile ? profile[stat] + profile.condition * 3 : 75;
}

function attributeMultiplier(value: number): number {
  return 1 + (value - 75) * 0.008 + (value >= 90 ? 0.12 : 0);
}

function createTeamAthletes(team: TeamSide, attackSideFlipped: boolean, seed?: number): AthleteState[] {
  const dir = getAttackDirection(team, attackSideFlipped);
  return ROLES.map((role, index) => {
    const slot = index + (team === 'blue' ? 1 : 6);
    let roll = Math.imul((seed ?? 0) ^ slot, 0x45d9f3b);
    roll = Math.imul(roll ^ (roll >>> 16), 0x45d9f3b);
    const condition = (((roll ^ (roll >>> 16)) >>> 0) % 5 - 2) as AthleteProfile['condition'];
    const base = BASE_POSITIONS[role];
    const x = dir === 1 ? base.x : PITCH_WIDTH - base.x;
    return {
      id: `${team}_${role}`,
      ...(seed !== undefined && { profile: { ...BASE_PROFILES[role], condition } }),
      team,
      role,
      x,
      y: base.y,
      vx: 0,
      vy: 0,
      dirX: dir,
      dirY: 0,
      stamina: STAMINA_MAX,
      tackleTimer: 0,
      tackleCooldown: 0,
      isControlled: role === 'ATA',
    };
  });
}

export function resetPositionsForKickoff(state: MatchEngineState): void {
  const blue = createTeamAthletes('blue', state.attackSideFlipped, state.conditionSeed);
  const white = createTeamAthletes('white', state.attackSideFlipped, state.conditionSeed);
  state.athletes = [...blue, ...white].filter(athlete => (state.yellowCards[athlete.id] ?? 0) < 2);
  for (const team of ['blue', 'white'] as const) {
    const squad = state.athletes.filter(athlete => athlete.team === team);
    if (squad[0] && !squad.some(athlete => athlete.isControlled)) squad[0].isControlled = true;
  }
  state.ball = {
    x: PITCH_WIDTH / 2,
    y: PITCH_HEIGHT / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    ownerId: null,
    lastTouchTeam: null,
  };
}

export function createInitialMatchState(
  matchId: string,
  mode: MatchMode,
  durationMinutes: AllowedDuration,
  options: { officiated?: boolean; conditionSeed?: number } = {},
): MatchEngineState {
  const state: MatchEngineState = {
    matchId,
    mode,
    durationMinutes,
    tick: 0,
    phase: 'kickoff',
    officiated: options.officiated === true,
    conditionSeed: options.conditionSeed,
    yellowCards: {},
    contactSequence: 0,
    contacts: [],
    phaseBeforePause: null,
    half: 1,
    clockSeconds: 0,
    scoreBlue: 0,
    scoreWhite: 0,
    maxDeficitBlue: 0,
    maxDeficitWhite: 0,
    ball: { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2, z: 0, vx: 0, vy: 0, vz: 0, ownerId: null, lastTouchTeam: null },
    athletes: [],
    setPieceTeam: null,
    setPieceCornerTop: true,
    setPieceTimer: 0,
    phaseTimer: 0.6,
    pauseRequestedBy: null,
    pausedReason: null,
    pausedTimer: 0,
    kickoffTeam: 'blue',
    attackSideFlipped: false,
  };
  resetPositionsForKickoff(state);
  return state;
}

export function togglePauseRequest(state: MatchEngineState, userId: number): void {
  if (state.phase === 'paused_dead_ball') {
    resumeFromDeadBallPause(state);
    return;
  }
  if (state.pauseRequestedBy === userId) {
    state.pauseRequestedBy = null;
  } else {
    state.pauseRequestedBy = userId;
  }
}

export function resumeFromDeadBallPause(state: MatchEngineState): void {
  if (state.phase !== 'paused_dead_ball') return;
  state.phase = state.phaseBeforePause ?? 'playing';
  state.phaseBeforePause = null;
  state.pausedReason = null;
  state.pausedTimer = 0;
  state.pauseRequestedBy = null;
}

function enterDeadBallPhase(state: MatchEngineState, nextPhase: MatchPhase): void {
  delete state.ball.passFlight;
  if (state.pauseRequestedBy !== null) {
    state.phaseBeforePause = nextPhase;
    state.phase = 'paused_dead_ball';
    state.pausedReason = 'Pausa solicitada em bola parada';
    state.pausedTimer = PAUSE_DEAD_BALL_TIMEOUT_SEC;
    state.pauseRequestedBy = null;
  } else {
    state.phase = nextPhase;
  }
}

function normalize(dx: number, dy: number): { nx: number; ny: number } {
  const len = Math.hypot(dx, dy);
  if (len === 0) return { nx: 0, ny: 0 };
  return { nx: dx / len, ny: dy / len };
}

function setControlledAthlete(athletes: AthleteState[], team: TeamSide, targetId: string): void {
  for (const a of athletes) {
    if (a.team === team) {
      a.isControlled = a.id === targetId;
    }
  }
}

function switchControlledAthlete(athletes: AthleteState[], team: TeamSide, ballX: number, ballY: number): void {
  const candidates = athletes.filter((a) => a.team === team && a.role !== 'GK');
  if (candidates.length === 0) return;

  const current = candidates.find((a) => a.isControlled);
  candidates.sort((a, b) => Math.hypot(a.x - ballX, a.y - ballY) - Math.hypot(b.x - ballX, b.y - ballY));

  const target = current && candidates[0].id === current.id && candidates.length > 1
    ? candidates[1]
    : candidates[0];

  setControlledAthlete(athletes, team, target.id);
}

export function rollingDistance(speed: number, ticks: number): number {
  return speed * FIXED_DT * (1 - GROUND_FRICTION ** ticks) / (1 - GROUND_FRICTION);
}

function predictPassReceiver(
  state: MatchEngineState,
  receiver: AthleteState,
  input: PlayerInput,
  passSpeed: number,
): AthleteState {
  if (receiver.vx === 0 && receiver.vy === 0 && input.dx === 0 && input.dy === 0) return receiver;

  const predicted = { ...receiver };
  const { ball } = state;
  let distanceRolled = 0;
  let speed = passSpeed;
  for (let tick = 0; tick < PASS_ASSIST_MAX_TICKS; tick++) {
    distanceRolled += speed * FIXED_DT;
    speed *= GROUND_FRICTION;
    applyAthleteMovement(predicted, input, false, FIXED_DT, state.attackSideFlipped);
    if (distanceRolled + PASS_ASSIST_CONTACT_MARGIN >= Math.hypot(predicted.x - ball.x, predicted.y - ball.y)) break;
  }
  return predicted;
}

function findBestPassTarget(
  state: MatchEngineState,
  passer: AthleteState,
  aim: { nx: number; ny: number },
  inputs: AthleteInputs,
  powerMultiplier: number,
): { nx: number; ny: number; speed: number; receiver: AthleteState; x: number; y: number } | null {
  const { ball } = state;
  let best: { nx: number; ny: number; speed: number; receiver: AthleteState; x: number; y: number } | null = null;
  let bestScore = -Infinity;

  for (const mate of state.athletes) {
    if (mate.team !== passer.team || mate.id === passer.id) continue;
    const dx = mate.x - ball.x;
    const dy = mate.y - ball.y;
    const distance = Math.hypot(dx, dy);
    if (distance < BALL_RADIUS || distance > PASS_ASSIST_MAX_DISTANCE) continue;
    const currentAlignment = (dx * aim.nx + dy * aim.ny) / distance;
    if (currentAlignment < PASS_ASSIST_MIN_ALIGNMENT) continue;

    const input = clampInput(inputs[mate.id]);
    const moving = mate.vx !== 0 || mate.vy !== 0 || input.dx !== 0 || input.dy !== 0;
    const speed = Math.max(moving ? PASS_ASSIST_MOVING_SPEED : PASS_SPEED, distance * PASS_ASSIST_SPEED_PER_UNIT) * powerMultiplier;
    const predicted = predictPassReceiver(state, mate, input, speed);
    const targetX = predicted.x - ball.x;
    const targetY = predicted.y - ball.y;
    const maxRoll = rollingDistance(speed, PASS_RECEIVER_FLIGHT_TICKS);
    if (Math.hypot(targetX, targetY) > maxRoll + DRIBBLE_CONTACT_RADIUS) continue;
    const direction = normalize(targetX, targetY);
    const alignment = direction.nx * aim.nx + direction.ny * aim.ny;
    if (alignment < PASS_ASSIST_MIN_ALIGNMENT) continue;

    const score = currentAlignment + alignment - distance / PITCH_WIDTH;
    if (score > bestScore) {
      bestScore = score;
      best = { ...direction, speed, receiver: mate, x: predicted.x, y: predicted.y };
    }
  }
  return best;
}

function approachAthleteVelocity(
  athlete: AthleteState,
  nx: number,
  ny: number,
  targetSpeed: number,
  dt: number,
): void {
  const currentSpeed = Math.hypot(athlete.vx, athlete.vy);
  const acceleration = targetSpeed < currentSpeed ? ATHLETE_BRAKING : ATHLETE_ACCELERATION;
  const change = acceleration * dt;
  const speed = Math.max(currentSpeed - change, Math.min(currentSpeed + change, targetSpeed));
  if (targetSpeed > 0) {
    athlete.vx = nx * speed;
    athlete.vy = ny * speed;
  } else if (speed === 0) {
    athlete.vx = 0;
    athlete.vy = 0;
  } else if (currentSpeed > 0) {
    athlete.vx *= speed / currentSpeed;
    athlete.vy *= speed / currentSpeed;
  }
}

function applyAthleteMovement(
  athlete: AthleteState,
  input: PlayerInput,
  hasBall: boolean,
  dt: number,
  attackSideFlipped: boolean,
): void {
  if (athlete.tackleCooldown > 0) {
    athlete.tackleCooldown = Math.max(0, athlete.tackleCooldown - dt);
  }

  if (athlete.tackleTimer > 0) {
    athlete.tackleTimer = Math.max(0, athlete.tackleTimer - dt);
    athlete.x += athlete.vx * dt;
    athlete.y += athlete.vy * dt;
  } else {
    if (!hasBall && input.tackle && athlete.tackleCooldown <= 0 && (input.dx !== 0 || input.dy !== 0 || athlete.dirX !== 0 || athlete.dirY !== 0)) {
      const { nx, ny } = normalize(input.dx || athlete.dirX, input.dy || athlete.dirY);
      athlete.tackleTimer = TACKLE_DURATION_SEC;
      athlete.tackleCooldown = TACKLE_COOLDOWN_SEC;
      athlete.vx = nx * TACKLE_SPEED;
      athlete.vy = ny * TACKLE_SPEED;
    } else {
      const { nx, ny } = normalize(input.dx, input.dy);
      const canSprint = input.sprint && athlete.stamina > 0 && (nx !== 0 || ny !== 0);
      if (canSprint) {
        athlete.stamina = Math.max(0, athlete.stamina - STAMINA_DRAIN_PER_SEC * dt);
      } else {
        athlete.stamina = Math.min(STAMINA_MAX, athlete.stamina + STAMINA_REGEN_PER_SEC * dt);
      }

      const targetSpeed = (nx !== 0 || ny !== 0)
        ? ATHLETE_BASE_SPEED
          * attributeMultiplier(effectiveAttribute(athlete.profile, 'topSpeed'))
          * (canSprint ? ATHLETE_SPRINT_MULTIPLIER : 1)
          * (hasBall ? ATHLETE_DRIBBLE_PENALTY : 1)
        : 0;
      approachAthleteVelocity(athlete, nx, ny, targetSpeed, dt);
      const heading = normalize(athlete.vx, athlete.vy);
      if (heading.nx !== 0 || heading.ny !== 0) {
        athlete.dirX = heading.nx;
        athlete.dirY = heading.ny;
      }
      athlete.x += athlete.vx * dt;
      athlete.y += athlete.vy * dt;
    }
  }

  const { x, y } = athlete;
  if (athlete.role === 'GK') {
    const attackDir = getAttackDirection(athlete.team, attackSideFlipped);
    const minX = attackDir === 1 ? ATHLETE_RADIUS : PITCH_WIDTH - PENALTY_AREA_WIDTH + ATHLETE_RADIUS;
    const maxX = attackDir === 1 ? PENALTY_AREA_WIDTH - ATHLETE_RADIUS : PITCH_WIDTH - ATHLETE_RADIUS;
    athlete.x = Math.max(minX, Math.min(maxX, athlete.x));
    athlete.y = Math.max(
      PENALTY_AREA_Y_MIN + ATHLETE_RADIUS,
      Math.min(PENALTY_AREA_Y_MAX - ATHLETE_RADIUS, athlete.y),
    );
  } else {
    athlete.x = Math.max(ATHLETE_RADIUS, Math.min(PITCH_WIDTH - ATHLETE_RADIUS, athlete.x));
    athlete.y = Math.max(ATHLETE_RADIUS, Math.min(PITCH_HEIGHT - ATHLETE_RADIUS, athlete.y));
  }
  if (athlete.tackleTimer === 0) {
    if (athlete.x !== x) athlete.vx = 0;
    if (athlete.y !== y) athlete.vy = 0;
  }
}

function recordContact(
  state: MatchEngineState,
  kind: BallContactKind,
  fraction: number,
  athlete?: AthleteState,
): void {
  const { x, y, z } = state.ball;
  const team = athlete?.team ?? null;
  const controlled = team && state.athletes.find((player) => player.team === team && player.isControlled);
  state.contacts.push({
    sequence: ++state.contactSequence,
    tick: state.tick,
    fraction,
    kind,
    athleteId: athlete?.id ?? null,
    team,
    controlledAthleteId: controlled ? controlled.id : null,
    x, y, z,
  });
}

function passPowerMultiplier(charge = 0.4): number {
  return 0.8 + 0.5 * charge;
}

function handleBallActions(
  state: MatchEngineState,
  owner: AthleteState,
  input: PlayerInput,
  inputs: AthleteInputs,
  fallbackAim?: { nx: number; ny: number },
  contactFraction = 0,
): void {
  const aim = input.dx !== 0 || input.dy !== 0
    ? normalize(input.dx, input.dy)
    : fallbackAim ?? normalize(owner.dirX, owner.dirY);
  if (input.pass) {
    const multiplier = passPowerMultiplier(input.passCharge);
    const target = findBestPassTarget(state, owner, aim, inputs, multiplier);
    const pass = target ?? { ...aim, speed: PASS_SPEED * multiplier };
    setBallOwner(state.ball, null);
    state.ball.vx = pass.nx * pass.speed;
    state.ball.vy = pass.ny * pass.speed;
    state.ball.vz = 0;
    state.ball.lastTouchTeam = owner.team;
    if (target && target.receiver.role !== 'GK') {
      state.ball.passFlight = {
        team: owner.team,
        passerId: owner.id,
        passerX: owner.x,
        passerY: owner.y,
        receiverId: target.receiver.id,
        targetX: target.x,
        targetY: target.y,
        expiresAtTick: state.tick + PASS_RECEIVER_FLIGHT_TICKS,
      };
      setControlledAthlete(state.athletes, owner.team, target.receiver.id);
    }
    recordContact(state, 'pass', contactFraction, owner);
    kickerLockMap.set(state, { id: owner.id, timer: 0.22 });
    return;
  }

  if (input.lob) {
    const { nx, ny } = aim;
    setBallOwner(state.ball, null);
    state.ball.vx = nx * LOB_SPEED_XY;
    state.ball.vy = ny * LOB_SPEED_XY;
    state.ball.vz = LOB_SPEED_Z;
    state.ball.lastTouchTeam = owner.team;
    recordContact(state, 'lob', contactFraction, owner);
    kickerLockMap.set(state, { id: owner.id, timer: 0.22 });
    return;
  }

  if (input.shootCharge > 0) {
    const attackDir = getAttackDirection(owner.team, state.attackSideFlipped);
    const goalX = attackDir === 1 ? PITCH_WIDTH : 0;
    const longRange = Math.abs(goalX - state.ball.x) > PENALTY_AREA_WIDTH
      || state.ball.y < PENALTY_AREA_Y_MIN || state.ball.y > PENALTY_AREA_Y_MAX;
    const placed = input.placedShot && aim.nx * attackDir > 0;
    const { nx, ny } = placed
      ? normalize(goalX - state.ball.x, PITCH_HEIGHT / 2 + Math.sign(input.dy) * 42 - state.ball.y)
      : aim;
    const power = input.shootCharge;
    const baseSpeed = SHOT_MIN_SPEED + (SHOT_MAX_SPEED - SHOT_MIN_SPEED) * power;
    const speed = baseSpeed * attributeMultiplier(effectiveAttribute(owner.profile, 'shotPower')) * (placed ? 0.83 : longRange ? 1.27 : 1);
    setBallOwner(state.ball, null);
    state.ball.vx = nx * speed;
    state.ball.vy = ny * speed;
    state.ball.vz = placed ? 100 + 65 * power : longRange ? 42 + 30 * power : Math.max(40, SHOT_MAX_Z * power);
    state.ball.lastTouchTeam = owner.team;
    recordContact(state, 'shot', contactFraction, owner);
    kickerLockMap.set(state, { id: owner.id, timer: 0.22 });
  }
}

function setBallOwner(ball: BallState, ownerId: string | null): void {
  ball.ownerId = ownerId;
  delete ball.dribble;
  delete ball.reception;
  delete ball.passFlight;
}

function touchControlledBall(
  state: MatchEngineState,
  owner: AthleteState,
  input: PlayerInput,
  distanceTravelled: number,
  inputs: AthleteInputs,
): void {
  const { ball } = state;
  const dribble = ball.dribble ??= { distanceSinceTouch: 0 };
  dribble.distanceSinceTouch += distanceTravelled;
  ball.z = 0;
  ball.vz = 0;
  if (Math.hypot(ball.x - owner.x, ball.y - owner.y) > DRIBBLE_CONTACT_RADIUS) return;

  if (!input.fakeShot && (input.pass || input.lob || input.shootCharge > 0)) {
    handleBallActions(state, owner, input, inputs);
    return;
  }

  if (input.dx === 0 && input.dy === 0) {
    if (ball.reception?.kind === 'oriented' && state.tick === ball.reception.tick + 1) return;
    ball.vx = 0;
    ball.vy = 0;
    dribble.distanceSinceTouch = 0;
    ball.lastTouchTeam = owner.team;
    return;
  }

  const sprinting = input.sprint && owner.stamina > 0;
  const stride = sprinting ? DRIBBLE_SPRINT_STRIDE : DRIBBLE_WALK_STRIDE;
  if (Math.hypot(ball.vx, ball.vy) > DRIBBLE_RETOUCH_SPEED && dribble.distanceSinceTouch < stride) return;

  const speed = Math.hypot(owner.vx, owner.vy) + (sprinting ? DRIBBLE_SPRINT_BOOST : DRIBBLE_WALK_BOOST);
  const direction = normalize(input.dx, input.dy);
  ball.vx = direction.nx * speed;
  ball.vy = direction.ny * speed;
  ball.lastTouchTeam = owner.team;
  dribble.distanceSinceTouch = 0;
  recordContact(state, 'control', 0, owner);
}

function handleOffBallInput(state: MatchEngineState, athlete: AthleteState, input: PlayerInput): void {
  if (!athlete.isControlled) return;
  const { ball } = state;
  const flight = ball.passFlight?.team === athlete.team ? ball.passFlight : undefined;
  if (input.switchPlayer || input.superCancel) {
    if (flight) {
      delete flight.prepared;
      flight.manualOverride = true;
    }
    if (input.switchPlayer) switchControlledAthlete(state.athletes, athlete.team, ball.x, ball.y);
    return;
  }
  if (input.fakeShot) return;
  if (flight?.receiverId === athlete.id && !flight.manualOverride) {
    if (input.pass || input.shootCharge > 0) {
      flight.prepared = {
        kind: input.pass ? 'pass' : 'shot',
        dx: input.dx,
        dy: input.dy,
        charge: input.shootCharge,
        passCharge: input.passCharge,
        placedShot: input.placedShot,
        expiresAtTick: state.tick + FIRST_TOUCH_INPUT_TICKS,
      };
    }
  } else if (input.pass) {
    switchControlledAthlete(state.athletes, athlete.team, ball.x, ball.y);
  }
}

function playersApplyingPressure(state: MatchEngineState, inputs: AthleteInputs): Set<string> {
  const defenders = new Set<string>();
  const owner = state.athletes.find(({ id }) => id === state.ball.ownerId);
  if (!owner) return defenders;
  const controlled = state.athletes.find(athlete => athlete.team !== owner.team && athlete.isControlled);
  if (!controlled) return defenders;
  const input = clampInput(inputs[controlled.id]);
  if (input.pressure) defenders.add(controlled.id);
  if (input.secondPressure) {
    const second = state.athletes.filter(a => a.team === controlled.team && a.id !== controlled.id && a.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - owner.x, a.y - owner.y) - Math.hypot(b.x - owner.x, b.y - owner.y)
        || a.id.localeCompare(b.id))[0];
    if (second) defenders.add(second.id);
  }
  return defenders;
}

function receivingMovement(state: MatchEngineState, athlete: AthleteState, input: PlayerInput): PlayerInput {
  const flight = state.ball.passFlight;
  if (!flight || flight.manualOverride || flight.receiverId !== athlete.id
    || !athlete.isControlled || input.dx !== 0 || input.dy !== 0) return input;

  const toAxis = (distance: number): PlayerInput['dx'] => (
    Math.abs(distance) <= 8 ? 0 : distance < 0 ? -1 : 1
  );
  return { ...input, dx: toAxis(flight.targetX - athlete.x), dy: toAxis(flight.targetY - athlete.y) };
}

function executeFirstTouch(
  state: MatchEngineState,
  flight: BallState['passFlight'],
  contact: BallContact,
  inputs: AthleteInputs,
): boolean {
  const { ball } = state;
  const winner = contact.athlete;
  const command = flight?.prepared;
  const reception = ball.reception;
  if (!flight || !command || flight.manualOverride || state.tick > command.expiresAtTick
    || winner.team !== flight.team || winner.id !== flight.receiverId
    || ball.ownerId !== winner.id || !reception) return false;

  const passer = command.kind === 'pass' ? state.athletes.find(({ id }) => id === flight.passerId) : undefined;
  const returnAim = passer ? normalize(passer.x - ball.x, passer.y - ball.y) : undefined;
  const action = clampInput({
    dx: command.dx,
    dy: command.dy,
    pass: command.kind === 'pass',
    passCharge: command.passCharge,
    placedShot: command.placedShot,
    shootCharge: command.kind === 'shot' ? command.charge : 0,
  });
  handleBallActions(state, winner, action, inputs, returnAim, contact.fraction);
  ball.reception = { ...reception, firstTime: command.kind };
  return true;
}

interface AthleteMotion {
  athlete: AthleteState;
  input: PlayerInput;
  startX: number;
  startY: number;
}

interface BallContact extends AthleteMotion {
  fraction: number;
  distanceSquared: number;
}

function ballContactLimit(ball: BallState, dx: number, dy: number): number {
  if (ball.x < 0 || ball.x > PITCH_WIDTH) return -1;
  const endX = dx > 0 ? (PITCH_WIDTH - ball.x) / dx : dx < 0 ? -ball.x / dx : 1;
  const wall = dy > 0
    ? (PITCH_HEIGHT - BALL_RADIUS - ball.y) / dy
    : dy < 0 ? (BALL_RADIUS - ball.y) / dy : 1;
  return Math.min(1, endX, Math.max(0, wall));
}

function findContact(
  ball: BallState,
  motion: AthleteMotion,
  dx: number,
  dy: number,
  dz: number,
  limit: number,
  radius = DRIBBLE_CONTACT_RADIUS,
): BallContact | undefined {
  const x = ball.x - motion.startX;
  const y = ball.y - motion.startY;
  const relativeX = dx - (motion.athlete.x - motion.startX);
  const relativeY = dy - (motion.athlete.y - motion.startY);
  const lengthSquared = relativeX ** 2 + relativeY ** 2;
  const gap = x ** 2 + y ** 2 - radius ** 2;
  let start = 0;
  let end = limit;
  // Interseca o intervalo ao alcance no plano com a janela de altura.
  if (lengthSquared > 0) {
    const projection = x * relativeX + y * relativeY;
    const discriminant = projection ** 2 - lengthSquared * gap;
    if (discriminant < 0) return;
    const root = Math.sqrt(discriminant);
    start = Math.max(start, (-projection - root) / lengthSquared);
    end = Math.min(end, (-projection + root) / lengthSquared);
  } else if (gap > 0) {
    return;
  }

  if (dz < 0) start = Math.max(start, (RECEPTION_MAX_HEIGHT - ball.z) / dz);
  else if (dz > 0) end = Math.min(end, (RECEPTION_MAX_HEIGHT - ball.z) / dz);
  else if (ball.z > RECEPTION_MAX_HEIGHT) return;
  if (start > end) return;

  return {
    ...motion,
    fraction: start,
    distanceSquared: (x + relativeX * start) ** 2 + (y + relativeY * start) ** 2,
  };
}

function compareContacts(a: BallContact, b: BallContact, lastTouchTeam: TeamSide | null): number {
  // Arredonda diferenças numéricas desprezíveis para que o desempate seja estável.
  const rank = (value: number) => Math.round(value * 1e7);
  return rank(a.fraction) - rank(b.fraction)
    || rank(a.distanceSquared) - rank(b.distanceSquared)
    || Number(b.athlete.team === lastTouchTeam) - Number(a.athlete.team === lastTouchTeam)
    || Number(a.athlete.id > b.athlete.id) - Number(a.athlete.id < b.athlete.id);
}

function receiveBall(state: MatchEngineState, contact: BallContact, preserveCursor: boolean): void {
  const { ball } = state;
  const { athlete, input } = contact;
  const direction = normalize(input.dx, input.dy);
  const incoming = normalize(ball.vx, ball.vy);
  const oriented = direction.nx !== 0 || direction.ny !== 0;
  const opposed = Math.max(0, -(direction.nx * incoming.nx + direction.ny * incoming.ny));
  const impact = Math.hypot(ball.vx - athlete.vx, ball.vy - athlete.vy, ball.vz * 0.5)
    + opposed * RECEPTION_OPPOSED_PENALTY;
  const loose = impact > RECEPTION_MAX_IMPACT;
  const speed = Math.min(RECEPTION_MAX_TOUCH_SPEED, RECEPTION_TOUCH_SPEED + Math.hypot(athlete.vx, athlete.vy) * 0.5);
  const vx = loose ? ball.vx * RECEPTION_LOOSE_RETAIN : direction.nx * speed;
  const vy = loose ? ball.vy * RECEPTION_LOOSE_RETAIN : direction.ny * speed;
  setBallOwner(ball, loose ? null : athlete.id);
  ball.reception = {
    athleteId: athlete.id,
    tick: state.tick,
    kind: loose ? 'loose' : oriented ? 'oriented' : 'cushioned',
    contactHeight: ball.z,
  };
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = 0;
  ball.lastTouchTeam = athlete.team;
  if (!loose && !preserveCursor && athlete.role !== 'GK') setControlledAthlete(state.athletes, athlete.team, athlete.id);
}

function enforceSlideFoul(state: MatchEngineState, motions: AthleteMotion[], dt: number): boolean {
  if (!state.officiated) return false;
  const victim = motions.find(({ athlete }) => athlete.id === state.ball.ownerId);
  if (!victim) return false;

  const body = { ...state.ball, x: victim.startX, y: victim.startY, z: 0 };
  const victimDx = victim.athlete.x - victim.startX;
  const victimDy = victim.athlete.y - victim.startY;
  let foul: BallContact | undefined;
  for (const motion of motions) {
    const { athlete } = motion;
    if (athlete.team === victim.athlete.team || athlete.tackleTimer <= 0) continue;
    const towardVictim = (body.x - motion.startX) * athlete.vx + (body.y - motion.startY) * athlete.vy;
    if (towardVictim <= 0) continue;
    const hit = findContact(body, motion, victimDx, victimDy, 0, 1, 2 * ATHLETE_RADIUS);
    if (!hit) continue;
    const relativeX = motion.startX - victim.startX
      + (athlete.x - motion.startX - victimDx) * hit.fraction;
    const relativeY = motion.startY - victim.startY
      + (athlete.y - motion.startY - victimDy) * hit.fraction;
    const facing = relativeX * victim.athlete.dirX + relativeY * victim.athlete.dirY;
    const ball = state.ball;
    const ballHit = findContact(ball, motion, ball.vx * dt, ball.vy * dt, 0, 1);
    const frontal = facing > 0.45 * Math.hypot(relativeX, relativeY);
    if (frontal && ballHit && ballHit.fraction <= hit.fraction) continue;
    if (!foul || compareContacts(hit, foul, null) < 0) foul = hit;
  }
  if (!foul) return false;

  const offender = foul.athlete;
  const count = (state.yellowCards[offender.id] ?? 0) + 1;
  state.yellowCards[offender.id] = count;
  state.lastCard = { athleteId: offender.id, team: offender.team, color: count === 1 ? 'yellow' : 'red', tick: state.tick };
  if (count > 1) {
    state.athletes = state.athletes.filter(athlete => athlete.id !== offender.id);
    if (offender.isControlled) {
      switchControlledAthlete(state.athletes, offender.team, body.x, body.y);
      const remaining = state.athletes.filter(athlete => athlete.team === offender.team);
      if (remaining[0] && !remaining.some(athlete => athlete.isControlled)) remaining[0].isControlled = true;
    }
  }
  for (const athlete of state.athletes) {
    athlete.vx = 0;
    athlete.vy = 0;
    athlete.tackleTimer = 0;
  }
  const team = victim.athlete.team;
  setControlledAthlete(state.athletes, team, victim.athlete.id);
  state.ball = {
    x: body.x + victimDx * foul.fraction, y: body.y + victimDy * foul.fraction,
    z: 0, vx: 0, vy: 0, vz: 0, ownerId: null, lastTouchTeam: team,
  };
  state.setPieceTeam = team;
  state.setPieceTimer = FREE_KICK_TIMER_SEC;
  enterDeadBallPhase(state, 'free_kick');
  return true;
}

function resolveBallContact(state: MatchEngineState, motions: AthleteMotion[], dt: number, inputs: AthleteInputs): boolean {
  const { ball } = state;
  const dx = ball.vx * dt;
  const dy = ball.vy * dt;
  const dz = ball.ownerId === null ? ball.vz * dt : 0;
  const limit = ballContactLimit(ball, dx, dy);
  const owner = motions.find(({ athlete }) => athlete.id === ball.ownerId)?.athlete;
  const exposed = owner && ball.dribble !== undefined
    && Math.hypot(owner.x - ball.x, owner.y - ball.y) > DRIBBLE_CONTACT_RADIUS;
  const lockedKicker = kickerLockMap.get(state)?.id;
  const reception = ball.reception;
  const lockedReceiver = reception?.kind === 'loose' && state.tick - reception.tick < RECEPTION_RECOVERY_TICKS
    ? reception.athleteId : undefined;

  let winner: BallContact | undefined;
  for (const motion of motions) {
    const { athlete } = motion;
    if (athlete.id === lockedKicker || athlete.id === lockedReceiver) continue;
    if (owner && (athlete.team === owner.team || (!exposed && athlete.tackleTimer <= 0 && !motion.input.pressure))) continue;
    const contact = findContact(ball, motion, dx, dy, dz, limit);
    if (contact && (!winner || compareContacts(contact, winner, ball.lastTouchTeam) < 0)) winner = contact;
  }

  if (!winner) return false;
  if (owner && winner.athlete.tackleTimer <= 0) {
    const balance = effectiveAttribute(owner.profile, 'balance');
    const opponentBalance = effectiveAttribute(winner.athlete.profile, 'balance');
    if (balance >= 90 && balance - opponentBalance >= 12 && Math.hypot(owner.vx, owner.vy) > 150) {
      const defender = winner.athlete;
      const { nx, ny } = normalize(defender.x - owner.x, defender.y - owner.y);
      defender.x = Math.max(ATHLETE_RADIUS, Math.min(PITCH_WIDTH - ATHLETE_RADIUS, defender.x + nx * 10));
      defender.y = Math.max(ATHLETE_RADIUS, Math.min(PITCH_HEIGHT - ATHLETE_RADIUS, defender.y + ny * 10));
      defender.vx = 0;
      defender.vy = 0;
      return false;
    }
  }
  ball.x += dx * winner.fraction;
  ball.y += dy * winner.fraction;
  ball.z = Math.max(0, ball.z + dz * winner.fraction);
  if (owner && winner.athlete.tackleTimer > 0) {
    const { nx, ny } = normalize(owner.x - winner.athlete.x, owner.y - winner.athlete.y);
    owner.x = Math.max(ATHLETE_RADIUS, Math.min(PITCH_WIDTH - ATHLETE_RADIUS, owner.x + nx * TACKLE_KNOCKBACK * 0.25));
    owner.y = Math.max(ATHLETE_RADIUS, Math.min(PITCH_HEIGHT - ATHLETE_RADIUS, owner.y + ny * TACKLE_KNOCKBACK * 0.25));
  }
  const flight = ball.passFlight;
  receiveBall(state, winner, flight?.manualOverride === true && winner.athlete.team === flight.team);
  if (!executeFirstTouch(state, flight, winner, inputs)) {
    recordContact(state, ball.ownerId === null ? 'deflect' : 'control', winner.fraction, winner.athlete);
  }
  return true;
}

function setupCorner(state: MatchEngineState, attackingTeam: TeamSide, endX: number, top: boolean): void {
  setBallOwner(state.ball, null);
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.x = endX < PITCH_WIDTH / 2 ? BALL_RADIUS + 8 : PITCH_WIDTH - BALL_RADIUS - 8;
  state.ball.y = top ? BALL_RADIUS + 8 : PITCH_HEIGHT - BALL_RADIUS - 8;
  state.setPieceTeam = attackingTeam;
  state.setPieceCornerTop = top;
  state.setPieceTimer = CORNER_TIMER_SEC;

  const kicker = state.athletes.find((a) => a.team === attackingTeam && a.isControlled)
    ?? state.athletes.find((a) => a.team === attackingTeam && a.role !== 'GK');
  if (kicker) {
    kicker.x = state.ball.x;
    kicker.y = state.ball.y;
  }
  enterDeadBallPhase(state, 'corner');
}

function setupGoalKick(state: MatchEngineState, defendingTeam: TeamSide, endX: number): void {
  setBallOwner(state.ball, null);
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.x = endX < PITCH_WIDTH / 2 ? 75 : PITCH_WIDTH - 75;
  state.ball.y = PITCH_HEIGHT / 2;
  state.setPieceTeam = defendingTeam;
  state.setPieceTimer = GOAL_KICK_TIMER_SEC;

  const gk = state.athletes.find((a) => a.team === defendingTeam && a.role === 'GK');
  if (gk) {
    gk.x = state.ball.x;
    gk.y = state.ball.y;
  }
  enterDeadBallPhase(state, 'goal_kick');
}

function checkBoundaryAndGoals(state: MatchEngineState): void {
  const { ball } = state;

  // Paredão lateral sólido (sem cobrança de lateral)
  if (ball.y - BALL_RADIUS < 0) {
    delete ball.passFlight;
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * SIDE_WALL_RESTITUTION;
    recordContact(state, 'deflect', 1);
  } else if (ball.y + BALL_RADIUS > PITCH_HEIGHT) {
    delete ball.passFlight;
    ball.y = PITCH_HEIGHT - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * SIDE_WALL_RESTITUTION;
    recordContact(state, 'deflect', 1);
  }

  // Linhas de fundo abertas (Gol, Escanteio ou Tiro de Meta)
  const crossedLeft = ball.x < 0;
  const crossedRight = ball.x > PITCH_WIDTH;
  if (!crossedLeft && !crossedRight) return;

  const inGoalMouth = ball.y >= GOAL_Y_MIN && ball.y <= GOAL_Y_MAX && ball.z <= GOAL_HEIGHT_Z;
  const defendingTeam: TeamSide = crossedLeft
    ? (state.attackSideFlipped ? 'white' : 'blue')
    : (state.attackSideFlipped ? 'blue' : 'white');
  const scoringTeam: TeamSide = defendingTeam === 'blue' ? 'white' : 'blue';

  if (inGoalMouth) {
    if (scoringTeam === 'blue') {
      state.scoreBlue += 1;
    } else {
      state.scoreWhite += 1;
    }
    const diffBlue = state.scoreWhite - state.scoreBlue;
    const diffWhite = state.scoreBlue - state.scoreWhite;
    if (diffBlue > state.maxDeficitBlue) state.maxDeficitBlue = diffBlue;
    if (diffWhite > state.maxDeficitWhite) state.maxDeficitWhite = diffWhite;

    state.kickoffTeam = defendingTeam;
    state.phaseTimer = GOAL_CELEBRATION_SEC;
    setBallOwner(ball, null);
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    enterDeadBallPhase(state, 'goal_celebration');
    return;
  }

  const endX = crossedLeft ? 0 : PITCH_WIDTH;
  const lastTouch = ball.lastTouchTeam ?? scoringTeam;

  if (lastTouch === defendingTeam) {
    setupCorner(state, scoringTeam, endX, ball.y < PITCH_HEIGHT / 2);
  } else {
    setupGoalKick(state, defendingTeam, endX);
  }
}

export function stepMatch(
  state: MatchEngineState,
  inputsByAthleteId: AthleteInputs,
  dt: number,
): void {
  state.tick += 1;
  state.contacts.length = 0;

  if (state.phase === 'finished' || state.phase === 'paused_disconnect') {
    return;
  }

  if (state.phase === 'paused_dead_ball') {
    state.pausedTimer -= dt;
    if (state.pausedTimer <= 0) {
      resumeFromDeadBallPause(state);
    }
    return;
  }

  if (state.phase === 'kickoff' || state.phase === 'goal_celebration' || state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      if (state.phase === 'goal_celebration') {
        resetPositionsForKickoff(state);
        state.phase = 'kickoff';
        state.phaseTimer = 0.5;
      } else if (state.phase === 'halftime') {
        state.half = 2;
        state.attackSideFlipped = !state.attackSideFlipped;
        state.kickoffTeam = 'white';
        resetPositionsForKickoff(state);
        state.phase = 'playing';
      } else {
        state.phase = 'playing';
      }
    }
    return;
  }

  if (state.phase === 'corner' || state.phase === 'goal_kick' || state.phase === 'free_kick') {
    state.setPieceTimer -= dt;
    const team = state.setPieceTeam ?? 'blue';
    const kicker = state.phase === 'goal_kick'
      ? state.athletes.find((a) => a.team === team && a.role === 'GK')
      : state.athletes.find((a) => a.team === team && a.isControlled)
        ?? state.athletes.find((a) => a.team === team && a.role !== 'GK');

    const input = kicker ? clampInput(inputsByAthleteId[kicker.id]) : clampInput(undefined);
    const triggered = input.pass || input.lob || input.shootCharge > 0;

    // Tolera o resíduo de ponto flutuante ao subtrair 1/60 s por tick.
    if (triggered || state.setPieceTimer <= 1e-9) {
      const defaultDirX = getAttackDirection(team, state.attackSideFlipped);
      const { nx, ny } = normalize(input.dx || defaultDirX, input.dy || 0);
      const freeKick = state.phase === 'free_kick';
      if (freeKick && kicker && input.shootCharge > 0) {
        handleBallActions(state, kicker, input, inputsByAthleteId, { nx, ny }, 1);
      } else {
        const speed = input.lob ? LOB_SPEED_XY : PASS_SPEED * passPowerMultiplier(input.passCharge);
        state.ball.vx = nx * speed;
        state.ball.vy = ny * speed;
        state.ball.vz = input.lob ? LOB_SPEED_Z : 60;
        if (freeKick && kicker) kickerLockMap.set(state, { id: kicker.id, timer: 0.22 });
        state.ball.lastTouchTeam = team;
        if (kicker) recordContact(state, input.lob ? 'lob' : 'pass', 1, kicker);
      }
      state.setPieceTeam = null;
      state.setPieceTimer = 0;
      state.phase = 'playing';
    }
    return;
  }

  // Fase 'playing'
  const totalSeconds = state.durationMinutes * 60;
  const halfSeconds = totalSeconds / 2;
  state.clockSeconds += dt;

  if (state.half === 1 && state.clockSeconds >= halfSeconds) {
    state.phaseTimer = HALFTIME_SEC;
    enterDeadBallPhase(state, 'halftime');
    return;
  }

  if (state.half === 2 && state.clockSeconds >= totalSeconds) {
    state.clockSeconds = totalSeconds;
    state.phase = 'finished';
    delete state.ball.passFlight;
    return;
  }

  // Movimentação de atletas e ações sem/com bola
  const activeLock = kickerLockMap.get(state);
  if (activeLock) {
    activeLock.timer = Math.max(0, activeLock.timer - dt);
    if (activeLock.timer <= 0) {
      kickerLockMap.delete(state);
    }
  }

  const flight = state.ball.passFlight;
  if (flight && state.tick > flight.expiresAtTick) {
    delete state.ball.passFlight;
  } else if (flight?.prepared && state.tick > flight.prepared.expiresAtTick) {
    delete flight.prepared;
  }

  const pressing = playersApplyingPressure(state, inputsByAthleteId);
  const motions: AthleteMotion[] = [];
  let possession: { athlete: AthleteState; input: PlayerInput; distance: number } | undefined;
  for (const athlete of state.athletes) {
    const input = clampInput(inputsByAthleteId[athlete.id]);
    const hasBall = state.ball.ownerId === athlete.id;

    if (!hasBall) handleOffBallInput(state, athlete, input);

    const { x, y } = athlete;
    let movement = hasBall ? input : receivingMovement(state, athlete, input);
    if (pressing.has(athlete.id)) {
      movement = {
        ...movement,
        dx: Math.abs(state.ball.x - x) < 6 ? 0 : state.ball.x > x ? 1 : -1,
        dy: Math.abs(state.ball.y - y) < 6 ? 0 : state.ball.y > y ? 1 : -1,
        pressure: true,
      };
    }
    applyAthleteMovement(athlete, movement, hasBall, dt, state.attackSideFlipped);
    motions.push({ athlete, input: { ...input, pressure: pressing.has(athlete.id) }, startX: x, startY: y });

    if (hasBall) {
      possession = { athlete, input, distance: Math.hypot(athlete.x - x, athlete.y - y) };
    }
  }

  if (enforceSlideFoul(state, motions, dt)) return;

  if (possession) {
    touchControlledBall(state, possession.athlete, possession.input, possession.distance, inputsByAthleteId);
  }

  // A bola rola entre toques. O primeiro contato encerra o deslocamento deste tick.
  if (!resolveBallContact(state, motions, dt, inputsByAthleteId)) {
    state.ball.x += state.ball.vx * dt;
    state.ball.y += state.ball.vy * dt;
    if (state.ball.ownerId === null) {
      state.ball.z += state.ball.vz * dt;
      state.ball.vz -= GRAVITY_Z * dt;
    }

    if (state.ball.z <= 0) {
      state.ball.z = 0;
      state.ball.vz = Math.abs(state.ball.vz) > 40 ? -state.ball.vz * BALL_BOUNCE_Z : 0;
      state.ball.vx *= GROUND_FRICTION;
      state.ball.vy *= GROUND_FRICTION;
    } else {
      state.ball.vx *= AIR_FRICTION;
      state.ball.vy *= AIR_FRICTION;
    }
  }

  checkBoundaryAndGoals(state);
  if (state.ball.dribble) {
    const owner = state.athletes.find((athlete) => athlete.id === state.ball.ownerId);
    if (owner && Math.hypot(state.ball.x - owner.x, state.ball.y - owner.y) > DRIBBLE_LOSS_RADIUS) {
      setBallOwner(state.ball, null);
    }
  }
}

export function toMatchSnapshot(state: MatchEngineState): MatchSnapshot {
  return {
    tick: state.tick,
    lastCard: state.lastCard,
    phase: state.phase,
    half: state.half,
    clockSeconds: Math.floor(state.clockSeconds),
    scoreBlue: state.scoreBlue,
    scoreWhite: state.scoreWhite,
    ball: {
      x: Math.round(state.ball.x * 10) / 10,
      y: Math.round(state.ball.y * 10) / 10,
      z: Math.round(state.ball.z * 10) / 10,
      ownerId: state.ball.ownerId,
    },
    athletes: state.athletes.map((a) => ({
      id: a.id,
      profile: a.profile,
      team: a.team,
      role: a.role,
      x: Math.round(a.x * 10) / 10,
      y: Math.round(a.y * 10) / 10,
      dirX: a.dirX,
      dirY: a.dirY,
      stamina: Math.round(a.stamina),
      isControlled: a.isControlled,
    })),
    pauseRequestedBy: state.pauseRequestedBy,
    pausedReason: state.pausedReason,
    setPieceTimer: Math.ceil(state.setPieceTimer),
  };
}
