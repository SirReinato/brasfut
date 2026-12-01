import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GOAL_HEIGHT_Z,
  PAUSE_DEAD_BALL_TIMEOUT_SEC,
  PITCH_HEIGHT,
  PITCH_WIDTH,
} from '../../src/shared/constants.js';
import { computeAiInputs } from '../../src/shared/engine/ai.js';
import {
  clampInput,
  createInitialMatchState,
  resetPositionsForKickoff,
  stepMatch,
  togglePauseRequest,
} from '../../src/shared/engine/physics.js';
import { evaluateHistoricTags } from '../../src/shared/historicTags.js';

import type { BallState, PlayerInput } from '../../src/shared/types.js';

describe('Motor de Física 2.5D e Regras de Rua', () => {
  it('faz clamp de inputs inválidos no servidor', () => {
    const clamped = clampInput({ dx: 99 as 1, dy: -5 as -1, shootCharge: 3.4, pass: true });
    expect(clamped.dx).toBe(1);
    expect(clamped.dy).toBe(-1);
    expect(clamped.shootCharge).toBe(1);
    expect(clamped.pass).toBe(true);
  });

  it('rebate a bola no paredão lateral sem gerar lateral', () => {
    const state = createInitialMatchState('m1', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.ball = {
      x: 600,
      y: 5,
      z: 0,
      vx: 100,
      vy: -300,
      vz: 0,
      ownerId: null,
      lastTouchTeam: 'blue',
    };

    stepMatch(state, {}, FIXED_DT);

    expect(state.phase).toBe('playing');
    expect(state.ball.vy).toBeGreaterThan(0);
    expect(state.ball.y).toBeGreaterThanOrEqual(10);
  });

  it('detecta gol quando a bola cruza entre as traves abaixo da altura máxima', () => {
    const state = createInitialMatchState('m2', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.ball = {
      x: PITCH_WIDTH + 2,
      y: PITCH_HEIGHT / 2,
      z: 10,
      vx: 200,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchTeam: 'blue',
    };

    stepMatch(state, {}, FIXED_DT);

    expect(state.scoreBlue).toBe(1);
    expect(state.phase).toBe('goal_celebration');
  });

  it('marca escanteio quando o defensor toca por último e a bola sai acima do travessão', () => {
    const state = createInitialMatchState('m3', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.ball = {
      x: PITCH_WIDTH + 2,
      y: PITCH_HEIGHT / 2,
      z: GOAL_HEIGHT_Z + 15,
      vx: 200,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchTeam: 'white',
    };

    stepMatch(state, {}, FIXED_DT);

    expect(state.phase).toBe('corner');
    expect(state.setPieceTeam).toBe('blue');
    expect(state.setPieceTimer).toBe(6);
  });

  it('marca tiro de meta na linha de fundo e cobra automaticamente em 2 segundos', () => {
    const state = createInitialMatchState('m4', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.ball = {
      x: PITCH_WIDTH + 2,
      y: 120,
      z: 0,
      vx: 200,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchTeam: 'blue',
    };

    stepMatch(state, {}, FIXED_DT);

    expect(state.phase).toBe('goal_kick');
    expect(state.setPieceTeam).toBe('white');
    expect(state.setPieceTimer).toBe(2);
    for (let tick = 0; tick < 119; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.phase).toBe('goal_kick');
    expect(state.ball.vx).toBe(0);
    stepMatch(state, {}, FIXED_DT);
    expect(state.phase).toBe('playing');
    expect(state.ball.vx).toBeLessThan(0);
  });

  it('agenda pausa, permite cancelar e pausa apenas na bola parada com auto-retomada em 90s', () => {
    const state = createInitialMatchState('m5', 'pvp_1v1', 5);
    state.phase = 'playing';

    togglePauseRequest(state, 10);
    expect(state.pauseRequestedBy).toBe(10);

    // Pressionar novamente cancela o agendamento
    togglePauseRequest(state, 10);
    expect(state.pauseRequestedBy).toBeNull();

    // Reagenda e força saída pela linha de fundo
    togglePauseRequest(state, 10);
    state.ball = {
      x: PITCH_WIDTH + 2,
      y: 120,
      z: 0,
      vx: 200,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchTeam: 'blue',
    };
    stepMatch(state, {}, FIXED_DT);

    expect(state.phase).toBe('paused_dead_ball');
    expect(state.phaseBeforePause).toBe('goal_kick');
    expect(state.pausedTimer).toBe(PAUSE_DEAD_BALL_TIMEOUT_SEC);

    // Simula expiração dos 90s
    stepMatch(state, {}, PAUSE_DEAD_BALL_TIMEOUT_SEC + 0.1);
    expect(state.phase).toBe('goal_kick');
  });

  it('executa halftime e inverte os lados no segundo tempo', () => {
    const state = createInitialMatchState('m6', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.clockSeconds = 150;

    stepMatch(state, {}, FIXED_DT);
    expect(state.phase).toBe('halftime');

    stepMatch(state, {}, 5.1);
    expect(state.half).toBe(2);
    expect(state.attackSideFlipped).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('gera inputs de IA para todos os 5 papéis do time Bot', () => {
    const state = createInitialMatchState('m7', 'solo', 5);
    state.phase = 'playing';

    const aiInputs = computeAiInputs(state, 'white', false);
    expect(Object.keys(aiInputs)).toHaveLength(5);
  });
});

describe('Avaliador Determinístico de Jogos Históricos', () => {
  it('ignora partidas Solo ou W.O.', () => {
    expect(
      evaluateHistoricTags({
        mode: 'solo',
        blueScore: 8,
        whiteScore: 0,
        maxDeficitOvercome: 2,
        isForfeit: false,
      }),
    ).toEqual([]);

    expect(
      evaluateHistoricTags({
        mode: 'tournament',
        blueScore: 3,
        whiteScore: 0,
        maxDeficitOvercome: 0,
        isForfeit: true,
      }),
    ).toEqual([]);
  });

  it('marca VIRADA_HISTORICA, CHUVA_DE_GOLS (8+ ou empate 6+), GOLEADA e FINAL_DECISIVA', () => {
    expect(
      evaluateHistoricTags({
        mode: 'pvp_1v1',
        blueScore: 5,
        whiteScore: 3,
        maxDeficitOvercome: 2,
        isForfeit: false,
      }),
    ).toEqual(['VIRADA_HISTORICA', 'CHUVA_DE_GOLS']);

    expect(
      evaluateHistoricTags({
        mode: 'pvp_1v1',
        blueScore: 3,
        whiteScore: 3,
        maxDeficitOvercome: 2,
        isForfeit: false,
      }),
    ).toEqual(['CHUVA_DE_GOLS']);

    expect(
      evaluateHistoricTags({
        mode: 'tournament_final',
        blueScore: 6,
        whiteScore: 1,
        maxDeficitOvercome: 0,
        isForfeit: false,
      }),
    ).toEqual(['GOLEADA', 'FINAL_DECISIVA']);
  });

  it('executa passe sem o passador recapturar a bola no mesmo tick', () => {
    const state = createInitialMatchState('m-pass', 'pvp_1v1', 5);
    state.phase = 'playing';
    const ata = state.athletes.find((a) => a.id === 'blue_ATA')!;
    const ala = state.athletes.find((a) => a.id === 'blue_ALA_N')!;
    ata.x = 500;
    ata.y = 350;
    ata.dirX = 0;
    ata.dirY = -1;
    ala.x = 500;
    ala.y = 200;
    Object.assign(state.ball, { ownerId: ata.id, x: ata.x, y: ata.y });

    stepMatch(state, { blue_ATA: { pass: true } }, FIXED_DT);

    expect(state.ball.ownerId).toBeNull();
    expect(Math.hypot(state.ball.vx, state.ball.vy)).toBeGreaterThan(400);
  });

  it('transfere o controle automaticamente quando um companheiro pega a bola', () => {
    const state = createInitialMatchState('m-auto-ctrl', 'pvp_1v1', 5);
    state.phase = 'playing';
    const ata = state.athletes.find((a) => a.id === 'blue_ATA')!;
    const def = state.athletes.find((a) => a.id === 'blue_DEF')!;
    ata.isControlled = true;
    def.isControlled = false;
    state.ball = {
      x: def.x,
      y: def.y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchTeam: null,
    };

    stepMatch(state, {}, FIXED_DT);

    expect(state.ball.ownerId).toBe(def.id);
    expect(def.isControlled).toBe(true);
    expect(ata.isControlled).toBe(false);
  });

  it('troca o atleta controlado ao acionar switchPlayer sem a bola', () => {
    const state = createInitialMatchState('m-switch', 'pvp_1v1', 5);
    state.phase = 'playing';
    const ata = state.athletes.find((a) => a.id === 'blue_ATA')!;
    const def = state.athletes.find((a) => a.id === 'blue_DEF')!;
    ata.isControlled = true;
    def.isControlled = false;
    state.ball.ownerId = null;
    state.ball.x = def.x + 100;
    state.ball.y = def.y;

    stepMatch(state, { blue_ATA: { switchPlayer: true } }, FIXED_DT);

    expect(def.isControlled).toBe(true);
    expect(ata.isControlled).toBe(false);
  });

  it('mantém o goleiro restrito dentro da grande área', () => {
    const state = createInitialMatchState('m-gk-bounds', 'pvp_1v1', 5);
    state.phase = 'playing';
    const gk = state.athletes.find((a) => a.id === 'blue_GK')!;
    gk.x = 300;
    gk.y = 50;

    stepMatch(state, { blue_GK: { dx: 1, dy: -1, sprint: true } }, FIXED_DT);

    expect(gk.x).toBeLessThanOrEqual(165);
    expect(gk.y).toBeGreaterThanOrEqual(175);
    expect(gk.y).toBeLessThanOrEqual(525);
  });
});


describe('SIR-244: aceleração e frenagem em oito direções', () => {
  const directions = [
    [-1, -1], [0, -1], [1, -1], [-1, 0],
    [1, 0], [-1, 1], [0, 1], [1, 1],
  ] as const;

  function movement() {
    const state = createInitialMatchState('sir-244', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.ball, { x: 100, y: 100 });
    const athlete = state.athletes.find(({ id }) => id === 'blue_ATA')!;
    return {
      athlete,
      step: (input: Partial<PlayerInput> = {}) => stepMatch(state, { [athlete.id]: input }, FIXED_DT),
      speed: () => Math.hypot(athlete.vx, athlete.vy),
    };
  }

  it.each(directions)('arranca no primeiro tick em (%i, %i) e tem o mesmo módulo nas diagonais', (dx, dy) => {
    const { athlete, speed, step } = movement();
    const start = { x: athlete.x, y: athlete.y };
    step({ dx, dy });
    expect(speed()).toBeCloseTo(60);
    expect(athlete.x - start.x).toBeCloseTo(dx / Math.hypot(dx, dy));
    expect(athlete.y - start.y).toBeCloseTo(dy / Math.hypot(dx, dy));
    for (let tick = 2; tick <= 4; tick++) step({ dx, dy });
    expect(speed()).toBeCloseTo(235);
  });

  it('usa o novo comando para mirar o passe no mesmo tick do giro', () => {
    const state = createInitialMatchState('sir-244-aim', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350, vx: 300 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 400, y: 250 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_S')!, { x: 500, y: 350 });
    Object.assign(state.ball, { ownerId: 'blue_ATA', x: 400, y: 350 });

    stepMatch(state, { blue_ATA: { dy: -1, sprint: true, pass: true } }, FIXED_DT);

    expect(state.ball.ownerId).toBeNull();
    expect(state.ball.vy).toBeLessThan(-500);
    expect(Math.abs(state.ball.vx)).toBeLessThan(40);
  });

  it('corta a velocidade contra o limite sem travar o movimento paralelo', () => {
    const { athlete, step } = movement();
    athlete.x = 17;
    athlete.vx = -200;
    step({ dx: -1 });
    expect(athlete.x).toBe(16);
    expect(athlete.vx).toBe(0);
    step({ dy: 1 });
    expect(athlete.x).toBe(16);
    expect(athlete.vy).toBeCloseTo(60);
  });

  it('mede arrancada, frenagem e espaço para mudar de direção', () => {
    const walking = movement();
    const sprinting = movement();
    for (let tick = 1; tick <= 6; tick++) {
      walking.step({ dx: 1 });
      sprinting.step({ dx: 1, sprint: true });
      if (tick < 6) expect(sprinting.speed()).toBeLessThan(333.7);
    }
    expect(sprinting.speed()).toBeCloseTo(333.7);
    expect(sprinting.athlete.stamina).toBeLessThan(walking.athlete.stamina);

    const walkStart = walking.athlete.x;
    const sprintStart = sprinting.athlete.x;
    let walkTravel = 0;
    let sprintTravel = 0;
    for (let tick = 0; tick < 14; tick++) {
      walking.step({ dy: -1 });
      sprinting.step({ dx: -1, sprint: true });
      walkTravel = Math.max(walkTravel, walking.athlete.x - walkStart);
      sprintTravel = Math.max(sprintTravel, sprinting.athlete.x - sprintStart);
    }
    expect(walkTravel).toBe(0);
    expect(sprintTravel).toBe(0);
    expect(sprinting.athlete.vx).toBeCloseTo(-333.7);

    const beforeBrake = sprinting.athlete.x;
    for (let tick = 1; tick <= 5; tick++) {
      const previous = sprinting.speed();
      sprinting.step();
      expect(sprinting.speed()).toBeLessThan(previous);
    }
    expect(sprinting.speed()).toBe(0);
    expect(beforeBrake - sprinting.athlete.x).toBeCloseTo(8.91, 2);
    if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
      console.log('SIR-244 ' + JSON.stringify({ walkTravel, sprintTravel, sprintBrake: beforeBrake - sprinting.athlete.x }));
    }
  });
});

describe('SIR-245: condução por toques', () => {
  function dribble(x = 400, y = 350) {
    const state = createInitialMatchState('sir-245', 'pvp_1v1', 5);
    state.phase = 'playing';
    const owner = state.athletes.find(({ id }) => id === 'blue_ATA')!;
    Object.assign(owner, { x, y });
    Object.assign(state.ball, { x, y, ownerId: owner.id, lastTouchTeam: owner.team });
    const gap = () => Math.hypot(state.ball.x - owner.x, state.ball.y - owner.y);
    const step = (input: Partial<PlayerInput> = {}) => stepMatch(state, { [owner.id]: input }, FIXED_DT);
    return { state, owner, gap, step };
  }

  it('alonga o toque no sprint e permite que um adversário dispute a bola exposta sem carrinho', () => {
    const walk = dribble();
    const run = dribble();
    let walkMax = 0;
    let runMax = 0;
    for (let tick = 0; tick < 30; tick++) {
      walk.step({ dx: 1 });
      run.step({ dx: 1, sprint: true });
      walkMax = Math.max(walkMax, walk.gap());
      runMax = Math.max(runMax, run.gap());
    }
    expect(runMax).toBeGreaterThan(walkMax + 8);
    expect(runMax).toBeGreaterThan(26);
    expect(run.state.ball.ownerId).toBe(run.owner.id);

    for (let tick = 0; run.gap() <= 28 && tick < 30; tick++) run.step({ dx: 1, sprint: true });
    expect(run.gap()).toBeGreaterThan(28);
    const defender = run.state.athletes.find(({ id }) => id === 'white_DEF')!;
    Object.assign(defender, { x: run.state.ball.x, y: run.state.ball.y });
    run.step({ dx: 1, sprint: true });
    expect(run.state.ball.ownerId).toBe(defender.id);
    expect(run.state.ball.lastTouchTeam).toBe('white');

    if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
      console.log('SIR-245 ' + JSON.stringify({ walkMax, runMax }));
    }
  });

  it('amortece ao parar e volta a conduzir com um toque no alcance', () => {
    const { state, owner, gap, step } = dribble();
    for (let tick = 0; tick < 16; tick++) step({ dx: 1 });
    for (let tick = 0; tick < 10; tick++) step();
    expect(owner.vx).toBe(0);
    expect(state.ball.vx).toBe(0);
    expect(state.ball.ownerId).toBe(owner.id);
    expect(gap()).toBeLessThan(26);
    const stopGap = gap();
    const stoppedX = state.ball.x;
    step();
    expect(state.ball.x).toBe(stoppedX);
    step({ dx: 1 });
    expect(state.ball.x).toBeGreaterThan(stoppedX);

    if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
      console.log('SIR-245 ' + JSON.stringify({ stopGap, stoppedX }));
    }
  });

  it('deixa o toque longo rolar fora de alcance e permite recuperar a posse', () => {
    const { state, owner, gap, step } = dribble(400, 240);
    for (let tick = 0; gap() <= 30 && tick < 30; tick++) step({ dx: 1, sprint: true });
    expect(gap()).toBeGreaterThan(30);
    const beforeStop = state.ball.x;
    for (let tick = 0; state.ball.ownerId !== null && tick < 90; tick++) step();
    expect(state.ball.x).toBeGreaterThan(beforeStop);
    expect(state.ball.ownerId).toBeNull();
    expect(state.ball.lastTouchTeam).toBe('blue');
    expect(state.ball.dribble).toBeUndefined();
    for (let tick = 0; state.ball.ownerId !== owner.id && tick < 90; tick++) step({ dx: 1, sprint: true });
    expect(state.ball.ownerId).toBe(owner.id);
    expect(gap()).toBeLessThanOrEqual(26);
  });

  it('mantém a bola contínua ao inverter o sprint', () => {
    const { state, step } = dribble();
    for (let tick = 0; tick < 12; tick++) step({ dx: 1, sprint: true });
    for (let tick = 0; tick < 20; tick++) {
      const { x, y } = state.ball;
      step({ dx: -1, sprint: true });
      expect(Math.hypot(state.ball.x - x, state.ball.y - y)).toBeLessThan(8);
    }
  });

  it('respeita o paredão, a linha de fundo e o reinício', () => {
    const wall = dribble(400, 20);
    for (let tick = 0; wall.state.ball.vy <= 0 && tick < 30; tick++) wall.step({ dy: -1, sprint: true });
    expect(wall.state.ball.y).toBeGreaterThanOrEqual(10);
    expect(wall.state.ball.vy).toBeGreaterThan(0);
    expect(wall.state.phase).toBe('playing');

    const end = dribble(PITCH_WIDTH - 20, 120);
    for (let tick = 0; end.state.phase === 'playing' && tick < 60; tick++) end.step({ dx: 1, sprint: true });
    expect(end.state.phase).toBe('goal_kick');
    expect(end.state.setPieceTeam).toBe('white');
    expect(end.state.ball.ownerId).toBeNull();
    expect(end.state.ball.lastTouchTeam).toBe('blue');
    expect(end.state.ball.dribble).toBeUndefined();
    resetPositionsForKickoff(end.state);
    expect(end.state.ball).toMatchObject({ x: PITCH_WIDTH / 2, ownerId: null, vx: 0, lastTouchTeam: null });
  });
});

describe('SIR-246: direção e cone do passe', () => {
  it.each([1, -1] as const)('respeita passe explícito para trás (sentido de ataque: %i)', (side) => {
    const state = createInitialMatchState('sir-246-back', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.attackSideFlipped = side === -1;
    resetPositionsForKickoff(state);
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 600, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 600 - side * 100, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_S')!, { x: 600 - side * 80, y: 280 });
    Object.assign(state.ball, { x: 600, y: 350, ownerId: 'blue_ATA' });
    stepMatch(state, { blue_ATA: { dx: side === 1 ? -1 : 1, pass: true } }, FIXED_DT);
    expect(state.ball.vx * side).toBeLessThan(0);
    expect(state.ball.vy).toBe(0);
    for (let tick = 0; state.ball.ownerId === null && tick < 30; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.ownerId).toBe('blue_ALA_N');
  });

  it.each([-1, 1] as const)('prioriza o lado comandado entre dois colegas elegíveis (dy: %i)', (dy) => {
    const state = createInitialMatchState('sir-246-side', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 500, y: 320 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_S')!, { x: 500, y: 380 });
    Object.assign(state.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });

    stepMatch(state, { blue_ATA: { dx: 1, dy, pass: true } }, FIXED_DT);
    expect(Math.abs(state.ball.vy / state.ball.vx)).toBeCloseTo(0.3);
    for (let tick = 0; state.ball.ownerId === null && tick < 30; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.ownerId).toBe(dy === -1 ? 'blue_ALA_N' : 'blue_ALA_S');
  });

  it('ajusta a força para um passe ao pé mais longo', () => {
    const state = createInitialMatchState('sir-246-range', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 700, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'white_ATA')!, { y: 450 });
    Object.assign(state.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });

    stepMatch(state, { blue_ATA: { pass: true } }, FIXED_DT);
    for (let tick = 0; state.ball.ownerId === null && tick < 75; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.ownerId).toBe('blue_ALA_N');
    expect(state.ball.y).toBe(350);
  });

  it('limita a antecipação de quem corre contra o paredão', () => {
    const state = createInitialMatchState('sir-246-wall', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 100 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 500, y: 28 });
    Object.assign(state.ball, { x: 400, y: 100, ownerId: 'blue_ATA' });
    const runner = { dy: -1, sprint: true } as const;

    stepMatch(state, { blue_ATA: { dx: 1, dy: -1, pass: true }, blue_ALA_N: runner }, FIXED_DT);
    expect(state.ball.vy / state.ball.vx).toBeCloseTo(-0.84);
    for (let tick = 0; state.ball.ownerId === null && tick < 30; tick++) {
      stepMatch(state, { blue_ALA_N: runner }, FIXED_DT);
    }
    expect(state.ball.ownerId).toBe('blue_ALA_N');
    expect(state.ball.y).toBeGreaterThan(10);
  });

  it('mantém a direção livre quando os colegas estão fora do cone', () => {
    const state = createInitialMatchState('sir-246-free', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 600, y: 350 });
    Object.assign(state.ball, { x: 600, y: 350, ownerId: 'blue_ATA' });
    stepMatch(state, { blue_ATA: { dx: 1, pass: true } }, FIXED_DT);
    expect(state.ball.vx).toBeGreaterThan(400);
    expect(state.ball.vy).toBe(0);
  });
});

describe('SIR-247: primeiro domínio', () => {
  function incomingBall(vx = 300, z = 0, vz = 0) {
    const state = createInitialMatchState('sir-247', 'pvp_1v1', 5);
    state.phase = 'playing';
    const receiver = state.athletes.find(({ id }) => id === 'blue_ALA_N')!;
    Object.assign(receiver, { x: 500, y: 220 });
    Object.assign(state.ball, { x: 473, y: 220, z, vx, vz, lastTouchTeam: 'blue' });
    const step = (input: Partial<PlayerInput> = {}) => stepMatch(state, { [receiver.id]: input }, FIXED_DT);
    return { state, receiver, step };
  }

  it('amortece no contato dentro do tick sem mudar a posição para o pé', () => {
    const { state, receiver, step } = incomingBall();
    step();
    expect(state.ball.ownerId).toBe(receiver.id);
    expect(state.ball.x).toBeCloseTo(474);
    expect(state.ball.vx).toBe(0);
    expect(state.ball.reception).toMatchObject({ kind: 'cushioned', athleteId: receiver.id });
  });

  it('orienta o primeiro toque para a direção lateral comandada', () => {
    const { state, receiver, step } = incomingBall();
    step({ dy: -1 });
    expect(state.ball.ownerId).toBe(receiver.id);
    expect(state.ball.vx).toBeCloseTo(0);
    expect(state.ball.vy).toBeLessThan(-80);
    expect(state.ball.reception).toMatchObject({ kind: 'oriented' });
    const y = state.ball.y;
    step();
    expect(state.ball.y).toBeLessThan(y);
  });

  it('deixa o passe forte contra o movimento escapar e rolar para fora do alcance', () => {
    const { state, receiver, step } = incomingBall(750);
    step({ dx: -1 });
    expect(state.ball.ownerId).toBeNull();
    expect(state.ball.reception).toMatchObject({ kind: 'loose', athleteId: receiver.id });
    const contactX = state.ball.x;
    for (let tick = 0; tick < 6; tick++) step();
    expect(state.ball.ownerId).toBeNull();
    expect(state.ball.x).toBeGreaterThan(contactX + 20);
    expect(state.ball.lastTouchTeam).toBe('blue');
  });

  it('só permite tocar no lançamento quando ele desce à altura alcançável', () => {
    const { state, receiver, step } = incomingBall(300, 42, -180);
    step();
    expect(state.ball.ownerId).toBeNull();
    expect(state.ball.x).toBeGreaterThan(474);
    expect(state.ball.z).toBeGreaterThan(28);
    for (let tick = 0; tick < 10 && state.ball.ownerId === null; tick++) step();
    expect(state.ball.ownerId).toBe(receiver.id);
    expect(state.ball.reception?.contactHeight).toBeCloseTo(28);
  });

  it('permite que o goleiro amorteça dentro da área sem tomar o cursor', () => {
    const { state, step } = incomingBall();
    const keeper = state.athletes.find(({ id }) => id === 'blue_GK')!;
    Object.assign(keeper, { x: 80, y: 350 });
    Object.assign(state.ball, { x: 79, y: 350, vx: -300, lastTouchTeam: 'white' });
    step();
    expect(state.ball.ownerId).toBe(keeper.id);
    expect(state.ball.reception?.kind).toBe('cushioned');
    expect(state.athletes.find((athlete) => athlete.team === 'blue' && athlete.isControlled)?.id).toBe('blue_ATA');
  });

  it('só admite um resultado com dois carrinhos sobre a bola livre', () => {
    for (const reverse of [false, true]) {
      const { state, receiver, step } = incomingBall();
      const defender = state.athletes.find(({ id }) => id === 'white_DEF')!;
      Object.assign(state.ball, { vx: 0, x: 490, lastTouchTeam: 'white' });
      Object.assign(defender, { x: 500, y: 220, tackleTimer: 0.2 });
      receiver.tackleTimer = 0.2;
      if (reverse) state.athletes.reverse();
      step();
      expect(state.ball.ownerId).toBe(defender.id);
      expect(state.ball.reception?.athleteId).toBe(defender.id);
      expect(state.ball.lastTouchTeam).toBe('white');
      expect(receiver.x).toBe(500);
      expect(defender.x).toBe(500);
    }
  });

  it('permite domínio após a bola rebater no paredão', () => {
    const { state, receiver, step } = incomingBall();
    Object.assign(receiver, { x: 500, y: 40 });
    Object.assign(state.ball, { x: 500, y: 12, vx: 0, vy: -300 });
    step();
    expect(state.ball.y).toBe(10);
    expect(state.ball.vy).toBeGreaterThan(0);
    expect(state.ball.ownerId).toBeNull();
    for (let tick = 0; tick < 10 && state.ball.ownerId === null; tick++) step();
    expect(state.ball.ownerId).toBe(receiver.id);
    expect(state.ball.reception?.kind).toBe('cushioned');
  });

  it('resolve primeiro o atleta alcançado pela trajetória, inclusive com ordem invertida', () => {
    for (const reverse of [false, true]) {
      const { state, receiver, step } = incomingBall(540);
      const defender = state.athletes.find(({ id }) => id === 'white_DEF')!;
      Object.assign(defender, { x: 505, y: 220 });
      if (reverse) state.athletes.reverse();
      step();
      expect(state.ball.ownerId).toBe(receiver.id);
      expect(state.ball.x).toBeCloseTo(474);
      expect(state.ball.reception?.athleteId).toBe(receiver.id);
    }
  });
});

describe('SIR-249: apoio e cobertura no 5x5', () => {
  it.each([false, true])('abre uma linha de tabela e mantém a cobertura (espelhado: %s)', (mirrored) => {
    const state = createInitialMatchState('sir-249', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.attackSideFlipped = mirrored;
    resetPositionsForKickoff(state);
    const side = mirrored ? -1 : 1;
    const x = (value: number) => mirrored ? PITCH_WIDTH - value : value;
    const player = (id: string) => state.athletes.find((athlete) => athlete.id === id)!;
    Object.assign(player('blue_ATA'), { x: x(400), y: 350 });
    Object.assign(player('blue_ALA_N'), { x: x(430), y: 405 });
    Object.assign(player('white_DEF'), { x: x(438), y: 350 });
    Object.assign(state.ball, { x: x(400), y: 350, ownerId: 'blue_ATA' });

    const attacking = computeAiInputs(state, 'blue', true);
    expect(attacking.blue_ATA).toBeUndefined();
    expect(attacking.blue_ALA_N.dy).toBe(1);
    expect(attacking.blue_ALA_S.dy).not.toBe(-1);

    stepMatch(state, { ...attacking, blue_ATA: { dx: side, dy: 1, pass: true } }, FIXED_DT);
    expect(state.ball.passFlight?.receiverId).toBe('blue_ALA_N');
    Object.assign(player('white_DEF'), { y: 315 });
    const afterPass = computeAiInputs(state, 'blue', true);
    expect(afterPass.blue_ALA_N).toBeUndefined();
    expect(afterPass.blue_ATA.dx).toBe(side);
    expect(afterPass.blue_ATA.dy).toBe(0);

    Object.assign(player('white_DEF'), { x: x(415), y: 378 });
    const defending = computeAiInputs(state, 'white', false);
    expect(defending.white_DEF.dy).toBe(-1);
    expect(defending.white_ALA_N.dy).not.toBe(1);
    for (let tick = 0; tick < 12 && !state.ball.reception; tick++) {
      stepMatch(state, computeAiInputs(state, 'white', false), FIXED_DT);
    }
    expect(state.ball.reception?.athleteId).toBe('white_DEF');
  });
});

describe('SIR-248: validade do comando preparado', () => {
  it('preserva a escolha manual mesmo quando o receptor domina normalmente', () => {
    const state = createInitialMatchState('sir-248-manual', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 500, y: 350 });
    Object.assign(state.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });
    stepMatch(state, { blue_ATA: { pass: true } }, FIXED_DT);
    stepMatch(state, { blue_ALA_N: { pass: true } }, FIXED_DT);
    stepMatch(state, { blue_ALA_N: { switchPlayer: true } }, FIXED_DT);
    const active = () => state.athletes.find(({ team, isControlled }) => team === 'blue' && isControlled)?.id;
    expect(active()).toBe('blue_ATA');
    for (let tick = 0; state.ball.ownerId === null && tick < 30; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.ownerId).toBe('blue_ALA_N');
    expect(state.ball.reception?.firstTime).toBeUndefined();
    expect(active()).toBe('blue_ATA');
  });

  it('expira o comando adiantado num passe longo e apenas domina ao chegar', () => {
    const state = createInitialMatchState('sir-248-expire', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 700, y: 350 });
    Object.assign(state.athletes.find(({ id }) => id === 'white_ATA')!, { y: 450 });
    Object.assign(state.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });
    stepMatch(state, { blue_ATA: { pass: true } }, FIXED_DT);
    stepMatch(state, { blue_ALA_N: { shootCharge: 1 } }, FIXED_DT);
    expect(state.ball.passFlight?.prepared?.kind).toBe('shot');
    for (let tick = 0; tick < 19; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.passFlight?.prepared).toBeUndefined();
    for (let tick = 0; state.ball.ownerId === null && tick < 60; tick++) stepMatch(state, {}, FIXED_DT);
    expect(state.ball.ownerId).toBe('blue_ALA_N');
    expect(state.ball.reception?.firstTime).toBeUndefined();
    expect(state.ball.vx).toBe(0);
  });
});

