/**
 * ============================================================================
 * URUZ: Guardián del Agua — Motor del Juego 2D Pixel Art (HTML5 Canvas)
 * ============================================================================
 * Videojuego de plataformas retro inspirado en los clásicos de 16 bits,
 * desarrollado en JavaScript Vanilla sin frameworks externos.
 *
 * Clases principales requeridas:
 *  - Player
 *  - Enemy
 *  - Projectile
 *  - Collectible
 *  - Level
 *  - Game
 * ============================================================================
 */

"use strict";

/* --------------------------------------------------------------------------
 * Utilidades globales de colisión y matemáticas
 * -------------------------------------------------------------------------- */
function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/* --------------------------------------------------------------------------
 * Sistema de Audio Retro 8-Bits (Web Audio API procedural, sin archivos externos)
 * -------------------------------------------------------------------------- */
class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicTimer = null;
    this.stepIndex = 0;
    this.isBossMusic = false;

    // Melodía chiptune principal en Do mayor / La menor estilo años 90
    this.melodyNotes = [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
      440.0, 0, 523.25, 659.25, 587.33, 0, 392.0, 0,
      523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25,
      523.25, 0, 392.0, 440.0, 523.25, 0, 0, 0
    ];
    this.bassNotes = [
      130.81, 130.81, 196.0, 130.81, 146.83, 146.83, 196.0, 146.83,
      110.0, 110.0, 164.81, 110.0, 98.0, 98.0, 146.83, 98.0,
      130.81, 130.81, 196.0, 130.81, 174.61, 174.61, 196.0, 174.61,
      130.81, 196.0, 130.81, 110.0, 130.81, 0, 130.81, 0
    ];

    // Melodía intensa para la batalla contra el Jefe Final
    this.bossMelody = [
      329.63, 349.23, 392.0, 0, 440.0, 392.0, 349.23, 329.63,
      293.66, 329.63, 349.23, 0, 392.0, 349.23, 329.63, 293.66,
      329.63, 440.0, 493.88, 523.25, 493.88, 440.0, 392.0, 349.23,
      329.63, 0, 261.63, 293.66, 329.63, 0, 392.0, 0
    ];
  }

  /** Inicializa el contexto de audio tras la primera interacción del usuario */
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Activa o silencia todo el sonido */
  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopMusic();
    }
    return this.enabled;
  }

  /** Emite un tono simple 8-bit */
  playTone(freq, duration, type = "square", volume = 0.08, slideTo = null) {
    if (!this.enabled || !this.ctx || freq <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  /** Efecto de salto clásico */
  playJump() {
    this.playTone(260, 0.16, "square", 0.08, 620);
  }

  /** Efecto de disparo de pistola de agua espacial */
  playShoot() {
    this.playTone(760, 0.09, "triangle", 0.09, 280);
    setTimeout(() => this.playTone(980, 0.06, "sine", 0.05, 420), 20);
  }

  /** Efecto cuando falta energía de agua */
  playEmpty() {
    this.playTone(150, 0.08, "sawtooth", 0.05, 110);
  }

  /** Efecto al recolectar objetos */
  playCollect(isEnergy = false) {
    if (isEnergy) {
      this.playTone(440, 0.08, "triangle", 0.09, 660);
      setTimeout(() => this.playTone(660, 0.12, "triangle", 0.09, 880), 65);
    } else {
      this.playTone(587.33, 0.07, "square", 0.07);
      setTimeout(() => this.playTone(880, 0.11, "square", 0.07), 55);
    }
  }

  /** Efecto al reparar un sistema hídrico dañado */
  playRepair() {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.11, "square", 0.08), i * 70);
    });
  }

  /** Efecto al destruir cometa o meteorito */
  playEnemyDefeat() {
    this.playTone(320, 0.13, "sawtooth", 0.08, 90);
  }

  /** Efecto al recibir daño */
  playHurt() {
    this.playTone(220, 0.22, "sawtooth", 0.1, 70);
  }

  /** Efecto de impacto al Jefe Final */
  playBossHit() {
    this.playTone(180, 0.09, "square", 0.09, 95);
  }

  /** Fanfarria de nivel completado o victoria */
  playLevelClear() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.16, "square", 0.09), i * 110);
    });
  }

  /** Melodía corta de Game Over */
  playGameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.22, "sawtooth", 0.08), i * 160);
    });
  }

  /** Inicia el bucle de música retro 8 bits */
  startMusic(bossMode = false) {
    this.isBossMusic = bossMode;
    if (!this.enabled || this.musicTimer) return;

    this.init();
    const tempoMs = bossMode ? 140 : 175;
    this.musicTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;

      const melody = this.isBossMusic ? this.bossMelody : this.melodyNotes;
      const idx = this.stepIndex % melody.length;
      const leadFreq = melody[idx];
      const bassFreq = this.bassNotes[idx];

      if (leadFreq > 0) {
        this.playTone(leadFreq, 0.11, "square", 0.032);
      }
      if (bassFreq > 0) {
        this.playTone(bassFreq, 0.13, "triangle", 0.045);
      }
      this.stepIndex++;
    }, tempoMs);
  }

  /** Cambia el modo musical (normal o jefe) */
  setBossMode(active) {
    if (this.isBossMusic === active) return;
    this.stopMusic();
    this.startMusic(active);
  }

  /** Detiene la música de fondo */
  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

/* --------------------------------------------------------------------------
 * Clase Particle: Partículas pixeladas simples para agua, chispas y polvo
 * -------------------------------------------------------------------------- */
class Particle {
  constructor(x, y, vx, vy, color, size = 4, life = 0.45, gravity = 280) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.size = size;
    this.life = life;
    this.maxLife = life;
    this.gravity = gravity;
  }

  update(dt) {
    this.vy += this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  draw(ctx, cameraX) {
    if (this.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(this.life / this.maxLife, 0, 1);
    ctx.fillStyle = this.color;
    ctx.fillRect(
      Math.round(this.x - cameraX),
      Math.round(this.y),
      this.size,
      this.size
    );
    ctx.restore();
  }
}

/* --------------------------------------------------------------------------
 * Clase Projectile: Proyectiles de agua de URUZ y fragmentos tóxicos del Jefe
 * -------------------------------------------------------------------------- */
class Projectile {
  /**
   * @param {number} x - Posición inicial X
   * @param {number} y - Posición inicial Y
   * @param {number} vx - Velocidad horizontal
   * @param {number} vy - Velocidad vertical
   * @param {string} owner - "player" (chorro de agua) o "boss" (fragmento contaminado)
   */
  constructor(x, y, vx, vy, owner = "player") {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.owner = owner;
    this.width = owner === "player" ? 14 : 16;
    this.height = owner === "player" ? 10 : 16;
    this.active = true;
    this.life = owner === "player" ? 1.6 : 4.0;
    this.animTimer = 0;
  }

  update(dt, level) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    this.animTimer += dt;

    if (this.life <= 0 || this.y > level.height + 60 || this.y < -80) {
      this.active = false;
      return;
    }

    // Colisión contra plataformas u obstáculos sólidos
    for (const plat of level.platforms) {
      if (rectsOverlap(this, plat)) {
        this.active = false;
        break;
      }
    }
  }

  draw(ctx, cameraX) {
    const sx = Math.round(this.x - cameraX);
    const sy = Math.round(this.y);

    if (this.owner === "player") {
      // Proyectil de agua espacial con núcleo blanco-cian pixelado
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(sx, sy + 2, 14, 6);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(sx + 2, sy, 10, 10);
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(sx + 5, sy + 3, 6, 4);
    } else {
      // Fragmento contaminado disparado por el Jefe Final
      const pulse = Math.floor(this.animTimer * 10) % 2 === 0;
      ctx.fillStyle = "#4c1d95";
      ctx.fillRect(sx, sy + 2, 16, 12);
      ctx.fillRect(sx + 2, sy, 12, 16);
      ctx.fillStyle = pulse ? "#a855f7" : "#84cc16";
      ctx.fillRect(sx + 4, sy + 4, 8, 8);
      ctx.fillStyle = "#bef264";
      ctx.fillRect(sx + 6, sy + 6, 4, 4);
    }
  }
}

/* --------------------------------------------------------------------------
 * Clase Collectible: Objetos coleccionables con diseño Pixel Art y puntuación
 * -------------------------------------------------------------------------- */
class Collectible {
  /**
   * @param {number} x
   * @param {number} y
   * @param {"wrench"|"helmet"|"pump"|"energy"|"coin"} type
   */
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.baseY = y;
    this.type = type;
    this.width = 24;
    this.height = 24;
    this.collected = false;
    this.bobTimer = Math.random() * Math.PI * 2;

