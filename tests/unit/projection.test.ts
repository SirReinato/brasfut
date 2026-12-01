import { describe, expect, it, vi } from 'vitest';
import { interpolateBallPosition, PitchRenderer } from '../../src/game/PitchRenderer';
import { createInitialMatchState, toMatchSnapshot } from '../../src/shared/engine/physics';
import type { BallContactEvent } from '../../src/shared/types';
import { getSceneDepth, PitchProjection } from '../../src/game/PitchProjection';
import { GOAL_Y_MIN, GOAL_Y_MAX, PITCH_HEIGHT, PITCH_WIDTH } from '../../src/shared/constants';

it('SIR-250: percorre o ponto de contato na interpolação de mundo', () => {
  const state = createInitialMatchState('interpolacao', 'solo', 5);
  state.tick = 20;
  Object.assign(state.ball, { x: 100, y: 200, z: 0 });
  const previous = toMatchSnapshot(state);
  state.tick = 22;
  Object.assign(state.ball, { x: 102, y: 204, z: 0 });
  const current = toMatchSnapshot(state);
  const event: BallContactEvent = {
    sequence: 1, kind: 'shot', tick: 21, fraction: 0.5,
    x: 110, y: 200, z: 2, team: 'blue', athleteId: 'blue_ATA', controlledAthleteId: 'blue_ATA',
  };
  expect(interpolateBallPosition(previous, current, [event], 20.5)).toEqual({ x: 110, y: 200, z: 2 });
  expect(interpolateBallPosition(previous, current, [event], 21.25)).toEqual({ x: 106, y: 202, z: 1 });
  expect(interpolateBallPosition(previous, current, [event], 22)).toEqual({ x: 102, y: 204, z: 0 });
});

it('SIR-250: reproduz dois contatos uma vez mesmo quando o Canvas renderiza o snapshot outra vez', () => {
  const state = createInitialMatchState('contatos', 'solo', 5);
  state.phase = 'playing';
  const context = new Proxy({ canvas: { width: 1200, height: 700 } }, {
    get: (target, key) => key === 'canvas' ? target.canvas : () => undefined,
  });
  const canvas = { width: 1200, height: 700, getContext: () => context } as unknown as HTMLCanvasElement;
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    const renderer = new PitchRenderer(canvas, { draw: () => false });
    const played: string[] = [];
    const onContact = ({ kind }: BallContactEvent) => played.push(kind);
    renderer.pushSnapshot(toMatchSnapshot(state));
    state.tick = 2;
    const snapshot = toMatchSnapshot(state);
    const point = { x: 600, y: 350, z: 0, athleteId: 'blue_ATA', team: 'blue', controlledAthleteId: 'blue_ATA' } as const;
    const events = [
      { ...point, sequence: 1, kind: 'pass', tick: 1, fraction: 0.2 },
      { ...point, sequence: 2, kind: 'control', tick: 2, fraction: 0.65 },
    ] satisfies BallContactEvent[];
    renderer.pushSnapshot(snapshot, events);
    renderer.render(0, 'blue', onContact);
    expect(played).toEqual([]);
    clock.mockReturnValue(34);
    renderer.render(0, 'blue', onContact);
    renderer.pushSnapshot(snapshot, events);
    renderer.render(0, 'blue', onContact);
    expect(played).toEqual(['pass', 'control']);
  } finally {
    clock.mockRestore();
  }
});

describe('projeção da câmera lateral', () => {
  it('mantém simetria e comprime o lado distante', () => {
    const camera = new PitchProjection(1200, 700);
    const left = camera.project(400, 0);
    const right = camera.project(800, 0);
    expect((left.x + right.x) / 2).toBeCloseTo(600);
    expect(right.x).toBeGreaterThan(left.x);
    expect(camera.project(400, PITCH_HEIGHT).scale).toBeGreaterThan(left.scale);
    expect(camera.project(400, PITCH_HEIGHT).y).toBeGreaterThan(left.y);
  });

  it('mostra 75% da largura na lateral próxima', () => {
    const camera = new PitchProjection(1200, 700);
    expect(camera.project(150, PITCH_HEIGHT).x).toBeCloseTo(0);
    expect(camera.project(1050, PITCH_HEIGHT).x).toBeCloseTo(1200);
  });

  it('eleva a bola sem deslocar a sua âncora no gramado', () => {
    const camera = new PitchProjection(1200, 700);
    const ground = camera.project(700, 400);
    const lifted = camera.project(700, 400, 90);
    expect(lifted.x).toBe(ground.x);
    expect(lifted.y).toBeLessThan(ground.y);
    expect(camera.project(700, 400, 0)).toEqual(ground);
  });

  it('segue com zona morta e amortecimento', () => {
    const camera = new PitchProjection(1200, 700);
    camera.follow(600, 0);
    const original = camera.project(600, 350);
    camera.follow(625, 16);
    expect(camera.project(600, 350)).toEqual(original);
    camera.follow(1000, 16);
    const moved = camera.project(600, 350);
    expect(moved.x).toBeLessThan(original.x);
    expect(moved.x).toBeGreaterThan(new PitchProjection(1200, 700).project(450, 350).x);
  });

  it.each([[1280, 720], [1920, 1080], [366, 214]])(
    'preserva o enquadramento ao alterar o viewport para %sx%s',
    (width, height) => {
      const projection = new PitchProjection(width, height);
      const reference = new PitchProjection(1200, 700);
      projection.follow(900, 0);
      reference.follow(900, 0);
      for (const [x, y] of [[1200, 0], [1200, PITCH_HEIGHT], [825, 350]]) {
        const actual = projection.project(x, y);
        const expected = reference.project(x, y);
        expect(actual.x / width).toBeCloseTo(expected.x / 1200);
        expect(actual.y / height).toBeCloseTo(expected.y / 700);
      }
    },
  );

  it.each([0, PITCH_WIDTH])('enquadra os dois escanteios e os postes do fundo x=%s', end => {
    const camera = new PitchProjection(1200, 700);
    camera.follow(end, 0);
    for (const y of [0, PITCH_HEIGHT, GOAL_Y_MIN, GOAL_Y_MAX]) {
      const point = camera.project(end, y);
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(1200);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(700);
    }
  });
});

describe('profundidade da cena', () => {
  it('oculta um passe atrás do atleta e mostra o lançamento acima dele', () => {
    const feet = getSceneDepth(350);
    expect(getSceneDepth(320, 0)).toBeLessThan(feet);
    expect(getSceneDepth(320, 80)).toBeGreaterThan(feet);
  });

  it('mantém a bola na boca do gol entre o poste distante e o poste próximo', () => {
    const ball = getSceneDepth(350, 10);
    expect(getSceneDepth(GOAL_Y_MIN, 20)).toBeLessThan(ball);
    expect(getSceneDepth(GOAL_Y_MAX, 20)).toBeGreaterThan(ball);
  });
});
