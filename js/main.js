import { Input } from './input.js';
import { Bullet, Player, AlienSwarm, Shield, PowerUp, POWERUPS } from './entities.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let W = 0, H = 0;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

const input = new Input();

let player, swarm, shields, pBullets, eBullets, particles, stars, drops;
let score, wave, hiScore, gameOver, waveTimer, banner;
let effects; // { rapid: secondsLeft, spread: secondsLeft }

hiScore = parseInt(localStorage.getItem('si-hiscore') || '0', 10);

function reset() {
  player = new Player(W, H);
  wave = 1;
  swarm = new AlienSwarm(W, wave);
  shields = [0.18, 0.38, 0.62, 0.82].map((f) => new Shield(W * f - 60, H * 0.68));
  pBullets = [];
  eBullets = [];
  drops = [];
  effects = { rapid: 0, spread: 0 };
  particles = [];
  score = 0;
  gameOver = false;
  waveTimer = 0;
  banner = `WAVE ${wave}`;

  // Starfield
  stars = [];
  for (let i = 0; i < 140; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      s: Math.random() * 2 + 0.5,
      v: 10 + Math.random() * 30,
    });
  }
}
reset();

function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 180;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.3,
      color,
      radius: 1.5 + Math.random() * 2.5,
    });
  }
}

function shieldHit(b) {
  for (const s of shields) {
    if (b.x > s.x - 4 && b.x < s.x + s.w + 4 &&
        b.y > s.y - 4 && b.y < s.y + s.h + 4) {
      if (s.damageAt(b.x, b.y)) {
        b.dead = true;
        burst(b.x, b.y, '#2ecc71', 5);
        return;
      }
    }
  }
}

const DROP_CHANCE = 0.16;

function maybeDrop(x, y) {
  if (Math.random() > DROP_CHANCE) return;
  const roll = Math.random();
  const type = roll < 0.42 ? 'rapid' : roll < 0.84 ? 'spread' : 'life';
  drops.push(new PowerUp(x, y, type));
}

function collectPowerUp(type) {
  if (type === 'life') {
    player.lives = Math.min(5, player.lives + 1);
    burst(player.x, player.y, POWERUPS.life.color, 20);
  } else {
    effects[type] = 10; // seconds
    burst(player.x, player.y, POWERUPS[type].color, 20);
  }
}

function loseLife() {
  player.hit();
  burst(player.x, player.y, '#3dff73', 24);
  if (!player.alive) {
    gameOver = true;
    if (score > hiScore) {
      hiScore = score;
      localStorage.setItem('si-hiscore', String(hiScore));
    }
  } else {
    // Clear enemy bullets on death — classic mercy rule.
    eBullets = [];
    player.x = W / 2;
  }
}

function update(dt, time) {
  // Stars always drift.
  for (const st of stars) {
    st.y += st.v * dt;
    if (st.y > H) { st.y = -2; st.x = Math.random() * W; }
  }
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.9; p.vy *= 0.9;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);

  if (gameOver) {
    if (input.keys.has('KeyR')) reset();
    return;
  }

  player.update(dt, input);

  // Power-up timers
  effects.rapid = Math.max(0, effects.rapid - dt);
  effects.spread = Math.max(0, effects.spread - dt);
  player.fireRate = effects.rapid > 0 ? 0.12 : 0.32;

  if (input.shooting()) player.tryFire(pBullets, effects.spread > 0);

  // Drops drift down and get collected on contact
  for (const d of drops) {
    d.update(dt, H);
    if (!d.dead && player.alive &&
        Math.abs(d.x - player.x) < 24 && Math.abs(d.y - player.y) < 22) {
      d.dead = true;
      collectPowerUp(d.type);
    }
  }
  drops = drops.filter((d) => !d.dead);

  swarm.update(dt);
  for (const b of swarm.shots) eBullets.push(b);
  swarm.shots.length = 0;

  for (const b of pBullets) b.update(dt);
  for (const b of eBullets) b.update(dt);

  // Player bullets: shields -> aliens.
  for (const b of pBullets) {
    if (b.dead) continue;
    shieldHit(b);
    if (b.dead) continue;
    const a = swarm.hitTest(b.x, b.y);
    if (a) {
      b.dead = true;
      swarm.kill(a);
      score += a.points;
      burst(b.x, b.y, a.color, 8);
      maybeDrop(a.x, a.y);
    }
  }

  // Enemy bullets: shields -> player.
  for (const b of eBullets) {
    if (b.dead) continue;
    shieldHit(b);
    if (b.dead) continue;
    if (player.alive && player.invuln <= 0 &&
        Math.abs(b.x - player.x) < player.shipW / 2 &&
        Math.abs(b.y - player.y) < player.shipH / 2) {
      b.dead = true;
      loseLife();
    }
  }

  // Aliens erode shields they march through.
  for (const a of swarm.aliens) {
    if (!a.alive) continue;
    for (const s of shields) {
      if (a.x + 20 > s.x && a.x - 20 < s.x + s.w &&
          a.y + 12 > s.y && a.y - 12 < s.y + s.h) {
        s.erodeRect(a.x, a.y, 34, 20);
      }
    }
  }

  pBullets = pBullets.filter((b) => !b.dead);
  eBullets = eBullets.filter((b) => !b.dead);

  // Wave cleared -> next wave, slightly faster and lower.
  if (swarm.alive === 0) {
    waveTimer += dt;
    if (waveTimer === dt) banner = `WAVE ${wave + 1}`;
    if (waveTimer > 1.6) {
      wave++;
      swarm = new AlienSwarm(W, wave);
      // nudge formation down a bit each wave (cap it)
      const drop = Math.min(60, (wave - 1) * 15);
      for (const a of swarm.aliens) a.y += drop;
      waveTimer = 0;
    }
  } else {
    waveTimer = 0;
  }

  // Aliens reach the bottom -> game over.
  if (swarm.breached(player.y)) {
    gameOver = true;
    if (score > hiScore) {
      hiScore = score;
      localStorage.setItem('si-hiscore', String(hiScore));
    }
  }
}

