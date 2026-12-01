import {
  ATHLETE_RADIUS,
  BALL_RADIUS,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  TEAM_COLORS,
} from '../shared/constants';
import type { MatchSnapshot, TeamSide } from '../shared/types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class PitchRenderer {
  private ctx: CanvasRenderingContext2D;
  private prevSnapshot: MatchSnapshot | null = null;
  private currSnapshot: MatchSnapshot | null = null;
  private lastSnapshotTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = context;
  }

  pushSnapshot(snapshot: MatchSnapshot): void {
    if (this.currSnapshot && this.currSnapshot.tick === snapshot.tick) {
      return;
    }
    this.prevSnapshot = this.currSnapshot;
    this.currSnapshot = snapshot;
    this.lastSnapshotTime = performance.now();
  }

  render(localShootCharge = 0, controlledTeam?: TeamSide | null): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, PITCH_WIDTH, PITCH_HEIGHT);

    this.drawPitch();

    const snap = this.currSnapshot;
    if (!snap) {
      this.drawCenterBanner('Aguardando partida...');
      return;
    }

    const prev = this.prevSnapshot ?? snap;
    const elapsed = performance.now() - this.lastSnapshotTime;
    const alpha = Math.max(0, Math.min(1, elapsed / (1000 / 30)));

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
      const x = lerp(prevA.x, athlete.x, alpha);
      const y = lerp(prevA.y, athlete.y, alpha);

      // Sombra elíptica no chão
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y + ATHLETE_RADIUS - 2, ATHLETE_RADIUS * 0.9, ATHLETE_RADIUS * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Anel de auxílio para troca de jogador sem a bola
      if (athlete.id === switchCandidateId) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(x, y, ATHLETE_RADIUS + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Anel de cursor ativo
      if (athlete.isControlled && (!controlledTeam || athlete.team === controlledTeam)) {
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, ATHLETE_RADIUS + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Corpo do atleta
      const fill = TEAM_COLORS[athlete.team];
      const trim = athlete.team === 'blue' ? '#f8f9fa' : '#0b2545';
      ctx.fillStyle = fill;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, ATHLETE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Indicador de direção
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.arc(x + athlete.dirX * 8, y + athlete.dirY * 8, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Barra de fôlego no atleta controlado
      if (athlete.isControlled && (!controlledTeam || athlete.team === controlledTeam)) {
        const barW = 30;
        const barH = 4;
        const bx = x - barW / 2;
        const by = y + ATHLETE_RADIUS + 6;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(bx, by, barW, barH);
        ctx.fillStyle = athlete.stamina > 30 ? '#3fb950' : '#f85149';
        ctx.fillRect(bx, by, (barW * athlete.stamina) / 100, barH);

        if (localShootCharge > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(bx, y - ATHLETE_RADIUS - 12, barW, 5);
          ctx.fillStyle = localShootCharge > 0.75 ? '#da3633' : '#ffd60a';
          ctx.fillRect(bx, y - ATHLETE_RADIUS - 12, barW * localShootCharge, 5);
        }
      }
    }

    // Bola com altura z e sombra projetada
    const bx = lerp(prev.ball.x, snap.ball.x, alpha);
    const by = lerp(prev.ball.y, snap.ball.y, alpha);
    const bz = lerp(prev.ball.z, snap.ball.z, alpha);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(bx + bz * 0.12, by + 6 + bz * 0.12, BALL_RADIUS * 0.9, BALL_RADIUS * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const visualScale = 1 + Math.min(0.65, bz / 180);
    const drawY = by - bz * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, drawY, BALL_RADIUS * visualScale, 0, Math.PI * 2);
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
    const stripeCount = 12;
    const stripeW = PITCH_WIDTH / stripeCount;

    for (let i = 0; i < stripeCount; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#1b5e20' : '#226b27';
      ctx.fillRect(i * stripeW, 0, stripeW, PITCH_HEIGHT);
    }

    // Linhas de fundo abertas e marcações
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 3;

    // Linha de meio-campo e círculo central
    ctx.beginPath();
    ctx.moveTo(PITCH_WIDTH / 2, 0);
    ctx.lineTo(PITCH_WIDTH / 2, PITCH_HEIGHT);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH_WIDTH / 2, PITCH_HEIGHT / 2, 75, 0, Math.PI * 2);
    ctx.stroke();

    // Grandes áreas
    ctx.strokeRect(0, 175, 165, 350);
    ctx.strokeRect(PITCH_WIDTH - 165, 175, 165, 350);

    // Linhas de fundo pintadas (abertas para saída / escanteio / tiro de meta)
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(2, PITCH_HEIGHT);
    ctx.moveTo(PITCH_WIDTH - 2, 0);
    ctx.lineTo(PITCH_WIDTH - 2, PITCH_HEIGHT);
    ctx.stroke();

    // Arcos de escanteio
    const arcR = 24;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, PITCH_HEIGHT, arcR, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_WIDTH, 0, arcR, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_WIDTH, PITCH_HEIGHT, arcR, Math.PI, Math.PI * 1.5);
    ctx.stroke();

    // Muretas laterais sólidas (paredão sem lateral)
    ctx.fillStyle = '#30363d';
    ctx.fillRect(0, 0, PITCH_WIDTH, 8);
    ctx.fillRect(0, PITCH_HEIGHT - 8, PITCH_WIDTH, 8);
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(0, 7, PITCH_WIDTH, 2);
    ctx.fillRect(0, PITCH_HEIGHT - 9, PITCH_WIDTH, 2);

    // Traves 2.5D nas linhas de fundo
    const goalH = GOAL_Y_MAX - GOAL_Y_MIN;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, GOAL_Y_MIN, 18, goalH);
    ctx.fillRect(PITCH_WIDTH - 18, GOAL_Y_MIN, 18, goalH);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, GOAL_Y_MIN, 18, goalH);
    ctx.strokeRect(PITCH_WIDTH - 18, GOAL_Y_MIN, 18, goalH);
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