describe('SIR-242: lances de referência a 60 Hz', () => {
  const cases = ['passe ao pé', 'ala correndo', 'tabela A–B–A', 'giro de 90°', 'disputa', 'lançamento'] as const;
  type Play = typeof cases[number];

  function replay(play: Play, mirrored: boolean, reverseAthletes = false, intercept = false) {
    const state = createInitialMatchState('sir-242', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.attackSideFlipped = mirrored;
    resetPositionsForKickoff(state);
    if (reverseAthletes) state.athletes.reverse();
    const direction = mirrored ? -1 : 1;
    const orientX = (x: number) => mirrored ? PITCH_WIDTH - x : x;
    const passer = state.athletes.find((a) => a.id === 'blue_ATA')!;
    const receiver = state.athletes.find((a) => a.id === 'blue_ALA_N')!;
    const defender = state.athletes.find((a) => a.id === 'white_DEF')!;
    const receiverX = play === 'lançamento' ? 680 : 500;
    Object.assign(passer, { x: orientX(400), y: 350 });
    Object.assign(receiver, { x: orientX(receiverX), y: 350 });
    Object.assign(defender, intercept
      ? { x: orientX(454), y: 311 }
      : { x: orientX(500), y: play === 'disputa' ? 350 : 475 });
    state.ball.ownerId = passer.id;
    Object.assign(state.ball, { x: passer.x, y: passer.y });

    let firstContactTick: number | undefined;
    const frames: Array<{
      tick: number;
      inputs: Record<string, Partial<PlayerInput>>;
      ball: BallState;
      controlled: string | undefined;
      receiver: { x: number; y: number };
      velocity: { x: number; y: number };
    }> = [];
    for (let tick = 1; tick <= 90; tick++) {
      const inputs: Record<string, Partial<PlayerInput>> = {};
      if (play === 'giro de 90°') {
        inputs[passer.id] = tick < 7 ? { dx: direction, sprint: true } : { dy: -1, sprint: true };
      } else if (tick === 1) {
        inputs[passer.id] = play === 'lançamento' ? { lob: true } : { pass: true };
      }
      if (play === 'ala correndo') inputs[receiver.id] = { dy: -1, sprint: true };
      if (play === 'tabela A–B–A') {
        if (tick === 5) {
          const controlled = state.athletes.find((a) => a.team === 'blue' && a.isControlled)!;
          inputs[controlled.id] = { pass: true };
        }

      }

      const before = state.ball.ownerId;
      stepMatch(state, inputs, FIXED_DT);
      const owner = state.ball.ownerId;
      if ((before === null && owner !== null) || state.ball.reception?.tick === state.tick) firstContactTick ??= tick;
      frames.push({
        tick,
        inputs,
        ball: structuredClone(state.ball),
        controlled: state.athletes.find((a) => a.team === 'blue' && a.isControlled)?.id,
        receiver: { x: receiver.x, y: receiver.y },
        velocity: { x: passer.vx, y: passer.vy },
      });
    }

    const events = frames.filter((frame, i) =>
      frame.ball.ownerId !== (i === 0 ? passer.id : frames[i - 1].ball.ownerId)
      || frame.controlled !== (frames[i - 1]?.controlled ?? passer.id)
      || frame.ball.reception?.tick === frame.tick
      || (play !== 'giro de 90°' && Object.keys(frame.inputs).some((id) => frame.inputs[id].pass || frame.inputs[id].lob))
      || (play === 'giro de 90°' && [1, 6, 7, 8, 9, 14].includes(frame.tick)),
    );
    return { frames, events, firstContactTick, peakZ: Math.max(...frames.map(({ ball }) => ball.z)) };
  }

  it.each([false, true])('SIR-246: o defensor intercepta o mesmo passe em corrida (espelhado: %s)', (mirrored) => {
    const result = replay('ala correndo', mirrored, false, true);
    expect(result.frames[0].ball).toEqual(replay('ala correndo', mirrored).frames[0].ball);
    const contact = result.frames.find(({ tick }) => tick === result.firstContactTick);
    expect(contact?.ball.ownerId).toBe('white_DEF');
    expect(contact?.ball.lastTouchTeam).toBe('white');
    if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
      console.log('SIR-246 ' + JSON.stringify({ mirrored, firstContactTick: result.firstContactTick, contact }));
    }
  });

  it.each(cases)('%s produz o mesmo traço quando repetido em cada lado', (play) => {
    for (const mirrored of [false, true]) {
      const result = replay(play, mirrored);
      expect(replay(play, mirrored)).toEqual(result);
      expect(result.frames).toHaveLength(90);
      expect(result.frames.every(({ ball }) => Number.isFinite(ball.x + ball.y + ball.z))).toBe(true);

      if (play === 'passe ao pé' || play === 'ala correndo') {
        const contact = result.frames.find(({ tick }) => tick === result.firstContactTick);
        expect(contact?.ball.ownerId).toBe('blue_ALA_N');
        expect(contact?.controlled).toBe('blue_ALA_N');
        if (play === 'passe ao pé') {
          expect(contact?.ball.y).toBe(350);
        } else {
          expect(contact?.receiver.y).toBeLessThan(310);
          expect(contact!.ball.y).toBeLessThan(contact!.receiver.y);
          expect(result.frames[0].ball.vy).toBeLessThan(-100);
        }
      }

      if (play === 'tabela A–B–A') {
        expect(result.frames[0].controlled).toBe('blue_ALA_N');
        const contact = result.frames.find(({ tick }) => tick === result.firstContactTick);
        expect(contact?.ball.reception).toMatchObject({ athleteId: 'blue_ALA_N', firstTime: 'pass' });
        expect(contact?.ball.ownerId).toBeNull();
        expect((contact?.ball.vx ?? 0) * (mirrored ? -1 : 1)).toBeLessThan(-500);
        expect(result.frames.slice(contact!.tick).some(({ ball }) => ball.ownerId === 'blue_ATA')).toBe(true);
      }

      if (play === 'giro de 90°') {
        const before = result.frames[5];
        const after = result.frames[6];
        expect(Math.abs(after.velocity.x)).toBe(0);
        expect(after.velocity.y).toBeLessThan(0);
        expect(Math.hypot(after.ball.x - before.ball.x, after.ball.y - before.ball.y)).toBeLessThan(4);
        expect(after.ball.vy).toBe(0);
        expect(result.frames[8].ball.vy).toBeLessThan(0);
        expect(result.frames[13].ball.ownerId).toBe('blue_ATA');
        for (let i = 6; i < result.frames.length; i++) {
          const previous = result.frames[i - 1].ball;
          const current = result.frames[i].ball;
          expect(Math.hypot(current.x - previous.x, current.y - previous.y)).toBeLessThan(8);
        }
      }

      const reversed = play === 'disputa' || play === 'lançamento' ? replay(play, mirrored, true) : null;
      if (reversed) expect(reversed).toEqual(result);
      if (play === 'disputa') {
        const contact = result.frames.find(({ tick }) => tick === result.firstContactTick);
        expect(contact?.ball.ownerId).toBe('blue_ALA_N');
      }
      if (play === 'lançamento') {
        const contact = result.frames.find(({ tick }) => tick === result.firstContactTick);
        expect(contact?.ball.ownerId).toBe('blue_ALA_N');
        expect(contact?.ball.reception?.contactHeight).toBeGreaterThan(0);
        expect(contact?.ball.reception?.contactHeight).toBeLessThanOrEqual(28);
        expect(result.frames[20].ball.z).toBeGreaterThan(28);
        expect(result.frames[20].ball.ownerId).toBeNull();
      }

      if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
        const { events, firstContactTick, peakZ } = result;
        console.log('SIR-242 ' + JSON.stringify({
          play, mirrored, events, firstContactTick: firstContactTick ?? null, peakZ, reversedEvents: reversed?.events,
        }));
      }
    }
  });
});