    // Puntuación y recarga según tipo de objeto
    const config = {
      wrench: { points: 150, energy: 0, label: "+150 LLAVE" },
      helmet: { points: 200, energy: 10, label: "+200 CASCO" },
      pump: { points: 250, energy: 40, label: "+250 BOMBA" },
      energy: { points: 150, energy: 35, label: "+150 ENERGÍA" },
      coin: { points: 100, energy: 0, label: "+100 ECO" }
    };
    const meta = config[type] || config.coin;
    this.points = meta.points;
    this.energyGain = meta.energy;
    this.label = meta.label;
  }

  update(dt) {
    this.bobTimer += dt * 4.2;
    this.y = this.baseY + Math.sin(this.bobTimer) * 4;
  }

  draw(ctx, cameraX) {
    if (this.collected) return;
    const sx = Math.round(this.x - cameraX);
    const sy = Math.round(this.y);

    // Sombra suave debajo del ítem
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.fillRect(sx + 4, Math.round(this.baseY + 23), 16, 3);

    switch (this.type) {
      case "wrench":
        // Llave inglesa metálica con detalle azul URUZ
        ctx.fillStyle = "#475569";
        ctx.fillRect(sx + 4, sy + 4, 8, 8);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(sx + 5, sy + 5, 6, 6);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(sx + 4, sy + 6, 4, 3); // Apertura de la llave
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(sx + 9, sy + 9, 10, 5);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(sx + 15, sy + 14, 5, 5);
        break;

      case "helmet":
        // Casco de seguridad naranja/blanco con emblema verde
        ctx.fillStyle = "#c2410c";
        ctx.fillRect(sx + 3, sy + 6, 18, 12);
        ctx.fillStyle = "#f97316";
        ctx.fillRect(sx + 5, sy + 4, 14, 10);
        ctx.fillStyle = "#fdba74";
        ctx.fillRect(sx + 9, sy + 3, 6, 4);
        ctx.fillStyle = "#ea580c";
        ctx.fillRect(sx + 1, sy + 16, 22, 4); // Visera
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(sx + 10, sy + 9, 4, 4);
        break;

      case "pump":
        // Bomba de agua presurizada con tanque cian
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(sx + 3, sy + 4, 18, 17);
        ctx.fillStyle = "#0284c7";
        ctx.fillRect(sx + 5, sy + 6, 14, 12);
        ctx.fillStyle = "#7dd3fc";
        ctx.fillRect(sx + 7, sy + 8, 4, 8);
        ctx.fillStyle = "#f97316";
        ctx.fillRect(sx + 9, sy + 1, 6, 4); // Válvula superior
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(sx + 18, sy + 9, 5, 5); // Boquilla
        break;

      case "energy":
        // Módulo de energía hídrica / depósito recargable
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(sx + 5, sy + 2, 14, 20);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(sx + 7, sy + 5, 10, 14);
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(sx + 9, sy + 7, 3, 10);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(sx + 9, sy + 1, 6, 3);
        ctx.fillRect(sx + 10, sy + 9, 4, 6);
        break;

      case "coin":
      default: {
        // Moneda ecológica dorada con hoja verde giratoria
        const spinFrame = Math.floor(this.bobTimer * 1.5) % 4;
        const width = spinFrame === 1 || spinFrame === 3 ? 12 : spinFrame === 2 ? 6 : 18;
        const offsetX = Math.floor((24 - width) / 2);
        ctx.fillStyle = "#ca8a04";
        ctx.fillRect(sx + offsetX, sy + 3, width, 18);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(sx + offsetX + 2, sy + 5, Math.max(2, width - 4), 14);
        if (width >= 12) {
          ctx.fillStyle = "#22c55e";
          ctx.fillRect(sx + 10, sy + 8, 4, 8);
          ctx.fillRect(sx + 8, sy + 10, 8, 3);
        }
        break;
      }
    }
  }
}

/* --------------------------------------------------------------------------
 * Clase Enemy: Cometas Hostiles, Meteoritos y Jefe Final Asteroide
 * -------------------------------------------------------------------------- */
class Enemy {
  /**
   * @param {number} x
   * @param {number} y
   * @param {"comet"|"meteor"|"boss"} type
   * @param {object} options
   */
  constructor(x, y, type, options = {}) {
    this.x = x;
    this.y = y;
    this.spawnX = x;
    this.spawnY = y;
    this.type = type;
    this.alive = true;
    this.animTimer = Math.random() * 10;
    this.hitFlash = 0;

    if (type === "comet") {
      // Cometa hostil: patrulla horizontalmente y cambia de dirección con obstáculos
      this.width = 34;
      this.height = 24;
      this.vx = options.vx || 105;
      this.vy = 0;
      this.hp = 2;
      this.maxHp = 2;
      this.points = 200;
      this.minX = options.minX ?? x - 160;
      this.maxX = options.maxX ?? x + 160;
    } else if (type === "meteor") {
      // Meteorito: cae desde la parte superior del escenario
      this.width = 28;
      this.height = 28;
      this.vx = options.vx || (Math.random() - 0.5) * 45;
      this.vy = options.vy || 210 + Math.random() * 70;
      this.hp = 1;
      this.maxHp = 1;
      this.points = 120;
    } else if (type === "boss") {
      // Jefe Final: Gigantesco asteroide contaminado
      this.width = 112;
      this.height = 96;
      this.vx = 95;
      this.vy = 45;
      this.hp = options.hp || 24;
      this.maxHp = this.hp;
      this.points = 2500;
      this.arenaLeft = options.arenaLeft || x - 260;
      this.arenaRight = options.arenaRight || x + 220;
      this.active = false;
      this.shootCooldown = 1.6;
      this.hoverBaseY = y;
    }
  }

