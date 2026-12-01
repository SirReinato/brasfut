import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GOAL_HEIGHT_Z,
  PAUSE_DEAD_BALL_TIMEOUT_SEC,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  SET_PIECE_TIMER_SEC,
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
    expect(state.setPieceTimer).toBe(SET_PIECE_TIMER_SEC);
  });

  it('marca tiro de meta quando o atacante manda para fora na linha de fundo', () => {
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
    state.ball.ownerId = ata.id;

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

  it('usa o novo comando para mirar o passe enquanto o corpo ainda gira', () => {
    const state = createInitialMatchState('sir-244-aim', 'pvp_1v1', 5);
    state.phase = 'playing';
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350, vx: 300 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 400, y: 250 });
    Object.assign(state.athletes.find(({ id }) => id === 'blue_ALA_S')!, { x: 500, y: 350 });
    state.ball.ownerId = 'blue_ATA';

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
    expect(walkTravel).toBeGreaterThan(0);
    expect(sprintTravel).toBeGreaterThan(walkTravel);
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

describe('SIR-242: lances de referência a 60 Hz', () => {
  const cases = ['passe ao pé', 'ala correndo', 'tabela A–B–A', 'giro de 90°', 'disputa', 'lançamento'] as const;
  type Play = typeof cases[number];

  function replay(play: Play, mirrored: boolean, reverseAthletes = false) {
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
    Object.assign(defender, { x: orientX(500), y: play === 'disputa' ? 350 : 475 });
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
        if (firstContactTick !== undefined && tick === firstContactTick + 1 && state.ball.ownerId === receiver.id) {
          inputs[receiver.id] = { dx: direction === 1 ? -1 : 1, pass: true };
        }
      }

      const before = state.ball.ownerId;
      stepMatch(state, inputs, FIXED_DT);
      const owner = state.ball.ownerId;
      if (before === null && owner !== null) firstContactTick ??= tick;
      frames.push({
        tick,
        inputs,
        ball: { ...state.ball },
        controlled: state.athletes.find((a) => a.team === 'blue' && a.isControlled)?.id,
        receiver: { x: receiver.x, y: receiver.y },
        velocity: { x: passer.vx, y: passer.vy },
      });
    }

    const events = frames.filter((frame, i) =>
      frame.ball.ownerId !== (i === 0 ? passer.id : frames[i - 1].ball.ownerId)
      || frame.controlled !== (frames[i - 1]?.controlled ?? passer.id)
      || (play !== 'giro de 90°' && Object.keys(frame.inputs).some((id) => frame.inputs[id].pass || frame.inputs[id].lob))
      || (play === 'giro de 90°' && [1, 6, 7, 8, 14].includes(frame.tick)),
    );
    return { frames, events, firstContactTick, peakZ: Math.max(...frames.map(({ ball }) => ball.z)) };
  }

  it.each(cases)('%s produz o mesmo traço quando repetido em cada lado', (play) => {
    for (const mirrored of [false, true]) {
      const result = replay(play, mirrored);
      expect(replay(play, mirrored)).toEqual(result);
      expect(result.frames).toHaveLength(90);
      expect(result.frames.every(({ ball }) => Number.isFinite(ball.x + ball.y + ball.z))).toBe(true);

      if (play === 'giro de 90°') {
        const before = result.frames[5];
        const after = result.frames[6];
        expect(Math.abs(after.velocity.x)).toBeGreaterThan(0);
        expect(after.velocity.y).toBeLessThan(0);
        expect(Math.hypot(after.ball.x - before.ball.x, after.ball.y - before.ball.y)).toBeLessThan(15);
      }

      const reversed = play === 'disputa' ? replay(play, mirrored, true) : null;
      if (reversed) expect(replay(play, mirrored, true)).toEqual(reversed);

      if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
        const { events, firstContactTick, peakZ } = result;
        console.log('SIR-242 ' + JSON.stringify({
          play, mirrored, events, firstContactTick: firstContactTick ?? null, peakZ, reversedEvents: reversed?.events,
        }));
      }
    }
  });
});
