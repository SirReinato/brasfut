import { PITCH_HEIGHT, PITCH_WIDTH } from '../shared/constants';

const VISIBLE_WIDTH = PITCH_WIDTH * 0.75;
const MIN_CENTER = VISIBLE_WIDTH / 2;
const MAX_CENTER = PITCH_WIDTH - MIN_CENTER;
const DEAD_ZONE = PITCH_WIDTH * 0.045;
const DAMPING_MS = 170;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Profundidade aproximada na direção da câmera lateral. Valores maiores ficam à frente. */
export function getSceneDepth(y: number, z = 0): number {
  return y + z * 0.7;
}

export class PitchProjection {
  private center = PITCH_WIDTH / 2;
  private following = false;

  constructor(private readonly width: number, private readonly height: number) {}

  follow(ballX: number, elapsedMs: number): void {
    const target = clamp(ballX, MIN_CENTER, MAX_CENTER);
    if (!this.following) {
      this.center = target;
      this.following = true;
      return;
    }

    const offset = ballX - this.center;
    const beyondDeadZone = Math.sign(offset) * Math.max(0, Math.abs(offset) - DEAD_ZONE);
    const desired = clamp(this.center + beyondDeadZone, MIN_CENTER, MAX_CENTER);
    const weight = 1 - Math.exp(-clamp(elapsedMs, 0, 100) / DAMPING_MS);
    this.center += (desired - this.center) * weight;
  }

  project(x: number, y: number, z = 0) {
    const depth = y / PITCH_HEIGHT;
    const scale = (0.71 + 0.29 * depth) * this.width / VISIBLE_WIDTH;
    return {
      x: this.width / 2 + (x - this.center) * scale,
      y: this.height * (0.08 + depth * 0.85) - z * 0.67 * scale,
      scale,
    };
  }
}
