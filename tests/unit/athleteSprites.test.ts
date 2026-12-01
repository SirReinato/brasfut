import { describe, expect, it } from 'vitest';
import { getSpriteDirection, updateAthleteStride } from '../../src/game/AthleteSprites';

describe('sprites dos atletas', () => {
  it.each([
    [1, 0, 0, false], [1, 1, 1, false], [0, 1, 2, false], [-1, 1, 1, true],
    [-1, 0, 0, true], [-1, -1, 3, true], [0, -1, 4, false], [1, -1, 3, false],
  ])('seleciona a vista e o espelhamento para (%s, %s)', (x, y, row, mirrored) => {
    expect(getSpriteDirection(x, y)).toEqual({ row, mirrored });
  });

  it('avança a passada pela distância acumulada e reinicia ao parar', () => {
    const first = updateAthleteStride(undefined, 100, 100, true);
    expect(first.frame).toBe(0);
    const moving = updateAthleteStride(first, 121, 100, true);
    expect(moving.frame).toBe(2);
    const samePosition = updateAthleteStride(moving, 121, 100, true);
    expect(samePosition.frame).toBe(moving.frame);
    expect(updateAthleteStride(samePosition, 121, 100, false).frame).toBe(0);
  });

  it('trata reposicionamento como pose parada', () => {
    const initial = updateAthleteStride(undefined, 30, 50, true);
    expect(updateAthleteStride(initial, 800, 400, true).frame).toBe(0);
  });
});
