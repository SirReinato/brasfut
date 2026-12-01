import { APP_VERSION } from './version.js';
import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  ALLOWED_DURATIONS,
  FIXED_DT,
  FIXED_HZ,
  MAX_ROOM_NAME,
  MAX_ROOM_PLAYERS,
  MAX_ROOMS,
  PAUSE_DISCONNECT_TIMEOUT_SEC,
} from '../shared/constants.js';
import { computeAiInputs } from '../shared/engine/ai.js';
import {
  clampInput,
  createInitialMatchState,
  resetPositionsForKickoff,
  resumeFromDeadBallPause,
  stepMatch,
  togglePauseRequest,
  toMatchSnapshot,
} from '../shared/engine/physics.js';
import { evaluateHistoricTags } from '../shared/historicTags.js';
import {
  computeTournamentStandings,
  generateParallelTournamentRounds,
  resolveTournamentOutcome,
} from '../shared/tournament.js';
import type {
  AllowedDuration,
  ClientToServerMessage,
  BallContactEvent,
  MatchEngineState,
  MatchInput,
  MatchMode,
  PlayerInput,
  RoomParticipant,
  RoomState,
  RoomSummary,
  ServerToClientMessage,
  TeamSide,
  TournamentFixture,
  UserPublic,
} from '../shared/types.js';
import { recordMatchResult } from './db.js';

interface ConnectedClient {
  ws: WebSocket;
  user: UserPublic;
  roomCode: string | null;
  spectatingMatchId: string | null;
}

const MAX_PENDING_ACTIONS = 8;

interface MatchInputBuffer {
  movement: PlayerInput;
  actions: PlayerInput[];
  passStartedInDefense?: boolean;
  shotStartedInDefense?: boolean;
}

interface ActiveMatchInstance {
  matchId: string;
  mode: MatchMode;
  roundNumber: number | null;
  blueUserId: number | null;
  whiteUserId: number | null;
  blueDisplayName: string;
  whiteDisplayName: string;
  engine: MatchEngineState;
  inputsByUserId: Map<number, MatchInputBuffer>;
  pendingContacts?: BallContactEvent[];
  persisted: boolean;
}

interface InternalRoom {
  roomCode: string;
  name: string;
  solo: boolean;
  hostUserId: number;
  durationMinutes: AllowedDuration;
  officiated: boolean;
  status: 'waiting' | 'in_progress' | 'completed';
  mode: '1v1' | 'tournament' | 'solo';
  participants: RoomParticipant[];
  currentRound: number;
  totalRounds: number;
  fixtures: TournamentFixture[];
  activeMatches: Map<string, ActiveMatchInstance>;
  winnerUserId: number | null;
}

