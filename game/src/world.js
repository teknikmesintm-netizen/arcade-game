// world.js — the rules and state of Starwarden. No drawing, no browser APIs:
// a World is pure numbers, stepped at a fixed 1/60 s, so the same seed and
// the same inputs always play the same game. step() returns event bit flags
// the main loop turns into sounds and announcements.

import {
  FIELD_W, FIELD_H, CORE_X, CORE_Y, CORE_RADIUS,
  PLAYER_RADIUS, PLAYER_SPEED, FIRE_INTERVAL, RAPID_FIRE_INTERVAL,
  BULLET_SPEED, BULLET_RADIUS, INVULN_TIME, KNOCKBACK, START_LIVES,
  ENEMY_BULLET_RADIUS, ENEMY_BULLET_SPEED,
  POWERUP_DROP_CHANCE, POWERUP_FALL_SPEED, POWERUP_RADIUS, POWERUP_DURATION,
  SPREAD_ANGLE, WAVE_BASE_COUNT, WAVE_PER_WAVE,
  SPAWN_INTERVAL, SPAWN_SHRINK, SPAWN_MIN_INTERVAL,
  WAVE_BREATHER, WAVE_BONUS,
  COMBO_WINDOW, COMBO_STEP, COMBO_CAP,
  GRAZE_RADIUS, GRAZE_POINTS,
  POOL_SIZES, ENEMY_KINDS, POWERUP_KINDS,
} from './config.js';
import { mulberry32 } from './random.js';

export const EVT_HIT = 1;
export const EVT_KILL = 2;
export const EVT_WAVE = 4;
export const EVT_OVER = 8;
export const EVT_POWERUP = 16;
export const EVT_GRAZE = 32;
export const EVT_BOMB = 64;

const DT = 1 / 60;
const POWERUP_LETTERS = ['S', 'R', 'H', 'B'];

function makeEnemy() {
  return {
    alive: false, kind: 'drifter', x: 0, y: 0, vx: 0, vy: 0,
    hp: 1, maxHp: 1, radius: 19, speed: 62, points: 50,
    color: '#ff4fd8', phase: 0, shootTimer: 0,
  };
}

function makeBullet() {
  return { alive: false, x: 0, y: 0, vx: 0, vy: 0, radius: BULLET_RADIUS };
}

function makeEnemyBullet() {
  return { alive: false, x: 0, y: 0, vx: 0, vy: 0, radius: ENEMY_BULLET_RADIUS, grazed: false };
}

function makePowerup() {
  return { alive: false, kind: 'S', x: 0, y: 0, radius: POWERUP_RADIUS };
}

