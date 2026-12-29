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

  const LEVELS = [
    { name: "Level 1: First Delivery", isTraining: true, targetDeliveries: 2, timeLimit: 0, asteroidInterval: 999, speedMult: 0, cargoInterval: 999, hasTraffic: false },
    { name: "Level 2: Cosmic Traffic", isTraining: false, timeLimit: 60, asteroidInterval: 0.78, speedMult: 1.3, cargoInterval: 2.5, hasTraffic: true },
    { name: "Sector 3: Hyperion Core", isTraining: false, timeLimit: 50, asteroidInterval: 0.62, speedMult: 1.5, cargoInterval: 2.3, hasTraffic: true },
  ];

  class AmbientAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.filter = null;
      this.running = false;
      this.musicVolume = 0.6;
      this.sfxVolume = 0.8;
      this.muted = false;
    }

    start() {
      if (this.running) {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.running = true;

      this.master = this.ctx.createGain();
      this.applyVolumes();
      this.master.connect(this.ctx.destination);

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 420;
      this.filter.connect(this.master);

      const freqs = [110, 164.81, 220, 277.18];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.connect(this.filter);
        osc.start();
      });
    }

    applyVolumes() {
      if (!this.master) return;
      this.master.gain.value = this.muted ? 0 : this.musicVolume * 0.1;
    }

    setSettings({ musicVolume, sfxVolume, muted }) {
      this.musicVolume = musicVolume;
      this.sfxVolume = sfxVolume;
      this.muted = muted;
      this.applyVolumes();
    }

    setIntensity(intense) {
      if (!this.filter || !this.ctx) return;
      this.filter.frequency.setTargetAtTime(intense ? 780 : 420, this.ctx.currentTime, 0.4);
    }

    playSfx(type) {
      if (this.muted || this.sfxVolume <= 0 || !this.ctx) return;
      if (this.ctx.state === "suspended") this.ctx.resume();
      const now = this.ctx.currentTime;
      const notes =
        type === "pickup"
          ? [523.25, 659.25]
          : type === "delivery"
          ? [523.25, 659.25, 783.99]
          : type === "ui"
          ? [660]
          : [130, 90];

      const vol = (type === "ui" ? 0.05 : 0.1) * this.sfxVolume;
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type === "hit" ? "sawtooth" : "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(vol, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + (type === "ui" ? 0.07 : 0.18));
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + (type === "ui" ? 0.08 : 0.19));
      });
    }
  }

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
      window.addEventListener("blur", () => {
        this.keys.clear();
      });
    }

    isDown(code) {
      return this.keys.has(code);
    }
  }

  class SpaceEnvironment {
    constructor(width, height) {
      this.width = width;
      this.height = height;

      // 3-layer parallax starfield
      const layers = [
        { count: 55, speedMin: 10, speedMax: 22, sizeMax: 1.1, alpha: 0.35 },
        { count: 35, speedMin: 28, speedMax: 48, sizeMax: 1.7, alpha: 0.6 },
        { count: 18, speedMin: 55, speedMax: 85, sizeMax: 2.3, alpha: 0.85 },
      ];
      const tints = ["226, 232, 240", "34, 211, 238", "251, 191, 36"];
      this.stars = [];
      for (const layer of layers) {
        for (let i = 0; i < layer.count; i++) {
          this.stars.push({
            x: Math.random() * width,
            y: Math.random() * height,
            size: Math.random() * layer.sizeMax + 0.5,
            speed: Math.random() * (layer.speedMax - layer.speedMin) + layer.speedMin,
            alpha: layer.alpha,
            tint: tints[Math.random() < 0.78 ? 0 : Math.random() < 0.6 ? 1 : 2],
            twinklePhase: Math.random() * Math.PI * 2,
          });
        }
      }

      // Distant planets (very slow parallax)
      this.planets = [
        {
          x: width * 0.76,
          y: height * 0.28,
          radius: 54,
          speed: 5,
          coreColor: "#4c1d95",
          rimColor: "#22d3ee",
          hasRing: true,
        },
        {
          x: width * 0.24,
          y: height * 0.76,
          radius: 28,
          speed: 8,
          coreColor: "#1e3a8a",
          rimColor: "#38bdf8",
          hasRing: false,
        },
      ];

      // Distant orbital stations (mid-slow parallax)
      this.stations = [
        { x: width * 0.38, y: height * 0.22, speed: 14, angle: 0.2, scale: 0.9 },
        { x: width * 0.86, y: height * 0.72, speed: 18, angle: -0.3, scale: 0.7 },
      ];
    }

    update(dt) {
      for (const s of this.stars) {
        s.x -= s.speed * dt;
        s.twinklePhase += dt * 2.2;
        if (s.x < -4) {
          s.x = this.width + 4;
          s.y = Math.random() * this.height;
        }
      }

      for (const p of this.planets) {
        p.x -= p.speed * dt;
        if (p.x < -p.radius * 2.2) {
          p.x = this.width + p.radius * 2.2;
        }
      }

      for (const st of this.stations) {
        st.x -= st.speed * dt;
        st.angle += dt * 0.18;
        if (st.x < -80) {
          st.x = this.width + 80;
          st.y = Math.random() * (this.height * 0.7) + this.height * 0.15;
        }
      }
    }

    draw(ctx) {
      // Stars
      for (const s of this.stars) {
        const twinkle = 0.75 + 0.25 * Math.sin(s.twinklePhase);
        ctx.fillStyle = `rgba(${s.tint}, ${(s.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant planets
      for (const p of this.planets) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        const grad = ctx.createRadialGradient(
          p.x - p.radius * 0.35,
          p.y - p.radius * 0.35,
          p.radius * 0.15,
          p.x,
          p.y,
          p.radius
        );
        grad.addColorStop(0, p.rimColor);
        grad.addColorStop(0.55, p.coreColor);
        grad.addColorStop(1, "#06091a");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        if (p.hasRing) {
          ctx.strokeStyle = "rgba(34, 211, 238, 0.35)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.radius * 1.7, p.radius * 0.38, -0.22, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Orbital stations
      for (const st of this.stations) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.scale(st.scale, st.scale);
        ctx.rotate(st.angle);
        ctx.globalAlpha = 0.42;

        // Central hub
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.stroke();

        // Solar / comms arms
        ctx.strokeStyle = "#94a3b8";
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(28, 0);
        ctx.moveTo(0, -20);
        ctx.lineTo(0, 20);
        ctx.stroke();

        // Amber beacon
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.radius = CONFIG.playerRadius;
      this.invulnTimer = 0;
      this.boosting = false;
      this.thrusting = false;
      this.carrying = false;
    }

    update(dt, input, bounds) {
      let dx = 0;
      let dy = 0;
      if (input.isDown("ArrowUp") || input.isDown("KeyW")) dy -= 1;
      if (input.isDown("ArrowDown") || input.isDown("KeyS")) dy += 1;
      if (input.isDown("ArrowLeft") || input.isDown("KeyA")) dx -= 1;
      if (input.isDown("ArrowRight") || input.isDown("KeyD")) dx += 1;

      this.thrusting = dx !== 0 || dy !== 0;
      if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }

      this.boosting = input.isDown("Space");
      const targetSpeed = CONFIG.playerSpeed * (this.boosting ? CONFIG.boostMultiplier : 1);
      const accel = 11;

      this.vx += (dx * targetSpeed - this.vx) * Math.min(1, accel * dt);
      this.vy += (dy * targetSpeed - this.vy) * Math.min(1, accel * dt);

      this.x = Math.max(this.radius + 8, Math.min(bounds.width - this.radius - 8, this.x + this.vx * dt));
      this.y = Math.max(this.radius + 8, Math.min(bounds.height - this.radius - 8, this.y + this.vy * dt));

      // Smoothly rotate toward movement direction (or level out when idle)
      const targetAngle = this.thrusting ? Math.atan2(dy, dx) * 0.45 : 0;
      let diff = targetAngle - this.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.angle += diff * Math.min(1, 10 * dt);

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
      ctx.rotate(this.angle);

      // Responsive thruster flame
      const baseFlame = this.thrusting ? 16 : 8;
      const flameLen = (this.boosting ? baseFlame * 1.6 : baseFlame) + Math.random() * 6;
      ctx.fillStyle = this.boosting ? "#fbbf24" : "#22d3ee";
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

      // Carried cargo indicator on ship
      if (this.carrying) {
        ctx.fillStyle = "#fbbf24";
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-6, -18, 10, 8, 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class TrafficBlocker {
    constructor(x, y, vy, width = 26, height = 74) {
      this.x = x;
      this.y = y;
      this.vy = vy;
      this.w = width;
      this.h = height;
      this.radius = 22;
    }

    update(dt, boundsHeight) {
      this.y += this.vy * dt;
      if (this.y < this.h / 2 + 16) {
        this.y = this.h / 2 + 16;
        this.vy = Math.abs(this.vy);
      } else if (this.y > boundsHeight - this.h / 2 - 16) {
        this.y = boundsHeight - this.h / 2 - 16;
        this.vy = -Math.abs(this.vy);
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-this.w / 2, -this.h / 2, this.w, this.h, 6);
      ctx.fill();
      ctx.stroke();

      // Warning beacon lights
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(0, -this.h / 2 + 10, 3.5, 0, Math.PI * 2);
      ctx.arc(0, this.h / 2 - 10, 3.5, 0, Math.PI * 2);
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
      this.pulse += dt * 4.5;
    }

    draw(ctx) {
      const glow = 2 + Math.sin(this.pulse) * 2;
      const bobY = Math.sin(this.pulse * 0.8) * 4;
      ctx.save();
      ctx.translate(this.x, this.y + bobY);
      ctx.rotate(Math.sin(this.pulse * 0.5) * 0.14);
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

  class DestinationZone {
    constructor(width, height) {
      this.radius = 30;
      this.x = width - 90;
      this.y = Math.random() * (height - 120) + 60;
      this.pulse = 0;
    }

    update(dt) {
      this.pulse += dt * 4;
    }

    draw(ctx) {
      const ringR = this.radius + Math.sin(this.pulse) * 5;
      ctx.save();
      ctx.translate(this.x, this.y);

      ctx.fillStyle = "rgba(34, 211, 238, 0.14)";
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#22d3ee";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DROP ZONE", 0, -this.radius - 10);
      ctx.restore();
    }
  }

  class FeedbackEffect {
    constructor(x, y, text, color) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = color;
      this.life = 1.0;
      this.ringRadius = 12;
    }

    update(dt) {
      this.life -= dt * 1.1;
      this.y -= dt * 28;
      this.ringRadius += dt * 55;
    }

    draw(ctx) {
      if (this.life <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0, this.life);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = this.color;
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(this.text, this.x, this.y - 14);
      ctx.restore();
    }
  }

  class ParticleSystem {
    constructor() {
      this.particles = [];
    }

    burst(x, y, color, count = 18) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 60 + Math.random() * 140;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: Math.random() * 3 + 1.5,
          color,
          life: 0.65 + Math.random() * 0.3,
          maxLife: 0.95,
        });
      }
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    draw(ctx) {
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d");
      this.overlay = document.getElementById("overlay");
      this.overlayTitle = document.getElementById("overlayTitle");
      this.introDialogue = document.getElementById("introDialogue");
      this.skipIntroBtn = document.getElementById("skipIntroBtn");
      this.enterMenuBtn = document.getElementById("enterMenuBtn");
      this.selectedLevelLabel = document.getElementById("selectedLevelLabel");
      this.gameOverSummary = document.getElementById("gameOverSummary");
      this.victorySummary = document.getElementById("victorySummary");
      this.pauseBtn = document.getElementById("pauseBtn");
      this.musicVolumeEl = document.getElementById("musicVolume");
      this.sfxVolumeEl = document.getElementById("sfxVolume");
      this.muteToggleEl = document.getElementById("muteToggle");
      this.fullscreenBtn = document.getElementById("fullscreenBtn");
      this.scoreEl = document.getElementById("score");
      this.timerEl = document.getElementById("timerDisplay");
      this.deliveriesEl = document.getElementById("deliveries");
      this.cargoStatusEl = document.getElementById("cargoStatus");
      this.shieldEl = document.getElementById("shield");

      this.panels = {
        intro: document.getElementById("introPanel"),
        menu: document.getElementById("mainMenuPanel"),
        level: document.getElementById("levelPanel"),
        settings: document.getElementById("settingsPanel"),
        instructions: document.getElementById("instructionsPanel"),
        gameOver: document.getElementById("gameOverPanel"),
        victory: document.getElementById("victoryPanel"),
        pause: document.getElementById("pausePanel"),
      };

      this.input = new InputHandler();
      this.spaceEnv = new SpaceEnvironment(CONFIG.width, CONFIG.height);
      this.audio = new AmbientAudio();
      this.unlockedLevel = Number(localStorage.getItem("cosmicCourier_unlockedLevel") || 0);
      this.selectedLevel = 0;

      this.introText =
        "Welcome aboard, Courier. Your mission: pilot the starfighter through the asteroid belt, collect golden cargo pods, and keep your shields intact.";
      this.introCharIndex = 0;
      this.introTypingTimer = 0;
      this.introShipX = -40;

      this.state = "INTRO";
      this.lastTime = 0;
      this.resetEntities();
      this.loadSettings();
      this.bindMenuEvents();
      this.refreshLevelCards();

      requestAnimationFrame((t) => this.loop(t));
    }

    bindMenuEvents() {
      document.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => this.audio.playSfx("ui"));
      });

      this.skipIntroBtn.addEventListener("click", () => this.skipIntro());
      this.enterMenuBtn.addEventListener("click", () => {
        this.audio.start();
        this.state = "MENU";
        this.showPanel("menu");
      });

      document.getElementById("playBtn").addEventListener("click", () => this.start());
      document.getElementById("levelsBtn").addEventListener("click", () => this.showPanel("level"));
      document.getElementById("settingsBtn").addEventListener("click", () => this.showPanel("settings"));
      document.getElementById("instructionsBtn").addEventListener("click", () => this.showPanel("instructions"));
      document.getElementById("retryBtn").addEventListener("click", () => this.start());
      document.getElementById("gameOverMenuBtn").addEventListener("click", () => {
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.state = "MENU";
        this.showPanel("menu");
      });
      document.getElementById("victoryNextBtn").addEventListener("click", () => {
        this.selectedLevel = Math.min(LEVELS.length - 1, this.selectedLevel + 1);
        this.selectedLevelLabel.textContent = LEVELS[this.selectedLevel].name;
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.start();
      });
      document.getElementById("victoryReplayBtn").addEventListener("click", () => {
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.start();
      });
      document.getElementById("victoryMenuBtn").addEventListener("click", () => {
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.state = "MENU";
        this.showPanel("menu");
      });

      document.querySelectorAll(".back-btn").forEach((btn) => {
        btn.addEventListener("click", () => this.showPanel("menu"));
      });

      document.querySelectorAll(".level-card").forEach((card) => {
        card.addEventListener("click", () => {
          const lvlIdx = Number(card.dataset.level);
          if (lvlIdx > this.unlockedLevel) return;
          document.querySelectorAll(".level-card").forEach((c) => c.classList.remove("active"));
          card.classList.add("active");
          this.selectedLevel = lvlIdx;
          this.selectedLevelLabel.textContent = LEVELS[this.selectedLevel].name;
        });
      });

      const updateAudioSettings = () => {
        const settings = {
          musicVolume: Number(this.musicVolumeEl.value) / 100,
          sfxVolume: Number(this.sfxVolumeEl.value) / 100,
          muted: this.muteToggleEl.checked,
        };
        this.audio.setSettings(settings);
        localStorage.setItem("cosmicCourier_settings", JSON.stringify(settings));
      };
      this.musicVolumeEl.addEventListener("input", updateAudioSettings);
      this.sfxVolumeEl.addEventListener("input", updateAudioSettings);
      this.muteToggleEl.addEventListener("change", updateAudioSettings);

      this.fullscreenBtn.addEventListener("click", () => {
        const shell = document.querySelector(".game-shell");
        if (!document.fullscreenElement) {
          shell.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      });

      this.pauseBtn.addEventListener("click", () => this.togglePause());
      document.getElementById("resumeBtn").addEventListener("click", () => this.togglePause());
      document.getElementById("pauseRestartBtn").addEventListener("click", () => {
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.start();
      });
      document.getElementById("pauseMenuBtn").addEventListener("click", () => {
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.state = "MENU";
        this.pauseBtn.style.display = "none";
        this.showPanel("menu");
      });

      window.addEventListener("keydown", (e) => {
        if ((e.code === "Escape" || e.code === "KeyP") && (this.state === "PLAYING" || this.state === "PAUSED")) {
          this.togglePause();
        }
      });
    }

    togglePause() {
      if (this.state === "PLAYING") {
        this.state = "PAUSED";
        this.overlayTitle.textContent = "MISSION PAUSED";
        this.showPanel("pause");
        this.overlay.classList.remove("hidden");
      } else if (this.state === "PAUSED") {
        this.state = "PLAYING";
        this.overlayTitle.textContent = "COSMIC COURIER";
        this.overlay.classList.add("hidden");
      }
    }

    loadSettings() {
      try {
        const saved = JSON.parse(localStorage.getItem("cosmicCourier_settings") || "null");
        if (saved) {
          this.musicVolumeEl.value = Math.round((saved.musicVolume ?? 0.6) * 100);
          this.sfxVolumeEl.value = Math.round((saved.sfxVolume ?? 0.8) * 100);
          this.muteToggleEl.checked = Boolean(saved.muted);
          this.audio.setSettings(saved);
        }
      } catch (_) {}
    }

    refreshLevelCards() {
      document.querySelectorAll(".level-card").forEach((card) => {
        const lvlIdx = Number(card.dataset.level);
        const locked = lvlIdx > this.unlockedLevel;
        card.disabled = locked;
        card.classList.toggle("locked", locked);
      });
    }

    showPanel(name) {
      Object.entries(this.panels).forEach(([key, el]) => {
        el.classList.toggle("hidden", key !== name);
      });
    }

    resetEntities() {
      this.player = new Player(110, CONFIG.height / 2);
      this.asteroids = [];
      this.blockers = [];
      this.cargos = [];
      this.effects = [];
      this.particles = new ParticleSystem();
      this.destination = null;
      this.asteroidTimer = 0;
      this.cargoTimer = 1.5;
      this.score = 0;
      this.deliveries = 0;
      this.shield = CONFIG.startingShield;
      this.timeLeft = LEVELS[this.selectedLevel || 0].timeLimit;
      this.updateHud();
    }

    skipIntro() {
      this.audio.start();
      this.introCharIndex = this.introText.length;
      this.introDialogue.textContent = this.introText;
      this.introShipX = 140;
      this.skipIntroBtn.style.display = "none";
    }

    start() {
      this.resetEntities();
      const lvl = LEVELS[this.selectedLevel];
      if (lvl.isTraining) {
        const pod = new CargoPod(CONFIG.width, CONFIG.height);
        pod.x = CONFIG.width * 0.48;
        pod.y = CONFIG.height * 0.5;
        pod.speed = 0;
        this.cargos.push(pod);
      } else if (lvl.hasTraffic) {
        this.blockers.push(new TrafficBlocker(CONFIG.width * 0.36, CONFIG.height * 0.3, 130));
        this.blockers.push(new TrafficBlocker(CONFIG.width * 0.64, CONFIG.height * 0.7, -155));
      }
      this.state = "PLAYING";
      this.audio.setIntensity(!lvl.isTraining);
      this.pauseBtn.style.display = "inline-block";
      this.overlay.classList.add("hidden");
    }

    victory() {
      this.state = "VICTORY";
      this.audio.setIntensity(false);
      this.pauseBtn.style.display = "none";
      if (this.selectedLevel + 1 > this.unlockedLevel && this.selectedLevel + 1 < LEVELS.length) {
        this.unlockedLevel = this.selectedLevel + 1;
        localStorage.setItem("cosmicCourier_unlockedLevel", String(this.unlockedLevel));
        this.refreshLevelCards();
      }
      this.overlayTitle.textContent = "MISSION COMPLETE!";
      this.victorySummary.textContent = `Training Complete! Score: ${Math.floor(this.score)} | Deliveries: ${this.deliveries}`;
      this.showPanel("victory");
      this.overlay.classList.remove("hidden");
    }

    gameOver() {
      this.state = "GAME_OVER";
      this.audio.setIntensity(false);
      this.pauseBtn.style.display = "none";
      this.overlayTitle.textContent = "MISSION FAILED";
      this.gameOverSummary.textContent = `Final Score: ${Math.floor(this.score)} | Deliveries: ${this.deliveries}`;
      this.showPanel("gameOver");
      this.overlay.classList.remove("hidden");
    }

    updateHud() {
      this.scoreEl.textContent = Math.floor(this.score);
      if (LEVELS[this.selectedLevel].timeLimit > 0) {
        const secs = Math.max(0, Math.ceil(this.timeLeft));
        this.timerEl.textContent = `${secs}s`;
        this.timerEl.style.color = secs <= 10 ? "#f43f5e" : "#f1f5f9";
      } else {
        this.timerEl.textContent = "∞";
        this.timerEl.style.color = "#22d3ee";
      }
      this.deliveriesEl.textContent = this.deliveries;
      this.cargoStatusEl.textContent = this.player.carrying ? "CARRYING" : "EMPTY";
      this.cargoStatusEl.style.color = this.player.carrying ? "#fbbf24" : "#f1f5f9";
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
      this.spaceEnv.update(dt);
      if (this.state === "INTRO") {
        this.introShipX += (140 - this.introShipX) * Math.min(1, dt * 2.4);
        this.player.x = this.introShipX;
        this.player.y = CONFIG.height * 0.5 + Math.sin(this.lastTime * 0.003) * 8;

        if (this.introCharIndex < this.introText.length) {
          this.introTypingTimer += dt;
          if (this.introTypingTimer >= 0.028) {
            this.introTypingTimer = 0;
            this.introCharIndex += 1;
            this.introDialogue.textContent = this.introText.slice(0, this.introCharIndex);
          }
        } else {
          this.skipIntroBtn.style.display = "none";
        }
        return;
      }
      if (this.state !== "PLAYING") return;

      this.score += dt * 10;
      this.player.update(dt, this.input, CONFIG);
      if (this.player.thrusting && Math.random() < (this.player.boosting ? 0.65 : 0.3)) {
        this.particles.burst(
          this.player.x - Math.cos(this.player.angle) * 18,
          this.player.y - Math.sin(this.player.angle) * 18,
          this.player.boosting ? "#fbbf24" : "#22d3ee",
          1
        );
      }

      const lvl = LEVELS[this.selectedLevel];
      if (lvl.timeLimit > 0) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.updateHud();
          this.gameOver();
          return;
        }
      }
      if (!lvl.isTraining) {
        this.asteroidTimer += dt;
        if (this.asteroidTimer >= lvl.asteroidInterval) {
          this.asteroidTimer = 0;
          const a = new Asteroid(CONFIG.width, CONFIG.height);
          a.speed *= lvl.speedMult;
          this.asteroids.push(a);
        }

        this.cargoTimer += dt;
        if (this.cargoTimer >= lvl.cargoInterval) {
          this.cargoTimer = 0;
          this.cargos.push(new CargoPod(CONFIG.width, CONFIG.height));
        }
      }

      for (const b of this.blockers) {
        b.update(dt, CONFIG.height);
        if (this.player.invulnTimer <= 0 && this.circlesCollide(this.player, b)) {
          this.shield -= 1;
          this.player.invulnTimer = CONFIG.invulnerableDuration;
          this.particles.burst(this.player.x, this.player.y, "#f43f5e", 16);
          this.audio.playSfx("hit");
          if (this.shield <= 0) {
            this.updateHud();
            this.gameOver();
            return;
          }
        }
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
          this.particles.burst(this.player.x, this.player.y, "#f43f5e", 16);
          this.audio.playSfx("hit");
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
        if (!this.player.carrying && this.circlesCollide(this.player, c)) {
          this.cargos.splice(i, 1);
          this.player.carrying = true;
          this.destination = new DestinationZone(CONFIG.width, CONFIG.height);
          this.effects.push(new FeedbackEffect(c.x, c.y, "CARGO PICKED UP!", "#fbbf24"));
          this.particles.burst(c.x, c.y, "#fbbf24", 16);
          this.audio.playSfx("pickup");
        }
      }

      if (this.destination) {
        this.destination.update(dt);
        if (this.player.carrying && this.circlesCollide(this.player, this.destination)) {
          this.player.carrying = false;
          this.deliveries += 1;
          this.score += 150;
          this.effects.push(new FeedbackEffect(this.destination.x, this.destination.y, "+150 DELIVERED!", "#22d3ee"));
          this.particles.burst(this.destination.x, this.destination.y, "#22d3ee", 26);
          this.audio.playSfx("delivery");
          this.destination = null;
          if (lvl.isTraining) {
            if (this.deliveries >= lvl.targetDeliveries) {
              this.updateHud();
              this.victory();
              return;
            }
            const nextPod = new CargoPod(CONFIG.width, CONFIG.height);
            nextPod.x = CONFIG.width * 0.42;
            nextPod.y = Math.random() * (CONFIG.height - 160) + 80;
            nextPod.speed = 0;
            this.cargos.push(nextPod);
          }
        }
      }

      this.particles.update(dt);

      for (let i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].update(dt);
        if (this.effects[i].life <= 0) {
          this.effects.splice(i, 1);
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

      this.spaceEnv.draw(ctx);
      if (this.state === "INTRO") {
        this.player.draw(ctx);
      } else if (this.state === "PLAYING" || this.state === "PAUSED") {
        if (this.destination) this.destination.draw(ctx);
        for (const c of this.cargos) c.draw(ctx);
        for (const b of this.blockers) b.draw(ctx);
        for (const a of this.asteroids) a.draw(ctx);
        this.player.draw(ctx);
        this.particles.draw(ctx);
        for (const e of this.effects) e.draw(ctx);

        if (LEVELS[this.selectedLevel].isTraining) {
          const target = LEVELS[this.selectedLevel].targetDeliveries;
          const objText = this.player.carrying
            ? `OBJECTIVE (${this.deliveries}/${target}): Deliver cargo to the cyan DROP ZONE`
            : `OBJECTIVE (${this.deliveries}/${target}): Collect the golden Cargo Pod (WASD / Arrows)`;
          this.drawObjectiveBanner(ctx, objText);
        } else {
          const objText = this.player.carrying
            ? "OBJECTIVE: Deliver cargo to the cyan DROP ZONE before time runs out!"
            : "OBJECTIVE: Collect golden Cargo Pods & dodge Cosmic Traffic!";
          this.drawObjectiveBanner(ctx, objText);
        }
      }
    }

    drawObjectiveBanner(ctx, objText) {
      ctx.save();
      ctx.fillStyle = "rgba(11, 17, 40, 0.82)";
      ctx.strokeStyle = "rgba(34, 211, 238, 0.4)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(CONFIG.width / 2 - 270, 14, 540, 34, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f1f5f9";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(objText, CONFIG.width / 2, 36);
      ctx.restore();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    new Game();
  });
})();
