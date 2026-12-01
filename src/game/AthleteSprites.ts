import type { TeamSide } from '../shared/types';

const FRAME_WIDTH = 48;
const FRAME_HEIGHT = 56;
const VIEWS_PER_TEAM = 5;
const FRAME_COUNT = 5;
const RUN_FRAMES = FRAME_COUNT - 1;
const DISTANCE_PER_FRAME = 18;
export const MAX_CONTINUOUS_STEP = 64;

const DIRECTIONS = [
  { row: 0, mirrored: false },
  { row: 1, mirrored: false },
  { row: 2, mirrored: false },
  { row: 1, mirrored: true },
  { row: 0, mirrored: true },
  { row: 3, mirrored: true },
  { row: 4, mirrored: false },
  { row: 3, mirrored: false },
] as const;

export function getSpriteDirection(dirX: number, dirY: number) {
  const octant = Math.round(Math.atan2(dirY, dirX) / (Math.PI / 4));
  return DIRECTIONS[(octant + DIRECTIONS.length) % DIRECTIONS.length];
}

export interface AthleteStride {
  x: number;
  y: number;
  distance: number;
  frame: number;
}

export function updateAthleteStride(
  previous: AthleteStride | undefined,
  x: number,
  y: number,
  running: boolean,
): AthleteStride {
  if (!previous || !running) return { x, y, distance: 0, frame: 0 };

  const step = Math.hypot(x - previous.x, y - previous.y);
  if (step > MAX_CONTINUOUS_STEP) return { x, y, distance: 0, frame: 0 };
  if (step === 0) return previous;

  const distance = (previous.distance + step) % (DISTANCE_PER_FRAME * RUN_FRAMES);
  return { x, y, distance, frame: 1 + Math.floor(distance / DISTANCE_PER_FRAME) };
}

let atlas: HTMLImageElement | undefined;

export class AthleteSprites {
  private readonly image: HTMLImageElement;

  constructor() {
    if (!atlas) {
      atlas = new Image();
      atlas.src = import.meta.env.BASE_URL + 'art/athletes.png';
    }
    this.image = atlas;
  }

  draw(ctx: CanvasRenderingContext2D, team: TeamSide, dirX: number, dirY: number, frame: number): boolean {
    if (this.image.naturalWidth !== FRAME_COUNT * FRAME_WIDTH ||
        this.image.naturalHeight !== 2 * VIEWS_PER_TEAM * FRAME_HEIGHT) return false;

    const { row, mirrored } = getSpriteDirection(dirX, dirY);
    const sourceRow = row + (team === 'white' ? VIEWS_PER_TEAM : 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (mirrored) ctx.scale(-1, 1);
    // O pivô do atlas é o contato com o gramado.
    ctx.drawImage(this.image, frame * FRAME_WIDTH, sourceRow * FRAME_HEIGHT,
      FRAME_WIDTH, FRAME_HEIGHT, -24, -48, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.restore();
    return true;
  }
}
