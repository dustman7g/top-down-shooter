export class Bullet {
  constructor(x, y, vx, vy, owner, color = '#fff') {
    this.x = x; this.y = y;
    this.vx = vx; this.vy = vy;
    this.owner = owner; // 'player' | 'enemy'
    this.color = color;
    this.radius = 3;
    this.dead = false;
    this.life = 5;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0 || this.y < -20 || this.y > 2000 || this.x < -20 || this.x > 4000) {
      this.dead = true;
    }
  }

  draw(ctx) {
    // Classic vertical bolt shape.
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x - 1.5, this.y - 7, 3, 14);
  }
}

export class Player {
  constructor(worldW, worldH) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.shipW = 36;
    this.shipH = 20;
    this.x = worldW / 2;
    this.y = worldH - 70;
    this.speed = 340;
    this.lives = 3;
    this.alive = true;
    this.invuln = 0;      // seconds of post-hit invulnerability
    this.cooldown = 0;    // fire cooldown
    this.fireRate = 0.32;
  }

  update(dt, input) {
    if (!this.alive) return;
    this.x += input.moveAxis() * this.speed * dt;
    const half = this.shipW / 2;
    this.x = Math.max(half, Math.min(this.worldW - half, this.x));
    this.invuln = Math.max(0, this.invuln - dt);
    this.cooldown -= dt;
  }

  tryFire(bullets, spread = false) {
    if (!this.alive || this.cooldown > 0) return;
    this.cooldown = this.fireRate;
    const noseY = this.y - this.shipH / 2 - 10;
    if (spread) {
      for (const a of [-0.28, 0, 0.28]) {
        bullets.push(new Bullet(
          this.x + Math.sin(a) * 14, noseY,
          Math.sin(a) * 560, -Math.cos(a) * 560, 'player', '#7df9ff'
        ));
      }
    } else {
      bullets.push(new Bullet(this.x, noseY, 0, -560, 'player', '#7df9ff'));
    }
  }

  hit() {
    this.lives--;
    this.invuln = 1.5;
    if (this.lives <= 0) this.alive = false;
  }

  draw(ctx, time) {
    if (!this.alive) return;
    // Blink while invulnerable.
    if (this.invuln > 0 && Math.floor(time * 12) % 2 === 0) return;

    ctx.save();
    ctx.translate(this.x, this.y);

    ctx.fillStyle = '#3dff73';
    ctx.beginPath();
    ctx.moveTo(0, -16);          // nose
    ctx.lineTo(6, -6);
    ctx.lineTo(17, 2);           // right wing tip
    ctx.lineTo(11, 7);
    ctx.lineTo(4, 5);
    ctx.lineTo(4, 10);           // right engine
    ctx.lineTo(-4, 10);          // left engine
    ctx.lineTo(-4, 5);
    ctx.lineTo(-11, 7);
    ctx.lineTo(-17, 2);          // left wing tip
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0b3d1e';
    ctx.fillRect(-3, -8, 6, 8);  // cockpit

    ctx.restore();
  }
}

// ---- Aliens ----

const COLS = 11;
const ROWS = 5;
const ALIEN_W = 30;
const ALIEN_H = 18;
const POINTS = { squid: 30, crab: 20, octopus: 10 };
const COLORS = { squid: '#ff6ec7', crab: '#4dd0e1', octopus: '#ffb74d' };

export class AlienSwarm {
  constructor(worldW, wave) {
    this.worldW = worldW;
    this.wave = wave;
    this.marginX = 50;
    this.topY = 90;
    this.spacingX = (worldW - this.marginX * 2) / (COLS - 1);
    this.spacingY = 44;
    this.build();
  }

  build() {
    this.aliens = [];
    this.dir = 1;
    this.total = COLS * ROWS;
    this.alive = this.total;
    this.speed = 11 + this.wave * 4;
    this.fireTimer = 1.2;
    this.shots = []; // bullets queued this frame

    for (let r = 0; r < ROWS; r++) {
      const type = r === 0 ? 'squid' : r <= 2 ? 'crab' : 'octopus';
      for (let c = 0; c < COLS; c++) {
        this.aliens.push({
          c, r, type,
          alive: true,
          points: POINTS[type],
          color: COLORS[type],
          x: this.marginX + c * this.spacingX,
          y: this.topY + r * this.spacingY,
        });
      }
    }
  }

  aliveAliens() {
    return this.aliens.filter((a) => a.alive);
  }