it('SIR-255: a carga aumenta a velocidade do passe', () => {
  const passSpeed = (passCharge: number) => {
    const state = createInitialMatchState('charged-pass', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.ball, { ownerId: 'blue_ATA', x: 520, y: 350 });
    stepMatch(state, { blue_ATA: { pass: true, passCharge, dx: 1 } }, FIXED_DT);
    expect(state.contacts.map(({ kind }) => kind)).toEqual(['pass']);
    return Math.hypot(state.ball.vx, state.ball.vy);
  };
  expect(passSpeed(1)).toBeGreaterThan(passSpeed(0.5));
  expect(passSpeed(0.5)).toBeGreaterThan(passSpeed(0.2));
});

it.each([false, true])('SIR-257: chute colocado distinto na longa distância (%s)', (mirrored) => {
  const fire = (placedShot = false) => {
    const state = createInitialMatchState('long-shot', 'pvp_1v1', 5);
    state.phase = 'playing';
    state.attackSideFlipped = mirrored;
    const x = mirrored ? 680 : 520;
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x, y: 310 });
    Object.assign(state.ball, { ownerId: 'blue_ATA', x, y: 310 });
    stepMatch(state, { blue_ATA: { shootCharge: 1, dx: mirrored ? -1 : 1, placedShot } }, FIXED_DT);
    expect(state.contacts.map(({ kind }) => kind)).toEqual(['shot']);
    return state.ball;
  };
  const driven = fire();
  const placed = fire(true);
  expect(Math.abs(driven.vx)).toBeGreaterThan(1000);
  expect(placed.vz).toBeGreaterThan(driven.vz);
  expect(Math.abs(placed.vx)).toBeLessThan(Math.abs(driven.vx));
  expect(placed.vy).toBeGreaterThan(driven.vy);
});

