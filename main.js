/* MAX THEFT AUTO — main loop: city open world, on-foot mode, peds, wanted level, jobs, 360° camera, ignition, minimap */
(function () {
  'use strict';

  const HD = window.HD;
  const M = HD.Math;
  const W = HD.World;

  const FIXED_DT = 1 / 120;
  const STORE_KEY = 'max_theft_auto_save_v1';
  const BUILD_STAMP = 'MAX THEFT AUTO • City build v1.0';

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      bestRaceSec: null,
      bestChain: 0,
      trapBests: {},
      quality: 'high',
      reducedMotion: false,
      muted: false,
      todIndex: 0,
      carIndex: 0,
      cash: 0
    };
  }
  function writeSave(save) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  const save = loadSave();
  if (typeof save.cash !== 'number') save.cash = 0;

  // DOM refs
  const canvas = document.getElementById('game-canvas');
  const titleOverlay = document.getElementById('title-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const btnPlay = document.getElementById('btn-play');
  const btnResume = document.getElementById('btn-resume');
  const btnResetCar = document.getElementById('btn-reset-car');

  const btnIgnition = document.getElementById('btn-ignition');
  const ignText = document.getElementById('ign-text');
  const btnFull = document.getElementById('btn-full');

  const speedVal = document.getElementById('speed-val');
  const gearVal = document.getElementById('gear-val');
  const rpmArc = document.getElementById('rpm-arc');
  const boostFill = document.getElementById('boost-fill');
  const surfaceTag = document.getElementById('surface-tag');
  const carBadge = document.getElementById('car-badge');
  const skillBox = document.getElementById('skill-box');
  const skillLabel = document.getElementById('skill-label');
  const skillPoints = document.getElementById('skill-points');
  const skillMult = document.getElementById('skill-mult');
  const skillBar = document.getElementById('skill-bar');
  const banner = document.getElementById('event-banner');
  const bannerTitle = document.getElementById('banner-title');
  const bannerSub = document.getElementById('banner-sub');
  const raceHud = document.getElementById('race-hud');
  const raceCpText = document.getElementById('race-cp');
  const raceTimeText = document.getElementById('race-time');
  const minimapCanvas = document.getElementById('minimap');
  const mmCtx = minimapCanvas.getContext('2d');
  const fpsTag = document.getElementById('fps-tag');
  const speedLinesEl = document.getElementById('speed-lines');
  const wantedEl = document.getElementById('wanted-stars');
  const cashEl = document.getElementById('cash-val');
  const missionHud = document.getElementById('mission-hud');
  const missionLabel = document.getElementById('mission-label');
  const missionTime = document.getElementById('mission-time');
  const btnExit = document.getElementById('btn-exit');
  const btnJob = document.getElementById('btn-job');
  const stampEl = document.getElementById('build-stamp');

  const btnCam = document.getElementById('btn-cam');
  const btnTod = document.getElementById('btn-tod');
  const btnCar = document.getElementById('btn-car');
  const btnRace = document.getElementById('btn-race');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const btnLights = document.getElementById('btn-lights');
  const btnQuality = document.getElementById('btn-quality');
  const btnMotion = document.getElementById('btn-motion');

  if (stampEl) stampEl.textContent = BUILD_STAMP;

  // Initialize Three.js Renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdcc09b);
  scene.fog = new THREE.Fog(0xdcc09b, 380, 2250);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.3, 4000);

  const hemiLight = new THREE.HemisphereLight(0x86c0f5, 0x6b583d, 1.25);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffd79e, 2.55);
  sunLight.position.set(260, 96, 175);
  sunLight.castShadow = true;
  const isMobileGPU = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  const shRes = isMobileGPU ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shRes, shRes);
  const shDist = 92;
  sunLight.shadow.camera.left = -shDist;
  sunLight.shadow.camera.right = shDist;
  sunLight.shadow.camera.top = shDist;
  sunLight.shadow.camera.bottom = -shDist;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Build the Indian city open world
  const world = HD.WorldBuilder.buildWorld(scene);
  let todIndex = save.todIndex || 0;
  let currentTod = world.applyTimeOfDay(todIndex, scene, renderer, sunLight, hemiLight);
  let headlightsManual = null;

  // Player car (BMW M4 Competition by default)
  let carIndex = (save.carIndex || 0) % HD.Cars.PRESETS.length;
  let playerMesh = HD.Cars.createCarMesh(HD.Cars.PRESETS[carIndex], { isTraffic: false });
  scene.add(playerMesh.root);

  const physics = new HD.CarPhysics(HD.Cars.PRESETS[carIndex]);
  const SPAWN = W.SPAWN;
  physics.reset(SPAWN.x, SPAWN.z, SPAWN.yaw);

  // Pedestrians, police and jobs
  const peds = HD.Peds.buildPeds(scene);
  const police = HD.Police.buildPolice(scene);
  const humanoid = HD.Peds.createHumanoid(scene, { cloth: 0x1d3557, pants: 0x2b2f3a, skin: 0xc68642, hair: 0x14110f });
  humanoid.setVisible(false);
  const missions = HD.Missions.buildMissions(scene, {
    onBanner: function (t, s, d) { showBanner(t, s, d); },
    onCash: function (n) { addCash(n); },
    onWanted: function (n) { police.addWanted(n); },
    onStartRace: function () { startRace(); },
    onFail: function () {}
  });

  function applyQuality(q) {
    save.quality = q;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'lite') {
      renderer.setPixelRatio(Math.min(dpr, 1.0));
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    } else if (q === 'balanced') {
      renderer.setPixelRatio(Math.min(dpr, 1.35));
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
    } else {
      renderer.setPixelRatio(Math.min(dpr, 1.75));
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
    }
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (btnQuality) btnQuality.textContent = 'Quality: ' + q.charAt(0).toUpperCase() + q.slice(1);
    writeSave(save);
  }
  applyQuality(save.quality || 'high');
  HD.Audio.setMuted(!!save.muted);

  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  window.addEventListener('resize', onResize);

  function toggleFullscreen() {
    const docEl = document.documentElement;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(docEl)).then(function () {
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(function () {});
          }
        }).catch(function () {});
      }
    } else {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) Promise.resolve(ex.call(document)).catch(function () {});
    }
  }
  function updateFsButton() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    btnFull.textContent = fsEl ? '✕' : '⛶';
  }
  document.addEventListener('fullscreenchange', updateFsButton);
  document.addEventListener('webkitfullscreenchange', updateFsButton);
  btnFull.addEventListener('click', function (ev) { ev.stopPropagation(); toggleFullscreen(); });

  // Particle Pool
  const MAX_PARTICLES = 180;
  const partGeo = new THREE.PlaneGeometry(1, 1);
  const partSprite = HD.Textures.createSoftSprite();
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: partSprite, transparent: true, opacity: 0, depthWrite: false, color: 0xffffff });
    const m = new THREE.Mesh(partGeo, mat);
    m.visible = false;
    scene.add(m);
    particles.push({ mesh: m, mat: mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, grow: 1, active: false });
  }
  let pCursor = 0;
  function spawnParticle(x, y, z, vx, vy, vz, size, colorHex, maxLife, grow) {
    const pt = particles[pCursor];
    pCursor = (pCursor + 1) % MAX_PARTICLES;
    pt.active = true; pt.life = 0; pt.maxLife = maxLife;
    pt.vx = vx; pt.vy = vy; pt.vz = vz; pt.grow = grow || 2.0;
    pt.mesh.position.set(x, y, z); pt.mesh.scale.setScalar(size);
    pt.mat.color.setHex(colorHex); pt.mat.opacity = 0.58; pt.mesh.visible = true;
  }

  // Skid Marks Pool
  const MAX_SKIDS = 280;
  const skidGeo = new THREE.PlaneGeometry(0.36, 1.45);
  skidGeo.rotateX(-Math.PI * 0.5);
  const skidMatDark = new THREE.MeshBasicMaterial({ color: 0x111216, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const skidMatDirt = new THREE.MeshBasicMaterial({ color: 0x5c3f24, transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const skids = [];
  for (let i = 0; i < MAX_SKIDS; i++) {
    const m = new THREE.Mesh(skidGeo, skidMatDark);
    m.visible = false;
    scene.add(m);
    skids.push(m);
  }
  let skidCursor = 0, lastSkidX = 0, lastSkidZ = 0;
  function dropSkid(x, y, z, yaw, pitch, roll, isDirt) {
    const m = skids[skidCursor];
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
    m.material = isDirt ? skidMatDirt : skidMatDark;
    m.position.set(x, y + 0.025, z);
    m.rotation.order = 'YXZ';
    m.rotation.set(pitch, yaw, roll);
    m.visible = true;
  }

  // Input State
  const keys = {};
  const touchState = { left: false, right: false, gas: false, brake: false, handbrake: false, boost: false };
  let steerSmoothed = 0;
  let gasHintCooldown = 0;

  let started = false;
  let paused = false;
  let camMode = 0; // 0 = Chase, 1 = Far, 2 = Hood
  let camYaw = SPAWN.yaw;
  let camPos = new THREE.Vector3(SPAWN.x - 10, 4, SPAWN.z);
  let camShake = 0;

  // On-foot state
  let onFoot = false;
  const foot = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0 };

  // 360° Free Orbit Drag Camera state
  let orbitActive = false;
  let orbitPointerId = null;
  let orbitLastX = 0, orbitLastY = 0;
  let orbitYawOffset = 0;
  let orbitPitchOffset = 0;
  let orbitIdleTimer = 0;

  canvas.addEventListener('pointerdown', function (e) {
    if (orbitPointerId !== null) return;
    HD.Audio.unlock();
    orbitActive = true;
    orbitPointerId = e.pointerId;
    orbitLastX = e.clientX;
    orbitLastY = e.clientY;
    orbitIdleTimer = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!orbitActive || e.pointerId !== orbitPointerId) return;
    const dx = e.clientX - orbitLastX;
    const dy = e.clientY - orbitLastY;
    orbitLastX = e.clientX;
    orbitLastY = e.clientY;
    orbitYawOffset -= dx * 0.0085;
    orbitPitchOffset = M.clamp(orbitPitchOffset + dy * 0.0055, -0.22, 0.85);
    orbitIdleTimer = 0;
  });
  function endOrbit(e) {
    if (e.pointerId === orbitPointerId) {
      orbitActive = false;
      orbitPointerId = null;
    }
  }
  canvas.addEventListener('pointerup', endOrbit);
  canvas.addEventListener('pointercancel', endOrbit);

  // Race / Event State
  let raceActive = false, raceCpIdx = 0, raceElapsed = 0, bannerTimer = 0;
  const trapCooldowns = {};
  let driftZoneActive = null, driftZoneScore = 0;

  function showBanner(title, sub, duration) {
    bannerTitle.textContent = title;
    bannerSub.textContent = sub || '';
    banner.classList.add('show');
    bannerTimer = duration || 2.4;
  }

  function formatTime(sec) {
    if (sec === null || sec === undefined) return '--:--.--';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60), cs = Math.floor((sec % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  }

  function addCash(n) {
    save.cash = (save.cash || 0) + n;
    writeSave(save);
    if (cashEl) cashEl.textContent = '₹' + save.cash.toLocaleString('en-IN');
  }
  if (cashEl) cashEl.textContent = '₹' + (save.cash || 0).toLocaleString('en-IN');

  function syncIgnitionUI() {
    if (physics.engineOn) {
      btnIgnition.classList.add('on');
      btnIgnition.classList.remove('off');
      ignText.textContent = 'STOP';
    } else {
      btnIgnition.classList.remove('on');
      btnIgnition.classList.add('off');
      ignText.textContent = 'START';
    }
  }

  function toggleIgnition() {
    HD.Audio.unlock();
    if (onFoot) { showBanner('ON FOOT', 'Press G to get back in the car', 1.6); return; }
    if (!physics.engineOn) {
      physics.startEngine();
      HD.Audio.playEngineStart();
      showBanner('ENGINE STARTED', physics.preset.name.toUpperCase() + ' Ready!', 1.8);
    } else {
      physics.stopEngine();
      showBanner('ENGINE OFF', 'Tap START to ignite', 1.5);
    }
    syncIgnitionUI();
  }
  btnIgnition.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); toggleIgnition(); });

  // ---- ON FOOT ----
  function toggleExit() {
    if (!started) return;
    if (!onFoot) {
      if (physics.speedKmh > 14) { showBanner('TOO FAST', 'Slow down before stepping out', 1.5); return; }
      onFoot = true;
      const rx = Math.cos(physics.yaw), rz = -Math.sin(physics.yaw);
      foot.x = physics.x + rx * 2.4;
      foot.z = physics.z + rz * 2.4;
      foot.yaw = physics.yaw;
      foot.speed = 0; foot.vx = 0; foot.vz = 0;
      foot.y = W.getGroundInfo(foot.x, foot.z, false).height;
      physics.stopEngine();
      physics.vx = 0; physics.vz = 0; physics.speed = 0; physics.speedKmh = 0;
      syncIgnitionUI();
      humanoid.setVisible(true);
      document.body.classList.add('on-foot');
      if (btnExit) btnExit.textContent = 'ENTER';
      showBanner('ON FOOT', 'WASD walk • Shift run • G to enter the car', 2.4);
    } else {
      const d = Math.hypot(foot.x - physics.x, foot.z - physics.z);
      if (d > 5.0) { showBanner('TOO FAR', 'Walk back to your car', 1.4); return; }
      onFoot = false;
      humanoid.setVisible(false);
      document.body.classList.remove('on-foot');
      if (btnExit) btnExit.textContent = 'EXIT';
      showBanner('BACK IN THE CAR', 'Tap START (or press E) to drive', 1.8);
    }
  }
  if (btnExit) btnExit.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); toggleExit(); });

  function resolveFootCollision() {
    const r = 0.45;
    const cols = W.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.type === 'circle') {
        const dx = foot.x - c.x, dz = foot.z - c.z;
        const minD = c.r + r;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          foot.x = c.x + (dx / d) * minD;
          foot.z = c.z + (dz / d) * minD;
        }
      } else {
        const dx = foot.x - c.x, dz = foot.z - c.z;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const clx = M.clamp(lx, -c.hw, c.hw);
        const clz = M.clamp(lz, -c.hd, c.hd);
        const ex = lx - clx, ez = lz - clz;
        const dSq = ex * ex + ez * ez;
        if (dSq < r * r) {
          const d = Math.sqrt(dSq) || 0.001;
          const lnx = d > 0.002 ? ex / d : (Math.abs(lx) > Math.abs(lz) ? Math.sign(lx) : 0);
          const lnz = d > 0.002 ? ez / d : (Math.abs(lx) > Math.abs(lz) ? 0 : Math.sign(lz));
          const push = r - d;
          const wc = Math.cos(c.yaw), ws = Math.sin(c.yaw);
          foot.x += (lnx * wc + lnz * ws) * push;
          foot.z += (-lnx * ws + lnz * wc) * push;
        }
      }
    }
  }

  function updateFoot(dt) {
    const fwdIn = ((keys['KeyW'] || keys['ArrowUp'] || touchState.gas) ? 1 : 0) - ((keys['KeyS'] || keys['ArrowDown'] || touchState.brake) ? 1 : 0);
    const strafeIn = ((keys['KeyD'] || keys['ArrowRight'] || touchState.right) ? 1 : 0) - ((keys['KeyA'] || keys['ArrowLeft'] || touchState.left) ? 1 : 0);
    const running = !!(keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyN'] || touchState.boost);
    const viewYaw = camYaw + orbitYawOffset;
    let mx = Math.sin(viewYaw) * fwdIn + Math.cos(viewYaw) * strafeIn;
    let mz = Math.cos(viewYaw) * fwdIn - Math.sin(viewYaw) * strafeIn;
    const mag = Math.hypot(mx, mz);
    const maxSpeed = running ? 6.4 : 2.9;
    if (mag > 0.01) {
      mx /= mag; mz /= mag;
      foot.yaw = M.dampAngle(foot.yaw, Math.atan2(mx, mz), 12, dt);
      foot.speed = M.damp(foot.speed, maxSpeed, 10, dt);
    } else {
      foot.speed = M.damp(foot.speed, 0, 12, dt);
    }
    foot.vx = Math.sin(foot.yaw) * foot.speed;
    foot.vz = Math.cos(foot.yaw) * foot.speed;
    foot.x += foot.vx * dt;
    foot.z += foot.vz * dt;
    resolveFootCollision();
    foot.y = W.getGroundInfo(foot.x, foot.z, false).height;
    humanoid.setPose(foot.x, foot.y, foot.z, foot.yaw, foot.speed, dt);
  }

  // ---- JOBS ----
  function startJob() {
    if (onFoot) { showBanner('GET IN A CAR', 'Press G to enter your car first', 1.6); return; }
    if (missions.current()) {
      showBanner('JOB IN PROGRESS', missions.current().title, 1.6);
      return;
    }
    missions.start('auto');
  }
  if (btnJob) btnJob.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); startJob(); });

  function startRace() {
    raceActive = true;
    raceCpIdx = 0;
    raceElapsed = 0;
    world.resetDestructibles();
    physics.reset(SPAWN.x, SPAWN.z, SPAWN.yaw);
    onFoot = false;
    humanoid.setVisible(false);
    document.body.classList.remove('on-foot');
    if (btnExit) btnExit.textContent = 'EXIT';
    if (!physics.engineOn) {
      physics.startEngine();
      HD.Audio.playEngineStart();
      syncIgnitionUI();
    }
    camYaw = SPAWN.yaw;
    orbitYawOffset = 0;
    orbitPitchOffset = 0;
    raceHud.classList.add('active');
    updateRaceBeacon();
    showBanner('RING ROAD SPRINT', `${W.raceCheckpoints.length} Checkpoints — GO!`, 2.4);
    HD.Audio.playChime('trap');
  }

  function updateRaceBeacon() {
    if (!raceActive) { world.cpBeacon.visible = false; return; }
    const cp = W.raceCheckpoints[raceCpIdx];
    world.cpBeacon.visible = true;
    world.cpBeacon.position.set(cp.x, cp.y, cp.z);
    world.cpBeacon.rotation.y = cp.yaw;
  }

  function cycleCar() {
    carIndex = (carIndex + 1) % HD.Cars.PRESETS.length;
    save.carIndex = carIndex; writeSave(save);
    const preset = HD.Cars.PRESETS[carIndex];
    playerMesh.disposed = true;
    scene.remove(playerMesh.root);
    playerMesh = HD.Cars.createCarMesh(preset, { isTraffic: false });
    scene.add(playerMesh.root);
    physics.setPreset(preset);
    carBadge.textContent = preset.name;
    showBanner(preset.name.toUpperCase(), preset.tag + ' • Top ' + preset.topSpeedKmh + ' km/h', 2.0);
  }

  function cycleTod() {
    todIndex = (todIndex + 1) % world.TOD_PRESETS.length;
    save.todIndex = todIndex; writeSave(save);
    currentTod = world.applyTimeOfDay(todIndex, scene, renderer, sunLight, hemiLight);
    btnTod.textContent = "Sky: " + currentTod.name;
    showBanner(currentTod.name.toUpperCase(), 'Time of Day Updated', 1.5);
  }

  function togglePause(force) {
    if (!started) return;
    paused = (typeof force === 'boolean') ? force : !paused;
    pauseOverlay.classList.toggle('show', paused);
    btnPause.textContent = paused ? '✕' : '☰';
  }

  function toggleMute() {
    save.muted = !save.muted;
    HD.Audio.setMuted(save.muted);
    btnMute.textContent = save.muted ? 'Sound: Off' : 'Sound: On';
    writeSave(save);
  }

  function toggleMotion() {
    save.reducedMotion = !save.reducedMotion;
    btnMotion.textContent = save.reducedMotion ? 'Motion: Reduced' : 'Motion: Full';
    writeSave(save);
  }

  function resetCar() {
    onFoot = false;
    humanoid.setVisible(false);
    document.body.classList.remove('on-foot');
    if (btnExit) btnExit.textContent = 'EXIT';
    if (raceActive) {
      const prevIdx = (raceCpIdx - 1 + W.raceCheckpoints.length) % W.raceCheckpoints.length;
      const cp = raceCpIdx === 0 ? SPAWN : W.raceCheckpoints[prevIdx];
      physics.reset(cp.x, cp.z, cp.yaw !== undefined ? cp.yaw : SPAWN.yaw);
    } else {
      const nr = W.queryNearestRoad(physics.x, physics.z);
      if (nr && nr.dist < 280) {
        const rp = nr.road.pts[nr.idx];
        physics.reset(rp.x, rp.z, Math.atan2(rp.tx, rp.tz));
      } else {
        physics.reset(SPAWN.x, SPAWN.z, SPAWN.yaw);
      }
    }
    camYaw = physics.yaw;
    orbitYawOffset = 0;
    syncIgnitionUI();
    showBanner('CAR RESET', 'Back on the road', 1.3);
  }

  // Keyboard Events
  window.addEventListener('keydown', function (e) {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    HD.Audio.unlock();
    keys[code] = true;
    if (!started && (code === 'Enter' || code === 'Space')) { beginGame(); return; }
    if (e.repeat) return;
    if (code === 'KeyE') toggleIgnition();
    else if (code === 'KeyG') toggleExit();
    else if (code === 'KeyJ') startJob();
    else if (code === 'KeyC') { camMode = (camMode + 1) % 3; btnCam.textContent = ['Chase', 'Far', 'Hood'][camMode]; orbitYawOffset = 0; }
    else if (code === 'KeyT') cycleTod();
    else if (code === 'KeyV') cycleCar();
    else if (code === 'KeyF') startRace();
    else if (code === 'KeyR') resetCar();
    else if (code === 'KeyM') toggleMute();
    else if (code === 'KeyL') {
      headlightsManual = headlightsManual === null ? !currentTod.lampsOn : !headlightsManual;
      btnLights.textContent = headlightsManual ? 'Lights: On' : 'Lights: Off';
    } else if (code === 'Escape' || code === 'KeyP') togglePause();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  // Continuous Slide Left/Right Steering Pad
  const steerPad = document.getElementById('steer-pad');
  const btnLeft = document.getElementById('tch-left');
  const btnRight = document.getElementById('tch-right');
  let steerPointerId = null;
  function updateSteerFromX(clientX) {
    const rect = steerPad.getBoundingClientRect();
    const mid = rect.left + rect.width * 0.5;
    touchState.left = clientX < mid - 12;
    touchState.right = clientX > mid + 12;
    btnLeft.classList.toggle('pressed', touchState.left);
    btnRight.classList.toggle('pressed', touchState.right);
  }
  steerPad.addEventListener('pointerdown', function (ev) {
    ev.preventDefault(); ev.stopPropagation();
    HD.Audio.unlock();
    steerPointerId = ev.pointerId;
    try { steerPad.setPointerCapture(ev.pointerId); } catch (e) {}
    updateSteerFromX(ev.clientX);
  });
  steerPad.addEventListener('pointermove', function (ev) {
    if (ev.pointerId !== steerPointerId) return;
    ev.preventDefault(); ev.stopPropagation();
    updateSteerFromX(ev.clientX);
  });
  function clearSteer(ev) {
    if (ev.pointerId !== steerPointerId) return;
    steerPointerId = null;
    touchState.left = false; touchState.right = false;
    btnLeft.classList.remove('pressed'); btnRight.classList.remove('pressed');
  }
  steerPad.addEventListener('pointerup', clearSteer);
  steerPad.addEventListener('pointercancel', clearSteer);

  function bindHoldButton(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    const down = function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      HD.Audio.unlock();
      touchState[key] = true; el.classList.add('pressed');
      if (key === 'gas' && !physics.engineOn && !onFoot && gasHintCooldown <= 0) {
        gasHintCooldown = 2.2;
        showBanner('ENGINE IS OFF', 'Tap START button (or press E) first!', 1.8);
      }
    };
    const up = function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      touchState[key] = false; el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }
  bindHoldButton('tch-gas', 'gas');
  bindHoldButton('tch-brake', 'brake');
  bindHoldButton('tch-drift', 'handbrake');
  bindHoldButton('tch-boost', 'boost');

  const hasTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (hasTouch) document.body.classList.add('touch-device');

  function beginGame() {
    HD.Audio.unlock();
    started = true;
    titleOverlay.classList.add('hide');
    showBanner('WELCOME TO MAX CITY', 'Tap START to drive • G = step out • J = start a job', 3.6);
  }

  function fastTap(el, fn) { if (!el) return; el.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); fn(ev); }); }
  fastTap(btnPlay, beginGame);
  fastTap(btnResume, function () { togglePause(false); });
  fastTap(btnResetCar, function () { togglePause(false); resetCar(); });
  fastTap(btnCam, function () {
    camMode = (camMode + 1) % 3;
    btnCam.textContent = ['Chase', 'Far', 'Hood'][camMode];
    orbitYawOffset = 0;
  });
  fastTap(btnTod, cycleTod);
  fastTap(btnCar, cycleCar);
  fastTap(btnRace, function () { togglePause(false); startRace(); });
  fastTap(btnMute, toggleMute);
  fastTap(btnPause, function () { togglePause(); });
  fastTap(btnLights, function () {
    headlightsManual = headlightsManual === null ? !currentTod.lampsOn : !headlightsManual;
    btnLights.textContent = headlightsManual ? 'Lights: On' : 'Lights: Off';
  });
  fastTap(btnQuality, function () {
    const order = ['high', 'balanced', 'lite'];
    applyQuality(order[(order.indexOf(save.quality) + 1) % order.length]);
  });
  fastTap(btnMotion, toggleMotion);

  carBadge.textContent = HD.Cars.PRESETS[carIndex].name;
  btnTod.textContent = "Sky: " + currentTod.name;
  btnCam.textContent = 'Cam';
  btnMute.textContent = save.muted ? 'Sound: Off' : 'Sound: On';
  btnMotion.textContent = save.reducedMotion ? 'Motion: Reduced' : 'Motion: Full';
  syncIgnitionUI();

  // ---- GTA-STYLE RADAR MINIMAP (zoomed window around the player) ----
  const mmSize = minimapCanvas.width;
  const MM_WORLD = 5000;
  const mmStatic = document.createElement('canvas');
  const MM_RES = 768;
  mmStatic.width = MM_RES; mmStatic.height = MM_RES;
  const mms = mmStatic.getContext('2d');
  const MM_SCALE = MM_RES / MM_WORLD;   // px per metre in the baked map
  function toStatic(x, z) { return [(x + MM_WORLD * 0.5) * MM_SCALE, (z + MM_WORLD * 0.5) * MM_SCALE]; }

  (function bakeMinimap() {
    mms.fillStyle = '#1b2a1c';
    mms.fillRect(0, 0, MM_RES, MM_RES);
    // Sea (south & east)
    mms.fillStyle = '#14384f';
    mms.fillRect(0, (1250 + MM_WORLD * 0.5) * MM_SCALE, MM_RES, MM_RES);
    mms.fillRect((1700 + MM_WORLD * 0.5) * MM_SCALE, (300 + MM_WORLD * 0.5) * MM_SCALE, MM_RES, MM_RES);
    // City blocks (footprint tint)
    mms.fillStyle = '#2b3038';
    for (let i = 0; i < W.cityBlocks.length; i++) {
      const b = W.cityBlocks[i];
      const p0 = toStatic(b.x0 + 8, b.z0 + 8);
      const p1 = toStatic(b.x1 - 8, b.z1 - 8);
      mms.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
    }
    // Park & fields
    mms.fillStyle = '#3d6b3a';
    const pk0 = toStatic(10, 10), pk1 = toStatic(270, 270);
    mms.fillRect(pk0[0], pk0[1], pk1[0] - pk0[0], pk1[1] - pk0[1]);
    mms.fillStyle = '#8a7a2c';
    for (let i = 0; i < W.village.fields.length; i++) {
      const f = W.village.fields[i];
      const a = toStatic(f.x - f.w / 2, f.z - f.d / 2), c = toStatic(f.x + f.w / 2, f.z + f.d / 2);
      mms.fillRect(a[0], a[1], c[0] - a[0], c[1] - a[1]);
    }
    // Buildings
    mms.fillStyle = '#454c57';
    for (let i = 0; i < W.buildings.length; i++) {
      const b = W.buildings[i];
      const a = toStatic(b.x - b.w / 2, b.z - b.d / 2), c = toStatic(b.x + b.w / 2, b.z + b.d / 2);
      mms.fillRect(a[0], a[1], Math.max(1, c[0] - a[0]), Math.max(1, c[1] - a[1]));
    }
    // Roads
    for (let r = 0; r < W.roads.length; r++) {
      const road = W.roads[r];
      const pts = road.pts;
      mms.strokeStyle = road.kind === 'dirt' ? '#8a6a3f' : '#d7d2c4';
      mms.lineWidth = Math.max(1.2, road.halfWidth * 2 * MM_SCALE);
      mms.lineCap = 'round';
      mms.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = toStatic(pts[i].x, pts[i].z);
        if (i === 0) mms.moveTo(p[0], p[1]); else mms.lineTo(p[0], p[1]);
      }
      if (road.closed) mms.closePath();
      mms.stroke();
    }
    // Landmark dots
    const dot = function (x, z, color, r) {
      const p = toStatic(x, z);
      mms.fillStyle = color;
      mms.beginPath(); mms.arc(p[0], p[1], r || 3, 0, Math.PI * 2); mms.fill();
    };
    dot(W.safehouse.x, W.safehouse.z, '#2ee6a6', 3.4);
    dot(W.policeStation.x, W.policeStation.z, '#3b82f6', 3.4);
    dot(W.temple.x, W.temple.z, '#f59e0b', 3);
    dot(W.village.temple.x, W.village.temple.z, '#f59e0b', 3);
  })();

  function drawMinimap() {
    mmCtx.clearRect(0, 0, mmSize, mmSize);
    const px = onFoot ? foot.x : physics.x;
    const pz = onFoot ? foot.z : physics.z;
    const pyaw = onFoot ? foot.yaw : physics.yaw;
    const sx = px * MM_SCALE + MM_RES * 0.5 - mmSize * 0.5;
    const sz = pz * MM_SCALE + MM_RES * 0.5 - mmSize * 0.5;

    mmCtx.save();
    mmCtx.beginPath();
    mmCtx.arc(mmSize / 2, mmSize / 2, mmSize / 2 - 1, 0, Math.PI * 2);
    mmCtx.clip();
    mmCtx.drawImage(mmStatic, sx, sz, mmSize, mmSize, 0, 0, mmSize, mmSize);

    const w2m = function (wx, wz) {
      return [(wx - px) * MM_SCALE + mmSize / 2, (wz - pz) * MM_SCALE + mmSize / 2];
    };
    // Traffic
    mmCtx.fillStyle = 'rgba(255, 224, 130, 0.9)';
    for (let i = 0; i < world.traffic.length; i++) {
      const tr = world.traffic[i];
      const p = w2m(tr.x, tr.z);
      if (p[0] < -4 || p[0] > mmSize + 4 || p[1] < -4 || p[1] > mmSize + 4) continue;
      mmCtx.beginPath(); mmCtx.arc(p[0], p[1], 1.9, 0, Math.PI * 2); mmCtx.fill();
    }
    // Cops
    mmCtx.fillStyle = '#ff3b3b';
    for (let i = 0; i < police.cars.length; i++) {
      const c = police.cars[i];
      const p = w2m(c.x, c.z);
      mmCtx.beginPath(); mmCtx.arc(p[0], p[1], 2.6, 0, Math.PI * 2); mmCtx.fill();
    }
    // Job marker
    const job = missions.current();
    if (job) {
      const t = job.stages[job.stageIndex];
      const p = w2m(t.x, t.z);
      mmCtx.strokeStyle = '#ffd400'; mmCtx.lineWidth = 2;
      mmCtx.beginPath(); mmCtx.arc(p[0], p[1], 5.5, 0, Math.PI * 2); mmCtx.stroke();
    }
    // Race checkpoint
    if (raceActive) {
      const cp = W.raceCheckpoints[raceCpIdx];
      const p = w2m(cp.x, cp.z);
      mmCtx.strokeStyle = '#ffe600'; mmCtx.lineWidth = 2;
      mmCtx.beginPath(); mmCtx.arc(p[0], p[1], 6, 0, Math.PI * 2); mmCtx.stroke();
    }
    // Player arrow
    mmCtx.save();
    mmCtx.translate(mmSize / 2, mmSize / 2);
    mmCtx.rotate(-pyaw + Math.PI);
    mmCtx.fillStyle = '#00e69a'; mmCtx.strokeStyle = '#ffffff'; mmCtx.lineWidth = 1.4;
    mmCtx.beginPath(); mmCtx.moveTo(0, -6); mmCtx.lineTo(4.2, 4.8); mmCtx.lineTo(0, 2.2); mmCtx.lineTo(-4.2, 4.8); mmCtx.closePath();
    mmCtx.fill(); mmCtx.stroke();
    mmCtx.restore();
    mmCtx.restore();
  }

  function syncCarMesh() {
    const m = playerMesh;
    m.root.position.set(physics.x, physics.y, physics.z);
    m.root.rotation.order = 'YXZ';
    m.root.rotation.y = physics.yaw;
    m.root.rotation.x = physics.pitch;
    m.root.rotation.z = physics.roll;

    m.bodyGroup.position.y = physics.bodyBounce;
    m.bodyGroup.rotation.x = physics.bodyPitch;
    m.bodyGroup.rotation.z = physics.bodyRoll;

    for (let i = 0; i < 4; i++) {
      const wh = m.wheels[i];
      wh.steerGroup.position.y = wh.baseY + physics.wheelOffsets[i];
      if (wh.front) wh.steerGroup.rotation.y = physics.steerAngle;
      wh.spinGroup.rotation.x = physics.wheelSpin;
    }

    const lightsOn = physics.engineOn && (headlightsManual !== null ? headlightsManual : currentTod.lampsOn);
    m.headlightMat.emissiveIntensity = physics.engineOn ? (lightsOn ? 2.6 : 1.0) : 0.15;
    if (m.gt3LightsMat) m.gt3LightsMat.emissiveIntensity = physics.engineOn ? (lightsOn ? 2.2 : 0.45) : 0.0;
    if (m.headSpotL) { m.headSpotL.intensity = lightsOn ? 160 : 0; m.headSpotR.intensity = lightsOn ? 160 : 0; }
    const braking = physics.brake > 0.08 || (physics.engineOn && physics.handbrake);
    m.taillightMat.emissiveIntensity = braking ? 3.2 : (physics.engineOn ? (lightsOn ? 1.25 : 0.65) : 0.12);
    if (m.brakeGlow) m.brakeGlow.intensity = braking ? 2.2 : 0;
    m.reverseMat.emissiveIntensity = physics.reverse ? 2.6 : 0;

    const fOp = physics.boostActive ? (0.65 + Math.random() * 0.35) : 0;
    m.flameMat.opacity = fOp;
    if (physics.boostActive) {
      const sc = 0.8 + Math.random() * 0.65;
      m.flames[0].scale.set(1, 1, sc); m.flames[1].scale.set(1, 1, sc);
    }

    const gY = W.getGroundInfo(physics.x, physics.z, true).height;
    const hAbove = Math.max(0, physics.y - gY);
    m.shadowPlane.position.y = -hAbove + 0.05;
    m.shadowPlane.material.opacity = M.clamp(1.0 - hAbove * 0.14, 0.18, 1.0);
    m.shadowPlane.scale.setScalar(1 + hAbove * 0.08);
  }

  // Smooth chase camera + 360° orbit drag (works in car and on foot)
  function updateCamera(dt) {
    const src = onFoot ? foot : physics;
    const sx = src.x, sy = src.y, sz = src.z, syaw = src.yaw;
    const spd = onFoot ? foot.speed * 3.6 : physics.speedKmh;

    if (!started) {
      const t = performance.now() * 0.00032 + orbitYawOffset;
      const rad = 6.9;
      const elev = M.clamp(1.78 + orbitPitchOffset * 2.5, 0.8, 4.6);
      camera.position.set(sx + Math.sin(t + 0.72) * rad, sy + elev, sz + Math.cos(t + 0.72) * rad);
      camera.fov = 50;
      camera.updateProjectionMatrix();
      camera.lookAt(sx, sy + 0.90, sz);
      if (speedLinesEl) speedLinesEl.style.opacity = '0';
      return;
    }

    if (!orbitActive) {
      orbitIdleTimer += dt;
      if (orbitIdleTimer > 2.4 && spd > 10) {
        orbitYawOffset = M.dampAngle(orbitYawOffset, 0, 2.2, dt);
        orbitPitchOffset = M.damp(orbitPitchOffset, 0, 2.2, dt);
      }
    }

    const fx = Math.sin(syaw), fz = Math.cos(syaw);
    let targetCamYaw;
    if (onFoot) {
      targetCamYaw = foot.speed > 0.4 ? foot.yaw : camYaw;
    } else {
      targetCamYaw = (physics.speedKmh > 6 && !physics.reverse)
        ? Math.atan2(physics.vx, physics.vz) * 0.30 + syaw * 0.70
        : syaw;
      if (physics.reverse) targetCamYaw = syaw + Math.PI;
    }
    camYaw = M.dampAngle(camYaw, targetCamYaw, 6.5, dt);

    const viewYaw = camYaw + orbitYawOffset;
    const cx = Math.sin(viewYaw), cz = Math.cos(viewYaw);

    let desiredPos, lookAtPos, targetFov;
    if (!onFoot && camMode === 2 && Math.abs(orbitYawOffset) < 0.08) {
      desiredPos = new THREE.Vector3(sx + fx * 0.95, sy + 1.24 + physics.bodyBounce * 0.35, sz + fz * 0.95);
      lookAtPos = new THREE.Vector3(sx + fx * 34, sy + 1.12 - physics.pitch * 10, sz + fz * 34);
      targetFov = save.reducedMotion ? 68 : 68 + M.clamp(spd / 280, 0, 1) * 18 + (physics.boostActive ? 5 : 0);
      camPos.copy(desiredPos);
    } else {
      const dist = onFoot ? 5.4 : (camMode === 1 ? 9.4 : 6.6);
      const baseH = onFoot ? 2.2 : (camMode === 1 ? 3.2 : 2.30);
      const height = M.clamp(baseH + Math.sin(orbitPitchOffset) * 3.6, 1.05, 6.4);
      const horizDist = Math.max(3.0, dist * Math.cos(orbitPitchOffset * 0.65));

      desiredPos = new THREE.Vector3(sx - cx * horizDist, sy + height, sz - cz * horizDist);
      const groundUnderCam = W.getGroundInfo(desiredPos.x, desiredPos.z, false).height + 1.10;
      if (desiredPos.y < groundUnderCam) desiredPos.y = groundUnderCam;

      const lag = orbitActive ? 18.0 : 12.5;
      camPos.x = M.damp(camPos.x, desiredPos.x, lag, dt);
      camPos.y = M.damp(camPos.y, desiredPos.y, lag, dt);
      camPos.z = M.damp(camPos.z, desiredPos.z, lag, dt);

      lookAtPos = new THREE.Vector3(
        sx + cx * (orbitActive ? 0.5 : 5.5),
        sy + (onFoot ? 1.35 : 1.08),
        sz + cz * (orbitActive ? 0.5 : 5.5)
      );
      targetFov = save.reducedMotion ? 55 : 55 + M.clamp(spd / 290, 0, 1) * 10 + (physics.boostActive ? 10 : 0);
    }

    let sxOff = 0, syOff = 0;
    if (!save.reducedMotion && camShake > 0.001) {
      sxOff = (Math.random() - 0.5) * camShake * 0.28;
      syOff = (Math.random() - 0.5) * camShake * 0.28;
      camShake = Math.max(0, camShake - dt * 3.6);
    } else {
      camShake = 0;
    }

    if (speedLinesEl) {
      if (!save.reducedMotion && (physics.boostActive || (!onFoot && physics.speedKmh > 235))) {
        const rush = (physics.boostActive ? 0.55 : 0) + M.clamp((physics.speedKmh - 235) / 110, 0, 0.45);
        speedLinesEl.style.opacity = String(M.clamp(rush * 0.75, 0, 0.78));
      } else {
        speedLinesEl.style.opacity = '0';
      }
    }

    camera.position.set(camPos.x + sxOff, camPos.y + syOff, camPos.z);
    camera.lookAt(lookAtPos);
    camera.fov = M.damp(camera.fov, targetFov, 7, dt);
    camera.updateProjectionMatrix();

    const texelSize = (shDist * 2) / shRes;
    const snapX = Math.round(sx / texelSize) * texelSize;
    const snapZ = Math.round(sz / texelSize) * texelSize;
    sunLight.target.position.set(snapX, sy, snapZ);
    const tod = world.TOD_PRESETS[todIndex % world.TOD_PRESETS.length];
    sunLight.position.set(snapX + tod.sunPos[0] * 0.42, sy + tod.sunPos[1] * 0.58, snapZ + tod.sunPos[2] * 0.42);
    world.skyDome.position.set(sx, sy, sz);
  }

  function checkWorldEvents(dt) {
    for (let i = 0; i < world.trapMeshes.length; i++) {
      const tm = world.trapMeshes[i], st = tm.trap;
      if (trapCooldowns[st.id] > 0) { trapCooldowns[st.id] -= dt; continue; }
      if (Math.hypot(physics.x - st.x, physics.z - st.z) < 12.0 && physics.speedKmh > 40) {
        trapCooldowns[st.id] = 6.0; tm.flash = 1.0;
        const kmh = Math.round(physics.speedKmh);
        const prev = save.trapBests[st.id] || 0;
        if (kmh > prev) { save.trapBests[st.id] = kmh; writeSave(save); }
        showBanner(`${st.name.toUpperCase()}: ${kmh} KM/H`, kmh > prev ? 'NEW PERSONAL BEST!' : `Best: ${prev} km/h`, 2.6);
        HD.Audio.playChime('trap');
        physics.addSkill('SPEED TRAP', kmh * 2);
      }
    }

    let insideZone = null;
    for (let i = 0; i < W.driftZones.length; i++) {
      const dz = W.driftZones[i];
      if (Math.hypot(physics.x - dz.x, physics.z - dz.z) < dz.radius) { insideZone = dz; break; }
    }
    if (insideZone) {
      if (driftZoneActive !== insideZone.id) {
        driftZoneActive = insideZone.id; driftZoneScore = 0;
        showBanner(insideZone.name.toUpperCase(), 'Slide to score drift points!', 1.8);
      }
      if (physics.grounded && physics.tireSlip > 0.25 && physics.speedKmh > 25) {
        driftZoneScore += Math.round(dt * physics.speedKmh * 6.5);
      }
    } else if (driftZoneActive) {
      if (driftZoneScore > 300) {
        showBanner('DRIFT ZONE COMPLETE', driftZoneScore.toLocaleString() + ' pts', 2.4);
        HD.Audio.playChime('bank');
      }
      driftZoneActive = null; driftZoneScore = 0;
    }

    if (raceActive) {
      raceElapsed += dt;
      const cp = W.raceCheckpoints[raceCpIdx];
      if (Math.hypot(physics.x - cp.x, physics.z - cp.z) < cp.radius) {
        raceCpIdx++;
        if (raceCpIdx >= W.raceCheckpoints.length) {
          raceActive = false; world.cpBeacon.visible = false; raceHud.classList.remove('active');
          const isPB = save.bestRaceSec === null || raceElapsed < save.bestRaceSec;
          if (isPB) { save.bestRaceSec = raceElapsed; writeSave(save); }
          showBanner('FINISH — ' + formatTime(raceElapsed), isPB ? 'NEW RECORD!' : 'Best: ' + formatTime(save.bestRaceSec), 4.0);
          HD.Audio.playChime('finish');
          missions.notifyRaceFinished();
        } else { updateRaceBeacon(); HD.Audio.playChime('trap'); }
      }
      raceCpText.textContent = `CP ${raceCpIdx + 1} / ${W.raceCheckpoints.length}`;
      raceTimeText.textContent = formatTime(raceElapsed);
    }
  }

  function updateVfx(dt) {
    const p = physics.preset;
    const fx = Math.sin(physics.yaw), fz = Math.cos(physics.yaw);
    const rx = Math.cos(physics.yaw), rz = -Math.sin(physics.yaw);
    const halfWB = p.wheelbase * 0.5, halfT = p.track * 0.5;
    const rlX = physics.x - fx * halfWB - rx * halfT, rlZ = physics.z - fz * halfWB - rz * halfT;
    const rrX = physics.x - fx * halfWB + rx * halfT, rrZ = physics.z - fz * halfWB + rz * halfT;
    const surf = physics.surface;

    if (physics.grounded && physics.speedKmh > 14) {
      const slipHigh = physics.tireSlip > 0.24 || (physics.engineOn && physics.handbrake);
      const offroadFast = surf.id !== 'ASPHALT' && surf.id !== 'PAVEMENT' && physics.speedKmh > 26;
      if (slipHigh && surf.skidPersist && Math.hypot(physics.x - lastSkidX, physics.z - lastSkidZ) > 0.85) {
        lastSkidX = physics.x; lastSkidZ = physics.z;
        dropSkid(rlX, physics.y, rlZ, physics.yaw, physics.pitch, physics.roll, surf.id !== 'ASPHALT');
        dropSkid(rrX, physics.y, rrZ, physics.yaw, physics.pitch, physics.roll, surf.id !== 'ASPHALT');
      }
      if ((slipHigh || offroadFast) && Math.random() < (slipHigh ? 0.65 : 0.34)) {
        const col = surf.id === 'ASPHALT' ? 0xdde2e8 : surf.dustColor;
        const size = surf.id === 'ASPHALT' ? 0.72 : 1.0;
        spawnParticle(rlX, physics.y + 0.26, rlZ, (Math.random() - 0.5) * 2, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 2, size, col, 0.72, 2.2);
        spawnParticle(rrX, physics.y + 0.26, rrZ, (Math.random() - 0.5) * 2, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 2, size, col, 0.72, 2.2);
      }
    }

    if (physics.waterResetEvent) {
      physics.waterResetEvent = false;
      resetCar();
      showBanner('DEEP WATER', 'Recovered back onto road', 1.9);
    }
    if (physics.collisionEvent > 0.20) {
      camShake = Math.max(camShake, physics.collisionEvent);
      HD.Audio.playImpact(physics.collisionEvent);
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = particles[i];
      if (!pt.active) continue;
      pt.life += dt;
      if (pt.life >= pt.maxLife) { pt.active = false; pt.mesh.visible = false; continue; }
      pt.mesh.position.x += pt.vx * dt; pt.mesh.position.y += pt.vy * dt; pt.mesh.position.z += pt.vz * dt;
      pt.vy *= 0.94;
      pt.mesh.quaternion.copy(camera.quaternion);
      pt.mesh.scale.addScalar(pt.grow * dt);
      pt.mat.opacity = (1 - pt.life / pt.maxLife) * 0.48;
    }
  }

  const ARC_LEN = (rpmArc && typeof rpmArc.getTotalLength === 'function') ? rpmArc.getTotalLength() : 292;
  if (rpmArc) { rpmArc.style.strokeDasharray = String(ARC_LEN); rpmArc.style.strokeDashoffset = String(ARC_LEN); }

  function updateWantedHud() {
    if (!wantedEl) return;
    const w = police.getWanted();
    let s = '';
    for (let i = 0; i < 5; i++) s += i < w ? '★' : '☆';
    wantedEl.textContent = s;
    wantedEl.classList.toggle('hot', w > 0);
  }
  updateWantedHud();

  function updateMissionHud() {
    if (!missionHud) return;
    const job = missions.current();
    if (job) {
      missionHud.classList.add('active');
      const t = job.stages[job.stageIndex];
      missionLabel.textContent = job.title.toUpperCase() + ' — ' + t.label;
      missionTime.textContent = job.kind === 'race' ? 'RACE' : Math.max(0, Math.ceil(job.timeLeft)) + 's';
    } else {
      missionHud.classList.remove('active');
    }
  }

  function updateHud(dt) {
    if (gasHintCooldown > 0) gasHintCooldown -= dt;
    speedVal.textContent = String(Math.round(onFoot ? foot.speed * 3.6 : physics.speedKmh)).padStart(3, '0');
    gearVal.textContent = onFoot ? '🚶' : (!physics.engineOn ? 'P' : (physics.gear === -1 ? 'R' : String(physics.gear)));
    const rpmNorm = M.clamp(physics.rpm / 7400, 0, 1);
    rpmArc.style.strokeDashoffset = String(ARC_LEN * (1 - rpmNorm));
    rpmArc.style.stroke = rpmNorm > 0.85 ? '#ff2f6e' : (rpmNorm > 0.68 ? '#ffb300' : '#00e5ff');
    boostFill.style.width = `${Math.round(physics.boost)}%`;
    surfaceTag.textContent = onFoot ? 'ON FOOT' : physics.surface.label.toUpperCase();

    if (physics.chainPoints >= 25) {
      skillBox.classList.add('active');
      skillLabel.textContent = driftZoneActive ? 'DRIFT • ' + driftZoneScore : physics.chainLabel;
      skillPoints.textContent = Math.round(physics.chainPoints).toLocaleString();
      skillMult.textContent = `×${physics.chainMult}`;
      skillBar.style.width = `${M.clamp((physics.chainTimer / 3.2) * 100, 0, 100)}%`;
    } else {
      skillBox.classList.remove('active');
    }

    if (physics.bankedEvent) {
      if (physics.bankedEvent.points > save.bestChain) { save.bestChain = physics.bankedEvent.points; writeSave(save); }
      showBanner(`+${physics.bankedEvent.points.toLocaleString()} BANKED`, `Best: ${save.bestChain.toLocaleString()}`, 2.0);
      HD.Audio.playChime('bank');
    } else if (physics.wreckedEvent) {
      showBanner('CHAIN LOST', 'Hard Impact', 1.4);
    }

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.remove('show');
    }
    updateWantedHud();
    updateMissionHud();
  }

  // Traffic collision list (world traffic + police cars)
  const trafficAll = [];
  function refreshTrafficList() {
    trafficAll.length = 0;
    for (let i = 0; i < world.traffic.length; i++) trafficAll.push(world.traffic[i]);
    for (let i = 0; i < police.cars.length; i++) trafficAll.push(police.cars[i]);
  }

  let lastTime = performance.now(), accum = 0, fpsFrames = 0, fpsTimer = 0, simTime = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (window.__MTA) window.__MTA.stats.frames++;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
    lastTime = now;

    fpsFrames++; fpsTimer += rawDt;
    if (fpsTimer >= 0.5) {
      fpsTag.textContent = Math.round(fpsFrames / fpsTimer) + ' FPS';
      fpsFrames = 0; fpsTimer = 0;
    }

    const wantLeft = keys['ArrowLeft'] || keys['KeyA'] || touchState.left;
    const wantRight = keys['ArrowRight'] || keys['KeyD'] || touchState.right;
    const rawSteer = (wantRight ? 1 : 0) - (wantLeft ? 1 : 0);
    steerSmoothed = M.damp(steerSmoothed, rawSteer, rawSteer !== 0 ? 24 : 28, rawDt);

    const gasKey = (keys['ArrowUp'] || keys['KeyW'] || touchState.gas) ? 1 : 0;
    if (started && !onFoot && gasKey > 0 && !physics.engineOn && gasHintCooldown <= 0) {
      gasHintCooldown = 2.2;
      showBanner('ENGINE IS OFF', 'Tap START button (or press E) first!', 1.8);
    }

    const input = {
      steer: onFoot ? 0 : steerSmoothed,
      throttle: onFoot ? 0 : gasKey,
      brake: onFoot ? 1 : ((keys['ArrowDown'] || keys['KeyS'] || touchState.brake) ? 1 : 0),
      handbrake: onFoot ? true : !!(keys['Space'] || touchState.handbrake),
      boost: onFoot ? false : !!(keys['KeyN'] || keys['ShiftLeft'] || keys['ShiftRight'] || touchState.boost),
      horn: !!keys['KeyH']
    };

    refreshTrafficList();
    const lampsOn = headlightsManual !== null ? headlightsManual : currentTod.lampsOn;

    if (started && !paused) {
      if (onFoot) {
        updateFoot(rawDt);
        world.updateWorld(simTime, rawDt, physics, lampsOn);
        HD.Audio.update({
          engineOn: false, rpm: 0, gear: 1, throttle: 0, speedKmh: 0,
          tireSlip: 0, surfaceId: 'ASPHALT', grounded: true, boostActive: false,
          horn: false, carTone: physics.preset.carTone, paused: false
        }, rawDt);
      } else {
        accum = Math.min(accum + rawDt, FIXED_DT * 10);
        let steps = 0;
        while (accum >= FIXED_DT && steps < 10) {
          physics.step(input, FIXED_DT, trafficAll, world.destructibleObjects);
          if (window.__MTA) window.__MTA.stats.steps++;
          accum -= FIXED_DT; steps++;
        }
        world.updateWorld(simTime, rawDt, physics, lampsOn);
        HD.Audio.update({
          engineOn: physics.engineOn, rpm: physics.rpm, gear: physics.gear,
          throttle: input.throttle, speedKmh: physics.speedKmh, tireSlip: physics.tireSlip,
          surfaceId: physics.surface.id, grounded: physics.grounded,
          boostActive: physics.boostActive, horn: input.horn,
          carTone: physics.preset.carTone, paused: false
        }, rawDt);
      }
      simTime += rawDt;

      // Pedestrians (react to the car)
      const pedEv = peds.update(rawDt, physics);
      if (pedEv.hits > 0) {
        police.addWanted(pedEv.hits);
        showBanner('HIT & RUN', 'Wanted level up!', 1.8);
        HD.Audio.playImpact(0.5);
      }

      // Wanted level / police chase
      const playerPos = onFoot ? foot : physics;
      const copEv = police.update(rawDt, playerPos, onFoot);
      if (copEv.busted) {
        const fine = Math.min(save.cash || 0, 1500);
        save.cash = (save.cash || 0) - fine;
        writeSave(save);
        if (cashEl) cashEl.textContent = '₹' + save.cash.toLocaleString('en-IN');
        onFoot = false;
        humanoid.setVisible(false);
        document.body.classList.remove('on-foot');
        if (btnExit) btnExit.textContent = 'EXIT';
        physics.reset(W.policeStation.x, W.policeStation.z + 40, Math.PI);
        camYaw = physics.yaw;
        showBanner('BUSTED', fine > 0 ? 'Fine paid: ₹' + fine.toLocaleString('en-IN') : 'Taken to the police station', 3.2);
      }

      // Jobs
      missions.update(rawDt, playerPos);

      updateVfx(rawDt);
      checkWorldEvents(rawDt);
    } else {
      simTime += rawDt;
      world.updateWorld(simTime, rawDt * 0.4, physics, currentTod.lampsOn);
      HD.Audio.update({ engineOn: false, rpm: 0, gear: 1, throttle: 0, speedKmh: 0, tireSlip: 0, surfaceId: 'ASPHALT', grounded: true, paused: true }, rawDt);
    }

    syncCarMesh();
    updateCamera(rawDt);
    updateHud(rawDt);
    drawMinimap();
    renderer.render(scene, camera);
  }

  function snapCamToPlayer() {
    const src = onFoot ? foot : physics;
    camYaw = src.yaw; orbitYawOffset = 0; orbitPitchOffset = 0;
    const cx = Math.sin(camYaw), cz = Math.cos(camYaw);
    const dist = onFoot ? 5.4 : 6.6;
    camPos.set(src.x - cx * dist, src.y + 2.4, src.z - cz * dist);
  }

  // Debug hook (used by the automated checks)
  window.__MTA = {
    stats: { frames: 0, steps: 0 }, physics: physics, world: world, police: police,
    peds: peds, missions: missions, foot: foot,
    get onFoot() { return onFoot; },
    teleport: function (x, z, yaw) { onFoot = false; humanoid.setVisible(false); physics.reset(x, z, yaw); snapCamToPlayer(); }
  };

  requestAnimationFrame(frame);
})();