  update(dt) {
    const alive = this.aliveAliens();
    if (alive.length === 0) return;

    // Horizontal movement with edge detection -> drop + reverse.
    const step = this.dir * this.speed * dt;
    let minX = Infinity, maxX = -Infinity;
    for (const a of alive) {
      minX = Math.min(minX, a.x - ALIEN_W / 2 + step);
      maxX = Math.max(maxX, a.x + ALIEN_W / 2 + step);
    }

    if (minX < this.marginX * 0.4 || maxX > this.worldW - this.marginX * 0.4) {
      for (const a of alive) a.y += 20;
      this.dir *= -1;
    } else {
      for (const a of alive) a.x += step;
    }

    // Firing: pick the lowest alive alien in a random column.
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      const interval = Math.max(
        0.28,
        1.3 - this.wave * 0.12 - (1 - this.alive / this.total) * 1.1
      );
      this.fireTimer = interval * (0.6 + Math.random() * 0.8);

      const cols = [...new Set(alive.map((a) => a.c))];
      const col = cols[Math.floor(Math.random() * cols.length)];
      let shooter = null;
      for (const a of alive) {
        if (a.c === col && (!shooter || a.r > shooter.r)) shooter = a;
      }
      if (shooter) {
        this.shots.push(new Bullet(
          shooter.x, shooter.y + ALIEN_H / 2,
          0, 240 + this.wave * 20, 'enemy'
        ));
      }
    }
  }

  // True if any alien has reached the player's zone.
  breached(playerY) {
    for (const a of this.aliens) {
      if (a.alive && a.y + ALIEN_H / 2 >= playerY - 20) return true;
    }
    return false;
  }

  hitTest(bx, by) {
    for (const a of this.aliens) {
      if (!a.alive) continue;
      if (Math.abs(bx - a.x) < ALIEN_W / 2 + 3 &&
          Math.abs(by - a.y) < ALIEN_H / 2 + 8) {
        return a;
      }
    }
    return null;
  }

  kill(a) {
    if (a && a.alive) {
      a.alive = false;
      this.alive--;
    }
  }

  draw(ctx, time) {
    const frame = Math.floor(time * 3) % 2; // 2-frame animation
    for (const a of this.aliens) {
      if (!a.alive) continue;
      ctx.save();
      ctx.translate(a.x, a.y);
      const s = a.type === 'squid' ? 1.1 : a.type === 'crab' ? 1.25 : 1.3;
      ctx.scale(s, s);
      if (a.type === 'squid') drawSquid(ctx, frame, a.color);
      else if (a.type === 'crab') drawCrab(ctx, frame, a.color);
      else drawOctopus(ctx, frame, a.color);
      ctx.restore();
    }
  }
}

function drawEyes(ctx, y) {
  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(-6, y, 4, 4);
  ctx.fillRect(2, y, 4, 4);
}

function drawSquid(ctx, frame, color) {
  ctx.fillStyle = color;
  // body: pointed top, rounded bottom
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.quadraticCurveTo(8, -4, 7, 4);
  ctx.quadraticCurveTo(6, 9, 0, 9);
  ctx.quadraticCurveTo(-6, 9, -7, 4);
  ctx.quadraticCurveTo(-8, -4, 0, -11);
  ctx.fill();
  drawEyes(ctx, -2);
  // tentacles
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  const wig = frame === 0 ? 2 : -2;
  ctx.beginPath();
  ctx.moveTo(-4, 8); ctx.lineTo(-4 + wig, 13);
  ctx.moveTo(0, 9);  ctx.lineTo(0 - wig, 14);
  ctx.moveTo(4, 8);  ctx.lineTo(4 + wig, 13);
  ctx.stroke();
}

function drawCrab(ctx, frame, color) {
  ctx.fillStyle = color;
  // body
  ctx.beginPath();
  ctx.roundRect(-11, -6, 22, 11, 4);
  ctx.fill();
  // claws
  const clawY = frame === 0 ? -8 : -6;
  ctx.beginPath();
  ctx.arc(-13, clawY, 4, 0, Math.PI * 2);
  ctx.arc(13, clawY, 4, 0, Math.PI * 2);
  ctx.fill();
  drawEyes(ctx, -3);
  // legs
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  const step = frame === 0 ? 2 : -2;
  ctx.beginPath();
  ctx.moveTo(-9, 4); ctx.lineTo(-13, 9 + step);
  ctx.moveTo(-4, 5); ctx.lineTo(-6, 11 - step);
  ctx.moveTo(4, 5);  ctx.lineTo(6, 11 - step);
  ctx.moveTo(9, 4);  ctx.lineTo(13, 9 + step);
  ctx.stroke();
}