  /** Aplica daño de proyectil al enemigo; retorna true si fue derrotado */
  takeDamage(amount = 1) {
    this.hp -= amount;
    this.hitFlash = 0.14;
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  update(dt, level, player, enemyProjectiles, particles) {
    if (!this.alive) return;
    this.animTimer += dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    if (this.type === "comet") {
      this.x += this.vx * dt;

      // Cambiar dirección si choca contra un obstáculo o límite de patrulla
      let collidedWall = false;
      for (const plat of level.platforms) {
        if (rectsOverlap(this, plat)) {
          collidedWall = true;
          if (this.vx > 0) this.x = plat.x - this.width;
          else this.x = plat.x + plat.width;
          break;
        }
      }

      if (collidedWall || this.x <= this.minX || this.x + this.width >= this.maxX) {
        this.vx *= -1;
        this.x = clamp(this.x, this.minX, this.maxX - this.width);
      }

      // Estela pixelada del cometa
      if (Math.random() < 0.35) {
        const tailX = this.vx > 0 ? this.x : this.x + this.width;
        particles.push(
          new Particle(
            tailX,
            this.y + 8 + Math.random() * 8,
            -this.vx * 0.25,
            (Math.random() - 0.5) * 20,
            Math.random() < 0.5 ? "#c084fc" : "#38bdf8",
            4,
            0.28,
            0
          )
        );
      }
    } else if (this.type === "meteor") {
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Chispas ígneas en la caída
      if (Math.random() < 0.45) {
        particles.push(
          new Particle(
            this.x + 8 + Math.random() * 12,
            this.y,
            (Math.random() - 0.5) * 35,
            -40 - Math.random() * 40,
            Math.random() < 0.5 ? "#f97316" : "#facc15",
            4,
            0.25,
            0
          )
        );
      }

      // Al tocar el suelo o salir del escenario desaparece
      if (this.y > level.height + 30) {
        this.alive = false;
        return;
      }
      for (const plat of level.platforms) {
        if (rectsOverlap(this, plat)) {
          this.alive = false;
          for (let i = 0; i < 6; i++) {
            particles.push(
              new Particle(
                this.x + 14,
                this.y + 14,
                (Math.random() - 0.5) * 140,
                -40 - Math.random() * 100,
                "#f97316",
                4,
                0.35,
                260
              )
            );
          }
          break;
        }
      }
    } else if (this.type === "boss") {
      // Se activa cuando URUZ entra en la arena final del Nivel 4
      if (!this.active) {
        if (player.x >= this.arenaLeft - 140) {
          this.active = true;
        } else {
          return;
        }
      }

      const enraged = this.hp <= this.maxHp * 0.5;
      const speedMult = enraged ? 1.45 : 1.0;

      // Movimiento horizontal y flotación senoidal
      this.x += this.vx * speedMult * dt;
      if (this.x <= this.arenaLeft) {
        this.x = this.arenaLeft;
        this.vx = Math.abs(this.vx);
      } else if (this.x + this.width >= this.arenaRight) {
        this.x = this.arenaRight - this.width;
        this.vx = -Math.abs(this.vx);
      }

      this.y = this.hoverBaseY + Math.sin(this.animTimer * (enraged ? 3.2 : 2.1)) * 34;

      // Disparo de fragmentos contaminados hacia URUZ
      this.shootCooldown -= dt;
      if (this.shootCooldown <= 0) {
        this.shootCooldown = enraged ? 1.15 : 1.65;
        const originX = this.x + this.width / 2 - 8;
        const originY = this.y + this.height - 14;
        const dx = player.x + player.width / 2 - originX;
        const dy = player.y + player.height / 2 - originY;
        const dist = Math.hypot(dx, dy) || 1;
        const projSpeed = enraged ? 275 : 230;

        enemyProjectiles.push(
          new Projectile(
            originX,
            originY,
            (dx / dist) * projSpeed,
            (dy / dist) * projSpeed,
            "boss"
          )
        );

        // En fase 2 (<50% salud), dispara dos fragmentos laterales extra
        if (enraged) {
          enemyProjectiles.push(
            new Projectile(originX, originY, -135, 195, "boss"),
            new Projectile(originX, originY, 135, 195, "boss")
          );
        }
      }
    }
  }

  draw(ctx, cameraX) {
    if (!this.alive) return;
    const sx = Math.round(this.x - cameraX);
    const sy = Math.round(this.y);
    const flash = this.hitFlash > 0;

    if (this.type === "comet") {
      // Cometa hostil pixelado con núcleo helado-tóxico
      const dir = this.vx >= 0 ? 1 : -1;
      ctx.fillStyle = flash ? "#ffffff" : "#7e22ce";
      ctx.fillRect(sx + 4, sy + 2, 26, 20);
      ctx.fillStyle = flash ? "#ffffff" : "#a855f7";
      ctx.fillRect(sx + 8, sy + 4, 18, 16);
      ctx.fillStyle = flash ? "#ffffff" : "#38bdf8";
      ctx.fillRect(dir > 0 ? sx : sx + 22, sy + 6, 12, 12);

      // Ojos hostiles
      ctx.fillStyle = "#facc15";
      const eyeX = dir > 0 ? sx + 20 : sx + 8;
      ctx.fillRect(eyeX, sy + 8, 4, 4);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(eyeX + 1, sy + 9, 2, 2);
    } else if (this.type === "meteor") {
      // Meteorito rocoso incandescente
      ctx.fillStyle = flash ? "#ffffff" : "#7c2d12";
      ctx.fillRect(sx + 4, sy, 20, 28);
      ctx.fillRect(sx, sy + 4, 28, 20);
      ctx.fillStyle = flash ? "#ffffff" : "#ea580c";
      ctx.fillRect(sx + 4, sy + 4, 20, 20);
      ctx.fillStyle = flash ? "#ffffff" : "#facc15";
      ctx.fillRect(sx + 8, sy + 14, 10, 8);
      ctx.fillStyle = "#431407";
      ctx.fillRect(sx + 7, sy + 7, 5, 5);
      ctx.fillRect(sx + 16, sy + 9, 4, 4);
    } else if (this.type === "boss") {
      // Jefe Final: Gigantesco Asteroide Contaminado
      ctx.fillStyle = flash ? "#ffffff" : "#3b0764";
      ctx.fillRect(sx + 12, sy, 88, 96);
      ctx.fillRect(sx, sy + 16, 112, 64);

      ctx.fillStyle = flash ? "#ffffff" : "#581c87";
      ctx.fillRect(sx + 10, sy + 10, 92, 76);

      // Cráteres contaminados con lodo tóxico verde
      ctx.fillStyle = flash ? "#ffffff" : "#84cc16";
      ctx.fillRect(sx + 18, sy + 18, 18, 14);
      ctx.fillRect(sx + 74, sy + 24, 18, 14);
      ctx.fillRect(sx + 46, sy + 64, 22, 16);

      // Ojos amenazantes brillantes
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(sx + 28, sy + 38, 16, 12);
      ctx.fillRect(sx + 68, sy + 38, 16, 12);
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(sx + 34, sy + 42, 6, 6);
      ctx.fillRect(sx + 72, sy + 42, 6, 6);

      // Boca dentada
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(sx + 34, sy + 56, 44, 10);
      ctx.fillStyle = "#bef264";
      ctx.fillRect(sx + 38, sy + 56, 6, 5);
      ctx.fillRect(sx + 52, sy + 56, 8, 5);
      ctx.fillRect(sx + 68, sy + 56, 6, 5);
    }
  }
}

/* --------------------------------------------------------------------------
 * Clase Player: Protagonista URUZ con uniforme sostenible y pistola de agua
 * -------------------------------------------------------------------------- */
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 34;
    this.height = 46;
    this.vx = 0;
    this.vy = 0;

    this.speed = 255;
    this.jumpForce = -565;
    this.onGround = false;
    this.coyoteTimer = 0; // Pequeño margen para saltos más cómodos estilo Mario