it('SIR-258: Super Cancel mantém o cursor e cancela o chute de primeira', () => {
  const state = createInitialMatchState('super-cancel', 'pvp_1v1', 5);
  state.phase = 'playing';
  const receiver = state.athletes.find(({ id }) => id === 'blue_ATA')!;
  receiver.isControlled = true;
  Object.assign(state.ball, {
    x: receiver.x + 75, y: receiver.y, vx: -400, ownerId: null,
    passFlight: {
      team: 'blue', passerId: 'blue_DEF', receiverId: receiver.id,
      passerX: 200, passerY: 350, targetX: receiver.x + 50, targetY: receiver.y,
      expiresAtTick: 60, prepared: { kind: 'shot', dx: 1, dy: 0, charge: 1, expiresAtTick: 18 },
    },
  });
  const startX = receiver.x;
  stepMatch(state, { [receiver.id]: { sprint: true, superCancel: true } }, FIXED_DT);
  expect(receiver.x).toBe(startX);
  expect(receiver.isControlled).toBe(true);
  expect(state.ball.passFlight?.prepared).toBeUndefined();
});

it('SIR-258: a finta muda o eixo sem soltar a bola', () => {
  const state = createInitialMatchState('fake-shot', 'pvp_1v1', 5);
  state.phase = 'playing';
  const athlete = state.athletes.find(({ id }) => id === 'blue_ATA')!;
  Object.assign(athlete, { vx: 235, vy: 0 });
  Object.assign(state.ball, { ownerId: athlete.id, x: athlete.x, y: athlete.y });
  stepMatch(state, { [athlete.id]: { shootCharge: 1, fakeShot: true, dy: -1 } }, FIXED_DT);
  expect(state.contacts.some(({ kind }) => kind === 'shot' || kind === 'pass')).toBe(false);
  expect(state.ball.ownerId).toBe(athlete.id);
  expect(athlete.vy).toBeLessThan(0);
});

