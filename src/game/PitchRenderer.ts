import {
  ATHLETE_RADIUS,
  BALL_RADIUS,
  GOAL_HEIGHT_Z,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  TEAM_COLORS,
} from '../shared/constants';
import type { MatchSnapshot, TeamSide } from '../shared/types';
import { PitchProjection } from './PitchProjection';
import { AthleteSprites, MAX_CONTINUOUS_STEP, updateAthleteStride, type AthleteStride } from './AthleteSprites';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class PitchRenderer {
  private ctx: CanvasRenderingContext2D;
  private prevSnapshot: MatchSnapshot | null = null;
  private currSnapshot: MatchSnapshot | null = null;
  private lastSnapshotTime = 0;
  private lastFrameTime = performance.now();
  private readonly projection: PitchProjection;
  private readonly sprites = new AthleteSprites();
  private readonly strides = new Map<string, AthleteStride>();

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = context;
    this.projection = new PitchProjection(canvas.width, canvas.height);
  }

  pushSnapshot(snapshot: MatchSnapshot): void {
    if (this.currSnapshot && this.currSnapshot.tick === snapshot.tick) {
      return;
    }
    if (this.currSnapshot && snapshot.tick < this.currSnapshot.tick) {
      this.strides.clear();
      this.currSnapshot = null;
    }
    this.prevSnapshot = this.currSnapshot;
    this.currSnapshot = snapshot;
    this.lastSnapshotTime = performance.now();
  }

  render(localShootCharge = 0, controlledTeam?: TeamSide | null): void {
    const ctx = this.ctx;
    const now = performance.now();
    const frameMs = now - this.lastFrameTime;
    this.lastFrameTime = now;
    ctx.fillStyle = '#142b25';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    const snap = this.currSnapshot;
    if (!snap) {
      this.drawPitch();
      this.drawCenterBanner('Aguardando partida...');
      return;
    }

    const prev = this.prevSnapshot ?? snap;
    const alpha = Math.max(0, Math.min(1, (now - this.lastSnapshotTime) / (1000 / 30)));
    const bx = lerp(prev.ball.x, snap.ball.x, alpha);
    const by = lerp(prev.ball.y, snap.ball.y, alpha);
    const bz = lerp(prev.ball.z, snap.ball.z, alpha);
    this.projection.follow(bx, frameMs);
    this.drawPitch();
    const shadow = this.projection.project(bx, by);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, BALL_RADIUS * shadow.scale, BALL_RADIUS * shadow.scale * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Candidato de troca de jogador quando o time controlado está sem a bola
    let switchCandidateId: string | null = null;
    if (controlledTeam) {
      const owner = snap.athletes.find((a) => a.id === snap.ball.ownerId);
      if (!owner || owner.team !== controlledTeam) {
        const candidates = snap.athletes
          .filter((a) => a.team === controlledTeam && a.role !== 'GK')
          .sort(
            (a, b) =>
              Math.hypot(a.x - snap.ball.x, a.y - snap.ball.y) -
              Math.hypot(b.x - snap.ball.x, b.y - snap.ball.y),
          );
        const current = candidates.find((a) => a.isControlled);
        const target =
          current && candidates[0]?.id === current.id && candidates.length > 1
            ? candidates[1]
            : candidates[0];
        switchCandidateId = target?.id ?? null;
      }
    }

    // Ordena atletas por eixo Y para profundidade 2.5D
    const sortedAthletes = [...snap.athletes].sort((a, b) => a.y - b.y);
    for (const athlete of sortedAthletes) {
      const prevA = prev.athletes.find((p) => p.id === athlete.id) ?? athlete;
      const displacement = Math.hypot(athlete.x - prevA.x, athlete.y - prevA.y);
      const continuous = displacement <= MAX_CONTINUOUS_STEP;
      const worldX = continuous ? lerp(prevA.x, athlete.x, alpha) : athlete.x;
      const worldY = continuous ? lerp(prevA.y, athlete.y, alpha) : athlete.y;
      const moving = continuous && snap.phase === 'playing' && displacement > 0.25;
      const stride = updateAthleteStride(this.strides.get(athlete.id), worldX, worldY, moving);
      this.strides.set(athlete.id, stride);
      const { x, y, scale } = this.projection.project(worldX, worldY);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      // Sombra elíptica no chão
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, ATHLETE_RADIUS * 0.65, ATHLETE_RADIUS * 0.9, ATHLETE_RADIUS * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Anel de auxílio para troca de jogador sem a bola
      if (athlete.id === switchCandidateId) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, ATHLETE_RADIUS + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Anel de cursor ativo
      if (athlete.isControlled && (!controlledTeam || athlete.team === controlledTeam)) {
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, ATHLETE_RADIUS + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      const spriteDrawn = this.sprites.draw(ctx, athlete.team, athlete.dirX, athlete.dirY, stride.frame);
      if (!spriteDrawn) {
        // Corpo do atleta
        const fill = TEAM_COLORS[athlete.team];
        const trim = athlete.team === 'blue' ? '#f8f9fa' : '#0b2545';
        ctx.fillStyle = fill;
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, ATHLETE_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Indicador de direção
        ctx.fillStyle = trim;
        ctx.beginPath();
        ctx.arc(athlete.dirX * 8, athlete.dirY * 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Barra de fôlego no atleta controlado
      if (athlete.isControlled && (!controlledTeam || athlete.team === controlledTeam)) {
        const barW = 30;
        const barH = 4;
        const bx = -barW / 2;
        const by = ATHLETE_RADIUS + 6;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(bx, by, barW, barH);
        ctx.fillStyle = athlete.stamina > 30 ? '#3fb950' : '#f85149';
        ctx.fillRect(bx, by, (barW * athlete.stamina) / 100, barH);

        if (localShootCharge > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          const chargeY = spriteDrawn ? -47 : -ATHLETE_RADIUS - 12;
          ctx.fillRect(bx, chargeY, barW, 5);
          ctx.fillStyle = localShootCharge > 0.75 ? '#da3633' : '#ffd60a';
          ctx.fillRect(bx, chargeY, barW * localShootCharge, 5);
        }
      }
      ctx.restore();
    }

    const ball = this.projection.project(bx, by, bz);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, Math.max(5, BALL_RADIUS * ball.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Overlays de estado
    if (snap.phase === 'goal_celebration') {
      this.drawCenterBanner('GOOOOOL!');
    } else if (snap.phase === 'halftime') {
      this.drawCenterBanner('INTERVALO');
    } else if (snap.phase === 'paused_dead_ball') {
      this.drawCenterBanner('JOGO PAUSADO');
    } else if (snap.phase === 'paused_disconnect') {
      this.drawCenterBanner('AGUARDANDO RECONEXÃO');
    } else if (snap.phase === 'corner') {
      this.drawCenterBanner(`ESCANTEIO (${snap.setPieceTimer}s)`, 90);
    } else if (snap.phase === 'goal_kick') {
      this.drawCenterBanner(`TIRO DE META (${snap.setPieceTimer}s)`, 90);
    } else if (snap.phase === 'finished') {
      this.drawCenterBanner('FIM DE JOGO');
    }
  }

  private drawPitch(): void {
    const ctx = this.ctx;
    const paint = 'rgba(234, 247, 223, 0.86)';
    const stripeWidth = PITCH_WIDTH / 12;

    for (let i = 0; i < 12; i += 1) {
      this.drawGroundRect(i * stripeWidth, 0, (i + 1) * stripeWidth, PITCH_HEIGHT,
        i % 2 === 0 ? '#2e683e' : '#366f46', true);
    }

    ctx.lineWidth = 2.5;
    this.drawGroundRect(0, 0, PITCH_WIDTH, PITCH_HEIGHT, paint);
    this.drawPath([[PITCH_WIDTH / 2, 0], [PITCH_WIDTH / 2, PITCH_HEIGHT]], paint);
    this.drawArc(PITCH_WIDTH / 2, PITCH_HEIGHT / 2, 75, 0, Math.PI * 2, paint);

    for (const end of [0, PITCH_WIDTH]) {
      const direction = end === 0 ? 1 : -1;
      this.drawGroundRect(end, 175, end + direction * 165, 525, paint);
      this.drawGroundRect(end, GOAL_Y_MIN - 16, end + direction * 60, GOAL_Y_MAX + 16, paint);
      this.drawArc(end, 0, 24, end === 0 ? 0 : Math.PI / 2, end === 0 ? Math.PI / 2 : Math.PI, paint);
      this.drawArc(end, PITCH_HEIGHT, 24, end === 0 ? -Math.PI / 2 : Math.PI,
        end === 0 ? 0 : Math.PI * 1.5, paint);

      const back = end - direction * 32;
      ctx.lineWidth = 1;
      const net = 'rgba(224, 242, 230, 0.48)';
      for (let y = GOAL_Y_MIN; y <= GOAL_Y_MAX; y += 16) {
        this.drawPath([[end, y, GOAL_HEIGHT_Z], [back, y, GOAL_HEIGHT_Z], [back, y]], net);
      }
      for (let z = 0; z <= GOAL_HEIGHT_Z; z += 9) {
        this.drawPath([[back, GOAL_Y_MIN, z], [back, GOAL_Y_MAX, z]], net);
      }
      ctx.lineWidth = 3.5;
      this.drawPath([[end, GOAL_Y_MIN], [end, GOAL_Y_MIN, GOAL_HEIGHT_Z],
        [end, GOAL_Y_MAX, GOAL_HEIGHT_Z], [end, GOAL_Y_MAX]], '#ffffff');
      ctx.lineWidth = 2.5;
    }

    // As duas muretas seguem o mesmo plano das marcações.
    for (const y of [0, PITCH_HEIGHT]) {
      this.drawPath([[0, y], [PITCH_WIDTH, y], [PITCH_WIDTH, y, 9], [0, y, 9]], '#273c36', true);
      this.drawPath([[0, y, 9], [PITCH_WIDTH, y, 9]], '#829c91');
    }
  }

  private drawGroundRect(left: number, top: number, right: number, bottom: number, color: string, fill = false): void {
    this.drawPath([[left, top], [right, top], [right, bottom], [left, bottom], [left, top]], color, fill);
  }

  private drawArc(x: number, y: number, radius: number, start: number, end: number, color: string): void {
    const segments = Math.ceil((end - start) / (Math.PI / 24));
    const points: Array<[number, number]> = Array.from({ length: segments + 1 }, (_, index) => {
      const angle = lerp(start, end, index / segments);
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
    });
    this.drawPath(points, color);
  }

  private drawPath(points: Array<[number, number, number?]>, color: string, fill = false): void {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach(([x, y, z], index) => {
      const point = this.projection.project(x, y, z);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }


  private drawCenterBanner(text: string, yCenter = PITCH_HEIGHT / 2): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(13, 17, 23, 0.78)';
    ctx.fillRect(PITCH_WIDTH / 2 - 220, yCenter - 32, 440, 64);
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH_WIDTH / 2 - 220, yCenter - 32, 440, 64);

    ctx.fillStyle = '#f0f6fc';
    ctx.font = 'bold 26px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, PITCH_WIDTH / 2, yCenter);
  }
}