function draw(time) {
  ctx.fillStyle = '#05060a';
  ctx.fillRect(0, 0, W, H);

  // stars
  for (const st of stars) {
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(st.x, st.y, st.s, st.s);
  }

  // ground line
  ctx.fillStyle = '#1b5e20';
  ctx.fillRect(0, H - 30, W, 30);
  ctx.fillStyle = '#2ecc71';
  ctx.fillRect(0, H - 30, W, 3);

  for (const s of shields) s.draw(ctx);
  swarm.draw(ctx, time);
  for (const d of drops) d.draw(ctx, time);
  for (const b of pBullets) b.draw(ctx);
  for (const b of eBullets) { b.color = '#ff5252'; b.draw(ctx); }
  player.draw(ctx, time);

  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2.5);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawHUD(time);
}

function drawHUD(time) {
  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${score}`, 20, 30);
  ctx.textAlign = 'center';
  ctx.fillText(`HI-SCORE ${hiScore}`, W / 2, 30);

  // lives as little ships
  ctx.textAlign = 'right';
  for (let i = 0; i < player.lives; i++) {
    const lx = W - 20 - i * 30;
    ctx.fillStyle = '#3dff73';
    ctx.beginPath();
    ctx.moveTo(lx, 22);
    ctx.lineTo(lx + 5, 32);
    ctx.lineTo(lx + 14, 36);
    ctx.lineTo(lx + 9, 40);
    ctx.lineTo(lx, 38);
    ctx.lineTo(lx - 9, 40);
    ctx.lineTo(lx - 14, 36);
    ctx.lineTo(lx - 5, 32);
    ctx.closePath();
    ctx.fill();
  }

  // Active power-up timers
  ctx.textAlign = 'left';
  let py = H - 45;
  for (const key of ['rapid', 'spread']) {
    if (effects[key] > 0) {
      ctx.fillStyle = POWERUPS[key].color;
      ctx.font = '14px monospace';
      ctx.fillText(`${POWERUPS[key].name} ${effects[key].toFixed(0)}s`, 20, py);
      py -= 18;
    }
  }

  if (waveTimer > 0 && !gameOver) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(banner, W / 2, H / 2);
    ctx.font = '16px monospace';
    ctx.fillText('Get ready...', W / 2, H / 2 + 30);
  }

  if (gameOver) {
    ctx.fillStyle = '#000a';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5252';
    ctx.font = 'bold 56px monospace';
    ctx.fillText('GAME OVER', W / 2, H / 2 - 30);
    ctx.fillStyle = '#fff';
    ctx.font = '22px monospace';
    ctx.fillText(`Score: ${score}   Wave: ${wave}`, W / 2, H / 2 + 15);
    ctx.fillText(`Hi-score: ${hiScore}`, W / 2, H / 2 + 45);
    ctx.fillText('Press R to play again', W / 2, H / 2 + 85);
  }
}

let last = performance.now();
let elapsed = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;

  update(dt, elapsed);
  draw(elapsed);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
