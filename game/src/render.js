// render.js — drawing only. The Renderer owns the canvas, the fixed
// deep-space sky (210 stars and 5 nebulae from seed 1337, so every frame
// paints the same sky), the field scaling, the HUD and the panels. It never
// changes the world; it only reads it.

import { FIELD_W, FIELD_H, CORE_X, CORE_Y, CORE_RADIUS, COLORS, FONT, POWERUP_KINDS } from './config.js';
import { mulberry32 } from './random.js';

const TITLE_LINES = [
  'Defend the Aether Core from the voidspawn.',
  'Your ship fires on its own — steer with WASD or the arrows,',
  'aim with the mouse. A breach of the Core costs one integrity.',
  'Chain kills to raise your combo. Graze enemy fire for bonus.',
  'Grab S for spread shot, R for rapid fire, H for a shield,',
  'B to detonate a nova that clears the screen.',
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    const rng = mulberry32(1337);
    this.stars = [];
    for (let i = 0; i < 210; i++) {
      this.stars.push({
        x: rng() * FIELD_W,
        y: rng() * FIELD_H,
        r: 0.5 + rng() * 1.6,
        phase: rng() * Math.PI * 2,
        rate: 0.6 + rng() * 1.8,
      });
    }
    this.nebulae = [];
    const cols = [COLORS.nebulaA, COLORS.nebulaB];
    for (let i = 0; i < 5; i++) {
      this.nebulae.push({
        x: rng() * FIELD_W,
        y: rng() * FIELD_H,
        r: 180 + rng() * 220,
        color: cols[i % 2],
      });
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = w;
    this.canvas.height = h;
    this.scale = Math.min(w / FIELD_W, h / FIELD_H);
    this.ox = (w - FIELD_W * this.scale) / 2;
    this.oy = (h - FIELD_H * this.scale) / 2;
  }

  // Draw one frame. screen is 'title' | 'play' | 'paused' | 'over'; best is
  // the best score to show (passed in, never hardcoded); time drives the
  // twinkle, the guard ring and the shake wobble.
  draw(world, screen, best, time) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, w, h);

    // Field content, with screen shake: a deterministic wobble from elapsed
    // time, so a staged frame always looks the same.
    const shx = world.shake * Math.sin(world.elapsed * 47.3);
    const shy = world.shake * Math.cos(world.elapsed * 39.1);
    ctx.save();
    ctx.translate(this.ox + shx * this.scale, this.oy + shy * this.scale);
    ctx.scale(this.scale, this.scale);
    this.drawField(world, screen, time);
    ctx.restore();

    // HUD and panels sit on a clean transform, unshaken.
    ctx.save();
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.scale, this.scale);
    if (screen === 'play' || screen === 'over') this.drawHud(world, best);
    if (screen === 'title') this.drawTitlePanel(best);
    if (screen === 'paused') this.drawPausedPanel();
    if (screen === 'over') this.drawOverPanel(world, best);
    if (world.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (world.flash * 0.45).toFixed(3) + ')';
      ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    }
    ctx.restore();
  }

  drawField(world, screen, time) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.space;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    // Nebulae: soft coloured glows.
    for (const n of this.nebulae) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, n.color + '55');
      g.addColorStop(1, n.color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    // Stars, twinkling with time.
    ctx.fillStyle = COLORS.star;
    for (const s of this.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.rate + s.phase));
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.drawCore(time);
    for (const u of world.powerups) if (u.alive) this.drawPowerup(u);
    for (const e of world.enemies) if (e.alive) this.drawEnemy(e);
    for (const b of world.enemyBullets) if (b.alive) this.drawEnemyBullet(b);
    for (const b of world.bullets) if (b.alive) this.drawBullet(b);
    for (const pt of world.particles) if (pt.alive) this.drawParticle(pt);
    if (screen !== 'over') this.drawPlayer(world, time);
    for (const pop of world.popups) if (pop.alive) this.drawPopup(pop);
  }

  drawCore(time) {
    const ctx = this.ctx;
    const glow = ctx.createRadialGradient(CORE_X, CORE_Y, 4, CORE_X, CORE_Y, 110);
    glow.addColorStop(0, 'rgba(255,215,106,0.85)');
    glow.addColorStop(0.4, 'rgba(255,154,61,0.30)');
    glow.addColorStop(1, 'rgba(255,154,61,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(CORE_X, CORE_Y, 110, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(CORE_X - 8, CORE_Y - 10, 4, CORE_X, CORE_Y, CORE_RADIUS);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, COLORS.core);
    body.addColorStop(1, '#e08a1e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(CORE_X, CORE_Y, CORE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    // Rotating guard ring of three arcs.
    ctx.strokeStyle = COLORS.coreRing;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const a0 = time * 0.6 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(CORE_X, CORE_Y, CORE_RADIUS + 14, a0, a0 + 1.1);
      ctx.stroke();
    }
  }

  drawPlayer(world, time) {
    const ctx = this.ctx;
    const p = world.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // Blink while invulnerable.
    if (p.invuln > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    // Flickering orange engine flame.
    const flame = 13 + Math.sin(time * 40 + p.x) * 4;
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();
    // Green dart.
    ctx.fillStyle = COLORS.player;
    ctx.strokeStyle = COLORS.playerDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Shield ring.
    if (p.shield) {
      ctx.strokeStyle = COLORS.player;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  drawEnemy(e) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.kind === 'drifter') {
      ctx.rotate(e.phase * 0.9);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 19);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd7f5';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'weaver') {
      ctx.rotate(Math.atan2(CORE_Y - e.y, CORE_X - e.x));
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-12, 12);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, -12);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'diver') {
      ctx.rotate(Math.atan2(e.vy, e.vx));
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-14, 11);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-14, -11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
    } else {
      // Elite: purple hexagon, ring showing remaining hull.
      ctx.fillStyle = e.color;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8d5ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 9, -Math.PI / 2, -Math.PI / 2 + (e.hp / e.maxHp) * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#2a1a5e';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPowerup(u) {
    const ctx = this.ctx;
    const def = POWERUP_KINDS[u.kind];
    ctx.fillStyle = COLORS.panel;
    ctx.beginPath();
    ctx.arc(u.x, u.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(u.x, u.y, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(u.kind, u.x, u.y + 1);
  }

  drawBullet(b) {
    const ctx = this.ctx;
    ctx.strokeStyle = COLORS.bullet;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawEnemyBullet(b) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.enemyBullet;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawParticle(pt) {
    const ctx = this.ctx;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    ctx.globalAlpha = 1;
  }

  drawPopup(pop) {
    const ctx = this.ctx;
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.globalAlpha = 1;
  }

  // The HUD: score top-left, wave top-centre, Core pips top-right, timed
  // power-up bars bottom-left, controls hint for the first 8 seconds.
  drawHud(world, best) {
    const ctx = this.ctx;
    const p = world.player;
    ctx.textBaseline = 'alphabetic';
    // Score and best, top-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('SCORE ' + world.score.toLocaleString('en-US'), 24, 38);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '16px ' + FONT;
    ctx.fillText('BEST ' + best.toLocaleString('en-US'), 24, 64);
    if (world.multiplier > 1) {
      ctx.fillStyle = COLORS.bullet;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText('x' + world.multiplier.toFixed(1) + ' COMBO', 24, 90);
    }
    // Wave, top-centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('WAVE ' + world.wave, FIELD_W / 2, 38);
    if (!world.waveActive) {
      ctx.fillStyle = COLORS.muted;
      ctx.font = '16px ' + FONT;
      ctx.fillText('NEXT WAVE IN ' + Math.max(1, Math.ceil(world.breather)), FIELD_W / 2, 64);
    }
    // Core integrity, top-right: the word CORE followed by three pips.
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('CORE', 1112, 36);
    for (let i = 0; i < 3; i++) {
      const cx = 1190 + i * 26;
      const cy = 29;
      ctx.fillStyle = i < world.lives ? COLORS.core : COLORS.panelEdge;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fill();
    }
    if (p.shield) {
      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.player;
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText('SHIELD', FIELD_W - 24, 64);
    }
    // Timed power-up bars, bottom-left.
    let barY = 664;
    for (const [label, left] of [['SPREAD', p.spread], ['RAPID', p.rapid]]) {
      if (left <= 0) continue;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.muted;
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText(label, 24, barY + 11);
      ctx.fillStyle = COLORS.panelEdge;
      ctx.fillRect(96, barY, 120, 10);
      ctx.fillStyle = label === 'SPREAD' ? '#37e6ff' : COLORS.bullet;
      ctx.fillRect(96, barY, 120 * (left / 12), 10);
      barY += 26;
    }
    // Controls hint for the first 8 seconds of play.
    if (world.elapsed < 8) {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.muted;
      ctx.font = '15px ' + FONT;
      ctx.fillText('WASD / arrows move · mouse aims · P pause · M mute', FIELD_W / 2, 700);
    }
  }

  panelBox(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,6,15,0.72)';
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    const r = 14;
    ctx.fillStyle = COLORS.panel;
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  panelTitle(text, y) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.core;
    ctx.font = 'bold 46px ' + FONT;
    ctx.fillText(text, FIELD_W / 2, y);
  }

  panelLines(lines, y, gap) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '18px ' + FONT;
    for (const line of lines) {
      ctx.fillText(line, FIELD_W / 2, y);
      y += gap;
    }
    return y;
  }

  drawTitlePanel(best) {
    const ctx = this.ctx;
    this.panelBox(280, 130, 720, 460);
    this.panelTitle('STARWARDEN', 200);
    let y = this.panelLines(TITLE_LINES, 248, 30);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.muted;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('BEST ' + best.toLocaleString('en-US'), FIELD_W / 2, y + 22);
    ctx.fillStyle = COLORS.bullet;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('Press Space or click to start', FIELD_W / 2, y + 62);
  }

  drawPausedPanel() {
    const ctx = this.ctx;
    this.panelBox(400, 250, 480, 220);
    this.panelTitle('Paused', 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '18px ' + FONT;
    ctx.fillText('The voidspawn will wait for you.', FIELD_W / 2, 380);
    ctx.fillStyle = COLORS.bullet;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('Press P to resume', FIELD_W / 2, 420);
  }

  drawOverPanel(world, best) {
    const ctx = this.ctx;
    this.panelBox(360, 190, 560, 340);
    this.panelTitle('CORE LOST', 270);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '20px ' + FONT;
    ctx.fillText('FINAL SCORE ' + world.score.toLocaleString('en-US'), FIELD_W / 2, 330);
    ctx.fillText('BEST ' + best.toLocaleString('en-US'), FIELD_W / 2, 364);
    ctx.fillText('REACHED WAVE ' + world.wave, FIELD_W / 2, 398);
    ctx.fillStyle = COLORS.bullet;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('Press Space or click to play again', FIELD_W / 2, 452);
  }
}
