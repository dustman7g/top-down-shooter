import { Input } from './input.js';
import { Player, Enemy, Bullet } from './entities.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const WORLD_W = 1600;
const WORLD_H = 1200;

let scale = 1, offsetX = 0, offsetY = 0;
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  scale = Math.min(canvas.width / WORLD_W, canvas.height / WORLD_H);
  offsetX = (canvas.width - WORLD_W * scale) / 2;
  offsetY = (canvas.height - WORLD_H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

const input = new Input(canvas);
// Convert screen coords to world coords for aiming.
input._toWorld = (sx, sy) => ({
  x: (sx - offsetX) / scale,
  y: (sy - offsetY) / scale,
});

let player, bullets, enemies, particles, score, wave, gameOver, shake;

function reset() {
  player = new Player(WORLD_W / 2, WORLD_H / 2);
  bullets = [];
  enemies = [];
  particles = [];
  score = 0;
  wave = 0;
  gameOver = false;
  shake = 0;
  nextWaveTimer = 2;
}

let nextWaveTimer;
reset();

const ENEMY_SCORES = { chaser: 10, speeder: 15, tank: 30 };

function spawnWave() {
  wave++;
  const count = 4 + wave * 2;
  const types = ['chaser'];
  if (wave >= 2) types.push('speeder');
  if (wave >= 3) types.push('tank');

  for (let i = 0; i < count; i++) {
    const type = types[Math.floor(Math.random() * types.length)];
    // Spawn on a random edge, away from the player.
    let x, y, tries = 0;
    do {
      const edge = Math.floor(Math.random() * 4);
      const margin = 40;
      if (edge === 0) { x = margin; y = Math.random() * WORLD_H; }
      else if (edge === 1) { x = WORLD_W - margin; y = Math.random() * WORLD_H; }
      else if (edge === 2) { x = Math.random() * WORLD_W; y = margin; }
      else { x = Math.random() * WORLD_W; y = WORLD_H - margin; }
      tries++;
    } while (Math.hypot(x - player.x, y - player.y) < 400 && tries < 20);
    enemies.push(new Enemy(type, x, y));
  }
}

function burst(x, y, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 160;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.4 + Math.random() * 0.3,
      color,
      radius: 2 + Math.random() * 3,
    });
  }
}

function circleHit(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  const r = a.radius + b.radius;
  return dx * dx + dy * dy < r * r;
}

function update(dt) {
  if (gameOver) {
    if (input.keys.has('KeyR')) reset();
    return;
  }

  player.update(dt, input, WORLD_W, WORLD_H);
  player.tryShoot(input, bullets);

  for (const b of bullets) b.update(dt);
  for (const e of enemies) e.update(dt, player, bullets, WORLD_W, WORLD_H);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
    p.life -= dt;
  }

  // Bullet collisions
  for (const b of bullets) {
    if (b.dead) continue;
    if (b.owner === 'player') {
      for (const e of enemies) {
        if (!e.dead && circleHit(b, e)) {
          e.hp -= b.damage;
          e.hitFlash = 0.08;
          burst(b.x, b.y, '#ffe066', 4);
          b.dead = true;
          break;
        }
      }
    } else if (!player.dead && circleHit(b, player)) {
      player.hp -= b.damage;
      b.dead = true;
      burst(b.x, b.y, '#ff80ab', 6);
      shake = 6;
    }
  }

  // Enemy death / player contact damage
  for (const e of enemies) {
    if (e.dead) continue;
    if (e.hp <= 0) {
      e.dead = true;
      score += ENEMY_SCORES[e.type];
      burst(e.x, e.y, e.color, 18);
      continue;
    }
    if (!player.dead && circleHit(e, player)) {
      player.hp -= e.damage;
      e.hp -= e.hp; // kamikaze-style contact: enemy dies too
      burst(e.x, e.y, e.color, 14);
      shake = 8;
    }
  }

  bullets = bullets.filter((b) => !b.dead);
  enemies = enemies.filter((e) => !e.dead);
  particles = particles.filter((p) => p.life > 0);

  // Waves
  nextWaveTimer -= dt;
  if (nextWaveTimer <= 0) {
    if (enemies.length === 0) {
      spawnWave();
      nextWaveTimer = 3;
    } else {
      nextWaveTimer = 0.5;
    }
  }

  if (player.hp <= 0 && !player.dead) {
    player.dead = true;
    gameOver = true;
    burst(player.x, player.y, '#4da3ff', 30);
  }

  shake = Math.max(0, shake - dt * 30);
}

function drawWorld() {
  // background grid
  ctx.fillStyle = '#1a1d24';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = '#262b36';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_W; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); }
  for (let y = 0; y <= WORLD_H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); }
  ctx.stroke();

  // border
  ctx.strokeStyle = '#3a4152';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, WORLD_W - 4, WORLD_H - 4);

  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2.5);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const e of enemies) e.draw(ctx);
  for (const b of bullets) b.draw(ctx);
  player.draw(ctx);
}

function drawHUD() {
  // health bar
  const bw = 240, bh = 18;
  const bx = 20, by = 20;
  ctx.fillStyle = '#0009';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = '#333';
  ctx.fillRect(bx, by, bw, bh);
  const pct = Math.max(0, player.hp / player.maxHp);
  ctx.fillStyle = pct > 0.5 ? '#7CFC00' : pct > 0.25 ? '#ffd54f' : '#ff5252';
  ctx.fillRect(bx, by, bw * pct, bh);

  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.fillText(`HP ${Math.max(0, Math.ceil(player.hp))}`, bx, by - 6);
  ctx.fillText(`Score: ${score}`, bx, by + bh + 20);
  ctx.fillText(`Wave: ${wave}`, bx, by + bh + 40);
  ctx.fillText(`Enemies: ${enemies.length}`, bx, by + bh + 60);

  if (gameOver) {
    ctx.fillStyle = '#000a';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = '#ff5252';
    ctx.font = 'bold 64px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', WORLD_W / 2, WORLD_H / 2 - 30);
    ctx.fillStyle = '#fff';
    ctx.font = '24px monospace';
    ctx.fillText(`Score: ${score}   Wave: ${wave}`, WORLD_W / 2, WORLD_H / 2 + 15);
    ctx.fillText('Press R to restart', WORLD_W / 2, WORLD_H / 2 + 55);
    ctx.textAlign = 'left';
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  update(dt);

  ctx.save();
  // screen shake
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  drawWorld();
  drawHUD();

  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
