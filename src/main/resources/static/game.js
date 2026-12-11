(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const menuScreen = document.getElementById("menu-screen");
  const shopScreen = document.getElementById("shop-screen");
  const overScreen = document.getElementById("over-screen");
  const scoreNode = document.getElementById("score");
  const levelNode = document.getElementById("level");
  const giftCounter = document.getElementById("gift-counter");
  const giftCountNode = document.getElementById("gift-count");
  const shopPointsNode = document.getElementById("shop-points");
  const powerupControls = document.getElementById("powerup-controls");
  const powerupFeedback = document.getElementById("powerup-feedback");
  const readyHint = document.getElementById("ready-hint");

  const PLAYER_ID_KEY = "flapSanta.playerId.v1";
  const OBSTACLES_PER_LEVEL = 20;
  const WORLD = { width: 960, height: 540, ground: 486 };
  const POWERUPS = {
    boost: { label: "Speed Boost", cost: 3 },
    skip: { label: "Skip a Level", cost: 5 },
    bomb: { label: "Ultimate Bomb", cost: 4 },
    pass: { label: "Candy Cane Pass", cost: 3 }
  };
  const MUSIC_TRACKS = [
    [523, 659, 784, 659, 587, 659, 523, 0, 523, 698, 784, 698, 659, 587, 523, 0],
    [392, 523, 659, 523, 440, 523, 659, 0, 392, 523, 698, 659, 587, 523, 440, 0],
    [587, 698, 880, 698, 659, 698, 587, 0, 523, 659, 784, 659, 587, 523, 494, 0]
  ];

  function getPlayerId() {
    let id = localStorage.getItem(PLAYER_ID_KEY);
    if (!id) {
      id = "player-" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  }

  const playerId = getPlayerId();
  const apiBase = `/api/game/${encodeURIComponent(playerId)}`;

  let highScore = 0;
  let shopPoints = 0;
  let musicEnabled = true;
  let sfxEnabled = true;
  let inventory = { boost: 0, skip: 0, bomb: 0, pass: 0 };
  let state = "menu";
  let score = 0;
  let giftCount = 0;
  let frame = 0;
  let lastTime = 0;
  let santa = { x: 235, y: 265, velocity: 0, rotation: 0 };
  let obstacles = [];
  let obstacleNumber = 0;
  let audioContext = null;
  let musicTimer = null;
  let musicStep = 0;
  let powerupFeedbackTimer = null;
  let backgroundScene = 0;
  let worldOffset = 0;
  let boostTime = 0;
  let passTime = 0;

  function applyServerState(data) {
    if (!data) return;
    highScore = Number(data.highScore) || 0;
    shopPoints = Number(data.shopPoints) || 0;
    musicEnabled = Boolean(data.musicEnabled);
    sfxEnabled = Boolean(data.sfxEnabled);
    if (data.inventory) {
      inventory = {
        boost: Number(data.inventory.boost) || 0,
        skip: Number(data.inventory.skip) || 0,
        bomb: Number(data.inventory.bomb) || 0,
        pass: Number(data.inventory.pass) || 0
      };
    }
    document.getElementById("menu-best").textContent = String(highScore);
    document.getElementById("high-score").textContent = String(highScore);
    syncShopPoints();
    syncPowerupButtons();
    syncAudioButtons();
  }

  async function apiRequest(path, method = "GET", body = null) {
    const opts = { method, headers: { "Content-Type": "application/json" } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(apiBase + path, opts);
    if (!res.ok) throw new Error("API error");
    return res.json();
  }

  async function loadInitialState() {
    try {
      const data = await apiRequest("");
      applyServerState(data);
    } catch (e) {
      console.warn("Running offline:", e);
    }
  }

  function syncShopPoints() {
    shopPointsNode.textContent = String(shopPoints);
  }

  function syncPowerupButtons() {
    powerupControls.replaceChildren();
    for (const [type, item] of Object.entries(POWERUPS)) {
      const count = inventory[type];
      if (!count) continue;
      const button = document.createElement("button");
      button.className = "audio-button powerup-button";
      button.type = "button";
      button.textContent = `Use ${item.label} (${count})`;
      button.setAttribute("aria-label", `Use ${item.label}, ${count} available`);
      button.addEventListener("click", () => usePowerup(type));
      powerupControls.appendChild(button);
    }
    powerupControls.hidden = state !== "playing" && state !== "ready";
  }

  function showPowerupFeedback(message) {
    powerupFeedback.textContent = message;
    powerupFeedback.hidden = false;
    if (powerupFeedbackTimer !== null) window.clearTimeout(powerupFeedbackTimer);
    powerupFeedbackTimer = window.setTimeout(() => {
      powerupFeedback.hidden = true;
      powerupFeedbackTimer = null;
    }, 2800);
  }

  function getLevel() {
    return Math.floor(score / OBSTACLES_PER_LEVEL) + 1;
  }

  function updateLevel() {
    levelNode.textContent = String(getLevel());
  }

  function advanceBackground() {
    backgroundScene = (backgroundScene + 1) % MUSIC_TRACKS.length;
  }

  function getAudioContext() {
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioContext = new AudioContextClass();
    }
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }

  function tone(frequency, duration, type, volume) {
    const audio = getAudioContext();
    if (!audio) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
    gain.gain.setValueAtTime(volume || 0.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
  }

  function startMusic() {
    if (!musicEnabled || (state !== "ready" && state !== "playing") || musicTimer !== null) return;
    getAudioContext();
    musicTimer = window.setInterval(() => {
      if (!musicEnabled || (state !== "ready" && state !== "playing")) return;
      const melody = MUSIC_TRACKS[backgroundScene];
      const note = melody[musicStep % melody.length];
      musicStep += 1;
      if (note) tone(note, 0.28, "sine", 0.018);
    }, 300);
  }

  function stopMusic() {
    if (musicTimer !== null) window.clearInterval(musicTimer);
    musicTimer = null;
  }

  function playEffect(kind) {
    if (!sfxEnabled) return;
    if (kind === "flap") tone(440, 0.08, "triangle", 0.025);
    if (kind === "gift") {
      tone(880, 0.11, "sine", 0.04);
      window.setTimeout(() => tone(1175, 0.13, "sine", 0.03), 65);
    }
    if (kind === "crash") tone(170, 0.32, "sawtooth", 0.045);
  }

  function syncAudioButtons() {
    const music = document.getElementById("music-toggle");
    const sfx = document.getElementById("sfx-toggle");
    music.textContent = `♫ Music: ${musicEnabled ? "On" : "Off"}`;
    music.setAttribute("aria-pressed", String(musicEnabled));
    sfx.textContent = `🔔 FX: ${sfxEnabled ? "On" : "Off"}`;
    sfx.setAttribute("aria-pressed", String(sfxEnabled));
    document.getElementById("menu-sound-button").textContent = `♫ Sound: ${musicEnabled || sfxEnabled ? "On" : "Off"}`;
  }

  async function setSound(kind, enabled) {
    if (kind === "music") {
      musicEnabled = enabled;
      if (enabled) startMusic();
      else stopMusic();
    } else {
      sfxEnabled = enabled;
    }
    syncAudioButtons();
    try {
      await apiRequest("/sound", "PUT", { musicEnabled, sfxEnabled });
    } catch (e) {
      console.warn("Could not save sound state:", e);
    }
  }

  function updateScore(nextScore) {
    const previousLevel = getLevel();
    score = Math.max(0, Math.floor(Number(nextScore) || 0));
    scoreNode.textContent = String(score);
    updateLevel();
    if (state === "ready" || state === "playing") {
      for (let level = previousLevel; level < getLevel(); level += 1) {
        advanceBackground();
      }
    }
    if (score > highScore) {
      highScore = score;
      document.getElementById("menu-best").textContent = String(highScore);
    }
  }

  function updateGifts(nextCount) {
    giftCount = Math.max(0, Math.floor(Number(nextCount) || 0));
    giftCountNode.textContent = String(giftCount);
    giftCounter.hidden = state !== "playing";
  }

  async function buyPowerup(type) {
    try {
      const res = await apiRequest("/shop/buy", "POST", { type });
      applyServerState(res.state);
      document.getElementById("shop-message").textContent = res.message;
    } catch (e) {
      document.getElementById("shop-message").textContent = "Server error while buying item.";
    }
  }

  async function usePowerup(type) {
    if (!inventory[type] || (state !== "playing" && state !== "ready")) return;
    try {
      const res = await apiRequest("/powerup/use", "POST", { type });
      if (!res.ok) return;
      applyServerState(res.state);
    } catch (e) {
      inventory[type] = Math.max(0, inventory[type] - 1);
      syncPowerupButtons();
    }

    let feedback = "";
    if (type === "boost") {
      boostTime = 6;
      feedback = "Speed Boost active for 6 seconds!";
    }
    if (type === "pass") {
      passTime = 4;
      feedback = "Candy Cane Pass active for 4 seconds!";
    }
    if (type === "bomb") {
      const cleared = obstacles.filter((obstacle) => obstacle.x + obstacle.width > santa.x).length;
      obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width <= santa.x);
      updateScore(score + cleared);
      feedback = cleared ? `Bomb cleared ${cleared} obstacle${cleared === 1 ? "" : "s"}!` : "Bomb used; no obstacles were ahead.";
      while (obstacles.length < 2) {
        const last = obstacles[obstacles.length - 1];
        addObstacle(last ? last.x + 320 : WORLD.width + 90);
      }
    }
    if (type === "skip") {
      updateScore(getLevel() * OBSTACLES_PER_LEVEL);
      obstacles = [];
      addObstacle(WORLD.width + 90);
      addObstacle(WORLD.width + 410);
      feedback = `Skipped ahead to Level ${getLevel()}!`;
    }
    showPowerupFeedback(feedback);
  }

  function showMenu() {
    state = "menu";
    stopMusic();
    hud.hidden = true;
    giftCounter.hidden = true;
    powerupControls.hidden = true;
    readyHint.hidden = true;
    overScreen.hidden = true;
    shopScreen.hidden = true;
    menuScreen.hidden = false;
    document.getElementById("menu-best").textContent = String(highScore);
    syncShopPoints();
  }

  function showShop() {
    state = "menu";
    hud.hidden = true;
    giftCounter.hidden = true;
    readyHint.hidden = true;
    menuScreen.hidden = true;
    overScreen.hidden = true;
    shopScreen.hidden = false;
    document.getElementById("shop-message").textContent = "";
    syncShopPoints();
  }

  function startGame() {
    getAudioContext();
    state = "ready";
    score = 0;
    giftCount = 0;
    frame = 0;
    worldOffset = 0;
    musicStep = 0;
    boostTime = 0;
    passTime = 0;
    advanceBackground();
    santa = { x: 235, y: 265, velocity: 0, rotation: 0 };
    obstacles = [];
    obstacleNumber = 0;
    scoreNode.textContent = "0";
    updateLevel();
    updateGifts(0);
    menuScreen.hidden = true;
    shopScreen.hidden = true;
    overScreen.hidden = true;
    hud.hidden = false;
    readyHint.hidden = false;
    powerupFeedback.hidden = true;
    if (powerupFeedbackTimer !== null) {
      window.clearTimeout(powerupFeedbackTimer);
      powerupFeedbackTimer = null;
    }
    syncShopPoints();
    syncPowerupButtons();
    startMusic();
    addObstacle(WORLD.width + 90);
    addObstacle(WORLD.width + 410);
  }

  function beginFlight() {
    if (state !== "ready") return;
    state = "playing";
    updateGifts(giftCount);
    readyHint.hidden = true;
    syncPowerupButtons();
  }

  function flap() {
    if (state === "ready") beginFlight();
    if (state !== "playing") return;
    santa.velocity = boostTime > 0 ? -540 : -430;
    playEffect("flap");
  }

  async function endGame() {
    if (state !== "playing") return;
    state = "over";
    stopMusic();
    updateGifts(giftCount);
    readyHint.hidden = true;
    powerupControls.hidden = true;
    playEffect("crash");

    document.getElementById("final-score").textContent = String(score);
    document.getElementById("high-score").textContent = String(highScore);
    overScreen.hidden = false;

    try {
      const updated = await apiRequest("/run", "POST", {
        score,
        giftsCollected: giftCount
      });
      applyServerState(updated);
    } catch (e) {
      console.warn("Could not save run result:", e);
    }
  }

  function addObstacle(x) {
    const gap = 174;
    const topHeight = 75 + Math.random() * 190;
    const hasGift = obstacleNumber % 2 === 1;
    obstacleNumber += 1;
    obstacles.push({
      x,
      width: 82,
      top: topHeight,
      bottom: topHeight + gap,
      passed: false,
      hasGift,
      giftPhase: Math.random() * Math.PI * 2,
      giftTaken: !hasGift
    });
  }

  function getGiftPosition(obstacle) {
    return {
      x: obstacle.x + obstacle.width + 34,
      y: (obstacle.top + obstacle.bottom) / 2 + Math.sin(frame * 5 + obstacle.giftPhase) * 4
    };
  }

  function collectGift() {
    updateGifts(giftCount + 1);
    shopPoints += 1;
    syncShopPoints();
    playEffect("gift");
  }

  function tick(delta) {
    if (state !== "playing") return;
    frame += delta;
    boostTime = Math.max(0, boostTime - delta);
    passTime = Math.max(0, passTime - delta);
    worldOffset += delta * 45;
    santa.velocity += (boostTime > 0 ? 1050 : 1350) * delta;
    santa.y += santa.velocity * delta;
    santa.rotation = Math.min(1.05, Math.max(-0.55, santa.velocity / 650));

    for (const obstacle of obstacles) {
      obstacle.x -= (boostTime > 0 ? 320 : 235) * delta;
      const birdLeft = santa.x - 25;
      const birdRight = santa.x + 25;
      const birdTop = santa.y - 20;
      const birdBottom = santa.y + 20;
      const overlapsX = birdRight > obstacle.x && birdLeft < obstacle.x + obstacle.width;
      if (passTime <= 0 && overlapsX && (birdTop < obstacle.top || birdBottom > obstacle.bottom)) endGame();

      if (!obstacle.passed && obstacle.x + obstacle.width < santa.x) {
        obstacle.passed = true;
        updateScore(score + 1);
      }

      const giftPosition = getGiftPosition(obstacle);
      const touchesGift = Math.abs(giftPosition.x - santa.x) < 40 && Math.abs(giftPosition.y - santa.y) < 30;
      if (obstacle.hasGift && !obstacle.giftTaken && touchesGift) {
        obstacle.giftTaken = true;
        collectGift();
      }
    }

    obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > -10);
    if (obstacles.length < 3) {
      const last = obstacles[obstacles.length - 1];
      addObstacle(last ? last.x + 320 : WORLD.width);
    }

    if (santa.y < 8 || santa.y + 22 > WORLD.ground) endGame();
  }

  function drawBackground() {
    const scene = backgroundScene;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    if (scene === 0) {
      sky.addColorStop(0, "#448fbe");
      sky.addColorStop(0.72, "#b8e3f5");
      sky.addColorStop(1, "#f5fcff");
    } else if (scene === 1) {
      sky.addColorStop(0, "#142d5b");
      sky.addColorStop(0.7, "#7b5890");
      sky.addColorStop(1, "#ffc98c");
    } else {
      sky.addColorStop(0, "#e78968");
      sky.addColorStop(0.58, "#ffd695");
      sky.addColorStop(1, "#fff1c8");
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    if (scene === 0) {
      ctx.fillStyle = "#fff8d8";
      ctx.beginPath();
      ctx.arc(790, 105, 38, 0, Math.PI * 2);
      ctx.fill();
      drawHill(0.12, 340, 70, "#8ac1de");
      ctx.fillStyle = "#eaf7fc";
      for (let x = -100; x < WORLD.width + 200; x += 330) {
        const peakX = x - (worldOffset * 0.18) % 330;
        ctx.beginPath();
        ctx.moveTo(peakX, 365);
        ctx.lineTo(peakX + 145, 138 + (x % 3) * 16);
        ctx.lineTo(peakX + 300, 365);
        ctx.lineTo(peakX + 214, 343);
        ctx.lineTo(peakX + 145, 365);
        ctx.lineTo(peakX + 88, 339);
        ctx.closePath();
        ctx.fill();
      }
      drawPineLine();
    } else if (scene === 1) {
      ctx.fillStyle = "#ffd88b";
      ctx.beginPath();
      ctx.arc(780, 160, 44, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 13; i += 1) {
        const x = i * 86 - (worldOffset * 0.45) % 86;
        const height = 100 + (i * 47) % 95;
        ctx.fillStyle = i % 2 ? "#354267" : "#293957";
        ctx.fillRect(x, WORLD.ground - height, 74, height);
        ctx.fillStyle = "#ffe5a0";
        for (let y = WORLD.ground - height + 18; y < WORLD.ground - 12; y += 24) {
          ctx.fillRect(x + 13, y, 7, 9);
          ctx.fillRect(x + 48, y, 7, 9);
        }
        ctx.fillStyle = "#308666";
        ctx.beginPath();
        ctx.moveTo(x + 37, WORLD.ground - height - 48);
        ctx.lineTo(x + 9, WORLD.ground - height + 4);
        ctx.lineTo(x + 65, WORLD.ground - height + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f4d36f";
        ctx.beginPath();
        ctx.arc(x + 37, WORLD.ground - height - 48, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "#ffe7a0";
      ctx.beginPath();
      ctx.arc(735, 260, 76, 0, Math.PI * 2);
      ctx.fill();
      drawHill(0.12, 380, 50, "#d98a70");
      drawHill(0.26, 420, 38, "#a96868");
      drawPineLine();
    }

    ctx.fillStyle = "#f4fbff";
    ctx.fillRect(0, WORLD.ground, WORLD.width, WORLD.height - WORLD.ground);
    ctx.fillStyle = "#d4edf7";
    ctx.fillRect(0, WORLD.ground, WORLD.width, 8);
    for (let x = -(worldOffset % 80); x < WORLD.width; x += 80) {
      ctx.fillStyle = "#d7edf5";
      ctx.fillRect(x, WORLD.ground + 23, 38, 5);
    }

    for (let i = 0; i < 32; i += 1) {
      const x = (i * 193 + frame * (18 + i % 3 * 7)) % (WORLD.width + 40);
      const y = (i * 97 + frame * (30 + i % 4 * 8)) % (WORLD.ground - 20);
      ctx.fillStyle = "#ffffffb8";
      ctx.beginPath();
      ctx.arc(WORLD.width - x, y, i % 3 === 0 ? 2.3 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHill(speed, baseY, height, color) {
    const offset = (worldOffset * speed) % WORLD.width;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, WORLD.ground);
    for (let x = -WORLD.width; x <= WORLD.width * 2; x += 80) {
      const adjustedX = x - offset;
      const y = baseY - Math.sin((x + offset) * 0.008) * height - Math.cos((x - offset) * 0.004) * height * 0.3;
      ctx.lineTo(adjustedX, y);
    }
    ctx.lineTo(WORLD.width, WORLD.ground);
    ctx.closePath();
    ctx.fill();
  }

  function drawPineLine() {
    const offset = (worldOffset * 0.65) % 150;
    for (let x = -150 - offset; x < WORLD.width + 150; x += 150) {
      const treeX = x + 24;
      ctx.fillStyle = "#327c71";
      ctx.beginPath();
      ctx.moveTo(treeX, 272);
      ctx.lineTo(treeX - 40, 350);
      ctx.lineTo(treeX + 40, 350);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(treeX, 300);
      ctx.lineTo(treeX - 48, 375);
      ctx.lineTo(treeX + 48, 375);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f5fcff";
      ctx.beginPath();
      ctx.arc(treeX - 12, 326, 4, 0, Math.PI * 2);
      ctx.arc(treeX + 13, 348, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawObstacle(obstacle) {
    const drawCandyCane = (x, y, width, height, capAtTop) => {
      if (height <= 0) return;
      const inset = 13;
      const left = x + inset;
      const caneWidth = width - inset * 2;
      const radius = Math.min(12, caneWidth / 2, height / 2);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left, y, caneWidth, height, radius);
      ctx.clip();
      ctx.fillStyle = "#fff8e9";
      ctx.fillRect(left, y, caneWidth, height);
      ctx.strokeStyle = "#d92932";
      ctx.lineWidth = 13;
      for (let stripe = -height; stripe < caneWidth + height; stripe += 27) {
        ctx.beginPath();
        ctx.moveTo(left + stripe, y + height);
        ctx.lineTo(left + stripe + height, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(left, y, caneWidth, height, radius);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#a4262d";
      ctx.stroke();

      const capY = capAtTop ? y : y + height;
      ctx.fillStyle = "#f5d477";
      ctx.fillRect(left + 3, capY - (capAtTop ? 1 : 4), caneWidth - 6, 5);
    };
    drawCandyCane(obstacle.x, 0, obstacle.width, obstacle.top, true);
    drawCandyCane(obstacle.x, obstacle.bottom, obstacle.width, WORLD.ground - obstacle.bottom, false);

    if (obstacle.hasGift && !obstacle.giftTaken) {
      const giftPosition = getGiftPosition(obstacle);
      drawGift(giftPosition.x, giftPosition.y, 29);
    }
  }

  function drawGift(x, y, size) {
    const half = size / 2;
    const top = -half * 0.55;
    const bottom = half;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#bd3033";
    ctx.strokeStyle = "#802329";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-half, top);
    ctx.lineTo(half, top);
    ctx.lineTo(half * 0.83, bottom);
    ctx.lineTo(-half * 0.83, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4ce69";
    ctx.fillRect(-half * 0.19, top, half * 0.38, bottom - top);
    ctx.fillRect(-half, top, size, half * 0.22);
    ctx.strokeStyle = "#fff0bc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-4, top - 3, 5, 3, -0.5, 0, Math.PI * 2);
    ctx.ellipse(4, top - 3, 5, 3, 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSanta() {
    ctx.save();
    ctx.translate(santa.x, santa.y);
    ctx.rotate(santa.rotation);
    const bounce = state === "playing" ? Math.sin(frame * 10) * 1.5 : 0;
    ctx.translate(0, bounce);

    ctx.strokeStyle = "#f2cb68";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-34, 15);
    ctx.quadraticCurveTo(-28, 24, 8, 21);
    ctx.quadraticCurveTo(25, 20, 27, 11);
    ctx.stroke();
    ctx.fillStyle = "#ad3031";
    ctx.strokeStyle = "#702326";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, 2);
    ctx.lineTo(24, 2);
    ctx.lineTo(17, 15);
    ctx.lineTo(-23, 15);
    ctx.quadraticCurveTo(-37, 13, -34, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#efc45c";
    ctx.fillRect(-27, 5, 44, 3);

    ctx.fillStyle = "#d83e3e";
    ctx.beginPath();
    ctx.ellipse(-4, -1, 13, 14, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f1bd96";
    ctx.beginPath();
    ctx.arc(2, -15, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(2, -11, 6, 0, Math.PI);
    ctx.fill();
    ctx.fillRect(-7, -22, 18, 4);
    ctx.fillStyle = "#e44945";
    ctx.beginPath();
    ctx.moveTo(-7, -23);
    ctx.quadraticCurveTo(-5, -36, 8, -29);
    ctx.lineTo(12, -23);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(11, -28, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#9c603c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(23, 5);
    ctx.lineTo(35, -1);
    ctx.moveTo(34, 0);
    ctx.lineTo(37, -9);
    ctx.moveTo(36, -4);
    ctx.lineTo(42, -10);
    ctx.stroke();
    ctx.fillStyle = "#a96c45";
    ctx.beginPath();
    ctx.ellipse(40, 1, 8, 5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(45, -5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e44a45";
    ctx.beginPath();
    ctx.arc(49, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#70492f";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(39, 4);
    ctx.lineTo(37, 11);
    ctx.moveTo(44, 4);
    ctx.lineTo(45, 11);
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    drawBackground();
    for (const obstacle of obstacles) drawObstacle(obstacle);
    if (state === "playing" || state === "over") drawSanta();
    else {
      const floatY = Math.sin(performance.now() / 450) * 8;
      santa.y = 270 + floatY;
      drawSanta();
    }
  }

  function loop(timestamp) {
    const delta = Math.min((timestamp - (lastTime || timestamp)) / 1000, 0.04);
    lastTime = timestamp;
    tick(delta);
    render();
    requestAnimationFrame(loop);
  }

  function handleInput(event) {
    if (event.type === "keydown") {
      if (event.code !== "Space" && event.code !== "ArrowUp") return;
      event.preventDefault();
    }
    if (state === "ready" || state === "playing") flap();
  }

  document.getElementById("start-button").addEventListener("click", startGame);
  document.getElementById("shop-button").addEventListener("click", showShop);
  document.getElementById("shop-back-button").addEventListener("click", showMenu);
  document.querySelectorAll("[data-buy]").forEach((button) => {
    button.addEventListener("click", () => buyPowerup(button.dataset.buy));
  });
  document.getElementById("restart-button").addEventListener("click", startGame);
  document.getElementById("main-menu-button").addEventListener("click", showMenu);
  document.getElementById("music-toggle").addEventListener("click", () => setSound("music", !musicEnabled));
  document.getElementById("sfx-toggle").addEventListener("click", () => setSound("sfx", !sfxEnabled));
  document.getElementById("menu-sound-button").addEventListener("click", () => {
    const nextEnabled = !(musicEnabled || sfxEnabled);
    setSound("music", nextEnabled);
    setSound("sfx", nextEnabled);
  });
  canvas.addEventListener("pointerdown", handleInput);
  window.addEventListener("keydown", handleInput);

  syncAudioButtons();
  syncShopPoints();
  syncPowerupButtons();
  updateLevel();
  loadInitialState();
  requestAnimationFrame(loop);
})();
