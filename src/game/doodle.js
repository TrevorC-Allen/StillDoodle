(function () {
  const WORLD_WIDTH = 390;
  const WORLD_HEIGHT = 680;
  const PLAYER_WIDTH = 48;
  const PLAYER_HEIGHT = 54;
  const GRAVITY = 0.00155;
  const JUMP_VELOCITY = -0.72;
  const SPRING_JUMP_VELOCITY = -0.94;
  const MOVE_SPEED = 0.28;
  const CAMERA_TARGET_Y = 255;
  const PLATFORM_TYPES = ['normal', 'normal', 'normal', 'moving', 'spring', 'crumble'];
  const COLLECTIBLE_TYPES = ['star', 'star', 'star', 'shield', 'rocket'];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function randomBetween(random, min, max) {
    return min + (max - min) * random();
  }

  function clonePlatform(platform) {
    return { ...platform };
  }

  class DoodleGame {
    constructor(options = {}) {
      this.random = options.random ?? Math.random;
      this.reset();
    }

    reset() {
      this.status = 'idle';
      this.elapsed = 0;
      this.cameraY = 0;
      this.maxHeight = 0;
      this.score = 0;
      this.jumps = 0;
      this.combo = 0;
      this.stars = 0;
      this.shieldTime = 0;
      this.rocketTime = 0;
      this.hazardTimer = 1600;
      this.platformId = 0;
      this.collectibleId = 0;
      this.hazardId = 0;
      this.trailTimer = 0;
      this.platforms = [];
      this.collectibles = [];
      this.hazards = [];
      this.trail = [];
      this.particles = [];
      this.player = {
        x: WORLD_WIDTH * 0.5 - PLAYER_WIDTH * 0.5,
        y: WORLD_HEIGHT - 132,
        previousY: WORLD_HEIGHT - 132,
        vx: 0,
        vy: JUMP_VELOCITY * 0.72,
        width: PLAYER_WIDTH,
        height: PLAYER_HEIGHT,
        lean: 0,
      };

      this.addPlatform(WORLD_WIDTH * 0.5 - 54, WORLD_HEIGHT - 72, 108, 'normal');

      let y = WORLD_HEIGHT - 150;
      while (y > -980) {
        this.addGeneratedPlatform(y);
        y -= this.nextPlatformGap();
      }

      this.highestGeneratedY = y;
      this.recordTrailPoint(true);
    }

    start() {
      if (this.status === 'gameOver') {
        this.reset();
      }

      this.status = 'playing';
    }

    togglePause() {
      if (this.status === 'playing') {
        this.status = 'paused';
        return;
      }

      if (this.status === 'paused') {
        this.status = 'playing';
      }
    }

    tick(deltaMs, input = {}) {
      if (this.status !== 'playing') {
        return;
      }

      const delta = clamp(deltaMs, 0, 34);
      this.elapsed += delta;
      this.updatePowerTimers(delta);
      this.updatePlatforms(delta);
      this.updatePlayer(delta, input);
      this.updateCollectibles(delta);
      this.updateHazards(delta);
      this.updateCamera();
      this.updateParticles(delta);
      this.generatePlatforms();
      this.removeOldObjects();
      this.recordTrailPoint();

      if (this.player.y - this.cameraY > WORLD_HEIGHT + 82) {
        this.status = 'gameOver';
        this.combo = 0;
      }
    }

    getSnapshot() {
      return {
        status: this.status,
        cameraY: this.cameraY,
        elapsed: this.elapsed,
        score: this.score,
        height: Math.floor(this.maxHeight),
        jumps: this.jumps,
        combo: this.combo,
        stars: this.stars,
        shieldTime: this.shieldTime,
        rocketTime: this.rocketTime,
        player: { ...this.player },
        platforms: this.platforms.map(clonePlatform),
        collectibles: this.collectibles.map((collectible) => ({ ...collectible })),
        hazards: this.hazards.map((hazard) => ({ ...hazard })),
        trail: this.trail.map((point) => ({ ...point })),
        particles: this.particles.map((particle) => ({ ...particle })),
      };
    }

    updatePowerTimers(delta) {
      this.shieldTime = Math.max(0, this.shieldTime - delta);
      this.rocketTime = Math.max(0, this.rocketTime - delta);
    }

    updatePlayer(delta, input) {
      const direction = Number(Boolean(input.right)) - Number(Boolean(input.left));
      const targetVx = direction * MOVE_SPEED;

      if (direction === 0) {
        this.player.vx *= 0.88;
      } else {
        this.player.vx += (targetVx - this.player.vx) * 0.38;
      }

      this.player.lean += (direction - this.player.lean) * 0.16;
      this.player.vy += GRAVITY * delta;

      if (this.rocketTime > 0) {
        this.player.vy = Math.min(this.player.vy, -0.86);
      }

      this.player.previousY = this.player.y;
      this.player.x += this.player.vx * delta;
      this.player.y += this.player.vy * delta;

      if (this.player.x < -this.player.width) {
        this.player.x = WORLD_WIDTH;
      } else if (this.player.x > WORLD_WIDTH) {
        this.player.x = -this.player.width;
      }

      this.resolvePlatformCollisions();
    }

    resolvePlatformCollisions() {
      if (this.player.vy <= 0) {
        return;
      }

      const previousBottom = this.player.previousY + this.player.height;
      const currentBottom = this.player.y + this.player.height;
      const playerLeft = this.player.x + 7;
      const playerRight = this.player.x + this.player.width - 7;

      for (const platform of this.platforms) {
        if (platform.falling) {
          continue;
        }

        const crossedTop = previousBottom <= platform.y && currentBottom >= platform.y;
        const overlapsX = playerRight >= platform.x && playerLeft <= platform.x + platform.width;

        if (!crossedTop || !overlapsX) {
          continue;
        }

        this.player.y = platform.y - this.player.height;
        this.player.vy = platform.type === 'spring' ? SPRING_JUMP_VELOCITY : JUMP_VELOCITY;
        this.combo += 1;
        this.jumps += 1;
        this.score += 12 + Math.min(18, this.combo * 2);
        platform.bounce = 1;

        if (platform.type === 'crumble') {
          platform.falling = true;
          platform.bounce = 0;
        }

        this.createBounceParticles(this.player.x + this.player.width * 0.5, platform.y);
        this.recordTrailPoint(true);
        return;
      }
    }

    updateCollectibles(delta) {
      for (const collectible of this.collectibles) {
        collectible.pulse += delta * 0.008;
        collectible.y = collectible.baseY + Math.sin(collectible.pulse) * 4;
      }

      this.resolveCollectibleCollisions();
    }

    resolveCollectibleCollisions() {
      const centerX = this.player.x + this.player.width * 0.5;
      const centerY = this.player.y + this.player.height * 0.48;

      this.collectibles = this.collectibles.filter((collectible) => {
        const distance = Math.hypot(centerX - collectible.x, centerY - collectible.y);

        if (distance > collectible.radius + 24) {
          return true;
        }

        if (collectible.type === 'star') {
          this.stars += 1;
          this.score += 90 + Math.min(60, this.combo * 5);
          this.createBurstParticles(collectible.x, collectible.y, ['#ffcf48', '#fff1a8', '#ff7a90'], 12);
        } else if (collectible.type === 'shield') {
          this.shieldTime = 6800;
          this.score += 70;
          this.createBurstParticles(collectible.x, collectible.y, ['#63e6c7', '#dffcff', '#33b9aa'], 14);
        } else if (collectible.type === 'rocket') {
          this.rocketTime = 1300;
          this.player.vy = -1.08;
          this.score += 80;
          this.createBurstParticles(collectible.x, collectible.y, ['#ff5c7a', '#ffcf48', '#ffffff'], 16);
        }

        return false;
      });
    }

    updateHazards(delta) {
      this.hazardTimer -= delta;

      if (this.maxHeight > 260 && this.hazardTimer <= 0) {
        this.spawnHazard();
        const difficulty = clamp(this.maxHeight / 2200, 0, 1);
        this.hazardTimer = randomBetween(this.random, 2100 - difficulty * 520, 3100 - difficulty * 640);
      }

      for (const hazard of this.hazards) {
        hazard.x += hazard.vx * delta;
        hazard.y += hazard.vy * delta;
        hazard.rotation += hazard.spin * delta;
        hazard.pulse += delta * 0.006;
        hazard.life -= delta;
      }

      this.resolveHazardCollisions();
    }

    resolveHazardCollisions() {
      const centerX = this.player.x + this.player.width * 0.5;
      const centerY = this.player.y + this.player.height * 0.48;

      this.hazards = this.hazards.filter((hazard) => {
        const distance = Math.hypot(centerX - hazard.x, centerY - hazard.y);

        if (distance > hazard.radius + 20) {
          return true;
        }

        if (this.shieldTime > 0) {
          this.shieldTime = Math.max(0, this.shieldTime - 1200);
          this.score += 35;
          this.createBurstParticles(hazard.x, hazard.y, ['#111827', '#63e6c7', '#ffffff'], 14);
          return false;
        }

        this.combo = 0;
        this.status = 'gameOver';
        this.createBurstParticles(hazard.x, hazard.y, ['#111827', '#ff5c7a', '#ffcf48'], 18);
        return false;
      });
    }

    updateCamera() {
      const targetCameraY = this.player.y - CAMERA_TARGET_Y;

      if (targetCameraY < this.cameraY) {
        this.cameraY += (targetCameraY - this.cameraY) * 0.18;
      }

      this.maxHeight = Math.max(this.maxHeight, -this.cameraY);
      this.score = Math.max(this.score, Math.floor(this.maxHeight * 0.7) + this.jumps * 6);
    }

    updatePlatforms(delta) {
      for (const platform of this.platforms) {
        if (platform.type === 'moving') {
          platform.phase += delta * platform.speed;
          platform.x = clamp(
            platform.baseX + Math.sin(platform.phase) * platform.range,
            12,
            WORLD_WIDTH - platform.width - 12,
          );
        }

        if (platform.bounce) {
          platform.bounce = Math.max(0, platform.bounce - delta * 0.008);
        }

        if (platform.falling) {
          platform.vy += GRAVITY * delta * 0.9;
          platform.y += platform.vy * delta;
          platform.rotation += platform.spin * delta;
          platform.opacity = Math.max(0, platform.opacity - delta * 0.0026);
        }
      }
    }

    updateParticles(delta) {
      this.particles = this.particles.filter((particle) => {
        particle.life -= delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy += GRAVITY * delta * 0.42;
        return particle.life > 0;
      });
    }

    createBurstParticles(x, y, colors, count) {
      for (let index = 0; index < count; index += 1) {
        const angle = randomBetween(this.random, 0, Math.PI * 2);
        const speed = randomBetween(this.random, 0.06, 0.22);
        const life = randomBetween(this.random, 380, 820);

        this.particles.push({
          x: x + randomBetween(this.random, -6, 6),
          y: y + randomBetween(this.random, -6, 6),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: randomBetween(this.random, 2.3, 5.8),
          color: colors[index % colors.length],
          life,
          maxLife: life,
        });
      }
    }

    createBounceParticles(x, y) {
      const colors = ['#111827', '#ffcf48', '#ff5c7a', '#66e6c4'];

      for (let index = 0; index < 9; index += 1) {
        const angle = randomBetween(this.random, Math.PI * 1.05, Math.PI * 1.95);
        const speed = randomBetween(this.random, 0.05, 0.18);
        const life = randomBetween(this.random, 420, 760);

        this.particles.push({
          x: x + randomBetween(this.random, -16, 16),
          y: y + randomBetween(this.random, -4, 4),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: randomBetween(this.random, 2.5, 5.5),
          color: colors[index % colors.length],
          life,
          maxLife: life,
        });
      }
    }

    recordTrailPoint(force = false) {
      this.trailTimer += 1;

      if (!force && this.trailTimer % 5 !== 0) {
        return;
      }

      this.trail.push({
        x: this.player.x + this.player.width * 0.5,
        y: this.player.y + this.player.height * 0.58,
      });

      if (this.trail.length > 32) {
        this.trail.shift();
      }
    }

    generatePlatforms() {
      while (this.highestGeneratedY > this.cameraY - 880) {
        this.highestGeneratedY -= this.nextPlatformGap();
        this.addGeneratedPlatform(this.highestGeneratedY);
      }
    }

    removeOldObjects() {
      this.platforms = this.platforms.filter((platform) => {
        if (platform.opacity <= 0) {
          return false;
        }

        return platform.y - this.cameraY < WORLD_HEIGHT + 140;
      });

      this.collectibles = this.collectibles.filter((collectible) => {
        return collectible.y - this.cameraY < WORLD_HEIGHT + 120;
      });

      this.hazards = this.hazards.filter((hazard) => {
        const screenY = hazard.y - this.cameraY;
        return hazard.life > 0 && screenY > -120 && screenY < WORLD_HEIGHT + 140 && hazard.x > -90 && hazard.x < WORLD_WIDTH + 90;
      });
    }

    addGeneratedPlatform(y) {
      const heightScore = Math.max(0, -y);
      const width = randomBetween(this.random, 72, Math.max(74, 112 - heightScore * 0.012));
      let type = 'normal';

      if (heightScore > 300) {
        type = PLATFORM_TYPES[Math.floor(this.random() * PLATFORM_TYPES.length)] ?? 'normal';
      }

      const x = randomBetween(this.random, 24, WORLD_WIDTH - width - 24);
      const platform = this.addPlatform(x, y, width, type);
      this.maybeAddCollectible(platform, heightScore);
    }

    addPlatform(x, y, width, type) {
      const platform = {
        id: this.platformId,
        x,
        y,
        width,
        type,
        baseX: x,
        phase: randomBetween(this.random, 0, Math.PI * 2),
        range: randomBetween(this.random, 18, 44),
        speed: randomBetween(this.random, 0.0012, 0.0024),
        bounce: 0,
        falling: false,
        vy: 0,
        spin: randomBetween(this.random, -0.006, 0.006),
        rotation: 0,
        opacity: 1,
      };

      this.platforms.push(platform);
      this.platformId += 1;
      return platform;
    }

    maybeAddCollectible(platform, heightScore) {
      const chance = heightScore > 180 ? 0.42 : 0.28;

      if (this.random() > chance) {
        return;
      }

      let type = 'star';

      if (heightScore > 420) {
        type = COLLECTIBLE_TYPES[Math.floor(this.random() * COLLECTIBLE_TYPES.length)] ?? 'star';
      }

      const collectibleY = platform.y - randomBetween(this.random, 44, 72);

      this.collectibles.push({
        id: this.collectibleId,
        type,
        x: clamp(platform.x + randomBetween(this.random, platform.width * 0.2, platform.width * 0.8), 34, WORLD_WIDTH - 34),
        y: collectibleY,
        baseY: collectibleY,
        radius: type === 'star' ? 12 : 15,
        pulse: randomBetween(this.random, 0, Math.PI * 2),
      });
      this.collectibleId += 1;
    }

    spawnHazard() {
      const fromLeft = this.random() > 0.5;
      const y = this.cameraY + randomBetween(this.random, 96, WORLD_HEIGHT - 190);
      const radius = randomBetween(this.random, 12, 17);

      this.hazards.push({
        id: this.hazardId,
        x: fromLeft ? -radius - 24 : WORLD_WIDTH + radius + 24,
        y,
        vx: (fromLeft ? 1 : -1) * randomBetween(this.random, 0.08, 0.15),
        vy: randomBetween(this.random, -0.026, 0.044),
        radius,
        rotation: 0,
        spin: randomBetween(this.random, -0.006, 0.006),
        pulse: randomBetween(this.random, 0, Math.PI * 2),
        life: 6500,
      });
      this.hazardId += 1;
    }

    nextPlatformGap() {
      const difficulty = clamp(this.maxHeight / 1400, 0, 1);
      return randomBetween(this.random, 70 + difficulty * 16, 98 + difficulty * 24);
    }
  }

  window.StillDoodleCore = {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    PLAYER_WIDTH,
    PLAYER_HEIGHT,
    DoodleGame,
  };
})();