function sendMsg(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

export class RoomManager {
  private clients = new Map<number, ConnectedClient>();
  private rooms = new Map<string, InternalRoom>();
  private tickTimer: NodeJS.Timeout | null = null;
  private tickCounter = 0;

  startLoop(): void {
    if (this.tickTimer) return;
    const epoch = performance.now();
    let dispatched = 0;
    const schedule = () => {
      const deadline = epoch + (dispatched + 1) * 1000 / FIXED_HZ;
      this.tickTimer = setTimeout(run, Math.max(1, Math.ceil(deadline - performance.now() - 1e-6)));
    };
    const run = () => {
      const due = Math.floor(((performance.now() - epoch) * FIXED_HZ) / 1000 + 1e-6);
      // Bound the catch-up work after a long process suspension.
      const steps = Math.min(8, due - dispatched);
      dispatched = due;
      for (let i = 0; i < steps; i += 1) this.tick();
      schedule();
    };
    schedule();
  }

  stopLoop(): void {
    if (this.tickTimer) {
      clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
  }

  handleConnection(ws: WebSocket, user: UserPublic): void {
    const existing = this.clients.get(user.id);
    if (existing && existing.ws !== ws) {
      try {
        existing.ws.close(4000, 'Nova conexão iniciada');
      } catch {
        // ignore
      }
    }

    const client: ConnectedClient = {
      ws,
      user,
      roomCode: existing?.roomCode ?? null,
      spectatingMatchId: existing?.spectatingMatchId ?? null,
    };
    this.clients.set(user.id, client);

    sendMsg(ws, {
      type: 'server:ready',
      payload: { version: APP_VERSION },
    });

    if (client.roomCode) {
      const room = this.rooms.get(client.roomCode);
      if (room) {
        const p = room.participants.find((part) => part.userId === user.id);
        if (p) p.connected = true;
        if (existing && existing.ws !== ws) {
          for (const match of room.activeMatches.values()) this.clearPlayerInput(match, user.id);
        }
        this.broadcastRoomState(room);
      } else {
        client.roomCode = null;
      }
    }

    this.sendLobbyRooms(ws);
  }

  handleDisconnect(userId: number, ws: WebSocket): void {
    const client = this.clients.get(userId);
    if (!client || client.ws !== ws) return;

    const roomCode = client.roomCode;
    this.clients.delete(userId);

    if (!roomCode) return;
    const room = this.rooms.get(roomCode);
    if (!room) return;

    const participant = room.participants.find((p) => p.userId === userId);
    if (participant) {
      participant.connected = false;
    }

    // Se for sala Solo, encerra imediatamente ao desconectar
    if (room.solo) {
      this.rooms.delete(room.roomCode);
      this.broadcastLobbyRooms();
      return;
    }

    // Se estava em sala de espera, remove ou migra host
    if (room.status === 'waiting') {
      room.participants = room.participants.filter((p) => p.userId !== userId);
      if (room.participants.length === 0) {
        this.rooms.delete(room.roomCode);
        this.broadcastLobbyRooms();
        return;
      }
      if (room.hostUserId === userId) {
        room.hostUserId = room.participants[0].userId;
      }
      this.broadcastRoomState(room);
      this.broadcastLobbyRooms();
      return;
    }

    // Em partida: migra host se necessário e pausa partida do jogador desconectado
    if (room.hostUserId === userId) {
      const nextHost = room.participants.find((p) => p.connected);
      if (nextHost) {
        room.hostUserId = nextHost.userId;
      }
    }

    for (const match of room.activeMatches.values()) {
      if (
        (match.blueUserId === userId || match.whiteUserId === userId) &&
        match.engine.phase !== 'finished' &&
        match.engine.phase !== 'paused_disconnect'
      ) {
        match.inputsByUserId.clear();
        delete match.engine.ball.passFlight;
        match.engine.phaseBeforePause = match.engine.phase;
        match.engine.phase = 'paused_disconnect';
        match.engine.pausedReason = `Jogador desconectado`;
        match.engine.pausedTimer = PAUSE_DISCONNECT_TIMEOUT_SEC;
      }
    }

    this.broadcastRoomState(room);
  }

  handleMessage(userId: number, msg: ClientToServerMessage, ws?: WebSocket): void {
    const client = this.clients.get(userId);
    if (!client || (ws && client.ws !== ws)) return;

    switch (msg.type) {
      case 'room:create':
        this.createRoom(client, msg.payload);
        break;
      case 'room:join':
        this.joinRoom(client, msg.payload.roomCode);
        break;
      case 'room:leave':
        this.leaveRoom(client);
        break;
      case 'room:select_team':
        this.selectTeam(client, msg.payload.team);
        break;
      case 'room:set_duration':
        this.setDuration(client, msg.payload.durationMinutes);
        break;
      case 'room:start':
        this.startRoom(client);
        break;
      case 'room:spectate':
        this.setSpectate(client, msg.payload.matchId);
        break;
      case 'match:input':
        this.updateMatchInput(client, msg.payload.matchId, msg.payload.input);
        break;
      case 'match:request_pause':
        this.requestMatchPause(client, msg.payload.matchId);
        break;
      case 'match:resume':
        this.resumeMatchPause(client, msg.payload.matchId);
        break;
      case 'match:host_disconnect_decision':
        this.handleHostDisconnectDecision(client, msg.payload.matchId, msg.payload.action);
        break;
    }
  }

  private createRoom(
    client: ConnectedClient,
    payload: { name: string; durationMinutes: AllowedDuration; solo?: boolean; team?: TeamSide; officiated?: boolean },
  ): void {
    if (client.roomCode) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'ALREADY_IN_ROOM', message: 'Saia da sala atual antes de criar outra.' },
      });
      return;
    }

    if (this.rooms.size >= MAX_ROOMS) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'MAX_ROOMS', message: 'Limite de salas simultâneas atingido.' },
      });
      return;
    }

    const duration = ALLOWED_DURATIONS.includes(payload.durationMinutes) ? payload.durationMinutes : 5;
    const solo = Boolean(payload.solo);
    const cleanName = (payload.name || (solo ? `Solo - ${client.user.displayName}` : `Sala de ${client.user.displayName}`))
      .trim()
      .slice(0, MAX_ROOM_NAME);
    const roomCode = crypto.randomBytes(3).toString('hex').toUpperCase();

    const room: InternalRoom = {
      roomCode,
      name: cleanName || 'Brasfut',
      solo,
      hostUserId: client.user.id,
      durationMinutes: duration,
      officiated: payload.officiated === true,
      status: solo ? 'in_progress' : 'waiting',
      mode: solo ? 'solo' : '1v1',
      participants: [
        {
          userId: client.user.id,
          username: client.user.username,
          displayName: client.user.displayName,
          preferredTeam: payload.team ?? 'blue',
          connected: true,
        },
      ],
      currentRound: solo ? 1 : 0,
      totalRounds: solo ? 1 : 0,
      fixtures: [],
      activeMatches: new Map(),
      winnerUserId: null,
    };

    this.rooms.set(roomCode, room);
    client.roomCode = roomCode;
    client.spectatingMatchId = null;

    if (solo) {
      const humanTeam: TeamSide = payload.team === 'white' ? 'white' : 'blue';
      const matchId = `${roomCode}-SOLO`;
      const engine = createInitialMatchState(matchId, 'solo', duration, { officiated: room.officiated, conditionSeed: crypto.randomInt(2 ** 32) });
      room.activeMatches.set(matchId, {
        matchId,
        mode: 'solo',
        roundNumber: null,
        blueUserId: humanTeam === 'blue' ? client.user.id : null,
        whiteUserId: humanTeam === 'white' ? client.user.id : null,
        blueDisplayName: humanTeam === 'blue' ? client.user.displayName : 'Bot',
        whiteDisplayName: humanTeam === 'white' ? client.user.displayName : 'Bot',
        engine,
        inputsByUserId: new Map(),
        persisted: false,
      });
    }

    this.broadcastRoomState(room);
    if (!solo) {
      this.broadcastLobbyRooms();
    }
  }

  private joinRoom(client: ConnectedClient, roomCode: string): void {
    if (client.roomCode) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'ALREADY_IN_ROOM', message: 'Você já está em uma sala.' },
      });
      return;
    }

    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room || room.solo) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'ROOM_NOT_FOUND', message: 'Sala não encontrada.' },
      });
      return;
    }

    if (room.status !== 'waiting') {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'ROOM_IN_PROGRESS', message: 'A partida/campeonato já iniciou.' },
      });
      return;
    }

    if (room.participants.length >= MAX_ROOM_PLAYERS) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'ROOM_FULL', message: 'Sala cheia (máximo 5 jogadores).' },
      });
      return;
    }

    const hasBlue = room.participants.some((p) => p.preferredTeam === 'blue');
    room.participants.push({
      userId: client.user.id,
      username: client.user.username,
      displayName: client.user.displayName,
      preferredTeam: hasBlue ? 'white' : 'blue',
      connected: true,
    });
    room.mode = room.participants.length >= 3 ? 'tournament' : '1v1';

    client.roomCode = room.roomCode;
    client.spectatingMatchId = null;

    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private leaveRoom(client: ConnectedClient): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    client.roomCode = null;
    client.spectatingMatchId = null;
    if (!room) return;

    if (room.solo) {
      this.rooms.delete(room.roomCode);
      this.sendLobbyRooms(client.ws);
      return;
    }

    if (room.status === 'waiting') {
      room.participants = room.participants.filter((p) => p.userId !== client.user.id);
      if (room.participants.length === 0) {
        this.rooms.delete(room.roomCode);
      } else {
        if (room.hostUserId === client.user.id) {
          room.hostUserId = room.participants[0].userId;
        }
        room.mode = room.participants.length >= 3 ? 'tournament' : '1v1';
        this.broadcastRoomState(room);
      }
      this.broadcastLobbyRooms();
      this.sendLobbyRooms(client.ws);
      return;
    }

    // Saída voluntária em partida em andamento: W.O. 3-0 imediato
    for (const match of room.activeMatches.values()) {
      if (
        (match.blueUserId === client.user.id || match.whiteUserId === client.user.id) &&
        match.engine.phase !== 'finished'
      ) {
        const leaverIsBlue = match.blueUserId === client.user.id;
        this.applyForfeit(room, match, leaverIsBlue ? 'white' : 'blue');
      }
    }

    room.participants = room.participants.filter((p) => p.userId !== client.user.id);
    if (room.hostUserId === client.user.id) {
      const next = room.participants.find((p) => p.connected);
      if (next) room.hostUserId = next.userId;
    }

    this.broadcastRoomState(room);
    this.sendLobbyRooms(client.ws);
  }

  private selectTeam(client: ConnectedClient, team: TeamSide): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    if (!room || room.status !== 'waiting' || room.mode !== '1v1') return;

    const me = room.participants.find((p) => p.userId === client.user.id);
    if (!me) return;

    const other = room.participants.find((p) => p.userId !== client.user.id);
    me.preferredTeam = team;
    if (other && other.preferredTeam === team) {
      other.preferredTeam = team === 'blue' ? 'white' : 'blue';
    }
    this.broadcastRoomState(room);
  }

  private setDuration(client: ConnectedClient, duration: AllowedDuration): void {
    if (!client.roomCode || !ALLOWED_DURATIONS.includes(duration)) return;
    const room = this.rooms.get(client.roomCode);
    if (!room || room.status !== 'waiting' || room.hostUserId !== client.user.id) return;
    room.durationMinutes = duration;
    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private startRoom(client: ConnectedClient): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    if (!room || room.status !== 'waiting' || room.hostUserId !== client.user.id) return;

    if (room.participants.length < 2) {
      sendMsg(client.ws, {
        type: 'room:error',
        payload: { code: 'NOT_ENOUGH_PLAYERS', message: 'São necessários pelo menos 2 jogadores.' },
      });
      return;
    }

    room.status = 'in_progress';

    if (room.participants.length === 2) {
      room.mode = '1v1';
      room.currentRound = 1;
      room.totalRounds = 1;
      const p1 = room.participants[0];
      const p2 = room.participants[1];
      const blue = p1.preferredTeam === 'white' ? p2 : p1;
      const white = blue.userId === p1.userId ? p2 : p1;

      const matchId = `${room.roomCode}-1V1`;
      room.activeMatches.set(matchId, {
        matchId,
        mode: 'pvp_1v1',
        roundNumber: null,
        blueUserId: blue.userId,
        whiteUserId: white.userId,
        blueDisplayName: blue.displayName,
        whiteDisplayName: white.displayName,
        engine: createInitialMatchState(matchId, 'pvp_1v1', room.durationMinutes, { officiated: room.officiated, conditionSeed: crypto.randomInt(2 ** 32) }),
        inputsByUserId: new Map(),
        persisted: false,
      });
    } else {
      room.mode = 'tournament';
      const ids = room.participants.map((p) => p.userId);
      room.fixtures = generateParallelTournamentRounds(ids, room.roomCode);
      room.totalRounds = Math.max(...room.fixtures.map((f) => f.roundNumber));
      room.currentRound = 1;
      this.spawnRoundMatches(room, 1);
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyRooms();
  }

  private spawnRoundMatches(room: InternalRoom, roundNumber: number): void {
    room.activeMatches.clear();
    const roundFixtures = room.fixtures.filter((f) => f.roundNumber === roundNumber);
    for (const fixture of roundFixtures) {
      fixture.status = 'active';
      const blue = room.participants.find((p) => p.userId === fixture.blueUserId);
      const white = room.participants.find((p) => p.userId === fixture.whiteUserId);
      room.activeMatches.set(fixture.matchId, {
        matchId: fixture.matchId,
        mode: 'tournament',
        roundNumber,
        blueUserId: fixture.blueUserId,
        whiteUserId: fixture.whiteUserId,
        blueDisplayName: blue?.displayName ?? 'Azul',
        whiteDisplayName: white?.displayName ?? 'Branco',
        engine: createInitialMatchState(fixture.matchId, 'tournament', room.durationMinutes, { officiated: room.officiated, conditionSeed: crypto.randomInt(2 ** 32) }),
        inputsByUserId: new Map(),
        persisted: false,
      });
    }
  }

  private setSpectate(client: ConnectedClient, matchId: string | null): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    if (!room) return;
    client.spectatingMatchId = matchId && room.activeMatches.has(matchId) ? matchId : null;
  }

  private clearPlayerInput(match: ActiveMatchInstance, userId: number): void {
    match.inputsByUserId.delete(userId);
    const flight = match.engine.ball.passFlight;
    if (flight && (flight.team === 'blue' ? match.blueUserId : match.whiteUserId) === userId) {
      delete flight.prepared;
    }
  }

  private updateMatchInput(client: ConnectedClient, matchId: string, rawInput: MatchInput): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    const match = room?.activeMatches.get(matchId);
    if (!match) return;
    if (match.blueUserId !== client.user.id && match.whiteUserId !== client.user.id) return;
    const userId = client.user.id;
    if (rawInput?.reset === true) {
      this.clearPlayerInput(match, userId);
      return;
    }
    if (match.engine.phase === 'finished' || match.engine.phase === 'paused_disconnect' ||
        match.engine.phase === 'paused_dead_ball') return;

    const input = clampInput(rawInput);
    const { dx, dy, sprint, pressure, secondPressure } = input;
    const movement = clampInput({ dx, dy, sprint, pressure, secondPressure });
    const buffer: MatchInputBuffer = match.inputsByUserId.get(userId)
      ?? { movement: clampInput(undefined), actions: [] };
    const team = match.blueUserId === userId ? 'blue' : 'white';
    const owner = match.engine.athletes.find(athlete => athlete.id === match.engine.ball.ownerId);
    const defending = owner !== undefined && owner.team !== team;
    if (pressure && !buffer.movement.pressure) buffer.passStartedInDefense = defending;
    if (secondPressure && !buffer.movement.secondPressure) buffer.shotStartedInDefense = defending;
    if (input.passCharge !== undefined && buffer.passStartedInDefense) input.pass = false;
    if (buffer.shotStartedInDefense) input.shootCharge = 0;
    buffer.movement = movement;
    const phase = match.engine.phase;
    const flight = match.engine.ball.passFlight;
    if ((input.switchPlayer || input.superCancel) && flight && !flight.manualOverride
      && (flight.team === 'blue' ? match.blueUserId : match.whiteUserId) === userId) {
      // A escolha manual substitui os comandos que aguardavam este primeiro toque.
      buffer.actions.length = 0;
      delete flight.prepared;
      flight.manualOverride = true;
    }
    const acceptsActions = phase === 'playing' || phase === 'corner' || phase === 'goal_kick' || phase === 'free_kick';
    const hasAction = input.pass || input.switchPlayer || input.lob || input.tackle
      || input.fakeShot || input.superCancel || input.shootCharge > 0;
    if (acceptsActions && hasAction && buffer.actions.length < MAX_PENDING_ACTIONS) {
      buffer.actions.push(input);
    }
    match.inputsByUserId.set(userId, buffer);
  }

  private requestMatchPause(client: ConnectedClient, matchId: string): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    const match = room?.activeMatches.get(matchId);
    if (!match) return;
    if (match.blueUserId !== client.user.id && match.whiteUserId !== client.user.id) return;
    togglePauseRequest(match.engine, client.user.id);
    this.broadcastRoomState(room!);
  }

  private resumeMatchPause(client: ConnectedClient, matchId: string): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    const match = room?.activeMatches.get(matchId);
    if (!match || !room) return;
    if (
      match.blueUserId !== client.user.id &&
      match.whiteUserId !== client.user.id &&
      room.hostUserId !== client.user.id
    ) {
      return;
    }
    resumeFromDeadBallPause(match.engine);
    this.broadcastRoomState(room);
  }

  private handleHostDisconnectDecision(
    client: ConnectedClient,
    matchId: string,
    action: 'wait' | 'forfeit_wo' | 'restart',
  ): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    if (!room || room.hostUserId !== client.user.id) return;

    const match = room.activeMatches.get(matchId);
    if (!match || match.engine.phase !== 'paused_disconnect') return;

    const blueConnected = match.blueUserId
      ? (room.participants.find((p) => p.userId === match.blueUserId)?.connected ?? false)
      : true;
    const whiteConnected = match.whiteUserId
      ? (room.participants.find((p) => p.userId === match.whiteUserId)?.connected ?? false)
      : true;

    if (action === 'wait') {
      match.engine.pausedTimer = PAUSE_DISCONNECT_TIMEOUT_SEC;
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'forfeit_wo') {
      const winnerSide: TeamSide = !blueConnected && whiteConnected ? 'white' : 'blue';
      this.applyForfeit(room, match, winnerSide);
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'restart') {
      if (!blueConnected || !whiteConnected) return;
      match.inputsByUserId.clear();
      match.engine.scoreBlue = 0;
      match.engine.scoreWhite = 0;
      match.engine.clockSeconds = 0;
      match.engine.half = 1;
      match.engine.attackSideFlipped = false;
      match.engine.pausedReason = null;
      match.engine.phaseBeforePause = null;
      resetPositionsForKickoff(match.engine);
      match.engine.phase = 'kickoff';
      match.engine.phaseTimer = 0.6;
      this.broadcastRoomState(room);
    }
  }

  private applyForfeit(room: InternalRoom, match: ActiveMatchInstance, winnerSide: TeamSide): void {
    match.engine.scoreBlue = winnerSide === 'blue' ? 3 : 0;
    match.engine.scoreWhite = winnerSide === 'white' ? 3 : 0;
    match.engine.phase = 'finished';
    this.finalizeMatch(room, match, true);
  }

  private tick(): void {
    this.tickCounter += 1;
    const shouldBroadcastSnapshot = this.tickCounter % 2 === 0; // 30Hz

    for (const room of this.rooms.values()) {
      if (room.status !== 'in_progress') continue;

      let anyFinishedThisTick = false;

      for (const match of room.activeMatches.values()) {
        if (match.engine.phase === 'paused_disconnect') {
          match.engine.pausedTimer -= FIXED_DT;
          const blueConn = match.blueUserId
            ? (room.participants.find((p) => p.userId === match.blueUserId)?.connected ?? false)
            : true;
          const whiteConn = match.whiteUserId
            ? (room.participants.find((p) => p.userId === match.whiteUserId)?.connected ?? false)
            : true;

          if (blueConn && whiteConn) {
            match.engine.phase = match.engine.phaseBeforePause ?? 'playing';
            match.engine.phaseBeforePause = null;
            match.engine.pausedReason = null;
            match.engine.pausedTimer = 0;
          } else if (match.engine.pausedTimer <= 0) {
            this.applyForfeit(room, match, blueConn ? 'blue' : 'white');
            anyFinishedThisTick = true;
          }
          continue;
        }

        if (match.engine.phase === 'finished') continue;

        const phase = match.engine.phase;
        const inputs = this.buildMatchInputs(match);
        stepMatch(match.engine, inputs, FIXED_DT);
        if (match.engine.contacts.length > 0) {
          (match.pendingContacts ??= []).push(...match.engine.contacts);
        }
        if (match.engine.phase === 'paused_dead_ball') {
          match.inputsByUserId.clear();
        } else if (phase !== match.engine.phase) {
          for (const buffer of match.inputsByUserId.values()) buffer.actions.length = 0;
        }

        if ((match.engine.phase as string) === 'finished' && !match.persisted) {
          this.finalizeMatch(room, match, false);
          anyFinishedThisTick = true;
        }

        if (shouldBroadcastSnapshot) {
          this.broadcastSnapshot(room, match);
        }
      }

      if (anyFinishedThisTick) {
        this.advanceRoomStateAfterMatchEnd(room);
      }
    }
  }

  private buildMatchInputs(match: ActiveMatchInstance): Record<string, Partial<PlayerInput>> {
    const combined: Record<string, Partial<PlayerInput>> = {};

    const blueAi = computeAiInputs(match.engine, 'blue', match.blueUserId !== null);
    const whiteAi = computeAiInputs(match.engine, 'white', match.whiteUserId !== null);
    Object.assign(combined, blueAi, whiteAi);

    for (const [team, userId] of [['blue', match.blueUserId], ['white', match.whiteUserId]] as const) {
      if (userId === null) continue;
      const buffer = match.inputsByUserId.get(userId);
      const controlled = match.engine.athletes.find((a) => a.team === team && a.isControlled);
      if (buffer && controlled) {
        const action = buffer.actions.shift() ?? buffer.movement;
        combined[controlled.id] = {
          ...action, pressure: buffer.movement.pressure, secondPressure: buffer.movement.secondPressure,
        };
      }
    }

    return combined;
  }

  private finalizeMatch(room: InternalRoom, match: ActiveMatchInstance, isForfeit: boolean): void {
    if (match.persisted) return;
    match.persisted = true;
    match.inputsByUserId.clear();
    delete match.engine.ball.passFlight;

    const { scoreBlue, scoreWhite, maxDeficitBlue, maxDeficitWhite } = match.engine;
    const winnerSide: 'blue' | 'white' | 'draw' =
      scoreBlue > scoreWhite ? 'blue' : scoreWhite > scoreBlue ? 'white' : 'draw';
    const maxDeficitOvercome =
      winnerSide === 'blue' ? maxDeficitBlue : winnerSide === 'white' ? maxDeficitWhite : 0;

    const historicTags = evaluateHistoricTags({
      mode: match.mode,
      blueScore: scoreBlue,
      whiteScore: scoreWhite,
      maxDeficitOvercome,
      isForfeit,
    });

    recordMatchResult({
      mode: match.mode,
      roundNumber: match.roundNumber,
      blueUserId: match.blueUserId,
      whiteUserId: match.whiteUserId,
      blueScore: scoreBlue,
      whiteScore: scoreWhite,
      winnerSide,
      maxDeficitOvercome,
      durationMinutes: room.durationMinutes,
      isForfeit,
      historicTags,
    });

    const fixture = room.fixtures.find((f) => f.matchId === match.matchId);
    if (fixture) {
      fixture.blueScore = scoreBlue;
      fixture.whiteScore = scoreWhite;
      fixture.status = 'finished';
      fixture.isForfeit = isForfeit;
    }
  }

  private advanceRoomStateAfterMatchEnd(room: InternalRoom): void {
    if (room.mode === 'solo' || room.mode === '1v1') {
      room.status = 'completed';
      const match = Array.from(room.activeMatches.values())[0];
      if (match) {
        const { scoreBlue, scoreWhite } = match.engine;
        room.winnerUserId =
          scoreBlue > scoreWhite ? match.blueUserId : scoreWhite > scoreBlue ? match.whiteUserId : null;
      }
      this.broadcastRoomState(room);
      return;
    }

    // Torneio: verifica se todas as partidas da rodada atual finalizaram
    const allFinished = Array.from(room.activeMatches.values()).every((m) => m.engine.phase === 'finished');
    if (!allFinished) {
      this.broadcastRoomState(room);
      return;
    }

    // Se acabou a Final Decisiva
    const hasFinal = Array.from(room.activeMatches.values()).some((m) => m.mode === 'tournament_final');
    if (hasFinal) {
      const finalMatch = Array.from(room.activeMatches.values())[0];
      room.status = 'completed';
      room.winnerUserId =
        finalMatch.engine.scoreBlue >= finalMatch.engine.scoreWhite
          ? finalMatch.blueUserId
          : finalMatch.whiteUserId;
      this.broadcastRoomState(room);
      return;
    }

    if (room.currentRound < room.totalRounds) {
      room.currentRound += 1;
      this.spawnRoundMatches(room, room.currentRound);
      this.broadcastRoomState(room);
      return;
    }

    const outcome = resolveTournamentOutcome(
      room.participants.map((p) => ({ userId: p.userId, displayName: p.displayName })),
      room.fixtures,
      room.roomCode,
    );

    if (outcome.needsTiebreakerFinal) {
      const [u1, u2] = outcome.finalists;
      const p1 = room.participants.find((p) => p.userId === u1)!;
      const p2 = room.participants.find((p) => p.userId === u2)!;
      const finalId = `${room.roomCode}-FINAL`;
      room.activeMatches.clear();
      room.activeMatches.set(finalId, {
        matchId: finalId,
        mode: 'tournament_final',
        roundNumber: room.totalRounds + 1,
        blueUserId: p1.userId,
        whiteUserId: p2.userId,
        blueDisplayName: p1.displayName,
        whiteDisplayName: p2.displayName,
        engine: createInitialMatchState(finalId, 'tournament_final', room.durationMinutes, { officiated: room.officiated, conditionSeed: crypto.randomInt(2 ** 32) }),
        inputsByUserId: new Map(),
        persisted: false,
      });
      this.broadcastRoomState(room);
      return;
    }

    room.status = 'completed';
    room.winnerUserId = outcome.winnerUserId;
    this.broadcastRoomState(room);
  }

  private broadcastSnapshot(room: InternalRoom, match: ActiveMatchInstance): void {
    const snapshot = toMatchSnapshot(match.engine);
    const contacts = match.pendingContacts;
    delete match.pendingContacts;
    const msg: ServerToClientMessage = {
      type: 'match:snapshot',
      payload: { matchId: match.matchId, snapshot, contacts },
    };

    for (const p of room.participants) {
      const client = this.clients.get(p.userId);
      if (!client) continue;
      const isPlayer = match.blueUserId === p.userId || match.whiteUserId === p.userId;
      const isSpectating = client.spectatingMatchId === match.matchId;
      if (isPlayer || isSpectating) {
        sendMsg(client.ws, msg);
      }
    }
  }

  private toRoomState(room: InternalRoom): RoomState {
    const standings =
      room.mode === 'tournament'
        ? computeTournamentStandings(
            room.participants.map((p) => ({ userId: p.userId, displayName: p.displayName })),
            room.fixtures,
            room.roomCode,
          )
        : [];

    return {
      roomCode: room.roomCode,
      name: room.name,
      solo: room.solo,
      hostUserId: room.hostUserId,
      durationMinutes: room.durationMinutes,
      officiated: room.officiated,
      status: room.status,
      mode: room.mode,
      participants: room.participants,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      standings,
      fixtures: room.fixtures,
      activeMatches: Array.from(room.activeMatches.values()).map((m) => ({
        matchId: m.matchId,
        blueUserId: m.blueUserId ?? 0,
        whiteUserId: m.whiteUserId,
        blueDisplayName: m.blueDisplayName,
        whiteDisplayName: m.whiteDisplayName,
        phase: m.engine.phase,
        scoreBlue: m.engine.scoreBlue,
        scoreWhite: m.engine.scoreWhite,
        clockSeconds: Math.floor(m.engine.clockSeconds),
      })),
      winnerUserId: room.winnerUserId,
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    const state = this.toRoomState(room);
    for (const p of room.participants) {
      const client = this.clients.get(p.userId);
      if (client) {
        sendMsg(client.ws, { type: 'room:state', payload: state });
      }
    }
  }

  private getLobbySummaries(): RoomSummary[] {
    const summaries: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.solo) continue;
      const host = room.participants.find((p) => p.userId === room.hostUserId);
      summaries.push({
        roomCode: room.roomCode,
        name: room.name,
        hostDisplayName: host?.displayName ?? 'Host',
        playerCount: room.participants.length,
        maxPlayers: MAX_ROOM_PLAYERS,
        durationMinutes: room.durationMinutes,
        officiated: room.officiated,
        status: room.status,
      });
    }
    return summaries;
  }

  private sendLobbyRooms(ws: WebSocket): void {
    sendMsg(ws, { type: 'lobby:rooms', payload: { rooms: this.getLobbySummaries() } });
  }

  private broadcastLobbyRooms(): void {
    const rooms = this.getLobbySummaries();
    for (const client of this.clients.values()) {
      if (!client.roomCode) {
        sendMsg(client.ws, { type: 'lobby:rooms', payload: { rooms } });
      }
    }
  }

  // Helpers para testes unitários
  getRoomStateForTest(roomCode: string): RoomState | null {
    const room = this.rooms.get(roomCode);
    return room ? this.toRoomState(room) : null;
  }
}