    this.facing = 1; // 1 = derecha, -1 = izquierda
    this.lives = 3;
    this.maxLives = 3;
    this.energy = 100;
    this.maxEnergy = 100;
    this.shootCost = 6;
    this.shootCooldown = 0;
    this.recoilTimer = 0;
    this.invulnTimer = 0;
    this.walkTimer = 0;
  }

  /** Reinicia posición y velocidad al empezar nivel */
  resetPosition(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
  }

  /** Actualiza movimiento, gravedad y colisiones del jugador */
  update(dt, input, level) {
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.recoilTimer > 0) this.recoilTimer -= dt;

    // Movimiento horizontal
    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    this.vx = moveDir * this.speed;
    if (moveDir !== 0) {
      this.facing = moveDir;
      if (this.onGround) {
        this.walkTimer += dt * 10;
      }
    } else {
      this.walkTimer = 0;
    }

    // Salto con coyote time
    if (this.onGround) {
      this.coyoteTimer = 0.09;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    let jumped = false;
    if (input.jumpPressed && this.coyoteTimer > 0) {
      this.vy = this.jumpForce * (level.jumpMultiplier || 1);
      this.onGround = false;
      this.coyoteTimer = 0;
      jumped = true;
    }

    // Gravedad
    const gravity = 1280 * (level.gravityMultiplier || 1);
    this.vy = Math.min(760, this.vy + gravity * dt);

    // 1) Desplazamiento y colisión horizontal
    this.x += this.vx * dt;
    this.x = clamp(this.x, 0, level.width - this.width);

    for (const plat of level.platforms) {
      if (rectsOverlap(this, plat)) {
        if (this.vx > 0) {
          this.x = plat.x - this.width;
        } else if (this.vx < 0) {
          this.x = plat.x + plat.width;
        }
      }
    }

    // 2) Desplazamiento y colisión vertical
    this.y += this.vy * dt;
    this.onGround = false;

    for (const plat of level.platforms) {
      if (rectsOverlap(this, plat)) {
        if (this.vy > 0) {
          this.y = plat.y - this.height;
          this.vy = 0;
          this.onGround = true;
        } else if (this.vy < 0) {
          this.y = plat.y + plat.height;
          this.vy = 0;
        }
      }
    }

    return jumped;
  }

  /** Dispara la pistola de agua espacial hacia la dirección indicada */
  shoot(targetWorldX, targetWorldY, projectiles, particles) {
    if (this.shootCooldown > 0) return { fired: false, empty: false };
    if (this.energy < this.shootCost) {
      return { fired: false, empty: true };
    }

    this.energy = Math.max(0, this.energy - this.shootCost);
    this.shootCooldown = 0.2;
    this.recoilTimer = 0.1;

    const originX = this.x + this.width / 2;
    const originY = this.y + 22;
    const dx = targetWorldX - originX;
    const dy = targetWorldY - originY;
    const dist = Math.hypot(dx, dy) || 1;

    this.facing = dx >= 0 ? 1 : -1;
    const speed = 560;
    const vx = (dx / dist) * speed;
    const vy = (dy / dist) * speed;

    const muzzleX = originX + this.facing * 16;
    projectiles.push(new Projectile(muzzleX - 6, originY - 4, vx, vy, "player"));

    // Pequeño retroceso visual y gotas de agua en la boquilla
    for (let i = 0; i < 5; i++) {
      particles.push(
        new Particle(
          muzzleX,
          originY,
          vx * 0.25 + (Math.random() - 0.5) * 60,
          vy * 0.25 + (Math.random() - 0.5) * 60,
          i % 2 === 0 ? "#38bdf8" : "#e0f2fe",
          3,
          0.22,
          120
        )
      );
    }

    return { fired: true, empty: false };
  }

  /** Dibuja a URUZ en Pixel Art 16-bit inspirado en la mascota oficial */
  draw(ctx, cameraX) {
    // Parpadeo tras recibir daño
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      return;
    }

    const sx = Math.round(this.x - cameraX);
    const sy = Math.round(this.y);
    const step = this.onGround ? Math.floor(this.walkTimer) % 2 : 1;
    const recoilOffset = this.recoilTimer > 0 ? -this.facing * 2 : 0;

    ctx.save();
    // Si mira hacia la izquierda, volteamos el sprite horizontalmente respecto a su centro
    if (this.facing === -1) {
      ctx.translate(sx + this.width / 2, sy);
      ctx.scale(-1, 1);
      ctx.translate(-this.width / 2, 0);
    } else {
      ctx.translate(sx, sy);
    }

    // Propulsores laterales de hombro (mochila hídrica trasera/lateral)
    ctx.fillStyle = "#334155";
    ctx.fillRect(1, 12, 6, 12);
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(2, 14, 3, 8);

    // Casco blanco de ingeniero espacial con cresta superior
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(6, 0, 22, 18);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(8, 2, 18, 8);
    ctx.fillRect(14, 0, 6, 4); // Cresta del casco

    // Visor oscuro y ojos brillantes
    ctx.fillStyle = "#334155";
    ctx.fillRect(9, 8, 17, 5);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(12, 9, 3, 3);
    ctx.fillRect(21, 9, 3, 3);

    // Mascarilla de ondas azules característica de URUZ
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(8, 13, 18, 6);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(9, 13, 16, 2);
    ctx.fillRect(10, 16, 14, 2);

    // Torso blanco del traje sostenible
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(7, 19, 20, 15);
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(9, 20, 16, 9);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(14, 20, 6, 4); // Núcleo pectoral de agua

    // Cinturón naranja con hebilla de engranaje y hoja verde
    ctx.fillStyle = "#f97316";
    ctx.fillRect(8, 29, 18, 5);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(14, 29, 6, 5);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(15, 30, 4, 3);

    // Piernas animadas y botas naranjas de seguridad
    const leftLegY = step === 0 ? 34 : 33;
    const rightLegY = step === 1 ? 34 : 33;
    const leftLegX = step === 0 ? 9 : 11;
    const rightLegX = step === 1 ? 19 : 17;

    // Pantalón blanco articulado
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(leftLegX, leftLegY, 6, 6);
    ctx.fillRect(rightLegX, rightLegY, 6, 6);

    // Botas naranjas robustas
    ctx.fillStyle = "#ea580c";
    ctx.fillRect(leftLegX - 1, 39, 8, 5);
    ctx.fillRect(rightLegX - 1, 39, 8, 5);
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(leftLegX, 39, 5, 2);
    ctx.fillRect(rightLegX, 39, 5, 2);
    ctx.fillStyle = "#334155";
    ctx.fillRect(leftLegX - 1, 44, 8, 2);
    ctx.fillRect(rightLegX - 1, 44, 8, 2);

    // Brazo y pistola de agua espacial futurista
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(20 + recoilOffset, 21, 8, 5);
    ctx.fillStyle = "#334155";
    ctx.fillRect(25 + recoilOffset, 20, 11, 7);
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(26 + recoilOffset, 21, 7, 4);
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(34 + recoilOffset, 22, 3, 3); // Boquilla luminosa

    ctx.restore();
  }
}

/* --------------------------------------------------------------------------
 * Clase Level: Define los 4 escenarios, plataformas, fondos, enemigos y metas
 * -------------------------------------------------------------------------- */
class Level {
  constructor(data) {
    this.index = data.index;
    this.name = data.name;
    this.subtitle = data.subtitle;
    this.theme = data.theme; // "earth" | "ocean" | "moon" | "space"
    this.width = data.width;
    this.height = 540;
    this.playerStart = data.playerStart;
    this.gravityMultiplier = data.gravityMultiplier || 1.0;
    this.jumpMultiplier = data.jumpMultiplier || 1.0;
    this.meteorInterval = data.meteorInterval || 3.5;

    // Plataformas y obstáculos sólidos
    this.platforms = data.platforms.map((p) => ({ ...p }));

    // Sistemas hídricos dañados para reparar al tocarlos
    this.valves = (data.valves || []).map((v) => ({
      ...v,
      width: 34,
      height: 40,
      repaired: false
    }));

    // Meta de llegada (Portal de Purificación URUZ)
    this.goal = { ...data.goal, width: 48, height: 74 };

    // Coleccionables
    this.collectibles = data.collectibles.map(
      (c) => new Collectible(c.x, c.y, c.type)
    );

    // Enemigos fijos (Cometas Hostiles y Jefe Final)
    this.enemies = data.enemies.map(
      (e) => new Enemy(e.x, e.y, e.type, e.options || {})
    );

    // Estrellas decorativas para niveles espaciales/lunares
    this.stars = Array.from({ length: 70 }, (_, i) => ({
      x: (i * 197) % 1200,
      y: (i * 89) % 340,
      size: i % 3 === 0 ? 3 : 2
    }));

    this.bossDefeated = this.theme !== "space";
  }