it.each([1, -1])('SIR-259: dois marcadores pressionam mantendo o cursor (%i)', (side) => {
  const state = createInitialMatchState('press', 'pvp_1v1', 5);
  state.phase = 'playing';
  const controlled = state.athletes.find(a => a.id === 'blue_ATA')!;
  const second = state.athletes.find(a => a.id === 'blue_DEF')!;
  const opponent = state.athletes.find(a => a.id === 'white_ATA')!;
  Object.assign(controlled, { x: 600 - 85 * side, y: 350 });
  Object.assign(second, { x: 600 - 75 * side, y: 355 });
  Object.assign(opponent, { x: 600, y: 350 });
  Object.assign(state.ball, { x: 600, y: 350, ownerId: opponent.id });
  stepMatch(state, { blue_ATA: { pressure: true, secondPressure: true } }, FIXED_DT);
  expect(controlled.vx * side).toBeGreaterThan(0);
  expect(second.vx * side).toBeGreaterThan(0);
  expect(controlled.isControlled).toBe(true);
  expect(second.isControlled).toBe(false);
  stepMatch(state, {}, FIXED_DT);
  expect(Math.abs(controlled.vx)).toBe(0);
  expect(Math.abs(second.vx)).toBe(0);
});

it.each([false, true])('SIR-260: pune carrinho por trás com cartão e falta (%s)', (reverse) => {
  const state = createInitialMatchState('foul', 'pvp_1v1', 5, { officiated: true });
  state.phase = 'playing';
  const victim = state.athletes.find(a => a.id === 'blue_ATA')!;
  const offender = state.athletes.find(a => a.id === 'white_ATA')!;
  Object.assign(offender, { x: victim.x - 30, y: victim.y, vx: 460, tackleTimer: 0.2 });
  Object.assign(state.ball, { x: victim.x + 12, y: victim.y, ownerId: victim.id });
  if (reverse) state.athletes.reverse();
  stepMatch(state, {}, FIXED_DT);
  expect(state.phase).toBe('free_kick');
  expect(state.lastCard).toMatchObject({ athleteId: offender.id, color: 'yellow' });
  expect(state.setPieceTeam).toBe(victim.team);

  state.phase = 'playing';
  Object.assign(offender, { x: victim.x - 30, y: victim.y, vx: 460, tackleTimer: 0.2 });
  Object.assign(state.ball, { x: victim.x + 12, y: victim.y, ownerId: victim.id });
  stepMatch(state, {}, FIXED_DT);
  expect(state.lastCard).toMatchObject({ athleteId: offender.id, color: 'red' });
  resetPositionsForKickoff(state);
  expect(state.athletes.some(athlete => athlete.id === offender.id)).toBe(false);
});

