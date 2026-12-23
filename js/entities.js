export class Bullet {
  constructor(x, y, angle, speed, owner, damage, color = '#ffe066') {
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.owner = owner; // 'player' | 'enemy'
    this.damage = damage;
    this.color = color;
    this.radius = 4;
    this.dead = false;
    this.life = 2.0; // seconds
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx) {
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.radius = 14;
    this.speed = 220;
    this.hp = 100;
    this.maxHp = 100;
    this.angle = 0;
    this.fireCooldown = 0;
    this.fireRate = 0.18; // seconds between shots
    this.bulletSpeed = 550;
    this.dead = false;
  }

  update(dt, input, worldW, worldH) {
    const mv = input.moveVector();
    this.x += mv.x * this.speed * dt;
    this.y += mv.y * this.speed * dt;
    this.x = Math.max(this.radius, Math.min(worldW - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(worldH - this.radius, this.y));

    const aim = input.aimWorld();
    this.angle = Math.atan2(aim.y - this.y, aim.x - this.x);

    this.fireCooldown -= dt;
  }

  tryShoot(input, bullets) {
    if (!input.mouse.down || this.fireCooldown > 0 || this.dead) return;
    this.fireCooldown = this.fireRate;
    bullets.push(new Bullet(
      this.x + Math.cos(this.angle) * (this.radius + 6),
      this.y + Math.sin(this.angle) * (this.radius + 6),
      this.angle, this.bulletSpeed, 'player', 25
    ));
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // gun barrel
    ctx.fillStyle = '#888';
    ctx.fillRect(this.radius - 2, -3, 22, 6);

    // body
    ctx.fillStyle = this.dead ? '#666' : '#4da3ff';
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }
}

const ENEMY_TYPES = {
  chaser:  { hp: 30,  speed: 120, radius: 13, color: '#ff5252', damage: 10 },
  speeder: { hp: 15,  speed: 220, radius: 9,  color: '#ffab40', damage: 6  },
  tank:    { hp: 90,  speed: 70,  radius: 20, color: '#b388ff', damage: 20 },
};

export class Enemy {
  constructor(type, x, y) {
    const t = ENEMY_TYPES[type];
    this.type = type;
    this.x = x; this.y = y;
    this.radius = t.radius;
    this.speed = t.speed;
    this.hp = t.hp;
    this.maxHp = t.hp;
    this.color = t.color;
    this.damage = t.damage;
    this.fireCooldown = 1 + Math.random() * 2;
    this.dead = false;
    this.hitFlash = 0;
  }

  update(dt, player, bullets, worldW, worldH) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);

    // Movement: chasers/speeders run at player, tanks drift slower.
    const moveSpeed = this.type === 'tank'
      ? this.speed * (0.6 + 0.4 * Math.sin(performance.now() / 800))
      : this.speed;
    this.x += (dx / dist) * moveSpeed * dt;
    this.y += (dy / dist) * moveSpeed * dt;
    this.x = Math.max(this.radius, Math.min(worldW - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(worldH - this.radius, this.y));

    // Ranged enemies shoot at the player.
    if (this.type === 'tank' && dist < 500) {
      this.fireCooldown -= dt;
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 1.6;
        bullets.push(new Bullet(
          this.x + Math.cos(angle) * this.radius,
          this.y + Math.sin(angle) * this.radius,
          angle, 260, 'enemy', this.damage, '#ff80ab'
        ));
      }
    }

    this.hitFlash = Math.max(0, this.hitFlash - dt);
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    ctx.fillStyle = this.hitFlash > 0 ? '#fff' : this.color;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // hp bar
    if (this.hp < this.maxHp) {
      const w = this.radius * 2;
      ctx.fillStyle = '#0008';
      ctx.fillRect(-w / 2, -this.radius - 10, w, 4);
      ctx.fillStyle = '#7CFC00';
      ctx.fillRect(-w / 2, -this.radius - 10, w * (this.hp / this.maxHp), 4);
    }

    ctx.restore();
  }
}
