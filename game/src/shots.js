// shots.js — screenshot staging. ?shot=cover|play|swarm|over with &seed=1
// stages a scene instead of running the loop: it plays the real rules
// forward from a fresh world with an autopilot, so the frame is what a short
// game really looks like, and the same seed always gives the same frame.

import { World } from './world.js';

const CORE_X = 640;
const CORE_Y = 360;
const BULLET_SPEED = 760;
const RING_RADIUS = 260;

function countLive(pool) {
  let n = 0;
  for (const item of pool) if (item.alive) n++;
  return n;
}

function nearestEnemy(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// Strong pilot: aim at the nearest live enemy, LEADING it — aim at its
// position plus its velocity times the bullet flight time, so the shot meets
// it where it will be. Keep clear of close enemies and enemy bullets, drift
// toward a nearby power-up, and hold a fighting ring about 260 px from the
// Core, drifting back in when pushed further out.
export function strongPilot(world) {
  const p = world.player;
  let ax = CORE_X;
  let ay = CORE_Y;
  let mx = 0;
  let my = 0;
  const e = nearestEnemy(world);
  if (e) {
    const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
    const flight = d / BULLET_SPEED;
    ax = e.x + e.vx * flight;
    ay = e.y + e.vy * flight;
  }
  for (const en of world.enemies) {
    if (!en.alive) continue;
    const dx = p.x - en.x;
    const dy = p.y - en.y;
    const d = Math.hypot(dx, dy);
    if (d < 150 && d > 0.01) {
      const w = (150 - d) / 150;
      mx += (dx / d) * w;
      my += (dy / d) * w;
    }
  }
  for (const b of world.enemyBullets) {
    if (!b.alive) continue;
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 120 && d > 0.01) {
      const w = (120 - d) / 120;
      mx += (dx / d) * w;
      my += (dy / d) * w;
    }
  }
  let bestU = null;
  let bestD = 300;
  for (const u of world.powerups) {
    if (!u.alive) continue;
    const d = Math.hypot(u.x - p.x, u.y - p.y);
    if (d < bestD) {
      bestD = d;
      bestU = u;
    }
  }
  if (bestU) {
    mx += ((bestU.x - p.x) / bestD) * 0.8;
    my += ((bestU.y - p.y) / bestD) * 0.8;
  }
  const cx = p.x - CORE_X;
  const cy = p.y - CORE_Y;
  const cd = Math.hypot(cx, cy) || 1;
  if (cd > RING_RADIUS) {
    mx += (-cx / cd) * 0.9;
    my += (-cy / cd) * 0.9;
  }
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  return { mx, my, ax, ay };
}

// Reckless pilot: dive straight at the nearest enemy, like a hurried
// player. It loses the Core fast — that is what the game-over shot needs.
export function recklessPilot(world) {
  const p = world.player;
  const e = nearestEnemy(world);
  if (!e) return { mx: 0, my: 0, ax: CORE_X, ay: CORE_Y };
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return { mx: dx / d, my: dy / d, ax: e.x, ay: e.y };
}

// How lively a frame is: enemies and bullets on screen, minus a penalty
// when the ship hides inside the Core's glow, so it always reads clearly.
function actionScore(world) {
  const dCore = Math.hypot(world.player.x - CORE_X, world.player.y - CORE_Y);
  return (
    5 * countLive(world.enemies) +
    1 * countLive(world.bullets) +
    2 * countLive(world.enemyBullets) +
    3 * countLive(world.powerups) +
    0.1 * countLive(world.particles) -
    (dCore < 100 ? 14 : 0)
  );
}

const TARGETS = {
  cover: { wave: 3, seconds: 120 },
  play: { wave: 2, seconds: 40 },
  swarm: { wave: 5, seconds: 200 },
};

// Stage one scene. Returns the world to draw, the screen to draw it on
// ('play', or 'over' when the Core falls) and the best score to show.
export function stageShot(kind, seed) {
  const world = new World(seed);
  if (kind === 'over') {
    world.reset(false);
    const maxSteps = 600 * 60;
    for (let i = 0; i < maxSteps; i++) {
      world.step(recklessPilot(world));
      if (world.lives <= 0) break;
    }
    return { world, screen: 'over', best: world.score };
  }
  const target = TARGETS[kind] || TARGETS.play;
  world.reset(false);
  let bestSnap = null;
  let bestScore = -Infinity;
  const maxSteps = target.seconds * 60;
  for (let i = 0; i < maxSteps; i++) {
    world.step(strongPilot(world));
    if (world.lives <= 0) break;
    if (world.wave > target.wave) break;
    // Only frames inside the target wave count: the cover must show wave 3
    // and the play shot wave 2, so the two never collapse onto one frame.
    if (world.wave === target.wave) {
      const score = actionScore(world);
      if (score > bestScore) {
        bestScore = score;
        bestSnap = world.snapshot();
      }
    }
  }
  if (bestSnap) world.restore(bestSnap);
  return { world, screen: 'play', best: world.score };
}