it('SIR-261: condição reproduzível e atributos fortes mudam corrida e chute', () => {
  const first = createInitialMatchState('profiles', 'pvp_1v1', 5, { conditionSeed: 17 });
  const second = createInitialMatchState('profiles', 'pvp_1v1', 5, { conditionSeed: 17 });
  expect(first.athletes.map(a => a.profile)).toEqual(second.athletes.map(a => a.profile));
  const player = first.athletes.find(a => a.id === 'blue_ATA')!;
  expect(player.profile).toMatchObject({ topSpeed: expect.any(Number), shotPower: expect.any(Number) });
  const before = player.profile;
  resetPositionsForKickoff(first);
  expect(first.athletes.find(a => a.id === player.id)?.profile).toEqual(before);

  const shoot = (shotPower: number) => {
    const state = createInitialMatchState('shot-profile', 'pvp_1v1', 5, { conditionSeed: 17 });
    state.phase = 'playing';
    const athlete = state.athletes.find(a => a.id === 'blue_ATA')!;
    athlete.profile = { balance: 75, topSpeed: 75, shotPower, condition: 0 };
    Object.assign(state.ball, { x: athlete.x, y: athlete.y, ownerId: athlete.id });
    stepMatch(state, { blue_ATA: { shootCharge: 1, dx: 1 } }, FIXED_DT);
    return state.ball.vx;
  };
  expect(shoot(94)).toBeGreaterThan(shoot(75) * 1.2);
});

