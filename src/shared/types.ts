export type TeamSide = 'blue' | 'white';
export type UserRole = 'admin' | 'player';
export type AllowedDuration = 5 | 7 | 10;
export type AthleteRole = 'GK' | 'DEF' | 'ALA_N' | 'ALA_S' | 'ATA';

export type MatchMode = 'solo' | 'pvp_1v1' | 'tournament' | 'tournament_final';

export type MatchPhase =
  | 'kickoff'
  | 'playing'
  | 'corner'
  | 'goal_kick'
  | 'free_kick'
  | 'goal_celebration'
  | 'halftime'
  | 'paused_dead_ball'
  | 'paused_disconnect'
  | 'finished';

export type HistoricTag =
  | 'VIRADA_HISTORICA'
  | 'CHUVA_DE_GOLS'
  | 'GOLEADA'
  | 'FINAL_DECISIVA';

export interface UserPublic {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  isActive?: boolean;
}

export interface PlayerInput {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  pass: boolean;
  switchPlayer?: boolean;
  shootCharge: number;
  passCharge?: number;
  placedShot?: boolean;
  fakeShot?: boolean;
  superCancel?: boolean;
  pressure?: boolean;
  secondPressure?: boolean;
  lob: boolean;
  sprint: boolean;
  tackle: boolean;
}

/** Direção e corrida são contínuas. As ações valem uma vez por mensagem. */
export interface MatchInput extends PlayerInput {
  reset?: true;
}

export interface AthleteProfile {
  balance: number;
  topSpeed: number;
  shotPower: number;
  condition: -2 | -1 | 0 | 1 | 2;
}

export interface AthleteState {
  profile?: AthleteProfile;
  id: string;
  team: TeamSide;
  role: AthleteRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  stamina: number;
  tackleTimer: number;
  tackleCooldown: number;
  isControlled: boolean;
}

export interface BallReception {
  athleteId: string;
  tick: number;
  kind: 'cushioned' | 'oriented' | 'loose';
  contactHeight: number;
  firstTime?: 'pass' | 'shot';
}

export interface PassFlight {
  team: TeamSide;
  passerId: string;
  passerX: number;
  passerY: number;
  receiverId: string;
  targetX: number;
  targetY: number;
  expiresAtTick: number;
  manualOverride?: true;
  prepared?: {
    kind: 'pass' | 'shot';
    dx: PlayerInput['dx'];
    dy: PlayerInput['dy'];
    charge: number;
    passCharge?: number;
    placedShot?: boolean;
    expiresAtTick: number;
  };
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string | null;
  dribble?: { distanceSinceTouch: number };
  reception?: BallReception;
  passFlight?: PassFlight;
  lastTouchTeam: TeamSide | null;
}

export type BallContactKind = 'pass' | 'shot' | 'lob' | 'control' | 'deflect';

export interface BallContactEvent {
  sequence: number;
  tick: number;
  fraction: number;
  kind: BallContactKind;
  athleteId: string | null;
  team: TeamSide | null;
  controlledAthleteId: string | null;
  x: number;
  y: number;
  z: number;
}

export interface MatchCard {
  athleteId: string;
  team: TeamSide;
  color: 'yellow' | 'red';
  tick: number;
}

export interface MatchEngineState {
  officiated: boolean;
  conditionSeed?: number;
  yellowCards: Record<string, number>;
  lastCard?: MatchCard;
  matchId: string;
  mode: MatchMode;
  durationMinutes: AllowedDuration;
  tick: number;
  phase: MatchPhase;
  phaseBeforePause: MatchPhase | null;
  half: 1 | 2;
  clockSeconds: number;
  scoreBlue: number;
  scoreWhite: number;
  maxDeficitBlue: number;
  maxDeficitWhite: number;
  ball: BallState;
  contactSequence: number;
  contacts: BallContactEvent[];
  athletes: AthleteState[];
  setPieceTeam: TeamSide | null;
  setPieceCornerTop: boolean;
  setPieceTimer: number;
  phaseTimer: number;
  pauseRequestedBy: number | null;
  pausedReason: string | null;
  pausedTimer: number;
  kickoffTeam: TeamSide;
  attackSideFlipped: boolean;
}