  /** Dibuja el fondo pixel art único de cada planeta/planta */
  drawBackground(ctx, cameraX, time) {
    const W = 960;
    const H = 540;

    if (this.theme === "earth") {
      // Nivel 1: Planta de Tratamiento Terrestre
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#0ea5e9");
      grad.addColorStop(0.65, "#7dd3fc");
      grad.addColorStop(1, "#bae6fd");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Sol retro
      ctx.fillStyle = "#fde047";
      ctx.fillRect(760 - cameraX * 0.05, 55, 52, 52);

      // Nubes pixeladas
      ctx.fillStyle = "#f8fafc";
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 260 - cameraX * 0.15) % (W + 180)) - 90;
        const cy = 65 + (i % 3) * 38;
        ctx.fillRect(cx, cy, 68, 20);
        ctx.fillRect(cx + 14, cy - 10, 38, 12);
      }

      // Colinas verdes en parallax
      ctx.fillStyle = "#16a34a";
      for (let i = -1; i < 6; i++) {
        const hx = i * 240 - ((cameraX * 0.25) % 240);
        ctx.fillRect(hx, 340, 210, 200);
        ctx.fillRect(hx + 30, 305, 150, 40);
      }

      // Silos de la planta de tratamiento en el fondo
      for (let i = 0; i < 8; i++) {
        const tx = i * 320 - cameraX * 0.45;
        if (tx > -120 && tx < W + 120) {
          ctx.fillStyle = "#475569";
          ctx.fillRect(tx, 250, 74, 210);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(tx + 8, 260, 18, 180);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(tx + 12, 285, 50, 14);
        }
      }
    } else if (this.theme === "ocean") {
      // Nivel 2: Planta Flotante Oceánica
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#0f172a");
      grad.addColorStop(0.5, "#0369a1");
      grad.addColorStop(1, "#0284c7");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Luna o sol sobre el horizonte oceánico
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(140, 70, 56, 56);

      // Torres marinas lejanas
      for (let i = 0; i < 7; i++) {
        const px = i * 360 - cameraX * 0.35;
        if (px > -120 && px < W + 120) {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(px + 20, 240, 16, 220);
          ctx.fillRect(px + 66, 240, 16, 220);
          ctx.fillStyle = "#f97316";
          ctx.fillRect(px, 232, 102, 20);
        }
      }

      // Olas oceánicas animadas en la parte inferior
      const waveOffset = Math.floor(time * 40) % 48;
      ctx.fillStyle = "#0ea5e9";
      ctx.fillRect(0, 488, W, 52);
      ctx.fillStyle = "#7dd3fc";
      for (let x = -48; x < W + 48; x += 48) {
        ctx.fillRect(x - waveOffset, 484, 28, 6);
      }
    } else if (this.theme === "moon") {
      // Nivel 3: Instalación de Reciclaje Lunar
      ctx.fillStyle = "#020617";
      ctx.fillRect(0, 0, W, H);

      // Estrellas titilantes
      for (const s of this.stars) {
        const sx = ((s.x - cameraX * 0.12) % W + W) % W;
        ctx.fillStyle = (Math.floor(time * 3 + s.x) % 5 === 0) ? "#38bdf8" : "#f8fafc";
        ctx.fillRect(sx, s.y, s.size, s.size);
      }

      // Planeta Tierra gigante en el cielo lunar
      const earthX = 720 - cameraX * 0.04;
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(earthX, 50, 96, 96);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(earthX + 18, 66, 32, 26);
      ctx.fillRect(earthX + 54, 96, 26, 24);
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(earthX + 14, 56, 44, 8);

      // Cráteres y domos lunares de reciclaje
      ctx.fillStyle = "#1e293b";
      for (let i = 0; i < 8; i++) {
        const dx = i * 310 - cameraX * 0.3;
        if (dx > -160 && dx < W + 160) {
          ctx.fillRect(dx, 355, 130, 185);
          ctx.fillStyle = "#334155";
          ctx.fillRect(dx + 15, 315, 100, 45);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(dx + 32, 328, 66, 16);
          ctx.fillStyle = "#1e293b";
        }
      }
    } else {
      // Nivel 4: Mega Planta Espacial URUZ
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#090418");
      grad.addColorStop(0.6, "#1e1b4b");
      grad.addColorStop(1, "#0f172a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Estrellas + nebulosa cian/violeta
      for (const s of this.stars) {
        const sx = ((s.x - cameraX * 0.14) % W + W) % W;
        ctx.fillStyle = s.x % 2 === 0 ? "#c084fc" : "#38bdf8";
        ctx.fillRect(sx, s.y, s.size, s.size);
      }

      // Vigas espaciales gigantes y tuberías de la Mega Planta URUZ
      for (let i = 0; i < 10; i++) {
        const gx = i * 280 - cameraX * 0.35;
        if (gx > -100 && gx < W + 100) {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(gx, 0, 26, H);
          ctx.fillStyle = "#0284c7";
          ctx.fillRect(gx + 9, 0, 8, H);
        }
      }
    }
  }

  /** Dibuja plataformas, válvulas reparables y la meta */
  drawWorldObjects(ctx, cameraX, time) {
    // 1) Plataformas y obstáculos
    for (const plat of this.platforms) {
      const sx = Math.round(plat.x - cameraX);
      if (sx + plat.width < -20 || sx > 980) continue;

      if (plat.kind === "obstacle") {
        // Obstáculo industrial (bloque/tubería vertical)
        ctx.fillStyle = "#334155";
        ctx.fillRect(sx, plat.y, plat.width, plat.height);
        ctx.fillStyle = "#f97316";
        ctx.fillRect(sx, plat.y, plat.width, 8);
        ctx.fillStyle = "#64748b";
        ctx.fillRect(sx + 6, plat.y + 12, plat.width - 12, plat.height - 16);
        continue;
      }

      // Colores de plataforma según bioma del nivel
      const palettes = {
        earth: { top: "#22c55e", trim: "#15803d", body: "#475569" },
        ocean: { top: "#f97316", trim: "#c2410c", body: "#334155" },
        moon: { top: "#94a3b8", trim: "#64748b", body: "#334155" },
        space: { top: "#38bdf8", trim: "#0284c7", body: "#1e293b" }
      };
      const pal = palettes[this.theme] || palettes.earth;

      ctx.fillStyle = pal.body;
      ctx.fillRect(sx, plat.y, plat.width, plat.height);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(sx, plat.y + 6, plat.width, 6);
      ctx.fillStyle = pal.top;
      ctx.fillRect(sx, plat.y, plat.width, 6);

      // Remaches retro cada 32px
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      for (let rx = sx + 8; rx < sx + plat.width - 8; rx += 32) {
        ctx.fillRect(rx, plat.y + 16, 4, 4);
      }
    }

    // 2) Sistemas hídricos dañados (Válvulas URUZ para reparar)
    for (const v of this.valves) {
      const sx = Math.round(v.x - cameraX);
      if (sx < -60 || sx > 1000) continue;

      ctx.fillStyle = "#475569";
      ctx.fillRect(sx + 8, v.y + 10, 18, 30);
      ctx.fillStyle = v.repaired ? "#22c55e" : "#ef4444";
      ctx.fillRect(sx + 2, v.y + 4, 30, 10);
      ctx.fillStyle = v.repaired ? "#38bdf8" : "#f97316";
      ctx.fillRect(sx + 12, v.y + 14, 10, 10);

      // Indicador flotante sobre la válvula
      ctx.font = "bold 11px Courier New";
      ctx.textAlign = "center";
      ctx.fillStyle = v.repaired ? "#86efac" : "#fde047";
      ctx.fillText(v.repaired ? "REPARADO" : "REPARAR!", sx + 17, v.y - 6 + Math.sin(time * 5) * 2);
    }

    // 3) Meta de llegada (Portal de Purificación URUZ)
    const gx = Math.round(this.goal.x - cameraX);
    const gy = Math.round(this.goal.y);
    const locked = !this.bossDefeated;
    const pulse = Math.floor(time * 6) % 2 === 0;

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(gx, gy, this.goal.width, this.goal.height);
    ctx.fillStyle = locked ? "#64748b" : "#0284c7";
    ctx.fillRect(gx + 4, gy + 4, this.goal.width - 8, this.goal.height - 4);
    ctx.fillStyle = locked ? "#ef4444" : pulse ? "#38bdf8" : "#22c55e";
    ctx.fillRect(gx + 10, gy + 12, this.goal.width - 20, this.goal.height - 16);

    ctx.font = "bold 12px Courier New";
    ctx.textAlign = "center";
    ctx.fillStyle = locked ? "#fca5a5" : "#e0f2fe";
    ctx.fillText(locked ? "DERROTA AL JEFE" : "META URUZ", gx + this.goal.width / 2, gy - 8);
  }
}

/* --------------------------------------------------------------------------
 * Definición de los 4 Niveles de URUZ Ingeniería Sostenible
 * -------------------------------------------------------------------------- */
