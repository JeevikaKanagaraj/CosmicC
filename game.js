(() => {
  "use strict";

  const CONFIG = {
    width: 900,
    height: 560,
    playerSpeed: 290,
    boostMultiplier: 1.65,
    playerRadius: 16,
    starCount: 90,
    asteroidSpawnInterval: 1.15,
    cargoSpawnInterval: 3.2,
    startingShield: 3,
    invulnerableDuration: 1.4,
  };

  class InputHandler {
    constructor() {
      this.keys = new Set();
      window.addEventListener("keydown", (e) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
          e.preventDefault();
        }
        this.keys.add(e.code);
      });
      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });
    }

    isDown(code) {
      return this.keys.has(code);
    }
  }

  class Starfield {
    constructor(count, width, height) {
      this.width = width;
      this.height = height;
      this.stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2 + 0.6,
        speed: Math.random() * 55 + 20,
        alpha: Math.random() * 0.6 + 0.3,
      }));
    }

    update(dt) {
      for (const s of this.stars) {
        s.x -= s.speed * dt;
        if (s.x < 0) {
          s.x = this.width;
          s.y = Math.random() * this.height;
        }
      }
    }

    draw(ctx) {
      for (const s of this.stars) {
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.radius = CONFIG.playerRadius;
      this.invulnTimer = 0;
      this.boosting = false;
    }

    update(dt, input, bounds) {
      let dx = 0;
      let dy = 0;
      if (input.isDown("ArrowUp") || input.isDown("KeyW")) dy -= 1;
      if (input.isDown("ArrowDown") || input.isDown("KeyS")) dy += 1;
      if (input.isDown("ArrowLeft") || input.isDown("KeyA")) dx -= 1;
      if (input.isDown("ArrowRight") || input.isDown("KeyD")) dx += 1;

      if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }

      this.boosting = input.isDown("Space");
      const speed = CONFIG.playerSpeed * (this.boosting ? CONFIG.boostMultiplier : 1);

      this.x = Math.max(this.radius + 8, Math.min(bounds.width - this.radius - 8, this.x + dx * speed * dt));
      this.y = Math.max(this.radius + 8, Math.min(bounds.height - this.radius - 8, this.y + dy * speed * dt));

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
    }

    draw(ctx) {
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 12) % 2 === 0) {
        return;
      }

      ctx.save();
      ctx.translate(this.x, this.y);

      // Thruster flame
      const flameLen = this.boosting ? 22 + Math.random() * 8 : 12 + Math.random() * 4;
      ctx.fillStyle = this.boosting ? "#fbbf24" : "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(-14 - flameLen, 0);
      ctx.lineTo(-14, 5);
      ctx.closePath();
      ctx.fill();

      // Ship hull
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-14, -12);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-14, 12);
      ctx.closePath();
      ctx.fill();

      // Cockpit
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Asteroid {
    constructor(width, height) {
      this.radius = Math.random() * 18 + 14;
      this.x = width + this.radius;
      this.y = Math.random() * (height - this.radius * 2) + this.radius;
      this.speed = Math.random() * 130 + 130;
      this.angle = Math.random() * Math.PI * 2;
      this.spin = (Math.random() - 0.5) * 2.5;
      this.vertices = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const r = this.radius * (0.78 + Math.random() * 0.32);
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });
    }

    update(dt) {
      this.x -= this.speed * dt;
      this.angle += this.spin * dt;
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      this.vertices.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  class CargoPod {
    constructor(width, height) {
      this.radius = 12;
      this.x = width + this.radius;
      this.y = Math.random() * (height - 60) + 30;
      this.speed = 115;
      this.pulse = 0;
    }

    update(dt) {
      this.x -= this.speed * dt;
      this.pulse += dt * 5;
    }

    draw(ctx) {
      const glow = 2 + Math.sin(this.pulse) * 2;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.fillStyle = "#fbbf24";
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-10, -10, 20, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = `rgba(251, 191, 36, 0.45)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + glow, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d");
      this.overlay = document.getElementById("overlay");
      this.overlayTitle = document.getElementById("overlayTitle");
      this.overlaySubtitle = document.getElementById("overlaySubtitle");
      this.startBtn = document.getElementById("startBtn");
      this.scoreEl = document.getElementById("score");
      this.deliveriesEl = document.getElementById("deliveries");
      this.shieldEl = document.getElementById("shield");

      this.input = new InputHandler();
      this.starfield = new Starfield(CONFIG.starCount, CONFIG.width, CONFIG.height);

      this.state = "MENU";
      this.lastTime = 0;
      this.resetEntities();

      this.startBtn.addEventListener("click", () => this.start());
      requestAnimationFrame((t) => this.loop(t));
    }

    resetEntities() {
      this.player = new Player(110, CONFIG.height / 2);
      this.asteroids = [];
      this.cargos = [];
      this.asteroidTimer = 0;
      this.cargoTimer = 1.5;
      this.score = 0;
      this.deliveries = 0;
      this.shield = CONFIG.startingShield;
      this.updateHud();
    }

    start() {
      this.resetEntities();
      this.state = "PLAYING";
      this.overlay.classList.add("hidden");
    }

    gameOver() {
      this.state = "GAME_OVER";
      this.overlayTitle.textContent = "MISSION FAILED";
      this.overlaySubtitle.textContent = `Final Score: ${Math.floor(this.score)} | Deliveries: ${this.deliveries}`;
      this.startBtn.textContent = "Fly Again";
      this.overlay.classList.remove("hidden");
    }

    updateHud() {
      this.scoreEl.textContent = Math.floor(this.score);
      this.deliveriesEl.textContent = this.deliveries;
      this.shieldEl.textContent = this.shield;
    }

    loop(timestamp) {
      const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0);
      this.lastTime = timestamp;

      this.update(dt);
      this.draw();
      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      this.starfield.update(dt);
      if (this.state !== "PLAYING") return;

      this.score += dt * 10;
      this.player.update(dt, this.input, CONFIG);

      this.asteroidTimer += dt;
      if (this.asteroidTimer >= CONFIG.asteroidSpawnInterval) {
        this.asteroidTimer = 0;
        this.asteroids.push(new Asteroid(CONFIG.width, CONFIG.height));
      }

      this.cargoTimer += dt;
      if (this.cargoTimer >= CONFIG.cargoSpawnInterval) {
        this.cargoTimer = 0;
        this.cargos.push(new CargoPod(CONFIG.width, CONFIG.height));
      }

      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const a = this.asteroids[i];
        a.update(dt);
        if (a.x < -a.radius * 2) {
          this.asteroids.splice(i, 1);
          continue;
        }
        if (this.player.invulnTimer <= 0 && this.circlesCollide(this.player, a)) {
          this.asteroids.splice(i, 1);
          this.shield -= 1;
          this.player.invulnTimer = CONFIG.invulnerableDuration;
          if (this.shield <= 0) {
            this.updateHud();
            this.gameOver();
            return;
          }
        }
      }

      for (let i = this.cargos.length - 1; i >= 0; i--) {
        const c = this.cargos[i];
        c.update(dt);
        if (c.x < -c.radius * 2) {
          this.cargos.splice(i, 1);
          continue;
        }
        if (this.circlesCollide(this.player, c)) {
          this.cargos.splice(i, 1);
          this.deliveries += 1;
          this.score += 100;
        }
      }

      this.updateHud();
    }

    circlesCollide(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const r = a.radius + b.radius;
      return dx * dx + dy * dy < r * r;
    }

    draw() {
      const ctx = this.ctx;
      ctx.fillStyle = "#06091a";
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

      const nebula = ctx.createRadialGradient(
        CONFIG.width * 0.72,
        CONFIG.height * 0.3,
        20,
        CONFIG.width * 0.72,
        CONFIG.height * 0.3,
        360
      );
      nebula.addColorStop(0, "rgba(124, 58, 237, 0.16)");
      nebula.addColorStop(1, "rgba(6, 9, 26, 0)");
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

      this.starfield.draw(ctx);
      if (this.state === "PLAYING") {
        for (const c of this.cargos) c.draw(ctx);
        for (const a of this.asteroids) a.draw(ctx);
        this.player.draw(ctx);
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    new Game();
  });
})();
