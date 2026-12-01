import { createContext, useCallback, useContext, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import type {
  BallContactEvent,
  ClientToServerMessage,
  MatchSnapshot,
  RoomState,
  RoomSummary,
  ServerToClientMessage,
} from '../shared/types';
import { useAuth } from '../context/AuthContext';

interface SocketContextValue {
  connected: boolean;
  lobbyRooms: RoomSummary[];
  roomState: RoomState | null;
  lastError: string | null;
  latestSnapshotsRef: MutableRefObject<Map<string, MatchSnapshot>>;
  contactsByMatchRef: MutableRefObject<Map<string, BallContactEvent[]>>;
  sendMessage: (msg: ClientToServerMessage) => void;
  clearError: () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lobbyRooms, setLobbyRooms] = useState<RoomSummary[]>([]);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const latestSnapshotsRef = useRef<Map<string, MatchSnapshot>>(new Map());
  const contactsByMatchRef = useRef<Map<string, BallContactEvent[]>>(new Map());

  useEffect(() => {
    if (!user) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      setRoomState(null);
      setLobbyRooms([]);
      contactsByMatchRef.current.clear();
      return;
    }

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!disposed) setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerToClientMessage;
          switch (msg.type) {
            case 'lobby:rooms':
              setLobbyRooms(msg.payload.rooms);
              break;
            case 'room:state':
              setRoomState(msg.payload);
              break;
            case 'room:error':
              setLastError(msg.payload.message);
              break;
            case 'match:snapshot': {
              const { matchId, snapshot, contacts } = msg.payload;
              latestSnapshotsRef.current.set(matchId, snapshot);
              if (contacts?.length) {
                const pending = contactsByMatchRef.current.get(matchId) ?? [];
                contactsByMatchRef.current.set(matchId, [...pending, ...contacts].slice(-64));
              }
              break;
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnected(false);
        wsRef.current = null;
        reconnectTimer = setTimeout(connect, 2000);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user]);

  const sendMessage = useCallback((msg: ClientToServerMessage) => {
    if (msg.type === 'room:leave') {
      setRoomState(null);
      latestSnapshotsRef.current.clear();
      contactsByMatchRef.current.clear();
    }
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        lobbyRooms,
        roomState,
        lastError,
        latestSnapshotsRef,
        contactsByMatchRef,
        sendMessage,
        clearError,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside SocketProvider');
  }
  return ctx;
}