function createLevelDefinitions() {
  return [
    // ======================= NIVEL 1: PLANTA TERRESTRE ======================
    {
      index: 0,
      name: "NV 1: PLANTA TERRESTRE",
      subtitle: "Planta de tratamiento terrestre — Restaura el flujo hídrico inicial",
      theme: "earth",
      width: 3100,
      playerStart: { x: 60, y: 400 },
      meteorInterval: 3.4,
      platforms: [
        { x: 0, y: 470, width: 780, height: 70 },
        { x: 860, y: 470, width: 700, height: 70 },
        { x: 1650, y: 470, width: 650, height: 70 },
        { x: 2380, y: 470, width: 720, height: 70 },
        // Plataformas elevadas
        { x: 280, y: 365, width: 150, height: 22 },
        { x: 520, y: 290, width: 160, height: 22 },
        { x: 760, y: 360, width: 110, height: 22 },
        { x: 1050, y: 350, width: 170, height: 22 },
        { x: 1300, y: 270, width: 160, height: 22 },
        { x: 1560, y: 365, width: 110, height: 22 },
        { x: 1840, y: 355, width: 180, height: 22 },
        { x: 2120, y: 275, width: 160, height: 22 },
        { x: 2520, y: 355, width: 160, height: 22 },
        // Obstáculos industriales
        { x: 430, y: 420, width: 34, height: 50, kind: "obstacle" },
        { x: 1200, y: 416, width: 36, height: 54, kind: "obstacle" },
        { x: 1990, y: 416, width: 36, height: 54, kind: "obstacle" }
      ],
      valves: [
        { x: 610, y: 430 },
        { x: 2180, y: 235 }
      ],
      collectibles: [
        { x: 310, y: 330, type: "coin" },
        { x: 360, y: 330, type: "coin" },
        { x: 575, y: 250, type: "wrench" },
        { x: 960, y: 430, type: "energy" },
        { x: 1110, y: 310, type: "helmet" },
        { x: 1360, y: 230, type: "pump" },
        { x: 1730, y: 430, type: "coin" },
        { x: 1910, y: 315, type: "energy" },
        { x: 2450, y: 430, type: "wrench" },
        { x: 2590, y: 315, type: "coin" },
        { x: 2740, y: 430, type: "pump" }
      ],
      enemies: [
        { x: 520, y: 446, type: "comet", options: { vx: 95, minX: 470, maxX: 760 } },
        { x: 1320, y: 446, type: "comet", options: { vx: -105, minX: 1245, maxX: 1545 } },
        { x: 2070, y: 446, type: "comet", options: { vx: 115, minX: 2030, maxX: 2290 } },
        { x: 2620, y: 446, type: "comet", options: { vx: -115, minX: 2410, maxX: 2860 } }
      ],
      goal: { x: 2940, y: 396 }
    },

    // ======================= NIVEL 2: PLANTA OCEÁNICA ======================
    {
      index: 1,
      name: "NV 2: PLANTA OCEÁNICA",
      subtitle: "Planta flotante oceánica — Evita caer al mar contaminado",
      theme: "ocean",
      width: 3250,
      playerStart: { x: 60, y: 370 },
      meteorInterval: 2.8,
      platforms: [
        { x: 0, y: 445, width: 420, height: 34 },
        { x: 510, y: 400, width: 250, height: 28 },
        { x: 840, y: 340, width: 220, height: 26 },
        { x: 1140, y: 435, width: 480, height: 34 },
        { x: 1320, y: 340, width: 170, height: 24 },
        { x: 1710, y: 380, width: 240, height: 28 },
        { x: 2040, y: 310, width: 220, height: 26 },
        { x: 2350, y: 430, width: 390, height: 34 },
        { x: 2820, y: 380, width: 430, height: 40 },
        // Obstáculos en cubierta
        { x: 1250, y: 385, width: 34, height: 50, kind: "obstacle" },
        { x: 2500, y: 380, width: 34, height: 50, kind: "obstacle" }
      ],
      valves: [
        { x: 930, y: 300 },
        { x: 2140, y: 270 }
      ],
      collectibles: [
        { x: 240, y: 405, type: "coin" },
        { x: 610, y: 360, type: "energy" },
        { x: 900, y: 298, type: "wrench" },
        { x: 1390, y: 300, type: "pump" },
        { x: 1510, y: 395, type: "coin" },
        { x: 1820, y: 340, type: "helmet" },
        { x: 2090, y: 270, type: "energy" },
        { x: 2600, y: 390, type: "pump" },
        { x: 2890, y: 340, type: "coin" },
        { x: 2950, y: 340, type: "wrench" }
      ],
      enemies: [
        { x: 560, y: 376, type: "comet", options: { vx: 105, minX: 515, maxX: 750 } },
        { x: 1350, y: 411, type: "comet", options: { vx: 130, minX: 1290, maxX: 1610 } },
        { x: 1760, y: 356, type: "comet", options: { vx: -120, minX: 1715, maxX: 1945 } },
        { x: 2570, y: 406, type: "comet", options: { vx: 130, minX: 2540, maxX: 2735 } }
      ],
      goal: { x: 3100, y: 306 }
    },

    // ======================== NIVEL 3: RECICLAJE LUNAR =====================
    {
      index: 2,
      name: "NV 3: RECICLAJE LUNAR",
      subtitle: "Instalación de reciclaje lunar — Gravedad reducida y lluvia de meteoritos",
      theme: "moon",
      width: 3400,
      playerStart: { x: 60, y: 400 },
      gravityMultiplier: 0.84, // Gravedad lunar más ligera
      jumpMultiplier: 0.96,
      meteorInterval: 2.0,
      platforms: [
        { x: 0, y: 470, width: 550, height: 70 },
        { x: 650, y: 420, width: 220, height: 28 },
        { x: 960, y: 350, width: 210, height: 28 },
        { x: 1270, y: 465, width: 600, height: 75 },
        { x: 1470, y: 365, width: 200, height: 24 },
        { x: 1970, y: 390, width: 230, height: 28 },
        { x: 2290, y: 305, width: 230, height: 28 },
        { x: 2620, y: 465, width: 780, height: 75 },
        { x: 2830, y: 365, width: 170, height: 24 },
        // Obstáculos lunares
        { x: 380, y: 416, width: 36, height: 54, kind: "obstacle" },
        { x: 1400, y: 410, width: 36, height: 55, kind: "obstacle" },
        { x: 2760, y: 410, width: 36, height: 55, kind: "obstacle" }
      ],
      valves: [
        { x: 1550, y: 325 },
        { x: 2890, y: 325 }
      ],
      collectibles: [
        { x: 280, y: 430, type: "coin" },
        { x: 740, y: 380, type: "energy" },
        { x: 1050, y: 310, type: "wrench" },
        { x: 1510, y: 325, type: "pump" },
        { x: 1720, y: 425, type: "helmet" },
        { x: 2060, y: 350, type: "coin" },
        { x: 2390, y: 265, type: "energy" },
        { x: 2850, y: 325, type: "wrench" },
        { x: 3040, y: 425, type: "pump" },
        { x: 3100, y: 425, type: "coin" }
      ],
      enemies: [
        { x: 200, y: 446, type: "comet", options: { vx: 120, minX: 140, maxX: 375 } },
        { x: 1500, y: 441, type: "comet", options: { vx: 145, minX: 1440, maxX: 1860 } },
        { x: 2020, y: 366, type: "comet", options: { vx: -135, minX: 1975, maxX: 2195 } },
        { x: 2850, y: 441, type: "comet", options: { vx: 150, minX: 2800, maxX: 3200 } }
      ],
      goal: { x: 3240, y: 391 }
    },

    // =================== NIVEL 4: MEGA PLANTA ESPACIAL URUZ =================
    {
      index: 3,
      name: "NV 4: MEGA PLANTA URUZ",
      subtitle: "Mega planta espacial URUZ — Derrota al Asteroide Contaminado",
      theme: "space",
      width: 3400,
      playerStart: { x: 60, y: 400 },
      meteorInterval: 2.3,
      platforms: [
        // Tramo inicial de acercamiento
        { x: 0, y: 470, width: 620, height: 70 },
        { x: 720, y: 410, width: 220, height: 28 },
        { x: 1040, y: 345, width: 220, height: 28 },
        { x: 1360, y: 425, width: 320, height: 32 },
        { x: 1780, y: 365, width: 210, height: 28 },
        // Gran Arena del Jefe Final (x: 2080 -> 3400)
        { x: 2080, y: 470, width: 1320, height: 70 },
        { x: 2240, y: 375, width: 170, height: 22 },
        { x: 2640, y: 360, width: 190, height: 22 },
        { x: 2990, y: 375, width: 170, height: 22 },
        // Obstáculos de cobertura
        { x: 420, y: 420, width: 34, height: 50, kind: "obstacle" },
        { x: 2140, y: 415, width: 36, height: 55, kind: "obstacle" }
      ],
      valves: [
        { x: 1500, y: 385 }
      ],
      collectibles: [
        { x: 260, y: 430, type: "energy" },
        { x: 820, y: 370, type: "wrench" },
        { x: 1140, y: 305, type: "pump" },
        { x: 1450, y: 385, type: "helmet" },
        { x: 1870, y: 325, type: "energy" },
        { x: 2300, y: 335, type: "pump" },
        { x: 2720, y: 320, type: "energy" },
        { x: 3060, y: 335, type: "coin" },
        { x: 2520, y: 430, type: "coin" }
      ],
      enemies: [
        { x: 480, y: 446, type: "comet", options: { vx: 135, minX: 460, maxX: 615 } },
        { x: 1400, y: 401, type: "comet", options: { vx: 140, minX: 1365, maxX: 1670 } },
        {
          x: 2750,
          y: 120,
          type: "boss",
          options: { hp: 24, arenaLeft: 2260, arenaRight: 3180 }
        }
      ],
      goal: { x: 3250, y: 396 }
    }
  ];
}

/* --------------------------------------------------------------------------
 * Clase Game: Controlador principal, bucle requestAnimationFrame, HUD y estados
 * -------------------------------------------------------------------------- */
class Game {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.audio = new RetroAudio();

    // Referencias del HUD permanente
    this.hudLives = document.getElementById("hud-lives");
    this.hudEnergyFill = document.getElementById("hud-energy-fill");
    this.hudEnergyText = document.getElementById("hud-energy-text");
    this.hudScore = document.getElementById("hud-score");
    this.hudLevel = document.getElementById("hud-level");

    // Overlays de estado
    this.overlays = {
      start: document.getElementById("overlay-start"),
      levelClear: document.getElementById("overlay-level-clear"),
      pause: document.getElementById("overlay-pause"),
      gameover: document.getElementById("overlay-gameover"),
      victory: document.getElementById("overlay-victory")
    };

    // Estado general del juego
    this.state = "START"; // START | PLAYING | PAUSED | LEVEL_CLEAR | GAME_OVER | VICTORY
    this.score = 0;
    this.currentLevelIndex = 0;
    this.levelDefs = createLevelDefinitions();
    this.level = null;
    this.player = null;

