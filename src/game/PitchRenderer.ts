import {
  ATHLETE_RADIUS,
  FIXED_DT,
  BALL_RADIUS,
  GOAL_HEIGHT_Z,
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  TEAM_COLORS,
} from '../shared/constants';
import type { BallContactEvent, MatchSnapshot, TeamSide } from '../shared/types';
import { getSceneDepth, PitchProjection } from './PitchProjection';
import { type AthleteSprites, MAX_CONTINUOUS_STEP, updateAthleteStride, type AthleteStride } from './AthleteSprites';

type ScreenPoint = ReturnType<PitchProjection['project']>;
type SceneLayer = { depth: number; paint: () => void };

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function contactTime(event: BallContactEvent): number {
  return event.tick - 1 + event.fraction;
}

export function interpolateBallPosition(
  previous: MatchSnapshot,
  current: MatchSnapshot,
  events: BallContactEvent[],
  tick: number,
): Pick<MatchSnapshot['ball'], 'x' | 'y' | 'z'> {
  let from: Pick<MatchSnapshot['ball'], 'x' | 'y' | 'z'> = previous.ball;
  let to: typeof from = current.ball;
  let start = previous.tick;
  let end = current.tick;
  for (const event of events) {
    const time = contactTime(event);
    if (time < start || time > end) continue;
    if (time <= tick) {
      from = event;
      start = time;
    } else {
      to = event;
      end = time;
      break;
    }
  }
  const amount = end === start ? 1 : Math.max(0, Math.min(1, (tick - start) / (end - start)));
  return { x: lerp(from.x, to.x, amount), y: lerp(from.y, to.y, amount), z: lerp(from.z, to.z, amount) };
}

export class PitchRenderer {
  private ctx: CanvasRenderingContext2D;
  private prevSnapshot: MatchSnapshot | null = null;
  private currSnapshot: MatchSnapshot | null = null;
  private lastSnapshotTime = 0;
  private contacts: BallContactEvent[] = [];
  private lastPlayedContact = 0;
  private nextFrameTime = 0;
  private lastFrameTime = performance.now();
  private readonly projection: PitchProjection;
  private readonly goalLayers = this.goalFrameLayers();
  private readonly strides = new Map<string, AthleteStride>();