it('SIR-261: velocidade de corrida e resistência ao contato aumentam com o perfil', () => {
  const challenge = (attribute: number) => {
    const state = createInitialMatchState('balance', 'pvp_1v1', 5);
    state.phase = 'playing';
    const runner = state.athletes.find(a => a.id === 'blue_ATA')!;
    const defender = state.athletes.find(a => a.id === 'white_ATA')!;
    runner.profile = { balance: attribute, topSpeed: attribute, shotPower: 75, condition: 0 };
    Object.assign(runner, { x: 500, y: 300, vx: 330 });
    Object.assign(defender, { x: 547, y: 300 });
    Object.assign(state.ball, {
      x: 535, y: 300, ownerId: runner.id, dribble: { distanceSinceTouch: 0 },
    });
    stepMatch(state, { blue_ATA: { dx: 1, sprint: true } }, FIXED_DT);
    return { owner: state.ball.ownerId, speed: runner.vx };
  };
  const normal = challenge(75);
  const strong = challenge(94);
  expect(normal.owner).toBe('white_ATA');
  expect(strong.owner).toBe('blue_ATA');
  expect(strong.speed).toBeGreaterThan(normal.speed);
});

it.each([
  { officiated: true, lateral: false, foul: false },
  { officiated: true, lateral: true, foul: true },
  { officiated: false, lateral: true, foul: false },
])('SIR-260: distingue contato frontal e lateral ($officiated, $lateral)', ({ officiated, lateral, foul }) => {
  const state = createInitialMatchState('slide', 'pvp_1v1', 5, { officiated });
  state.phase = 'playing';
  const victim = state.athletes.find(a => a.id === 'blue_ATA')!;
  const offender = state.athletes.find(a => a.id === 'white_ATA')!;
  Object.assign(offender, {
    x: victim.x + (lateral ? 0 : 35),
    y: victim.y + (lateral ? 35 : 0),
    vx: lateral ? 0 : -460,
    vy: lateral ? -460 : 0,
    tackleTimer: 0.2,
  });
  Object.assign(state.ball, { x: victim.x + 12, y: victim.y, ownerId: victim.id });
  stepMatch(state, {}, FIXED_DT);
  expect(state.lastCard?.color).toBe(foul ? 'yellow' : undefined);
  expect(state.phase).toBe(foul ? 'free_kick' : 'playing');
  if (foul) {
    const awarded = state.ball.lastTouchTeam;
    stepMatch(state, { [victim.id]: { pass: true } }, FIXED_DT);
    expect(state.phase).toBe('playing');
    expect(state.ball.lastTouchTeam).toBe(awarded);
  }
});
