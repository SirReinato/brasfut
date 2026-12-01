import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { createUserRecord, initDb } from '../../src/server/db.js';
import { RoomManager } from '../../src/server/rooms.js';
import type { ServerToClientMessage, UserPublic } from '../../src/shared/types.js';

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