function drawOctopus(ctx, frame, color) {
  ctx.fillStyle = color;
  // dome
  ctx.beginPath();
  ctx.arc(0, -1, 10, Math.PI, 0);
  ctx.lineTo(10, 6);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  drawEyes(ctx, -3);
  // tentacles
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  const wig = frame === 0 ? 3 : -3;
  ctx.beginPath();
  ctx.moveTo(-7, 6); ctx.quadraticCurveTo(-9, 10, -7 + wig, 13);
  ctx.moveTo(-2, 7); ctx.quadraticCurveTo(-3, 11, -2 - wig, 14);
  ctx.moveTo(3, 7);  ctx.quadraticCurveTo(4, 11, 3 + wig, 14);
  ctx.moveTo(8, 6);  ctx.quadraticCurveTo(10, 10, 8 - wig, 13);
  ctx.stroke();
}

// ---- Shields ----

export class Shield {
  constructor(x, y, cols = 24, rows = 16, cell = 5) {
    this.x = x; this.y = y;
    this.cols = cols; this.rows = rows; this.cell = cell;
    this.w = cols * cell;
    this.h = rows * cell;
    this.grid = new Uint8Array(cols * rows).fill(1);

    // Carve the classic arched top.
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const depth = 6 - r; // rows 0..5 get narrower toward the top
        if (r < 6 && (c < depth * 1.6 || c > cols - 1 - depth * 1.6)) {
          this.grid[r * cols + c] = 0;
        }
      }
    }
  }

  cellAt(px, py) {
    const c = Math.floor((px - this.x) / this.cell);
    const r = Math.floor((py - this.y) / this.cell);
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  // Bullet hit: destroy a small crater, return true if it hit solid cells.
  damageAt(px, py, radiusCells = 2) {
    const idx = this.cellAt(px, py);
    if (idx < 0 || this.grid[idx] === 0) return false;
    const c0 = Math.floor((px - this.x) / this.cell);
    const r0 = Math.floor((py - this.y) / this.cell);
    for (let r = r0 - radiusCells; r <= r0 + radiusCells; r++) {
      for (let c = c0 - radiusCells; c <= c0 + radiusCells; c++) {
        const d = Math.hypot(c - c0, r - r0);
        if (d <= radiusCells && r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
          this.grid[r * this.cols + c] = 0;
        }
      }
    }
    return true;
  }

  // Aliens marching through erode the shield.
  erodeRect(rx, ry, rw, rh) {
    const c0 = Math.max(0, Math.floor((rx - rw / 2 - this.x) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((rx + rw / 2 - this.x) / this.cell));
    const r0 = Math.max(0, Math.floor((ry - rh / 2 - this.y) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((ry + rh / 2 - this.y) / this.cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.grid[r * this.cols + c] = 0;
      }
    }
  }

  draw(ctx) {
    ctx.fillStyle = '#2ecc71';
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.grid[r * this.cols + c]) {
          ctx.fillRect(this.x + c * this.cell, this.y + r * this.cell, this.cell, this.cell);
        }
      }
    }
  }
}

// ---- Power-up drops ----

export const POWERUPS = {
  rapid:  { color: '#4dd0e1', label: 'R', name: 'RAPID FIRE' },
  spread: { color: '#ff6ec7', label: 'S', name: 'SPREAD SHOT' },
  life:   { color: '#7CFC00', label: '+', name: '1UP' },
};

export class PowerUp {
  constructor(x, y, type) {
    this.x = x; this.y = y;
    this.type = type;
    this.def = POWERUPS[type];
    this.vy = 55;
    this.dead = false;
    this.bob = Math.random() * Math.PI * 2;
  }

  update(dt, groundY) {
    this.y += this.vy * dt;
    this.bob += dt * 4;
    if (this.y > groundY - 40) this.dead = true;
  }

  draw(ctx, time) {
    const pulse = 1 + Math.sin(this.bob) * 0.12;
    const size = 26 * pulse;
    ctx.save();
    ctx.translate(this.x, this.y);

    ctx.fillStyle = '#000a';
    ctx.fillRect(-size / 2 - 2, -size / 2 - 2, size + 4, size + 4);
    ctx.fillStyle = this.def.color;
    ctx.fillRect(-size / 2, -size / 2, size, size);

    ctx.fillStyle = '#05060a';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.def.label, 0, 1);

    ctx.restore();
  }
}
