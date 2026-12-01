import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { createUserRecord, initDb } from '../../src/server/db.js';
import { RoomManager } from '../../src/server/rooms.js';
import { PITCH_WIDTH } from '../../src/shared/constants.js';
import { clampInput } from '../../src/shared/engine/physics.js';
import type { MatchInput, ServerToClientMessage, UserPublic } from '../../src/shared/types.js';

function createMockSocket(): { ws: WebSocket; messages: ServerToClientMessage[] } {
  const messages: ServerToClientMessage[] = [];
  const ws = {
    readyState: 1,
    send: (raw: string) => {
      messages.push(JSON.parse(raw) as ServerToClientMessage);
    },
    close: () => {},
  } as unknown as WebSocket;
  return { ws, messages };
}

function makeUser(id: number, name: string): UserPublic {
  return { id, username: `u${id}`, displayName: name, role: 'player', isActive: true };
}

describe('RoomManager (Salas LAN, Solo via WS, Campeonato Paralelo e Desconexão)', () => {
  it('cria sala Solo jogando de Branco e inicia imediatamente', () => {
    process.env.INITIAL_ADMIN_USER = 'admin';
    process.env.INITIAL_ADMIN_PASS = 'admin123';
    initDb(':memory:');

    const rm = new RoomManager();
    const { ws, messages } = createMockSocket();
    const user = makeUser(10, 'Renato');

    rm.handleConnection(ws, user);
    rm.handleMessage(10, {
      type: 'room:create',
      payload: { name: 'Treino', durationMinutes: 5, solo: true, team: 'white' },
    });

    const roomMsg = messages.find((m) => m.type === 'room:state');
    expect(roomMsg).toBeDefined();
    if (roomMsg && roomMsg.type === 'room:state') {
      expect(roomMsg.payload.solo).toBe(true);
      expect(roomMsg.payload.status).toBe('in_progress');
      expect(roomMsg.payload.activeMatches).toHaveLength(1);
      expect(roomMsg.payload.activeMatches[0].whiteUserId).toBe(10);
    }
  });

  it('suporta sala LAN de 4 jogadores com 2 partidas simultâneas e pausa por desconexão', () => {
    process.env.INITIAL_ADMIN_USER = 'admin';
    process.env.INITIAL_ADMIN_PASS = 'admin123';
    initDb(':memory:');

    const rm = new RoomManager();
    const sockets = [1, 2, 3, 4].map((idx) => ({
      user: createUserRecord(`dev${idx}`, `Dev ${idx}`, '1234', 'player'),
      ...createMockSocket(),
    }));

    for (const s of sockets) {
      rm.handleConnection(s.ws, s.user);
    }

    rm.handleMessage(sockets[0].user.id, { type: 'room:create', payload: { name: 'Copa LAN', durationMinutes: 5 } });
    const created = sockets[0].messages.find((m) => m.type === 'room:state');
    expect(created).toBeDefined();
    const roomCode = created?.type === 'room:state' ? created.payload.roomCode : '';

    rm.handleMessage(sockets[1].user.id, { type: 'room:join', payload: { roomCode } });
    rm.handleMessage(sockets[2].user.id, { type: 'room:join', payload: { roomCode } });
    rm.handleMessage(sockets[3].user.id, { type: 'room:join', payload: { roomCode } });
    rm.handleMessage(sockets[0].user.id, { type: 'room:start' });

    const state = rm.getRoomStateForTest(roomCode);
    expect(state?.mode).toBe('tournament');
    expect(state?.totalRounds).toBe(3);
    expect(state?.activeMatches).toHaveLength(2);

    // Simula queda do jogador 2
    rm.handleDisconnect(sockets[1].user.id, sockets[1].ws);
    const afterDisconnect = rm.getRoomStateForTest(roomCode);
    const pausedMatch = afterDisconnect?.activeMatches.find((m) => m.phase === 'paused_disconnect');
    expect(pausedMatch).toBeDefined();

    // Host aplica W.O. (3-0)
    rm.handleMessage(sockets[0].user.id, {
      type: 'match:host_disconnect_decision',
      payload: { matchId: pausedMatch!.matchId, action: 'forfeit_wo' },
    });

    const afterWo = rm.getRoomStateForTest(roomCode);
    const finishedFixture = afterWo?.fixtures.find((f) => f.matchId === pausedMatch!.matchId);
    expect(finishedFixture?.status).toBe('finished');
    expect(finishedFixture?.isForfeit).toBe(true);
  });
});

