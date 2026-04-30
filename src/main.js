(function () {
  const { WORLD_WIDTH, WORLD_HEIGHT, DoodleGame } = window.StillDoodleCore;

  const STORAGE_KEY = 'stilldoodle.bestScore';
  const boardCanvas = queryCanvas('#board');
  const scoreElement = queryText('#score');
  const bestElement = queryText('#best');
  const heightElement = queryText('#height');
  const comboElement = queryText('#combo');
  const starsElement = queryText('#stars');
  const powerElement = queryText('#power');
  const statusElement = queryText('#status');
  const primaryAction = queryButton('#primary-action');
  const restartButton = queryButton('#restart');
  const boardContext = getCanvasContext(boardCanvas);
  const game = new DoodleGame();
  const input = {
    left: false,
    right: false,
  };

  let bestScore = readBestScore();
  let lastFrameTime = 0;
  let pointerActive = false;

  bestElement.textContent = formatNumber(bestScore);

  primaryAction.addEventListener('click', () => {
    const snapshot = game.getSnapshot();

    if (snapshot.status === 'playing') {
      game.togglePause();
    } else if (snapshot.status === 'gameOver') {
      game.reset();
      game.start();
    } else {
      game.start();
    }

    render();
  });

  restartButton.addEventListener('click', () => {
    restartGame();
  });

  boardCanvas.addEventListener('pointerdown', (event) => {
    pointerActive = true;
    boardCanvas.setPointerCapture(event.pointerId);
    updatePointerInput(event);

    if (game.getSnapshot().status === 'idle') {
      game.start();
    }
  });

  boardCanvas.addEventListener('pointermove', (event) => {
    if (pointerActive) {
      updatePointerInput(event);
    }
  });
  boardCanvas.addEventListener('pointerup', clearPointerInput);
  boardCanvas.addEventListener('pointercancel', clearPointerInput);

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();

    if (['arrowleft', 'arrowright', 'a', 'd', ' ', 'spacebar'].includes(key)) {
      event.preventDefault();
    }

    if (key === 'r') {
      restartGame();
      return;
    }

    if (key === 'p') {
      game.togglePause();
      render();
      return;
    }

    if (key === ' ' || key === 'spacebar') {
      if (game.getSnapshot().status === 'idle') {
        game.start();
      }
      return;
    }

    if (key === 'arrowleft' || key === 'a') {
      input.left = true;
    }

    if (key === 'arrowright' || key === 'd') {
      input.right = true;
    }

    if (game.getSnapshot().status === 'idle' && (input.left || input.right)) {
      game.start();
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();

    if (key === 'arrowleft' || key === 'a') {
      input.left = false;
    }

    if (key === 'arrowright' || key === 'd') {
      input.right = false;
    }
  });

  window.addEventListener('blur', () => {
    input.left = false;
    input.right = false;
  });

  window.addEventListener('resize', render);

  function loop(time) {
    const delta = lastFrameTime ? time - lastFrameTime : 0;
    lastFrameTime = time;

    game.tick(delta, input);
    render();
    window.requestAnimationFrame(loop);
  }

  function restartGame() {
    input.left = false;
    input.right = false;
    game.reset();
    game.start();
    render();
  }

  function updatePointerInput(event) {
    if (!event.isPrimary) {
      return;
    }

    const rect = boardCanvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    input.left = localX < rect.width * 0.44;
    input.right = localX > rect.width * 0.56;
  }

  function clearPointerInput() {
    pointerActive = false;
    input.left = false;
    input.right = false;
  }

  function render() {
    const snapshot = game.getSnapshot();

    if (snapshot.score > bestScore) {
      bestScore = snapshot.score;
      writeBestScore(bestScore);
    }

    scoreElement.textContent = formatNumber(snapshot.score);
    bestElement.textContent = formatNumber(bestScore);
    heightElement.textContent = formatNumber(snapshot.height);
    comboElement.textContent = String(snapshot.combo);
    starsElement.textContent = formatNumber(snapshot.stars);
    powerElement.textContent = powerLabel(snapshot);
    statusElement.textContent = statusLabel(snapshot.status);
    statusElement.dataset.status = snapshot.status;
    primaryAction.textContent = primaryActionLabel(snapshot.status);

    drawScene(snapshot);
  }

  function drawScene(snapshot) {
    const size = syncCanvas(boardCanvas, boardContext);
    const scale = Math.min(size.width / WORLD_WIDTH, size.height / WORLD_HEIGHT);
    const offsetX = (size.width - WORLD_WIDTH * scale) / 2;
    const offsetY = (size.height - WORLD_HEIGHT * scale) / 2;

    boardContext.clearRect(0, 0, size.width, size.height);
    boardContext.save();
    boardContext.translate(offsetX, offsetY);
    boardContext.scale(scale, scale);

    drawBackground(boardContext, snapshot);
    drawCannons(boardContext, snapshot.elapsed);
    drawTrail(boardContext, snapshot);

    for (const platform of snapshot.platforms) {
      drawPlatform(boardContext, platform, snapshot.cameraY);
    }

    drawCollectibles(boardContext, snapshot);
    drawHazards(boardContext, snapshot);
    drawParticles(boardContext, snapshot);
    drawWrappedPlayer(boardContext, snapshot.player, snapshot.cameraY, snapshot);
    drawOverlay(boardContext, snapshot.status);
    boardContext.restore();
  }

  function drawBackground(context, snapshot) {
    const sky = context.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    sky.addColorStop(0, '#68daf7');
    sky.addColorStop(0.48, '#a6eeff');
    sky.addColorStop(1, '#d9fbff');
    context.fillStyle = sky;
    context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    drawCloud(context, 74, 150 + parallax(snapshot.cameraY, 0.16, 160), 1.04);
    drawCloud(context, 294, 290 + parallax(snapshot.cameraY, 0.11, 190), 0.86);
    drawCloud(context, 160, 510 + parallax(snapshot.cameraY, 0.08, 180), 1.18);
    drawNotebookGrid(context, snapshot.cameraY);
    drawSideIslands(context, snapshot.cameraY);
  }

  function parallax(cameraY, speed, range) {
    return ((cameraY * speed) % range + range) % range - range * 0.5;
  }

  function drawNotebookGrid(context, cameraY) {
    const offset = ((-cameraY * 0.28) % 18 + 18) % 18;
    context.save();
    context.strokeStyle = 'rgba(45, 161, 194, 0.18)';
    context.lineWidth = 1;

    for (let x = offset; x < WORLD_WIDTH; x += 18) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, WORLD_HEIGHT);
      context.stroke();
    }

    for (let y = offset; y < WORLD_HEIGHT; y += 18) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(WORLD_WIDTH, y);
      context.stroke();
    }

    context.restore();
  }

  function drawSideIslands(context, cameraY) {
    const drift = Math.sin(cameraY * 0.006) * 8;
    context.save();
    context.globalAlpha = 0.72;
    context.lineWidth = 3;

    context.fillStyle = '#33b9aa';
    context.strokeStyle = 'rgba(20, 126, 120, 0.34)';
    context.beginPath();
    context.moveTo(-34, -24);
    context.bezierCurveTo(36 + drift, 26, 70, 72, 36, 126);
    context.bezierCurveTo(6, 174, 78, 214, 36, 266);
    context.bezierCurveTo(-10, 323, 54, 367, 24, 424);
    context.bezierCurveTo(-14, 494, 50, 554, 24, 625);
    context.bezierCurveTo(16, 650, 9, 671, -8, 704);
    context.lineTo(-34, 704);
    context.closePath();
    context.fill();
    context.stroke();

    context.beginPath();
    context.moveTo(424, -30);
    context.bezierCurveTo(344 + drift, 12, 323, 66, 352, 116);
    context.bezierCurveTo(384, 171, 312, 211, 356, 267);
    context.bezierCurveTo(396, 319, 322, 371, 356, 427);
    context.bezierCurveTo(394, 491, 321, 560, 359, 622);
    context.bezierCurveTo(374, 647, 383, 674, 397, 704);
    context.lineTo(424, 704);
    context.closePath();
    context.fill();
    context.stroke();

    context.strokeStyle = 'rgba(13, 117, 116, 0.22)';
    context.lineWidth = 2;
    drawWiggle(context, 84, 18, 34, 560);
    drawWiggle(context, 303, 70, -24, 530);
    context.restore();
  }

  function drawWiggle(context, x, y, curve, height) {
    context.beginPath();
    context.moveTo(x, y);

    for (let step = 0; step < 6; step += 1) {
      const nextY = y + (height / 6) * (step + 1);
      context.bezierCurveTo(x + curve, y + 32, x - curve, nextY - 32, x, nextY);
      y = nextY;
    }

    context.stroke();
  }

  function drawCloud(context, x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = 'rgba(237, 253, 255, 0.48)';
    context.beginPath();
    context.ellipse(-32, 12, 34, 18, 0, 0, Math.PI * 2);
    context.ellipse(0, 2, 42, 26, 0, 0, Math.PI * 2);
    context.ellipse(38, 14, 34, 18, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawCannons(context, elapsed) {
    drawCannon(context, -25, 92 + Math.sin(elapsed * 0.002) * 4, false);
    drawCannon(context, 321, 28 + Math.cos(elapsed * 0.0018) * 3, true);
  }

  function drawCannon(context, x, y, flipped) {
    context.save();
    context.translate(x, y);
    if (flipped) {
      context.scale(-1, 1);
      context.translate(-92, 0);
    }

    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = '#050505';
    context.lineWidth = 4;
    context.fillStyle = '#111111';
    roundedRect(context, 13, 14, 58, 50, 6);
    context.fill();
    context.stroke();

    context.fillStyle = '#080808';
    roundedRect(context, 58, 27, 52, 24, 8);
    context.fill();
    context.stroke();

    context.strokeStyle = '#bd9237';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(18, 58);
    context.lineTo(68, 58);
    context.stroke();

    context.strokeStyle = '#343434';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(26, 20);
    context.lineTo(26, 46);
    context.moveTo(44, 19);
    context.lineTo(44, 46);
    context.stroke();
    context.restore();
  }

  function drawTrail(context, snapshot) {
    const points = snapshot.trail
      .map((point) => ({ x: point.x, y: point.y - snapshot.cameraY }))
      .filter((point) => point.y > -80 && point.y < WORLD_HEIGHT + 80);

    if (points.length < 2) {
      return;
    }

    context.save();
    context.strokeStyle = 'rgba(4, 7, 13, 0.9)';
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.setLineDash([10, 17]);
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);

    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      const midX = (previous.x + current.x) * 0.5;
      const midY = (previous.y + current.y) * 0.5;
      context.quadraticCurveTo(previous.x, previous.y, midX, midY);
    }

    context.stroke();
    context.restore();
  }

  function drawPlatform(context, platform, cameraY) {
    const screenY = platform.y - cameraY + Math.sin(platform.bounce * Math.PI) * 6;

    if (screenY < -40 || screenY > WORLD_HEIGHT + 50) {
      return;
    }

    context.save();
    context.globalAlpha = platform.opacity;
    context.translate(platform.x + platform.width * 0.5, screenY + 8);
    context.rotate(platform.rotation);

    const x = -platform.width * 0.5;
    const y = -8;
    const isCrumble = platform.type === 'crumble';
    const fill = isCrumble ? '#d88437' : platform.type === 'moving' ? '#7a6d36' : '#9f5725';

    context.lineJoin = 'round';
    context.strokeStyle = '#111827';
    context.lineWidth = 4;
    context.fillStyle = fill;
    roundedRect(context, x, y, platform.width, 18, 4);
    context.fill();
    context.stroke();

    context.strokeStyle = isCrumble ? '#7f3e18' : '#5b2e15';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(x + 12, y + 6);
    context.bezierCurveTo(x + platform.width * 0.34, y + 2, x + platform.width * 0.58, y + 10, x + platform.width - 12, y + 5);
    context.moveTo(x + 18, y + 14);
    context.bezierCurveTo(x + platform.width * 0.45, y + 10, x + platform.width * 0.6, y + 16, x + platform.width - 20, y + 13);
    context.stroke();

    if (platform.type === 'spring') {
      drawSpring(context, platform.width * 0.18, y - 14, platform.bounce);
    }

    if (platform.type === 'moving') {
      context.fillStyle = '#63e6c7';
      roundedRect(context, x + platform.width - 24, y + 3, 12, 12, 4);
      context.fill();
      context.strokeStyle = '#111827';
      context.lineWidth = 2;
      context.stroke();
    }

    if (isCrumble) {
      context.strokeStyle = '#111827';
      context.lineWidth = 2.2;
      context.beginPath();
      context.moveTo(x + platform.width * 0.36, y + 2);
      context.lineTo(x + platform.width * 0.48, y + 16);
      context.lineTo(x + platform.width * 0.58, y + 8);
      context.stroke();
    }

    context.restore();
  }

  function drawSpring(context, x, y, bounce) {
    const squash = 1 - bounce * 0.2;
    context.save();
    context.translate(x, y);
    context.scale(1, squash);
    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.fillStyle = '#69e7a8';
    roundedRect(context, -12, 12, 24, 8, 3);
    context.fill();
    context.stroke();

    context.beginPath();
    context.moveTo(-9, 13);
    context.lineTo(8, 7);
    context.lineTo(-8, 1);
    context.lineTo(9, -5);
    context.stroke();
    context.restore();
  }

  function drawCollectibles(context, snapshot) {
    for (const collectible of snapshot.collectibles) {
      const screenY = collectible.y - snapshot.cameraY;

      if (screenY < -50 || screenY > WORLD_HEIGHT + 50) {
        continue;
      }

      context.save();
      context.translate(collectible.x, screenY);
      context.scale(1 + Math.sin(collectible.pulse) * 0.08, 1 + Math.cos(collectible.pulse) * 0.06);

      if (collectible.type === 'shield') {
        drawShieldPickup(context);
      } else if (collectible.type === 'rocket') {
        drawRocketPickup(context);
      } else {
        drawStarPickup(context);
      }

      context.restore();
    }
  }

  function drawStarPickup(context) {
    context.save();
    context.rotate(-0.18);
    context.fillStyle = '#ffcf48';
    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.beginPath();

    for (let point = 0; point < 10; point += 1) {
      const radius = point % 2 === 0 ? 15 : 7;
      const angle = -Math.PI / 2 + point * (Math.PI / 5);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      if (point === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }

    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = '#fff6b8';
    context.beginPath();
    context.arc(-4, -5, 3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShieldPickup(context) {
    context.save();
    context.fillStyle = 'rgba(99, 230, 199, 0.42)';
    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, 17, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#63e6c7';
    context.beginPath();
    context.moveTo(0, -12);
    context.bezierCurveTo(10, -9, 13, -7, 13, -7);
    context.bezierCurveTo(12, 8, 6, 15, 0, 18);
    context.bezierCurveTo(-6, 15, -12, 8, -13, -7);
    context.bezierCurveTo(-13, -7, -10, -9, 0, -12);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawRocketPickup(context) {
    context.save();
    context.rotate(0.55);
    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(0, -18);
    context.bezierCurveTo(12, -7, 11, 9, 0, 17);
    context.bezierCurveTo(-11, 9, -12, -7, 0, -18);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = '#ff5c7a';
    context.beginPath();
    context.moveTo(0, -18);
    context.bezierCurveTo(5, -14, 8, -10, 9, -5);
    context.bezierCurveTo(3, -7, -3, -7, -9, -5);
    context.bezierCurveTo(-8, -10, -5, -14, 0, -18);
    context.fill();

    context.fillStyle = '#69e7a8';
    context.beginPath();
    context.arc(0, -2, 5, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#ffcf48';
    context.beginPath();
    context.moveTo(-6, 15);
    context.lineTo(0, 29);
    context.lineTo(6, 15);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawHazards(context, snapshot) {
    for (const hazard of snapshot.hazards) {
      const screenY = hazard.y - snapshot.cameraY;

      if (screenY < -70 || screenY > WORLD_HEIGHT + 70) {
        continue;
      }

      context.save();
      context.translate(hazard.x, screenY);
      context.rotate(hazard.rotation);
      drawInkHazard(context, hazard);
      context.restore();
    }
  }

  function drawInkHazard(context, hazard) {
    const pulse = Math.sin(hazard.pulse) * 1.8;
    const radius = hazard.radius + pulse;

    context.fillStyle = '#111827';
    context.strokeStyle = '#050505';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#111827';
    for (let index = 0; index < 5; index += 1) {
      const angle = index * (Math.PI * 2 / 5) + 0.4;
      context.beginPath();
      context.ellipse(
        Math.cos(angle) * (radius - 2),
        Math.sin(angle) * (radius - 2),
        6,
        3,
        angle,
        0,
        Math.PI * 2,
      );
      context.fill();
    }

    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-5, -4, 3.2, 0, Math.PI * 2);
    context.arc(6, -4, 3.2, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#111827';
    context.beginPath();
    context.arc(-4, -3, 1.4, 0, Math.PI * 2);
    context.arc(5, -3, 1.4, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#ff5c7a';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 4, 5, 0.15, Math.PI - 0.15);
    context.stroke();
  }

  function drawParticles(context, snapshot) {
    context.save();

    for (const particle of snapshot.particles) {
      const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      context.globalAlpha = alpha;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y - snapshot.cameraY, particle.radius, 0, Math.PI * 2);
      context.fill();
    }

    context.restore();
  }

  function drawWrappedPlayer(context, player, cameraY, snapshot) {
    drawPlayer(context, player, cameraY, 0, snapshot);

    if (player.x < 30) {
      drawPlayer(context, player, cameraY, WORLD_WIDTH, snapshot);
    }

    if (player.x + player.width > WORLD_WIDTH - 30) {
      drawPlayer(context, player, cameraY, -WORLD_WIDTH, snapshot);
    }
  }

  function drawPlayer(context, player, cameraY, offsetX, snapshot) {
    const x = player.x + offsetX;
    const y = player.y - cameraY;
    const centerX = x + player.width * 0.5;
    const centerY = y + player.height * 0.54;
    const bob = Math.sin(player.y * 0.08) * 1.8;

    context.save();
    context.translate(centerX, centerY + bob);
    context.rotate(player.lean * 0.13);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = '#111827';
    context.lineWidth = 4;

    if (snapshot.shieldTime > 0) {
      context.fillStyle = 'rgba(99, 230, 199, 0.24)';
      context.strokeStyle = 'rgba(17, 24, 39, 0.68)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(0, 2, 40, 47, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }

    if (snapshot.rocketTime > 0) {
      context.fillStyle = '#ffcf48';
      context.strokeStyle = '#111827';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-10, 32);
      context.bezierCurveTo(-5, 56, 4, 58, 10, 32);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = '#ff5c7a';
      context.beginPath();
      context.moveTo(-5, 35);
      context.bezierCurveTo(-1, 50, 4, 50, 6, 35);
      context.closePath();
      context.fill();
    }

    context.fillStyle = 'rgba(17, 24, 39, 0.18)';
    context.beginPath();
    context.ellipse(0, 33, 34, 7, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#111827';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(-12, 22);
    context.lineTo(-21, 42);
    context.moveTo(13, 22);
    context.lineTo(23, 42);
    context.stroke();

    context.strokeStyle = '#ffffff';
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(-28, 43);
    context.lineTo(-12, 43);
    context.moveTo(17, 43);
    context.lineTo(34, 43);
    context.stroke();

    context.strokeStyle = '#111827';
    context.lineWidth = 4.5;
    context.fillStyle = '#ff8f54';
    roundedRect(context, -20, 1, 42, 35, 11);
    context.fill();
    context.stroke();

    context.fillStyle = '#ffe9a8';
    roundedRect(context, -9, 5, 19, 12, 5);
    context.fill();
    context.stroke();

    context.fillStyle = '#52d3bd';
    roundedRect(context, -17, 20, 34, 11, 5);
    context.fill();
    context.stroke();

    context.strokeStyle = '#111827';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(-19, 11);
    context.lineTo(-36, 22);
    context.moveTo(19, 10);
    context.lineTo(34, 1);
    context.stroke();

    context.beginPath();
    context.fillStyle = '#ffe36e';
    context.arc(-37, 23, 5, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.beginPath();
    context.arc(35, 0, 5, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#ff4f73';
    context.beginPath();
    context.moveTo(-17, -1);
    context.bezierCurveTo(-32, -8, -35, -19, -22, -28);
    context.bezierCurveTo(-8, -39, 20, -37, 31, -23);
    context.bezierCurveTo(39, -12, 30, -2, 11, 0);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = '#ffe36e';
    context.beginPath();
    context.ellipse(0, -14, 24, 25, -0.04, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#253043';
    context.beginPath();
    context.moveTo(-24, -26);
    context.bezierCurveTo(-9, -43, 22, -42, 34, -25);
    context.bezierCurveTo(21, -20, -5, -18, -24, -26);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = '#253043';
    context.beginPath();
    context.moveTo(24, -24);
    context.bezierCurveTo(38, -29, 50, -26, 58, -17);
    context.bezierCurveTo(44, -14, 35, -15, 24, -19);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = '#ff5c7a';
    context.beginPath();
    context.moveTo(-18, -25);
    context.bezierCurveTo(-4, -21, 15, -21, 31, -26);
    context.lineTo(33, -19);
    context.bezierCurveTo(17, -13, -7, -14, -21, -19);
    context.closePath();
    context.fill();

    context.fillStyle = '#fff1a8';
    context.beginPath();
    context.arc(28, -28, 5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.stroke();

    context.fillStyle = '#111827';
    context.beginPath();
    context.arc(-8, -16, 4.4, 0, Math.PI * 2);
    context.arc(9, -16, 4.4, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-9.5, -17.8, 1.4, 0, Math.PI * 2);
    context.arc(7.5, -17.8, 1.4, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = 'rgba(255, 92, 122, 0.42)';
    context.beginPath();
    context.ellipse(-16, -6, 5, 3, -0.2, 0, Math.PI * 2);
    context.ellipse(17, -6, 5, 3, 0.2, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#111827';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(1, -7, 8, 0.18, Math.PI - 0.18);
    context.stroke();

    context.fillStyle = '#ff4f73';
    context.beginPath();
    context.moveTo(14, -1);
    context.bezierCurveTo(31, -4, 42, 3, 47, 15);
    context.lineTo(31, 12);
    context.bezierCurveTo(25, 8, 20, 5, 14, 3);
    context.closePath();
    context.fill();
    context.stroke();

    context.restore();
  }

  function drawOverlay(context, status) {
    if (status === 'playing') {
      return;
    }

    context.save();
    context.fillStyle = 'rgba(255, 255, 255, 0.28)';
    context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    context.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    context.fillStyle = '#ffffff';
    context.strokeStyle = 'rgba(17, 24, 39, 0.16)';
    context.lineWidth = 2;

    if (status === 'idle') {
      context.beginPath();
      context.moveTo(-28, -42);
      context.lineTo(-28, 42);
      context.lineTo(44, 0);
      context.closePath();
      context.fill();
      context.stroke();
    }

    if (status === 'paused') {
      roundedRect(context, -35, -44, 22, 88, 8);
      context.fill();
      context.stroke();
      roundedRect(context, 13, -44, 22, 88, 8);
      context.fill();
      context.stroke();
    }

    if (status === 'gameOver') {
      context.fillStyle = '#111827';
      context.font = '760 38px Inter, system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('Game Over', 0, -8);
      context.fillStyle = '#ff5c7a';
      context.font = '700 18px Inter, system-ui, sans-serif';
      context.fillText('Try again', 0, 30);
    }

    context.restore();
  }

  function roundedRect(context, x, y, width, height, radius) {
    const size = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + size, y);
    context.lineTo(x + width - size, y);
    context.quadraticCurveTo(x + width, y, x + width, y + size);
    context.lineTo(x + width, y + height - size);
    context.quadraticCurveTo(x + width, y + height, x + width - size, y + height);
    context.lineTo(x + size, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - size);
    context.lineTo(x, y + size);
    context.quadraticCurveTo(x, y, x + size, y);
    context.closePath();
  }

  function syncCanvas(canvas, context) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const targetWidth = Math.floor(width * dpr);
    const targetHeight = Math.floor(height * dpr);

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  function primaryActionLabel(status) {
    if (status === 'playing') {
      return '暂停';
    }

    if (status === 'paused') {
      return '继续';
    }

    if (status === 'gameOver') {
      return '再来';
    }

    return '开始';
  }

  function statusLabel(status) {
    if (status === 'playing') {
      return '进行中';
    }

    if (status === 'paused') {
      return '暂停';
    }

    if (status === 'gameOver') {
      return '结束';
    }

    return '准备';
  }

  function powerLabel(snapshot) {
    if (snapshot.rocketTime > 0) {
      return `火箭 ${Math.ceil(snapshot.rocketTime / 1000)}s`;
    }

    if (snapshot.shieldTime > 0) {
      return `护盾 ${Math.ceil(snapshot.shieldTime / 1000)}s`;
    }

    return '无';
  }

  function readBestScore() {
    try {
      const value = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(value) ? value : 0;
    } catch {
      return 0;
    }
  }

  function writeBestScore(value) {
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      bestScore = value;
    }
  }

  function formatNumber(value) {
    return new Intl.NumberFormat('zh-CN').format(value);
  }

  function queryCanvas(selector) {
    const element = document.querySelector(selector);

    if (!element) {
      throw new Error(`Missing canvas: ${selector}`);
    }

    return element;
  }

  function queryText(selector) {
    const element = document.querySelector(selector);

    if (!element) {
      throw new Error(`Missing element: ${selector}`);
    }

    return element;
  }

  function queryButton(selector) {
    const element = document.querySelector(selector);

    if (!element) {
      throw new Error(`Missing button: ${selector}`);
    }

    return element;
  }

  function getCanvasContext(canvas) {
    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    return context;
  }

  render();
  window.requestAnimationFrame(loop);
})();
