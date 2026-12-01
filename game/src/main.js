// main.js — boot and the one loop. Reads ?shot and ?seed from the URL
// (default seed random). Shot mode stages a scene and paints it twice.
// Game mode runs the fixed-step loop across the title, play, paused and
// game-over screens.

import { World, EVT_HIT, EVT_KILL, EVT_WAVE, EVT_OVER, EVT_POWERUP, EVT_GRAZE, EVT_BOMB } from './world.js';
import { Renderer } from './render.js';
import { Input, PRESS_START, PRESS_PAUSE, PRESS_MUTE } from './input.js';
import { AudioSys } from './audio.js';
import { stageShot } from './shots.js';
import { BEST_KEY } from './config.js';

const STEP = 1 / 60;

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Best score is a nicety; the game plays on without it.
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 2147483647);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new AudioSys();
let best = loadBest();

function announce(message) {
  if (status) status.textContent = message;
}

function resize() {
  renderer.resize();
  input.setView(renderer.scale, renderer.ox, renderer.oy);
}
window.addEventListener('resize', resize);
resize();

if (shot) {
  const staged = stageShot(shot, seed);
  renderer.draw(staged.world, staged.screen, staged.best, staged.world.elapsed);
  renderer.draw(staged.world, staged.screen, staged.best, staged.world.elapsed);
  window.__shotReady = true;
} else {
  runGame();
}

function runGame() {
  const world = new World(seed);
  world.reset(true); // Title screen: the harmless backdrop.
  let screen = 'title';
  let last = performance.now();
  let acc = 0;

  function setScreen(next, message) {
    screen = next;
    if (message) announce(message);
  }

  function startGame() {
    world.reset(false);
    audio.ensure();
    setScreen('play', 'Game started. Defend the Aether Core.');
  }

  function handleEvents(events) {
    if (events & EVT_KILL) audio.kill();
    if (events & EVT_POWERUP) audio.powerup();
    if (events & EVT_WAVE) audio.wave();
    if (events & EVT_BOMB) audio.wave();
    if (events & EVT_HIT) {
      audio.hit();
      announce('Core integrity lost. ' + world.lives + ' remaining.');
    }
    if (events & EVT_GRAZE) {
      // A graze is its own quiet reward; no sound, the popup says it.
    }
    if (events & EVT_OVER) audio.over();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // Cap one frame's catch-up.

    const pressed = input.takePressed();
    if (pressed & PRESS_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (screen === 'title' || screen === 'over') {
      if (pressed & PRESS_START) startGame();
    } else if (screen === 'play') {
      if (pressed & PRESS_PAUSE) setScreen('paused', 'Paused. The voidspawn will wait for you.');
    } else if (screen === 'paused') {
      if (pressed & PRESS_PAUSE) setScreen('play', 'Resumed.');
    }

    if (screen === 'play') {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        const aim = input.aim();
        const events = world.step({
          mx: input.moveX(),
          my: input.moveY(),
          ax: aim.x,
          ay: aim.y,
        });
        handleEvents(events);
        if (world.score > best) {
          best = world.score;
          saveBest(best);
        }
        if (world.over) {
          setScreen('over', 'Core lost. Final score ' + world.score + '.');
          break;
        }
      }
    } else if (screen === 'title') {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        world.step({ mx: 0, my: 0, ax: 640, ay: 360 });
      }
    }

    renderer.draw(world, screen, best, world.elapsed);
  }

  // Leaving the tab pauses a running game.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      setScreen('paused', 'Paused. The voidspawn will wait for you.');
    }
  });

  requestAnimationFrame(frame);
}