  constructor(canvas: HTMLCanvasElement, private readonly sprites: Pick<AthleteSprites, 'draw'>) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = context;
    this.projection = new PitchProjection(canvas.width, canvas.height);
  }

  pushSnapshot(snapshot: MatchSnapshot, contacts: BallContactEvent[] = []): void {
    if (this.currSnapshot && this.currSnapshot.tick === snapshot.tick) {
      return;
    }
    if (this.currSnapshot && snapshot.tick < this.currSnapshot.tick) {
      this.strides.clear();
      this.contacts = [];
      this.lastPlayedContact = 0;
      this.currSnapshot = null;
    }
    this.prevSnapshot = this.currSnapshot;
    this.currSnapshot = snapshot;
    const lowerTick = this.prevSnapshot?.tick ?? snapshot.tick - 2;
    this.contacts = this.contacts.filter((event) => event.sequence > this.lastPlayedContact || contactTime(event) >= lowerTick);
    const lastIncoming = this.contacts.at(-1)?.sequence ?? this.lastPlayedContact;
    this.contacts.push(...contacts.filter((event) => event.sequence > lastIncoming && contactTime(event) >= lowerTick - 4));
    this.lastSnapshotTime = performance.now();
  }

  render(
    localCharge = 0,
    controlledTeam?: TeamSide | null,
    onContact?: (event: BallContactEvent) => void,
  ): void {
    const ctx = this.ctx;
    const now = performance.now();
    const frameMs = now - this.lastFrameTime;
    const targetFrameMs = FIXED_DT * 1000;
    if (this.nextFrameTime && now + 0.75 < this.nextFrameTime) return;
    this.nextFrameTime = this.nextFrameTime && frameMs < 2 * targetFrameMs
      ? this.nextFrameTime + targetFrameMs
      : now + targetFrameMs;
    this.lastFrameTime = now;
    ctx.fillStyle = '#142b25';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    const snap = this.currSnapshot;
    if (!snap) {
      this.drawPitch();
      for (const layer of this.goalLayers) layer.paint();
      this.drawCenterBanner('Aguardando partida...');
      return;
    }

    const prev = this.prevSnapshot ?? snap;
    const intervalMs = Math.max(1, snap.tick - prev.tick) * FIXED_DT * 1000;
    const alpha = Math.max(0, Math.min(1, (now - this.lastSnapshotTime) / intervalMs));
    const tick = lerp(prev.tick, snap.tick, alpha);
    const { x: bx, y: by, z: bz } = interpolateBallPosition(prev, snap, this.contacts, tick);
    const controlByTeam: Partial<Record<TeamSide, string | null>> = {};
    for (const event of this.contacts) {
      const time = contactTime(event);
      if (time > tick) break;
      if (event.sequence > this.lastPlayedContact) {
        this.lastPlayedContact = event.sequence;
        onContact?.(event);
      }
    }
    if (tick < snap.tick) {
      for (const event of this.contacts) {
        if (contactTime(event) < prev.tick || !event.team) continue;
        if (!(event.team in controlByTeam)) {
          controlByTeam[event.team] = prev.athletes.find((athlete) => athlete.team === event.team && athlete.isControlled)?.id ?? null;
        }
        if (contactTime(event) <= tick) controlByTeam[event.team] = event.controlledAthleteId;
      }
    }
    this.projection.follow(bx, frameMs);
    this.drawPitch();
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

    const athletes = snap.athletes.map(athlete => {
      const previous = prev.athletes.find(candidate => candidate.id === athlete.id) ?? athlete;
      const displacement = Math.hypot(athlete.x - previous.x, athlete.y - previous.y);
      const continuous = displacement <= MAX_CONTINUOUS_STEP;
      const worldX = continuous ? lerp(previous.x, athlete.x, alpha) : athlete.x;
      const worldY = continuous ? lerp(previous.y, athlete.y, alpha) : athlete.y;
      const moving = continuous && snap.phase === 'playing' && displacement > 0.25;
      const stride = updateAthleteStride(this.strides.get(athlete.id), worldX, worldY, moving);
      this.strides.set(athlete.id, stride);
      return { athlete, worldY, foot: this.projection.project(worldX, worldY), frame: stride.frame };
    });

    const ballGround = this.projection.project(bx, by);
    this.drawShadow(ballGround, BALL_RADIUS, BALL_RADIUS * 0.5);
    for (const { athlete, foot } of athletes) {
      this.drawShadow(foot, ATHLETE_RADIUS * 0.83, ATHLETE_RADIUS * 0.35);
      if (athlete.id === switchCandidateId) this.drawSwitchMarker(foot);
    }

    const ball = this.projection.project(bx, by, bz);
    const layers = [...this.goalLayers];
    layers.push({ depth: getSceneDepth(by, bz), paint: () => this.drawBall(ball) });
    for (const { athlete, worldY, foot, frame } of athletes) {
      layers.push({ depth: getSceneDepth(worldY), paint: () => this.drawAthlete(athlete, foot, frame) });
    }
    layers.sort((a, b) => a.depth - b.depth);
    for (const layer of layers) layer.paint();

    for (const { athlete, foot } of athletes) {
      const contactControl = controlByTeam[athlete.team];
      const active = contactControl === undefined ? athlete.isControlled : contactControl === athlete.id;
      if (active && (!controlledTeam || athlete.team === controlledTeam)) {
        const charge = controlledTeam === athlete.team ? localCharge : 0;
        this.drawActiveIndicator(foot, athlete.stamina, charge);
      }
    }

    if (snap.lastCard && snap.tick - snap.lastCard.tick < 300) {
      const team = snap.lastCard.team === 'blue' ? 'AZUL' : 'BRANCO';
      const card = snap.lastCard.color === 'red' ? 'VERMELHO' : 'AMARELO';
      this.drawCenterBanner(`CARTÃO ${card} · ${team}`, 145);
    }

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
    } else if (snap.phase === 'free_kick') {
      this.drawCenterBanner(`FALTA (${snap.setPieceTimer}s)`, 90);
    } else if (snap.phase === 'finished') {
      this.drawCenterBanner('FIM DE JOGO');
    }
  }

  private drawShadow(ground: ScreenPoint, width: number, height: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, width * ground.scale, height * ground.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSwitchMarker(foot: ScreenPoint): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#6decff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, 20 * foot.scale, 8 * foot.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawAthlete(athlete: MatchSnapshot['athletes'][number], foot: ScreenPoint, frame: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(foot.x, foot.y);
    ctx.scale(foot.scale, foot.scale);
    if (!this.sprites.draw(ctx, athlete.team, athlete.dirX, athlete.dirY, frame)) {
      // Mantém time e direção legíveis enquanto o atlas carrega ou se ficar indisponível.
      const trim = athlete.team === 'blue' ? '#f8f9fa' : '#0b2545';
      ctx.fillStyle = TEAM_COLORS[athlete.team];
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, ATHLETE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.arc(athlete.dirX * 8, athlete.dirY * 8, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBall(ball: ScreenPoint): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#18231e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, Math.max(5, BALL_RADIUS * ball.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawActiveIndicator(foot: ScreenPoint, stamina: number, charge: number): void {
    const ctx = this.ctx;
    const top = charge > 0 ? 63 : 56;
    ctx.save();
    ctx.translate(foot.x, Math.max(foot.y, top * foot.scale + 3));
    ctx.scale(foot.scale, foot.scale);
    ctx.fillStyle = '#ffdf63';
    ctx.strokeStyle = '#192822';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-6, -48);
    ctx.lineTo(6, -48);
    ctx.lineTo(0, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    this.drawIndicatorBar(-56, stamina / 100, stamina > 30 ? '#70e47e' : '#ff856b');
    if (charge > 0) this.drawIndicatorBar(-63, charge, charge > 0.75 ? '#ff856b' : '#ffdf63');
    ctx.restore();
  }

  private drawIndicatorBar(y: number, fill: number, color: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#192822';
    ctx.fillRect(-14, y, 28, 5);
    ctx.fillStyle = color;
    ctx.fillRect(-13, y + 1, 26 * fill, 3);
  }

  private goalFrameLayers(): SceneLayer[] {
    const layers: SceneLayer[] = [];
    for (const x of [0, PITCH_WIDTH]) {
      // Segmentos curtos mantêm a travessa na profundidade certa em toda a boca do gol.
      for (let y = GOAL_Y_MIN; y < GOAL_Y_MAX; y += 16) {
        const endY = Math.min(GOAL_Y_MAX, y + 16);
        layers.push({
          depth: getSceneDepth((y + endY) / 2, GOAL_HEIGHT_Z),
          paint: () => this.drawGoalFrameLine([[x, y, GOAL_HEIGHT_Z], [x, endY, GOAL_HEIGHT_Z]]),
        });
      }
      for (const y of [GOAL_Y_MIN, GOAL_Y_MAX]) {
        for (let z = 0; z < GOAL_HEIGHT_Z; z += 9) {
          const endZ = Math.min(GOAL_HEIGHT_Z, z + 9);
          layers.push({
            depth: getSceneDepth(y, (z + endZ) / 2),
            paint: () => this.drawGoalFrameLine([[x, y, z], [x, y, endZ]]),
          });
        }
      }
    }
    return layers;
  }

  private drawGoalFrameLine(points: Array<[number, number, number]>): void {
    this.ctx.save();
    this.ctx.lineWidth = 3.5;
    this.ctx.lineCap = 'round';
    this.drawPath(points, '#f5fff7');
    this.ctx.restore();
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