    this.projectiles = [];
    this.enemyProjectiles = [];
    this.particles = [];
    this.floatingTexts = [];

    this.cameraX = 0;
    this.elapsedTime = 0;
    this.meteorTimer = 0;
    this.bossSupplyTimer = 0;
    this.lastFrameTime = 0;

    // Estado de entrada del teclado
    this.input = {
      left: false,
      right: false,
      jumpPressed: false
    };

    this.bindEvents();
    this.loadLevel(0, true);
    this.updateHUD();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  /** Registra eventos de teclado, ratón y botones de interfaz */
  bindEvents() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.input.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.input.right = true;
      if (e.code === "ArrowUp" || e.code === "Space" || e.code === "KeyW") {
        this.input.jumpPressed = true;
      }
      if (e.code === "KeyP" && (this.state === "PLAYING" || this.state === "PAUSED")) {
        this.togglePause();
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.input.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.input.right = false;
      if (e.code === "ArrowUp" || e.code === "Space" || e.code === "KeyW") {
        this.input.jumpPressed = false;
      }
    });

    // Disparo de la pistola de agua con clic izquierdo sobre el canvas
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || this.state !== "PLAYING") return;
      this.audio.init();

      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const canvasX = (e.clientX - rect.left) * scaleX;
      const canvasY = (e.clientY - rect.top) * scaleY;

      const worldX = canvasX + this.cameraX;
      const worldY = canvasY;

      const res = this.player.shoot(worldX, worldY, this.projectiles, this.particles);
      if (res.fired) {
        this.audio.playShoot();
        this.updateHUD();
      } else if (res.empty) {
        this.audio.playEmpty();
        this.addFloatingText(this.player.x + 16, this.player.y - 10, "¡SIN AGUA!", "#f97316");
      }
    });

    // Botones de control UI
    document.getElementById("btn-start").addEventListener("click", () => this.startGame());
    document.getElementById("btn-next-level").addEventListener("click", () => this.nextLevel());
    document.getElementById("btn-restart").addEventListener("click", () => this.restartGame());
    document.getElementById("btn-play-again").addEventListener("click", () => this.restartGame());
    document.getElementById("btn-resume").addEventListener("click", () => this.togglePause());
    document.getElementById("btn-restart-pause").addEventListener("click", () => this.restartGame());
    document.getElementById("btn-pause").addEventListener("click", () => this.togglePause());

    const audioBtn = document.getElementById("btn-audio");
    audioBtn.addEventListener("click", () => {
      this.audio.init();
      const on = this.audio.toggle();
      audioBtn.textContent = on ? "🔊 AUDIO: ON" : "🔇 AUDIO: OFF";
      if (on && this.state === "PLAYING") {
        const boss = this.getActiveBoss();
        this.audio.startMusic(Boolean(boss && boss.active));
      }
    });
  }

  /** Muestra únicamente la pantalla superpuesta indicada */
  showOverlay(name) {
    Object.values(this.overlays).forEach((el) => el.classList.remove("active"));
    if (name && this.overlays[name]) {
      this.overlays[name].classList.add("active");
    }
  }

  /** Inicia una nueva partida desde el Nivel 1 */
  startGame() {
    this.audio.init();
    this.score = 0;
    this.loadLevel(0, true);
    this.state = "PLAYING";
    this.showOverlay(null);
    this.audio.startMusic(false);
    this.updateHUD();
  }

  /** Reinicia la partida tras Game Over, Pausa o Victoria */
  restartGame() {
    this.startGame();
  }

  /** Alterna el estado de pausa */
  togglePause() {
    if (this.state === "PLAYING") {
      this.state = "PAUSED";
      this.showOverlay("pause");
      this.audio.stopMusic();
    } else if (this.state === "PAUSED") {
      this.state = "PLAYING";
      this.showOverlay(null);
      const boss = this.getActiveBoss();
      this.audio.startMusic(Boolean(boss && boss.active));
    }
  }

  /** Carga el nivel por índice */
  loadLevel(index, resetPlayerStats = false) {
    this.currentLevelIndex = index;
    const def = this.levelDefs[index];
    this.level = new Level(def);

    if (!this.player || resetPlayerStats) {
      this.player = new Player(def.playerStart.x, def.playerStart.y);
    } else {
      this.player.resetPosition(def.playerStart.x, def.playerStart.y);
      this.player.energy = Math.max(this.player.energy, 75);
    }

    this.projectiles = [];
    this.enemyProjectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.cameraX = 0;
    this.meteorTimer = 1.8;
    this.bossSupplyTimer = 7.0;
    this.updateHUD();
  }

  /** Avanza al siguiente nivel */
  nextLevel() {
    const nextIdx = this.currentLevelIndex + 1;
    if (nextIdx >= this.levelDefs.length) {
      this.triggerVictory();
      return;
    }
    this.loadLevel(nextIdx, false);
    this.state = "PLAYING";
    this.showOverlay(null);
    this.audio.startMusic(false);
  }

  getActiveBoss() {
    if (!this.level) return null;
    return this.level.enemies.find((e) => e.type === "boss" && e.alive) || null;
  }

  addFloatingText(x, y, text, color = "#facc15") {
    this.floatingTexts.push({ x, y, text, color, life: 0.9 });
  }

  spawnExplosion(x, y, colors, count = 12) {
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      this.particles.push(
        new Particle(
          x,
          y,
          (Math.random() - 0.5) * 220,
          (Math.random() - 0.8) * 180,
          color,
          4 + (i % 2) * 2,
          0.45 + Math.random() * 0.25,
          320
        )
      );
    }
  }

  /** Resta una vida a URUZ y verifica Game Over */
  damagePlayer(fromPit = false) {
    if (this.player.invulnTimer > 0 && !fromPit) return;

    this.player.lives -= 1;
    this.player.invulnTimer = 1.5;
    this.audio.playHurt();
    this.spawnExplosion(
      this.player.x + 17,
      this.player.y + 22,
      ["#ef4444", "#f97316", "#f8fafc"],
      14
    );

    if (this.player.lives <= 0) {
      this.player.lives = 0;
      this.updateHUD();
      this.triggerGameOver();
      return;
    }

    if (fromPit) {
      // Si cae al vacío u océano, reaparece al inicio seguro del sector
      this.player.resetPosition(this.level.playerStart.x, this.level.playerStart.y);
      this.cameraX = 0;
    } else {
      this.player.vy = -260;
    }
    this.updateHUD();
  }

  triggerGameOver() {
    this.state = "GAME_OVER";
    this.audio.stopMusic();
    this.audio.playGameOver();
    document.getElementById("gameover-score").textContent = String(this.score).padStart(6, "0");
    this.showOverlay("gameover");
  }

  triggerVictory() {
    this.state = "VICTORY";
    this.audio.stopMusic();
    this.audio.playLevelClear();
    document.getElementById("victory-score").textContent = String(this.score).padStart(6, "0");
    this.showOverlay("victory");
  }

  /** Actualiza los marcadores permanentes del HUD */
  updateHUD() {
    const hearts = "❤️".repeat(this.player.lives) + "🖤".repeat(Math.max(0, this.player.maxLives - this.player.lives));
    this.hudLives.textContent = hearts;

    const pct = Math.round((this.player.energy / this.player.maxEnergy) * 100);
    this.hudEnergyFill.style.width = `${pct}%`;
    this.hudEnergyFill.classList.toggle("low", pct <= 25);
    this.hudEnergyText.textContent = `${pct}%`;

    this.hudScore.textContent = String(this.score).padStart(6, "0");
    this.hudLevel.textContent = this.level.name;
  }

  /** Bucle principal optimizado con requestAnimationFrame */
  loop(timestamp) {
    const rawDt = (timestamp - this.lastFrameTime) / 1000;
    this.lastFrameTime = timestamp;
    const dt = Math.min(rawDt || 0.016, 0.05);

    if (this.state === "PLAYING") {
      this.update(dt);
    } else {
      this.elapsedTime += dt;
    }

    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  /** Actualiza toda la lógica de simulación del frame */
  update(dt) {
    this.elapsedTime += dt;

    // 1) Actualizar jugador
    const jumped = this.player.update(dt, this.input, this.level);
    if (jumped) {
      this.audio.playJump();
      this.spawnExplosion(
        this.player.x + 17,
        this.player.y + this.player.height,
        ["#cbd5e1", "#38bdf8"],
        5
      );
    }

    // Caída fuera del escenario / océano
    if (this.player.y > this.level.height + 24) {
      this.damagePlayer(true);
      return;
    }

    // 2) Seguimiento suave de cámara
    const targetCamX = clamp(
      this.player.x - this.canvas.width * 0.36,
      0,
      this.level.width - this.canvas.width
    );
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 8);

    // 3) Generación dinámica de meteoritos cayendo desde la parte superior
    this.meteorTimer -= dt;
    if (this.meteorTimer <= 0) {
      this.meteorTimer = this.level.meteorInterval * (0.75 + Math.random() * 0.5);
      const spawnX = clamp(
        this.cameraX + 120 + Math.random() * (this.canvas.width - 180),
        40,
        this.level.width - 60
      );
      this.level.enemies.push(new Enemy(spawnX, -32, "meteor"));
    }

    // Si estamos en batalla contra el Jefe Final, enviar cápsula de recarga periódica
    const boss = this.getActiveBoss();
    if (boss && boss.active) {
      this.audio.setBossMode(true);
      this.bossSupplyTimer -= dt;
      if (this.bossSupplyTimer <= 0 && this.player.energy < 70) {
        this.bossSupplyTimer = 8.5;
        const dropX = 2320 + Math.random() * 680;
        this.level.collectibles.push(new Collectible(dropX, 425, "energy"));
        this.addFloatingText(dropX, 405, "+DEPÓSITO DE AGUA", "#38bdf8");
      }
    }

    // 4) Proyectiles del jugador
    for (const p of this.projectiles) {
      p.update(dt, this.level);
      if (!p.active) {
        this.spawnExplosion(p.x, p.y, ["#38bdf8", "#e0f2fe"], 4);
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    // 5) Proyectiles del Jefe Final
    for (const ep of this.enemyProjectiles) {
      ep.update(dt, this.level);
      if (ep.active && rectsOverlap(ep, this.player)) {
        ep.active = false;
        this.damagePlayer(false);
        if (this.state !== "PLAYING") return;
      }
    }
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => p.active);

    // 6) Enemigos y colisiones de combate
    for (const enemy of this.level.enemies) {
      if (!enemy.alive) continue;
      enemy.update(dt, this.level, this.player, this.enemyProjectiles, this.particles);
      if (!enemy.alive) continue;

      // Impacto de chorro de agua contra el enemigo
      for (const proj of this.projectiles) {
        if (proj.active && rectsOverlap(proj, enemy)) {
          proj.active = false;
          const defeated = enemy.takeDamage(1);

          if (enemy.type === "boss") {
            this.audio.playBossHit();
            this.spawnExplosion(proj.x, proj.y, ["#38bdf8", "#a855f7", "#f8fafc"], 6);
            if (defeated) {
              this.level.bossDefeated = true;
              this.score += enemy.points;
              this.audio.playLevelClear();
              this.audio.setBossMode(false);
              this.spawnExplosion(
                enemy.x + enemy.width / 2,
                enemy.y + enemy.height / 2,
                ["#22c55e", "#38bdf8", "#facc15", "#a855f7"],
                36
              );
              this.addFloatingText(enemy.x + 30, enemy.y + 20, "¡ASTEROIDE PURIFICADO +2500!", "#86efac");
              this.updateHUD();
            }
          } else if (defeated) {
            this.score += enemy.points;
            this.audio.playEnemyDefeat();
            this.spawnExplosion(
              enemy.x + enemy.width / 2,
              enemy.y + enemy.height / 2,
              ["#38bdf8", "#f97316", "#facc15"],
              12
            );
            this.addFloatingText(enemy.x, enemy.y - 6, `+${enemy.points}`, "#7dd3fc");
            this.updateHUD();
          }
          break;
        }
      }

      // Contacto directo enemigo -> URUZ
      if (enemy.alive && rectsOverlap(this.player, enemy)) {
        this.damagePlayer(false);
        if (this.state !== "PLAYING") return;
      }
    }
    this.level.enemies = this.level.enemies.filter((e) => e.alive);

    // 7) Coleccionables
    for (const item of this.level.collectibles) {
      if (item.collected) continue;
      item.update(dt);
      if (rectsOverlap(this.player, item)) {
        item.collected = true;
        this.score += item.points;
        if (item.energyGain > 0) {
          this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + item.energyGain);
        }
        this.audio.playCollect(item.energyGain > 0);
        this.spawnExplosion(
          item.x + 12,
          item.y + 12,
          item.energyGain > 0 ? ["#38bdf8", "#e0f2fe"] : ["#facc15", "#22c55e"],
          8
        );
        this.addFloatingText(item.x, item.y - 6, item.label, "#fde047");
        this.updateHUD();
      }
    }

    // 8) Sistemas hídricos dañados (Válvulas URUZ)
    for (const v of this.level.valves) {
      if (!v.repaired && rectsOverlap(this.player, v)) {
        v.repaired = true;
        this.score += 300;
        this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 20);
        this.audio.playRepair();
        this.spawnExplosion(v.x + 17, v.y + 10, ["#22c55e", "#38bdf8", "#e0f2fe"], 16);
        this.addFloatingText(v.x, v.y - 14, "+300 SISTEMA REPARADO!", "#86efac");
        this.updateHUD();
      }
    }

    // 9) Partículas y textos flotantes
    for (const pt of this.particles) pt.update(dt);
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const ft of this.floatingTexts) {
      ft.y -= 28 * dt;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    // 10) Meta de llegada
    if (this.level.bossDefeated && rectsOverlap(this.player, this.level.goal)) {
      this.score += 500;
      this.updateHUD();
      this.audio.stopMusic();
      this.audio.playLevelClear();

      if (this.currentLevelIndex >= this.levelDefs.length - 1) {
        this.triggerVictory();
      } else {
        this.state = "LEVEL_CLEAR";
        document.getElementById("clear-title").textContent = `¡${this.level.name} COMPLETADO!`;
        document.getElementById("clear-subtitle").textContent = this.level.subtitle;
        document.getElementById("clear-score").textContent = String(this.score).padStart(6, "0");
        this.showOverlay("levelClear");
      }
    }
  }

  /** Renderiza todo el cuadro actual sobre el Canvas */
  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Fondo parallax y elementos del nivel
    this.level.drawBackground(ctx, this.cameraX, this.elapsedTime);
    this.level.drawWorldObjects(ctx, this.cameraX, this.elapsedTime);

    // Coleccionables
    for (const item of this.level.collectibles) {
      item.draw(ctx, this.cameraX);
    }

    // Enemigos
    for (const enemy of this.level.enemies) {
      enemy.draw(ctx, this.cameraX);
    }

    // Proyectiles
    for (const p of this.projectiles) {
      p.draw(ctx, this.cameraX);
    }
    for (const ep of this.enemyProjectiles) {
      ep.draw(ctx, this.cameraX);
    }

    // Protagonista URUZ
    this.player.draw(ctx, this.cameraX);

    // Partículas pixel art
    for (const pt of this.particles) {
      pt.draw(ctx, this.cameraX);
    }

    // Textos flotantes de puntuación
    ctx.font = "bold 13px Courier New";
    ctx.textAlign = "center";
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = clamp(ft.life, 0, 1);
      ctx.fillStyle = "#020617";
      ctx.fillText(ft.text, Math.round(ft.x - this.cameraX) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x - this.cameraX), Math.round(ft.y));
      ctx.restore();
    }

    // Barra de salud del Jefe Final (cuando está activo en Nivel 4)
    const boss = this.getActiveBoss();
    if (boss && boss.active) {
      const barW = 360;
      const barH = 18;
      const bx = (this.canvas.width - barW) / 2;
      const by = 16;
      const ratio = clamp(boss.hp / boss.maxHp, 0, 1);

      ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
      ctx.fillRect(bx - 6, by - 4, barW + 12, barH + 24);
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 6, by - 4, barW + 12, barH + 24);

      ctx.font = "bold 12px Courier New";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e9d5ff";
      ctx.fillText("JEFE FINAL: ASTEROIDE CONTAMINADO", this.canvas.width / 2, by + 9);

      ctx.fillStyle = "#1e1b4b";
      ctx.fillRect(bx, by + 13, barW, 10);
      ctx.fillStyle = ratio > 0.5 ? "#a855f7" : "#ef4444";
      ctx.fillRect(bx, by + 13, Math.round(barW * ratio), 10);
    }
  }
}

/* --------------------------------------------------------------------------
 * Arranque automático cuando el DOM está listo
 * -------------------------------------------------------------------------- */
window.addEventListener("DOMContentLoaded", () => {
  new Game();
});
