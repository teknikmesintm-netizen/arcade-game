// config.js — every tuning number and colour of Starwarden in one place.
// The world, the renderer and the staging pilots all read from here, so a
// feel change is a one-line edit and never a hunt through the game code.

export const FIELD_W = 1280;
export const FIELD_H = 720;
export const CORE_X = 640;
export const CORE_Y = 360;
export const CORE_RADIUS = 34;

// The player's ship.
export const PLAYER_RADIUS = 15;
export const PLAYER_SPEED = 430;
export const FIRE_INTERVAL = 0.16;
export const RAPID_FIRE_INTERVAL = 0.08;
export const BULLET_SPEED = 760;
export const BULLET_RADIUS = 5;
export const INVULN_TIME = 2.0;
export const KNOCKBACK = 260;

// Core integrity: how many breaches or rams the Core survives.
export const START_LIVES = 3;

// Enemy bullets, fired only by Elites.
export const ENEMY_BULLET_RADIUS = 6;
export const ENEMY_BULLET_SPEED = 250;

// Power-ups: drop chance per kill, fall speed, radius, timed duration.
export const POWERUP_DROP_CHANCE = 0.13;
export const POWERUP_FALL_SPEED = 70;
export const POWERUP_RADIUS = 15;
export const POWERUP_DURATION = 12;
export const SPREAD_ANGLE = 0.16;

// Waves: wave N sends WAVE_BASE_COUNT + WAVE_PER_WAVE * (N - 1) voidspawn.
export const WAVE_BASE_COUNT = 6;
export const WAVE_PER_WAVE = 3;
export const SPAWN_INTERVAL = 0.9;
export const SPAWN_SHRINK = 0.045;
export const SPAWN_MIN_INTERVAL = 0.34;
export const WAVE_BREATHER = 3.0;
export const WAVE_BONUS = 250;

// Combo: each kill inside the window raises the multiplier by COMBO_STEP.
export const COMBO_WINDOW = 3.0;
export const COMBO_STEP = 0.1;
export const COMBO_CAP = 5.0;

// Graze: an enemy bullet passing this close without hitting pays GRAZE_POINTS.
export const GRAZE_RADIUS = 48;
export const GRAZE_POINTS = 25;

// Pools, allocated once at boot. Nothing allocates during play.
export const POOL_SIZES = {
  enemies: 48,
  bullets: 96,
  enemyBullets: 64,
  powerups: 12,
  particles: 220,
  popups: 24,
};

// Enemy kinds: radius, speed, hull, points, colour.
export const ENEMY_KINDS = {
  drifter: { radius: 19, speed: 62, hp: 1, points: 50, color: '#ff4fd8' },
  weaver: { radius: 17, speed: 96, hp: 2, points: 100, color: '#37e6ff' },
  diver: { radius: 16, speed: 165, hp: 1, points: 150, color: '#ff9a3d' },
  elite: { radius: 32, speed: 46, hp: 6, points: 300, color: '#b678ff' },
};

// Power-up kinds: letter, ring colour, pickup popup.
export const POWERUP_KINDS = {
  S: { color: '#37e6ff', popup: 'SPREAD SHOT!' },
  R: { color: '#ffe066', popup: 'RAPID FIRE!' },
  H: { color: '#5cff9d', popup: 'SHIELD UP!' },
  B: { color: '#ff5c7a', popup: 'NOVA!' },
};

// Palette.
export const COLORS = {
  backdrop: '#05060f',
  space: '#0a0d24',
  nebulaA: '#2a1a5e',
  nebulaB: '#0f3d55',
  star: '#dfe8ff',
  core: '#ffd76a',
  coreRing: '#ff9a3d',
  player: '#5cff9d',
  playerDark: '#1f7a4a',
  bullet: '#ffe066',
  enemyBullet: '#ff5c7a',
  panel: '#10142a',
  panelEdge: '#2c3a6e',
  text: '#eef1ff',
  muted: '#93a0c8',
  danger: '#ff5c7a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'starwarden.best';