function makeParticle() {
  return { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff' };
}

function makePopup() {
  return { alive: false, x: 0, y: 0, life: 0, maxLife: 1, text: '' };
}

function countLive(pool) {
  let n = 0;
  for (const item of pool) if (item.alive) n++;
  return n;
}

function firstFree(pool) {
  for (const item of pool) if (!item.alive) return item;
  return null;
}

export class World {
  constructor(seed) {
    this.rng = mulberry32(seed);
    // Pools, allocated once at boot. Nothing allocates during play.
    this.enemies = [];
    for (let i = 0; i < POOL_SIZES.enemies; i++) this.enemies.push(makeEnemy());
    this.bullets = [];
    for (let i = 0; i < POOL_SIZES.bullets; i++) this.bullets.push(makeBullet());
    this.enemyBullets = [];
    for (let i = 0; i < POOL_SIZES.enemyBullets; i++) this.enemyBullets.push(makeEnemyBullet());
    this.powerups = [];
    for (let i = 0; i < POOL_SIZES.powerups; i++) this.powerups.push(makePowerup());
    this.particles = [];
    for (let i = 0; i < POOL_SIZES.particles; i++) this.particles.push(makeParticle());
    this.popups = [];
    for (let i = 0; i < POOL_SIZES.popups; i++) this.popups.push(makePopup());
    this.player = {
      x: CORE_X, y: 610, angle: -Math.PI / 2,
      kx: 0, ky: 0, invuln: 0, fireTimer: 0,
      shield: false, spread: 0, rapid: 0,
    };
    this.reset(false);
  }

  reset(harmless) {
    this.harmless = harmless;
    this.player.x = CORE_X;
    this.player.y = 610;
    this.player.angle = -Math.PI / 2;
    this.player.kx = 0;
    this.player.ky = 0;
    this.player.invuln = 0;
    this.player.fireTimer = 0;
    this.player.shield = false;
    this.player.spread = 0;
    this.player.rapid = 0;
    for (const pool of [this.enemies, this.bullets, this.enemyBullets, this.powerups, this.particles, this.popups]) {
      for (const item of pool) item.alive = false;
    }
    this.score = 0;
    this.lives = START_LIVES;
    this.wave = 1;
    this.elapsed = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.waveActive = false;
    this.breather = 1.2;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = SPAWN_INTERVAL;
    this.shake = 0;
    this.flash = 0;
    this.over = false;
    this.harmlessTimer = 0.5;
  }

  liveEnemies() {
    return countLive(this.enemies);
  }

  // One fixed step. ctrl is { mx, my, ax, ay }: the steering vector and the
  // aim point in field coordinates. Returns event bit flags.
  step(ctrl) {
    this.elapsed += DT;
    this.shake = Math.max(0, this.shake - DT * 2.2);
    this.flash = Math.max(0, this.flash - DT * 1.8);
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - DT);
    p.spread = Math.max(0, p.spread - DT);
    p.rapid = Math.max(0, p.rapid - DT);
    if (this.comboTimer > 0) {
      this.comboTimer -= DT;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.multiplier = 1;
      }
    }
    let events = 0;
    if (this.over) {
      this.updateParticles();
      this.updatePopups();
      return events;
    }
    if (this.harmless) {
      this.stepHarmless();
    } else {
      events = this.stepPlay(ctrl);
    }
    this.updateParticles();
    this.updatePopups();
    return events;
  }

  // Title-screen backdrop: enemies trickle in and drift at the Core, but
  // nothing collides, nothing scores, the ship does not fire.
  stepHarmless() {
    this.harmlessTimer -= DT;
    if (this.harmlessTimer <= 0) {
      this.harmlessTimer = 1.6;
      if (this.liveEnemies() < 7) {
        this.spawnFromEdge(this.rng() < 0.5 ? 'drifter' : 'weaver');
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.steerEnemy(e);
      e.x += e.vx * DT;
      e.y += e.vy * DT;
      const d = Math.hypot(CORE_X - e.x, CORE_Y - e.y);
      if (d < CORE_RADIUS + e.radius) {
        e.alive = false;
        this.burst(e.x, e.y, e.color, 8, 120);
      }
    }
  }

  stepPlay(ctrl) {
    let events = 0;
    const p = this.player;
    // Steer the ship, clamped 24 px inside the field, with knockback decay.
    let mx = ctrl.mx;
    let my = ctrl.my;
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }
    p.x = Math.max(24, Math.min(FIELD_W - 24, p.x + mx * PLAYER_SPEED * DT + p.kx * DT));
    p.y = Math.max(24, Math.min(FIELD_H - 24, p.y + my * PLAYER_SPEED * DT + p.ky * DT));
    const decay = Math.max(0, 1 - DT * 6);
    p.kx *= decay;
    p.ky *= decay;
    p.angle = Math.atan2(ctrl.ay - p.y, ctrl.ax - p.x);

    // Auto-fire toward the aim point; spread shot fires three ways.
    p.fireTimer -= DT;
    if (p.fireTimer <= 0) {
      this.firePlayerBullets();
      p.fireTimer = p.rapid > 0 ? RAPID_FIRE_INTERVAL : FIRE_INTERVAL;
    }

    // Waves: count the breather down, then spawn the queue one at a time.
    if (!this.waveActive) {
      this.breather -= DT;
      if (this.breather <= 0) {
        this.buildWave();
        this.waveActive = true;
        this.spawnTimer = 0.2;
      }
    } else if (this.spawnQueue.length > 0) {
      this.spawnTimer -= DT;
      if (this.spawnTimer <= 0) {
        this.spawnFromEdge(this.spawnQueue.shift());
        this.spawnTimer = this.spawnInterval;
      }
    } else if (this.liveEnemies() === 0) {
      const bonus = WAVE_BONUS * this.wave;
      this.score += bonus;
      this.addPopup(CORE_X, 300, 'WAVE ' + this.wave + ' CLEAR  +' + bonus);
      this.wave += 1;
      this.waveActive = false;
      this.breather = WAVE_BREATHER;
      events |= EVT_WAVE;
    }

    // Enemies: steer, move, breach the Core, ram the ship.
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.steerEnemy(e);
      if (e.kind === 'elite') {
        e.shootTimer -= DT;
        if (e.shootTimer <= 0) {
          this.fireEnemyBullet(e);
          e.shootTimer = 2.1 + this.rng() * 0.7;
        }
      }
      e.x += e.vx * DT;
      e.y += e.vy * DT;
      const dCore = Math.hypot(CORE_X - e.x, CORE_Y - e.y);
      if (dCore < CORE_RADIUS + e.radius) {
        e.alive = false;
        this.burst(e.x, e.y, e.color, 14, 180);
        events |= this.loseIntegrity();
        if (this.over) return events;
        continue;
      }
      const pdx = p.x - e.x;
      const pdy = p.y - e.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd < e.radius + PLAYER_RADIUS && p.invuln <= 0) {
        e.alive = false;
        this.burst(e.x, e.y, e.color, 14, 200);
        const nx = pd > 0.01 ? pdx / pd : 0;
        const ny = pd > 0.01 ? pdy / pd : -1;
        p.kx = nx * KNOCKBACK;
        p.ky = ny * KNOCKBACK;
        events |= this.loseIntegrity();
        if (this.over) return events;
      }
    }

    // Player bullets: fly straight, die off-field, damage what they touch.
    for (const b of this.bullets) {
      if (!b.alive) continue;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      if (b.x < -40 || b.x > FIELD_W + 40 || b.y < -40 || b.y > FIELD_H + 40) {
        b.alive = false;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.x - b.x;
        const dy = e.y - b.y;
        const rr = e.radius + b.radius;
        if (dx * dx + dy * dy < rr * rr) {
          b.alive = false;
          e.hp -= 1;
          this.burst(b.x, b.y, '#ffe066', 4, 120);
          if (e.hp <= 0) events |= this.killEnemy(e);
          break;
        }
      }
      if (this.over) return events;
    }

    // Enemy bullets: graze pays, a hit costs an integrity.
    for (const b of this.enemyBullets) {
      if (!b.alive) continue;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      if (b.x < -40 || b.x > FIELD_W + 40 || b.y < -40 || b.y > FIELD_H + 40) {
        b.alive = false;
        continue;
      }
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < GRAZE_RADIUS && d >= ENEMY_BULLET_RADIUS + PLAYER_RADIUS && !b.grazed) {
        b.grazed = true;
        this.score += GRAZE_POINTS;
        this.addPopup(b.x, b.y - 12, 'GRAZE +' + GRAZE_POINTS);
        events |= EVT_GRAZE;
      }
      if (d < ENEMY_BULLET_RADIUS + PLAYER_RADIUS) {
        b.alive = false;
        if (p.invuln <= 0) {
          events |= this.loseIntegrity();
          if (this.over) return events;
        }
      }
    }

    // Power-ups drift down and are collected on touch.
    for (const u of this.powerups) {
      if (!u.alive) continue;
      u.y += POWERUP_FALL_SPEED * DT;
      if (u.y > FIELD_H + 20) {
        u.alive = false;
        continue;
      }
      const dx = p.x - u.x;
      const dy = p.y - u.y;
      const rr = POWERUP_RADIUS + PLAYER_RADIUS;
      if (dx * dx + dy * dy < rr * rr) {
        u.alive = false;
        events |= this.collectPowerup(u);
      }
    }
    return events;
  }

  // Steer one enemy toward the Core (a Diver hunts the ship when close).
  steerEnemy(e) {
    const dx = CORE_X - e.x;
    const dy = CORE_Y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    if (e.kind === 'drifter') {
      e.phase += DT * 2.0;
      const wobble = Math.sin(e.phase) * 0.35;
      e.vx = (ux - uy * wobble) * e.speed;
      e.vy = (uy + ux * wobble) * e.speed;
    } else if (e.kind === 'weaver') {
      e.phase += DT * 3.2;
      const wobble = Math.sin(e.phase) * 0.9;
      e.vx = (ux - uy * wobble) * e.speed;
      e.vy = (uy + ux * wobble) * e.speed;
    } else if (e.kind === 'diver') {
      const pdx = this.player.x - e.x;
      const pdy = this.player.y - e.y;
      const pd = Math.hypot(pdx, pdy) || 1;
      let tx = ux;
      let ty = uy;
      if (pd < 190) {
        tx = pdx / pd;
        ty = pdy / pd;
      }
      const k = Math.min(1, DT * 3.0);
      e.vx += (tx * e.speed - e.vx) * k;
      e.vy += (ty * e.speed - e.vy) * k;
    } else {
      // Elite: straight at the Core.
      e.vx = ux * e.speed;
      e.vy = uy * e.speed;
    }
  }

  buildWave() {
    const count = WAVE_BASE_COUNT + WAVE_PER_WAVE * (this.wave - 1);
    this.spawnQueue = [];
    for (let i = 0; i < count; i++) this.spawnQueue.push(this.pickKind());
    this.spawnInterval = Math.max(SPAWN_MIN_INTERVAL, SPAWN_INTERVAL - SPAWN_SHRINK * (this.wave - 1));
  }

  // Wave mix: Elites only from wave 3, Divers grow with the wave, then
  // Weavers, then Drifters. Enemy speed grows 4% per wave above wave 1.
  pickKind() {
    const roll = this.rng();
    const eliteChance = Math.min(0.18, 0.06 + 0.02 * this.wave);
    if (this.wave >= 3 && roll < eliteChance) return 'elite';
    if (roll < 0.22 + 0.02 * this.wave) return 'diver';
    if (roll < 0.55) return 'weaver';
    return 'drifter';
  }

  spawnFromEdge(kind) {
    const edge = Math.floor(this.rng() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = this.rng() * FIELD_W;
      y = -30;
    } else if (edge === 1) {
      x = FIELD_W + 30;
      y = this.rng() * FIELD_H;
    } else if (edge === 2) {
      x = this.rng() * FIELD_W;
      y = FIELD_H + 30;
    } else {
      x = -30;
      y = this.rng() * FIELD_H;
    }
    this.spawnEnemy(kind, x, y);
  }

  spawnEnemy(kind, x, y) {
    const e = firstFree(this.enemies);
    if (!e) return null;
    const def = ENEMY_KINDS[kind];
    const speedScale = 1 + 0.04 * (this.wave - 1);
    e.alive = true;
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.vx = 0;
    e.vy = 0;
    e.hp = def.hp;
    e.maxHp = def.hp;
    e.radius = def.radius;
    e.speed = def.speed * speedScale;
    e.points = def.points;
    e.color = def.color;
    e.phase = this.rng() * Math.PI * 2;
    e.shootTimer = 2.1 + this.rng() * 0.7;
    return e;
  }

  firePlayerBullets() {
    const p = this.player;
    const angles = p.spread > 0 ? [-SPREAD_ANGLE, 0, SPREAD_ANGLE] : [0];
    for (const off of angles) {
      const b = firstFree(this.bullets);
      if (!b) break;
      const a = p.angle + off;
      b.alive = true;
      b.x = p.x + Math.cos(a) * 18;
      b.y = p.y + Math.sin(a) * 18;
      b.vx = Math.cos(a) * BULLET_SPEED;
      b.vy = Math.sin(a) * BULLET_SPEED;
    }
  }

  fireEnemyBullet(e) {
    const b = firstFree(this.enemyBullets);
    if (!b) return;
    const dx = this.player.x - e.x;
    const dy = this.player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    b.alive = true;
    b.x = e.x + (dx / d) * (e.radius + 4);
    b.y = e.y + (dy / d) * (e.radius + 4);
    b.vx = (dx / d) * ENEMY_BULLET_SPEED;
    b.vy = (dy / d) * ENEMY_BULLET_SPEED;
    b.grazed = false;
  }

  killEnemy(e) {
    e.alive = false;
    const gained = Math.round(e.points * this.multiplier);
    this.score += gained;
    this.addPopup(e.x, e.y - 10, '+' + gained);
    this.combo += 1;
    this.comboTimer = COMBO_WINDOW;
    this.multiplier = Math.min(COMBO_CAP, 1 + this.combo * COMBO_STEP);
    this.burst(e.x, e.y, e.color, 16, 220);
    if (e.kind === 'elite') {
      this.spawnFromEdge('drifter');
      this.spawnFromEdge('drifter');
    }
    if (this.rng() < POWERUP_DROP_CHANCE) {
      this.dropPowerup(e.x, e.y);
    }
    return EVT_KILL;
  }

  dropPowerup(x, y) {
    const u = firstFree(this.powerups);
    if (!u) return;
    u.alive = true;
    u.kind = POWERUP_LETTERS[Math.floor(this.rng() * POWERUP_LETTERS.length)];
    u.x = x;
    u.y = y;
  }

  collectPowerup(u) {
    const p = this.player;
    if (u.kind === 'S') {
      p.spread = POWERUP_DURATION;
      this.addPopup(p.x, p.y - 24, POWERUP_KINDS.S.popup);
      return EVT_POWERUP;
    }
    if (u.kind === 'R') {
      p.rapid = POWERUP_DURATION;
      this.addPopup(p.x, p.y - 24, POWERUP_KINDS.R.popup);
      return EVT_POWERUP;
    }
    if (u.kind === 'H') {
      p.shield = true;
      this.addPopup(p.x, p.y - 24, POWERUP_KINDS.H.popup);
      return EVT_POWERUP;
    }
    // B: nova bomb. Every live enemy pays half its points times the
    // multiplier, every enemy bullet vanishes, the screen flashes.
    let cleared = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      cleared++;
      this.score += Math.round(e.points * 0.5 * this.multiplier);
      this.burst(e.x, e.y, e.color, 8, 160);
      e.alive = false;
    }
    for (const b of this.enemyBullets) b.alive = false;
    this.flash = 1;
    this.shake = 16;
    this.addPopup(CORE_X, CORE_Y - 60, 'NOVA x' + cleared);
    return EVT_POWERUP | EVT_BOMB;
  }

  // Lose one integrity. A shield absorbs it instead. Losing the last one
  // ends the game. Returns the event flags (HIT, and OVER when it falls).
  loseIntegrity() {
    const p = this.player;
    if (p.shield) {
      p.shield = false;
      p.invuln = 1.0;
      this.addPopup(p.x, p.y - 24, 'SHIELD!');
      return EVT_HIT;
    }
    this.lives -= 1;
    this.combo = 0;
    this.multiplier = 1;
    this.comboTimer = 0;
    p.invuln = INVULN_TIME;
    this.shake = 12;
    this.flash = 0.35;
    this.burst(p.x, p.y, '#5cff9d', 18, 240);
    if (this.lives <= 0) {
      this.over = true;
      return EVT_HIT | EVT_OVER;
    }
    return EVT_HIT;
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const pt = firstFree(this.particles);
      if (!pt) return;
      const a = this.rng() * Math.PI * 2;
      const v = speed * (0.3 + this.rng() * 0.7);
      pt.alive = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(a) * v;
      pt.vy = Math.sin(a) * v;
      pt.maxLife = 0.4 + this.rng() * 0.4;
      pt.life = pt.maxLife;
      pt.size = 2 + this.rng() * 3;
      pt.color = color;
    }
  }

  addPopup(x, y, text) {
    const pop = firstFree(this.popups);
    if (!pop) return;
    pop.alive = true;
    pop.x = x;
    pop.y = y;
    pop.maxLife = 1.1;
    pop.life = pop.maxLife;
    pop.text = text;
  }

  updateParticles() {
    for (const pt of this.particles) {
      if (!pt.alive) continue;
      pt.life -= DT;
      if (pt.life <= 0) {
        pt.alive = false;
        continue;
      }
      pt.x += pt.vx * DT;
      pt.y += pt.vy * DT;
      pt.vx *= 1 - DT * 2;
      pt.vy *= 1 - DT * 2;
    }
  }

  updatePopups() {
    for (const pop of this.popups) {
      if (!pop.alive) continue;
      pop.life -= DT;
      if (pop.life <= 0) {
        pop.alive = false;
        continue;
      }
      pop.y -= 20 * DT;
    }
  }

  // A deep snapshot of the whole state, for staging the liveliest frame.
  snapshot() {
    return JSON.parse(JSON.stringify({
      player: this.player,
      enemies: this.enemies,
      bullets: this.bullets,
      enemyBullets: this.enemyBullets,
      powerups: this.powerups,
      particles: this.particles,
      popups: this.popups,
      score: this.score,
      lives: this.lives,
      wave: this.wave,
      elapsed: this.elapsed,
      combo: this.combo,
      comboTimer: this.comboTimer,
      multiplier: this.multiplier,
      waveActive: this.waveActive,
      breather: this.breather,
      spawnQueue: this.spawnQueue,
      spawnTimer: this.spawnTimer,
      spawnInterval: this.spawnInterval,
      shake: this.shake,
      flash: this.flash,
      over: this.over,
      harmlessTimer: this.harmlessTimer,
    }));
  }

  restore(snap) {
    this.player = snap.player;
    this.enemies = snap.enemies;
    this.bullets = snap.bullets;
    this.enemyBullets = snap.enemyBullets;
    this.powerups = snap.powerups;
    this.particles = snap.particles;
    this.popups = snap.popups;
    this.score = snap.score;
    this.lives = snap.lives;
    this.wave = snap.wave;
    this.elapsed = snap.elapsed;
    this.combo = snap.combo;
    this.comboTimer = snap.comboTimer;
    this.multiplier = snap.multiplier;
    this.waveActive = snap.waveActive;
    this.breather = snap.breather;
    this.spawnQueue = snap.spawnQueue;
    this.spawnTimer = snap.spawnTimer;
    this.spawnInterval = snap.spawnInterval;
    this.shake = snap.shake;
    this.flash = snap.flash;
    this.over = snap.over;
    this.harmlessTimer = snap.harmlessTimer;
  }
}
