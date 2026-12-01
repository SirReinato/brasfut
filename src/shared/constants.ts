export const PITCH_WIDTH = 1200;
export const PITCH_HEIGHT = 700;

export const GOAL_Y_MIN = 270;
export const GOAL_Y_MAX = 430;
export const GOAL_HEIGHT_Z = 45;
export const PENALTY_AREA_WIDTH = 165;
export const PENALTY_AREA_Y_MIN = 175;
export const PENALTY_AREA_Y_MAX = 525;

export const TEAM_COLORS = {
  blue: '#0b2545',
  white: '#f8f9fa',
} as const;

export const ALLOWED_DURATIONS = [5, 7, 10] as const;

export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const SNAPSHOT_HZ = 30;

export const SIDE_WALL_RESTITUTION = 0.82;
export const GROUND_FRICTION = 0.96;
export const AIR_FRICTION = 0.99;
export const GRAVITY_Z = 980;
export const BALL_BOUNCE_Z = 0.55;
export const BALL_RADIUS = 10;
export const ATHLETE_RADIUS = 16;

export const ATHLETE_BASE_SPEED = 235;
export const ATHLETE_SPRINT_MULTIPLIER = 1.42;
export const ATHLETE_DRIBBLE_PENALTY = 0.92;
// Variação máxima da velocidade em unidades de campo por segundo ao quadrado.
export const ATHLETE_ACCELERATION = 3600;
export const ATHLETE_BRAKING = 4800;
export const ATHLETE_TURN_RATE = 4200;
export const ATHLETE_SPRINT_TURN_RATE = 3300;

// Condução no plano do campo. Distâncias em unidades e velocidades em unidades/s.
export const DRIBBLE_CONTACT_RADIUS = ATHLETE_RADIUS + BALL_RADIUS;
export const DRIBBLE_LOSS_RADIUS = 52;
export const DRIBBLE_WALK_STRIDE = 14;
export const DRIBBLE_SPRINT_STRIDE = 30;
export const DRIBBLE_WALK_BOOST = 65;
export const DRIBBLE_SPRINT_BOOST = 170;
export const DRIBBLE_RETOUCH_SPEED = 12;

export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SEC = 28;
export const STAMINA_REGEN_PER_SEC = 18;

export const TACKLE_SPEED = 460;
export const TACKLE_DURATION_SEC = 0.28;
export const TACKLE_COOLDOWN_SEC = 1.2;
export const TACKLE_KNOCKBACK = 140;

export const PASS_SPEED = 540;
// Assistência do passe no chão. Distância em unidades de campo e velocidade em unidades/s.
export const PASS_ASSIST_MIN_ALIGNMENT = 0.65;
export const PASS_ASSIST_MAX_DISTANCE = 350;
export const PASS_ASSIST_MOVING_SPEED = 600;
export const PASS_ASSIST_SPEED_PER_UNIT = 2.65;
export const PASS_ASSIST_MAX_TICKS = 24;
export const PASS_ASSIST_CONTACT_MARGIN = 9;
export const PASS_RECEIVER_FLIGHT_TICKS = 60;
export const FIRST_TOUCH_INPUT_TICKS = 18;
// Primeiro domínio. Altura em unidades de campo, impacto e toques em unidades/s.
export const RECEPTION_MAX_HEIGHT = 28;
export const RECEPTION_MAX_IMPACT = 560;
export const RECEPTION_OPPOSED_PENALTY = 120;
export const RECEPTION_TOUCH_SPEED = 110;
export const RECEPTION_MAX_TOUCH_SPEED = 300;
export const RECEPTION_LOOSE_RETAIN = 0.55;
export const RECEPTION_RECOVERY_TICKS = 10;

export const LOB_SPEED_XY = 430;
export const LOB_SPEED_Z = 340;
export const SHOT_MIN_SPEED = 520;
export const SHOT_MAX_SPEED = 940;
export const SHOT_MAX_Z = 280;

export const GOAL_CELEBRATION_SEC = 2.5;
export const HALFTIME_SEC = 5;
export const CORNER_TIMER_SEC = 6;
export const GOAL_KICK_TIMER_SEC = 2;
export const PAUSE_DEAD_BALL_TIMEOUT_SEC = 90;
export const PAUSE_DISCONNECT_TIMEOUT_SEC = 120;

export const MAX_ROOMS = 10;
export const MAX_ROOM_PLAYERS = 5;
export const MAX_ROOM_NAME = 32;