export interface MatchSnapshot {
  lastCard?: MatchCard;
  tick: number;
  phase: MatchPhase;
  half: 1 | 2;
  clockSeconds: number;
  scoreBlue: number;
  scoreWhite: number;
  ball: {
    x: number;
    y: number;
    z: number;
    ownerId: string | null;
  };
  athletes: Array<{
    profile?: AthleteProfile;
    id: string;
    team: TeamSide;
    role: AthleteRole;
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    stamina: number;
    isControlled: boolean;
  }>;
  pauseRequestedBy: number | null;
  pausedReason: string | null;
  setPieceTimer: number;
}

export interface RoomParticipant {
  userId: number;
  username: string;
  displayName: string;
  preferredTeam: TeamSide | null;
  connected: boolean;
}

export interface TournamentStanding {
  userId: number;
  displayName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

export interface TournamentFixture {
  matchId: string;
  roundNumber: number;
  blueUserId: number;
  whiteUserId: number;
  blueScore: number | null;
  whiteScore: number | null;
  status: 'pending' | 'active' | 'finished';
  isForfeit: boolean;
}

export interface ActiveMatchInfo {
  matchId: string;
  blueUserId: number;
  whiteUserId: number | null;
  blueDisplayName: string;
  whiteDisplayName: string;
  phase: MatchPhase;
  scoreBlue: number;
  scoreWhite: number;
  clockSeconds: number;
}

export interface RoomSummary {
  officiated?: boolean;
  roomCode: string;
  name: string;
  hostDisplayName: string;
  playerCount: number;
  maxPlayers: number;
  durationMinutes: AllowedDuration;
  status: 'waiting' | 'in_progress' | 'completed';
}

export interface RoomState {
  officiated?: boolean;
  roomCode: string;
  name: string;
  solo: boolean;
  hostUserId: number;
  durationMinutes: AllowedDuration;
  status: 'waiting' | 'in_progress' | 'completed';
  mode: '1v1' | 'tournament' | 'solo';
  participants: RoomParticipant[];
  currentRound: number;
  totalRounds: number;
  standings: TournamentStanding[];
  fixtures: TournamentFixture[];
  activeMatches: ActiveMatchInfo[];
  winnerUserId: number | null;
}

export type ClientToServerMessage =
  | { type: 'room:create'; payload: { name: string; durationMinutes: AllowedDuration; solo?: boolean; team?: TeamSide; officiated?: boolean } }
  | { type: 'room:join'; payload: { roomCode: string } }
  | { type: 'room:leave' }
  | { type: 'room:select_team'; payload: { team: TeamSide } }
  | { type: 'room:set_duration'; payload: { durationMinutes: AllowedDuration } }
  | { type: 'room:start' }
  | { type: 'room:spectate'; payload: { matchId: string | null } }
  | { type: 'match:input'; payload: { matchId: string; input: MatchInput } }
  | { type: 'match:request_pause'; payload: { matchId: string } }
  | { type: 'match:resume'; payload: { matchId: string } }
  | { type: 'match:host_disconnect_decision'; payload: { matchId: string; action: 'wait' | 'forfeit_wo' | 'restart' } };

export type ServerToClientMessage =
  | { type: 'server:ready'; payload: { version: string } }
  | { type: 'room:error'; payload: { code: string; message: string } }
  | { type: 'lobby:rooms'; payload: { rooms: RoomSummary[] } }
  | { type: 'room:state'; payload: RoomState }
  | { type: 'match:snapshot'; payload: { matchId: string; snapshot: MatchSnapshot; contacts?: BallContactEvent[] } };