describe('SIR-250: contatos confirmados', () => {
  it.each(['solo', 'lan'] as const)('entrega os contatos entre snapshots em ordem uma vez (%s)', (mode) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubEnv('INITIAL_ADMIN_USER', 'admin');
    vi.stubEnv('INITIAL_ADMIN_PASS', 'admin123');
    const manager = new RoomManager();
    try {
      initDb(':memory:');
      const sockets = Array.from({ length: mode === 'solo' ? 1 : 3 }, (_, index) => ({
        ...createMockSocket(),
        user: makeUser(index + 10, 'Jogador de teste'),
      }));
      for (const socket of sockets) manager.handleConnection(socket.ws, socket.user);
      const host = sockets[0];
      manager.handleMessage(host.user.id, {
        type: 'room:create', payload: { name: 'Contatos', durationMinutes: 5, solo: mode === 'solo', team: 'blue' },
      });
      const roomCode = host.messages.find((message) => message.type === 'room:state')?.payload.roomCode;
      if (!roomCode) throw new Error('Sala indisponível');
      for (const socket of sockets.slice(1)) {
        manager.handleMessage(socket.user.id, { type: 'room:join', payload: { roomCode } });
      }
      if (mode === 'lan') manager.handleMessage(host.user.id, { type: 'room:start' });
      const room = manager.getRoomStateForTest(roomCode);
      const match = room?.activeMatches[0];
      if (!match?.blueUserId) throw new Error('Partida indisponível');
      const engine = manager['rooms'].get(roomCode)?.activeMatches.get(match.matchId)?.engine;
      if (!engine) throw new Error('Motor indisponível');
      for (const { user } of sockets) {
        if (user.id !== match.blueUserId && user.id !== match.whiteUserId) {
          manager.handleMessage(user.id, { type: 'room:spectate', payload: { matchId: match.matchId } });
        }
      }
      const snapshots = (socket: typeof host) => socket.messages
        .filter((msg) => msg.type === 'match:snapshot' && msg.payload.matchId === match.matchId)
        .map((msg) => msg.type === 'match:snapshot' ? msg.payload : undefined);
      const send = (input: Partial<MatchInput>) => manager.handleMessage(match.blueUserId!, {
        type: 'match:input', payload: { matchId: match.matchId, input: clampInput(input) },
      });
      const step = () => vi.advanceTimersToNextTimer();

      engine.phase = 'playing';
      Object.assign(engine.ball, { x: 600, y: 60, ownerId: null });
      manager.startLoop();
      send({ shootCharge: 1 });
      step();
      step();
      expect(snapshots(host).at(-1)?.contacts ?? []).toEqual([]);

      Object.assign(engine.athletes.find(({ id }) => id === 'blue_ATA')!, { x: 400, y: 350, vx: 0, vy: 0 });
      Object.assign(engine.athletes.find(({ id }) => id === 'blue_ALA_N')!, { x: 432, y: 350, vx: 0, vy: 0 });
      Object.assign(engine.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });
      send({ pass: true });
      step();
      step();
      const events = snapshots(host).at(-1)?.contacts;
      expect(events?.map(({ sequence, kind, athleteId }) => ({ sequence, kind, athleteId }))).toEqual([
        { sequence: 1, kind: 'pass', athleteId: 'blue_ATA' },
        { sequence: 2, kind: 'control', athleteId: 'blue_ALA_N' },
      ]);
      for (const socket of sockets) expect(snapshots(socket).at(-1)?.contacts).toEqual(events);
      step();
      step();
      for (const socket of sockets) expect(snapshots(socket).at(-1)?.contacts ?? []).toEqual([]);
    } finally {
      manager.stopLoop();
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

describe('SIR-248: passe e chute de primeira', () => {
  it.each(['pass', 'shot', 'intercepted', 'manual', 'blur'] as const)('resolve o comando preparado na sala (%s)', (scenario) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubEnv('INITIAL_ADMIN_USER', 'admin');
    vi.stubEnv('INITIAL_ADMIN_PASS', 'admin123');
    const manager = new RoomManager();
    try {
      initDb(':memory:');
      const { ws, messages } = createMockSocket();
      const user = makeUser(10, 'Tabela');
      manager.handleConnection(ws, user);
      manager.handleMessage(user.id, {
        type: 'room:create',
        payload: { name: 'Tabela', durationMinutes: 5, solo: true, team: 'blue' },
      }, ws);
      const room = messages.find((message) => message.type === 'room:state');
      const matchId = room?.payload.activeMatches[0]?.matchId;
      if (!room || !matchId) throw new Error('Partida de teste indisponível');
      const engine = manager['rooms'].get(room.payload.roomCode)?.activeMatches.get(matchId)?.engine;
      if (!engine) throw new Error('Motor da partida indisponível');
      const player = (id: string) => engine.athletes.find((athlete) => athlete.id === id)!;
      const controlled = () => engine.athletes.find((athlete) => athlete.team === 'blue' && athlete.isControlled)?.id;
      const send = ({ reset, ...input }: Partial<MatchInput>) => manager.handleMessage(user.id, {
        type: 'match:input', payload: { matchId, input: { ...clampInput(input), reset } },
      }, ws);
      const advance = () => vi.advanceTimersToNextTimer();

      engine.phase = 'playing';
      // A referência da SIR-248 usa atletas neutros nos mesmos pontos do campo.
      for (const athlete of engine.athletes) delete athlete.profile;
      Object.assign(player('blue_ATA'), { x: 400, y: 350 });
      Object.assign(player('blue_ALA_N'), { x: 500, y: 350 });
      Object.assign(player('white_DEF'), scenario === 'intercepted' ? { x: 459, y: 350 } : { x: 500, y: 550 });
      Object.assign(engine.ball, { x: 400, y: 350, ownerId: 'blue_ATA' });
      manager.startLoop();
      send({ pass: true });
      advance();
      expect(controlled()).toBe('blue_ALA_N');

      send(scenario === 'shot' ? { shootCharge: 0.5, dy: -1 } : { pass: true, passCharge: 0.5 });
      send({});
      advance();
      expect(engine.ball.passFlight?.prepared?.kind).toBe(scenario === 'shot' ? 'shot' : 'pass');
      if (scenario === 'pass') expect(engine.ball.passFlight?.prepared?.passCharge).toBe(0.5);
      if (scenario === 'manual') {
        send({ pass: true });
        send({ switchPlayer: true });
        expect(engine.ball.passFlight?.prepared).toBeUndefined();
      }
      if (scenario === 'blur') send({ reset: true });
      advance();

      if (scenario === 'manual') {
        expect(engine.ball.passFlight?.manualOverride).toBe(true);
        expect(engine.ball.passFlight?.prepared).toBeUndefined();
        expect(controlled()).toBe('blue_ATA');
      }
      if (scenario === 'blur') expect(engine.ball.passFlight?.prepared).toBeUndefined();

      for (let i = 0; engine.ball.reception === undefined && i < 35; i++) advance();
      expect(engine.ball.reception).toBeDefined();
      if (scenario === 'pass' || scenario === 'shot') {
        expect(engine.ball.reception).toMatchObject({ athleteId: 'blue_ALA_N', firstTime: scenario });
        expect(engine.ball.ownerId).toBeNull();
        expect(engine.ball.passFlight?.prepared).toBeUndefined();
        if (scenario === 'pass') {
          expect(controlled()).toBe('blue_ATA');
          expect(engine.ball.vx).toBeLessThan(0);
          expect(Math.hypot(engine.ball.vx, engine.ball.vy)).toBeGreaterThanOrEqual(539);
        } else {
          expect(engine.ball.vy).toBeCloseTo(-927.1);
          expect(engine.ball.vz).toBe(57);
          advance();
          expect(engine.ball.y).toBeLessThan(350);
          expect(engine.ball.vz).toBeLessThan(140);
        }
      } else {
        expect(engine.ball.reception?.firstTime).toBeUndefined();
        expect(engine.ball.passFlight).toBeUndefined();
        expect(engine.ball.reception?.athleteId).toBe(scenario === 'intercepted' ? 'white_DEF' : 'blue_ALA_N');
        if (scenario === 'manual') expect(controlled()).toBe('blue_ATA');
        if (scenario === 'intercepted') {
          const receiver = player('blue_ALA_N');
          Object.assign(engine.ball, { ownerId: null, x: receiver.x, y: receiver.y, z: 0, vx: 0, vy: 0, vz: 0 });
          advance();
          expect(engine.ball.ownerId).toBe(receiver.id);
          expect(engine.ball.reception?.firstTime).toBeUndefined();
        }
      }
    } finally {
      manager.stopLoop();
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

describe('SIR-243: regressão do input entre ticks da SIR-242', () => {
  it('consome cada pressão de J/Z uma vez mesmo com a soltura no mesmo tick', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubEnv('INITIAL_ADMIN_USER', 'admin');
    vi.stubEnv('INITIAL_ADMIN_PASS', 'admin123');
    try {
      initDb(':memory:');
      function replay(sequence: 'tap' | 'held' | 'two' | 'reset' | 'reconnect' | 'new room' | 'pause') {
        const rm = new RoomManager();
        const { ws, messages } = createMockSocket();
        const user = makeUser(10, 'Referência');
        rm.handleConnection(ws, user);
        rm.handleMessage(user.id, {
          type: 'room:create',
          payload: { name: 'Referência', durationMinutes: 5, solo: true, team: 'blue' },
        });
        const room = messages.find((message) => message.type === 'room:state');
        const matchId = room?.payload.activeMatches[0].matchId;
        if (!room || !matchId) throw new Error('Partida de referência não foi criada');

        const latestSnapshot = () => messages.slice().reverse().find((message) => message.type === 'match:snapshot')?.payload.snapshot;
        const sendInput = ({ reset, ...input }: Partial<MatchInput>) => rm.handleMessage(user.id, {
          type: 'match:input',
          payload: { matchId, input: { ...clampInput(input), reset } },
        }, ws);
        rm.startLoop();
        try {
          for (let tick = 0; tick < 36; tick++) vi.advanceTimersToNextTimer();
          const before = latestSnapshot();
          expect(before?.phase).toBe('playing');
          expect(before?.ball.ownerId).toBeNull();
          if (sequence === 'two') vi.advanceTimersToNextTimer();
          sendInput({ pass: true, dx: 1 });
          if (sequence !== 'held') sendInput({});
          if (sequence === 'two') {
            sendInput({ pass: true, dx: -1 });
            sendInput({});
          }
          if (sequence === 'reset') sendInput({ reset: true });
          if (sequence === 'pause') {
            const engine = rm['rooms'].get(room.payload.roomCode)?.activeMatches.get(matchId)?.engine;
            if (!engine) throw new Error('Motor da partida indisponível');
            Object.assign(engine.ball, { x: PITCH_WIDTH + 2, y: 120, z: 0, lastTouchTeam: 'white' });
            sendInput({ pass: true });
            rm.handleMessage(user.id, { type: 'match:request_pause', payload: { matchId } }, ws);
            vi.advanceTimersToNextTimer();
            expect(engine.phase).toBe('paused_dead_ball');
            sendInput({ pass: true });
            rm.handleMessage(user.id, { type: 'match:resume', payload: { matchId } }, ws);
            vi.advanceTimersToNextTimer();
            expect(latestSnapshot()?.phase).toBe('corner');
            return [];
          }
          if (sequence === 'reconnect') {
            const replacement = createMockSocket();
            rm.handleConnection(replacement.ws, user);
            sendInput({ pass: true });
            vi.advanceTimersToNextTimer();
            vi.advanceTimersToNextTimer();
            return replacement.messages
              .filter((message) => message.type === 'match:snapshot')
              .map(({ payload: { snapshot } }) => ({
                tick: snapshot.tick,
                active: snapshot.athletes.find((a) => a.team === 'blue' && a.isControlled)?.id,
              }));
          }
          if (sequence === 'new room') {
            rm.handleMessage(user.id, { type: 'room:leave' }, ws);
            rm.handleMessage(user.id, {
              type: 'room:create',
              payload: { name: 'Nova sala', durationMinutes: 5, solo: true, team: 'blue' },
            }, ws);
            for (let tick = 0; tick < 36; tick++) vi.advanceTimersToNextTimer();
            sendInput({ pass: true }); // mensagem atrasada com o ID da partida anterior
          }
          vi.advanceTimersToNextTimer();
          vi.advanceTimersToNextTimer();
          if (sequence === 'held') sendInput({ dx: 1 });
          const after = latestSnapshot();
          expect(after?.tick).toBe(38);
          if (sequence === 'two') {
            expect(after?.athletes.find(({ id }) => id === 'blue_ATA')?.x).toBeGreaterThan(520);
          }
          vi.advanceTimersToNextTimer();
          vi.advanceTimersToNextTimer();
          const later = latestSnapshot();
          return [before, after, later].map((snapshot) => ({
            tick: snapshot?.tick,
            active: snapshot?.athletes.find((a) => a.team === 'blue' && a.isControlled)?.id,
          }));
        } finally {
          rm.stopLoop();
        }
      }

      const tap = replay('tap');
      const held = replay('held');
      expect(replay('tap')).toEqual(tap);
      expect(replay('held')).toEqual(held);
      expect(tap).toEqual(held);
      expect(tap.map(({ active }) => active)).toEqual(['blue_ATA', 'blue_ALA_N', 'blue_ALA_N']);
      expect(replay('two').map(({ active }) => active)).toEqual(['blue_ATA', 'blue_ALA_N', 'blue_ATA']);
      expect(replay('reset').map(({ active }) => active)).toEqual(['blue_ATA', 'blue_ATA', 'blue_ATA']);
      expect(replay('reconnect')).toEqual([{ tick: 38, active: 'blue_ATA' }]);
      expect(replay('new room').map(({ active }) => active)).toEqual(['blue_ATA', 'blue_ATA', 'blue_ATA']);
      replay('pause');
      if (process.env.BRASFUT_GAMEPLAY_BASELINE === '1') {
        console.log('SIR-243 ' + JSON.stringify({ tap, held }));
      }
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

it.each([0, 24])('SIR-254: mantém 3600 ticks por minuto com atraso inicial de %i ms', (delay) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  const manager = new RoomManager();
  const { ws, messages } = createMockSocket();
  try {
    manager.handleConnection(ws, makeUser(900, 'Relógio'));
    manager.handleMessage(900, {
      type: 'room:create',
      payload: { name: 'Relógio', durationMinutes: 5, solo: true, team: 'blue' },
    });
    const schedule = globalThis.setTimeout;
    const timer = vi.spyOn(globalThis, 'setTimeout')
      .mockImplementationOnce((callback, timeout) => schedule(callback, (timeout ?? 0) + delay));
    try {
      manager.startLoop();
    } finally {
      timer.mockRestore();
    }
    vi.advanceTimersByTime(60_000);
    const snapshots = messages.filter((message) => message.type === 'match:snapshot');
    expect(snapshots.at(-1)?.payload.snapshot.tick).toBe(3600);
  } finally {
    manager.stopLoop();
    vi.useRealTimers();
  }
});

it('SIR-259: soltar a tecla da dobra após recuperar a bola não chuta', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  const manager = new RoomManager();
  const { ws } = createMockSocket();
  try {
    manager.handleConnection(ws, makeUser(901, 'Pressão'));
    manager.handleMessage(901, {
      type: 'room:create',
      payload: { name: 'Pressão', durationMinutes: 5, solo: true, team: 'blue' },
    });
    const room = [...manager['rooms'].values()][0];
    const match = [...room.activeMatches.values()][0];
    const { engine } = match;
    engine.phase = 'playing';
    const ours = engine.athletes.find(a => a.id === 'blue_ATA')!;
    const theirs = engine.athletes.find(a => a.id === 'white_ATA')!;
    const send = (input: Partial<MatchInput>) => manager.handleMessage(901, {
      type: 'match:input', payload: { matchId: match.matchId, input: clampInput(input) },
    }, ws);
    Object.assign(engine.ball, { ownerId: theirs.id, x: theirs.x, y: theirs.y });
    send({ secondPressure: true });
    Object.assign(engine.ball, { ownerId: ours.id, x: ours.x, y: ours.y });
    send({ secondPressure: false });
    send({ shootCharge: 1 });
    manager.startLoop();
    vi.advanceTimersToNextTimer();
    expect(engine.contacts.some(contact => contact.kind === 'shot')).toBe(false);
    expect(engine.ball.ownerId).toBe(ours.id);

    send({ secondPressure: true });
    send({ secondPressure: false });
    send({ shootCharge: 1 });
    vi.advanceTimersToNextTimer();
    expect(engine.contacts.map(contact => contact.kind)).toContain('shot');
  } finally {
    manager.stopLoop();
    vi.useRealTimers();
  }
});
