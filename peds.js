/* MAX THEFT AUTO — pedestrian NPCs (instanced crowd walking on footpaths, scattering from cars, knock-downs) + on-foot humanoid */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;
  const W = HD.World;

  const MAX_PEDS = 96;

  const SKIN = [0xc68642, 0x8d5524, 0xe0ac69, 0xa9713f, 0xd9a066, 0x7a4a21];
  const CLOTH = [0xff6b35, 0x2a9d8f, 0xe63946, 0xf4a261, 0x6a4c93, 0x1d3557, 0xffb703,
    0x8ecae6, 0xe76f51, 0x588157, 0xd62828, 0xf1faee, 0x457b9d, 0xf77f00];

  function sampleAt(road, dist, lateral) {
    const pts = road.pts;
    const total = pts.totalLength;
    let d = dist % total;
    if (d < 0) d += total;
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].dist <= d) lo = mid; else hi = mid - 1;
    }
    const p0 = pts[lo];
    const p1 = pts[(lo + 1) % pts.length];
    const frac = M.clamp((d - p0.dist) / Math.max(0.001, p0.segLen), 0, 1);
    const cx = M.lerp(p0.x, p1.x, frac);
    const cz = M.lerp(p0.z, p1.z, frac);
    const nx = M.lerp(p0.nx, p1.nx, frac);
    const nz = M.lerp(p0.nz, p1.nz, frac);
    const tx = M.lerp(p0.tx, p1.tx, frac);
    const tz = M.lerp(p0.tz, p1.tz, frac);
    return { x: cx + nx * lateral, z: cz + nz * lateral, y: p0.y, tx: tx, tz: tz };
  }

  function buildPeds(scene) {
    // Footpath slots: dense in the city grid, thinner on the ring road, highway and village lanes
    const routes = [];
    for (let i = 0; i < W.roads.length; i++) {
      const road = W.roads[i];
      const isCity = road.id.indexOf('ns-') === 0 || road.id.indexOf('ew-') === 0;
      if (isCity) { for (let k = 0; k < 6; k++) routes.push(road); }
    }
    const ring = W.getRoad('ring'), hw = W.getRoad('highway');
    const vLoop = W.getRoad('village-loop'), vNs = W.getRoad('village-ns'), vEw = W.getRoad('village-ew');
    for (let k = 0; k < 6; k++) routes.push(ring);
    routes.push(hw, hw, vLoop, vLoop, vNs, vNs, vEw, vEw);
    while (routes.length < MAX_PEDS) routes.push(ring);

    const root = new THREE.Group();
    scene.add(root);

    function inst(geo, mat, count) {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      root.add(m);
      return m;
    }

    const torsoGeo = new THREE.BoxGeometry(0.44, 0.62, 0.26);
    const headGeo = new THREE.SphereGeometry(0.155, 8, 6);
    const armGeo = new THREE.BoxGeometry(0.12, 0.56, 0.14); armGeo.translate(0, -0.28, 0);
    const legGeo = new THREE.BoxGeometry(0.15, 0.62, 0.17); legGeo.translate(0, -0.31, 0);

    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const limbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

    const torsoInst = inst(torsoGeo, torsoMat, MAX_PEDS);
    const headInst = inst(headGeo, headMat, MAX_PEDS);
    const armLInst = inst(armGeo, limbMat, MAX_PEDS);
    const armRInst = inst(armGeo, limbMat, MAX_PEDS);
    const legLInst = inst(legGeo, limbMat, MAX_PEDS);
    const legRInst = inst(legGeo, limbMat, MAX_PEDS);

    const col = new THREE.Color();
    const dummy = new THREE.Object3D();
    dummy.rotation.order = 'YXZ';

    const peds = [];
    const rnd = M.seededRandom(90210);

    function placePed(p) {
      if (p.route) {
        const s = sampleAt(p.route, p.dist, p.lateral);
        p.x = s.x; p.z = s.z;
        p.yaw = Math.atan2(s.tx * p.dir, s.tz * p.dir);
      }
      p.y = W.getGroundInfo(p.x, p.z, false).height;
    }

    for (let i = 0; i < MAX_PEDS; i++) {
      const road = routes[i % routes.length];
      const p = {
        route: road,
        dist: rnd() * road.pts.totalLength,
        lateral: (road.halfWidth + 2.4) * (rnd() < 0.5 ? 1 : -1),
        dir: rnd() < 0.5 ? 1 : -1,
        speed: 1.15 + rnd() * 0.75,
        phase: rnd() * 6.28,
        state: 'walk',       // walk | flee | down
        timer: 0,
        x: 0, z: 0, y: 0, yaw: 0,
        vx: 0, vz: 0,
        downTime: 0,
        skin: SKIN[Math.floor(rnd() * SKIN.length)],
        cloth: CLOTH[Math.floor(rnd() * CLOTH.length)],
        height: 0.92 + rnd() * 0.16
      };
      placePed(p);
      peds.push(p);
    }

    // Instance colours (torso = clothing, head = skin, limbs = clothing / skin mix)
    for (let i = 0; i < MAX_PEDS; i++) {
      const p = peds[i];
      col.setHex(p.cloth); torsoInst.setColorAt(i, col);
      col.setHex(p.skin); headInst.setColorAt(i, col);
      col.setHex(p.cloth); armLInst.setColorAt(i, col); armRInst.setColorAt(i, col);
      col.setHex(0x2b3242); legLInst.setColorAt(i, col); legRInst.setColorAt(i, col);
    }
    [torsoInst, headInst, armLInst, armRInst, legLInst, legRInst].forEach(function (m) {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });

    const events = { hits: 0, nearMiss: 0 };

    function updatePed(p, dt, car) {
      const dxc = p.x - car.x, dzc = p.z - car.z;
      const dCar = Math.hypot(dxc, dzc);
      const carFast = car.speed > 7;

      if (p.state === 'walk') {
        if (carFast && dCar < 16 && p.timer <= 0) {
          // Scatter away from the car
          p.state = 'flee';
          p.timer = 2.6 + Math.random() * 1.4;
          const inv = 1 / Math.max(0.4, dCar);
          const nx = dxc * inv, nz = dzc * inv;
          const sp = 4.4 + Math.random() * 1.6;
          p.vx = nx * sp; p.vz = nz * sp;
          p.yaw = Math.atan2(p.vx, p.vz);
        } else {
          p.dist += p.dir * p.speed * dt;
          const s = sampleAt(p.route, p.dist, p.lateral);
          p.x = s.x; p.z = s.z;
          p.yaw = Math.atan2(s.tx * p.dir, s.tz * p.dir);
        }
      } else if (p.state === 'flee') {
        p.timer -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.yaw = Math.atan2(p.vx, p.vz);
        if (p.timer <= 0) {
          // Re-join the nearest road footpath
          const q = W.queryNearestRoad(p.x, p.z);
          if (q) {
            p.route = q.road;
            const pts = q.road.pts;
            p.dist = pts[q.idx].dist + q.t * pts[q.idx].segLen;
            p.lateral = (q.road.halfWidth + 2.4) * (Math.random() < 0.5 ? 1 : -1);
            p.dir = Math.random() < 0.5 ? 1 : -1;
          }
          p.state = 'walk';
          p.timer = 1.2;
        }
      } else if (p.state === 'down') {
        p.timer -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 0.90; p.vz *= 0.90;
        if (p.timer <= 0) {
          p.state = 'walk';
          p.timer = 2.0;
          const q = W.queryNearestRoad(p.x, p.z);
          if (q) {
            p.route = q.road;
            const pts = q.road.pts;
            p.dist = pts[q.idx].dist + q.t * pts[q.idx].segLen;
          }
        }
      }
      if (p.timer > 0 && p.state === 'walk') p.timer -= dt;

      // Car hit detection
      if (p.state !== 'down' && car.speed > 3.5 && dCar < 1.9) {
        p.state = 'down';
        p.timer = 3.6;
        p.vx = car.vx * 0.85 + dxc * 0.6;
        p.vz = car.vz * 0.85 + dzc * 0.6;
        events.hits++;
      } else if (p.state === 'walk' && car.speed > 16 && dCar < 6.5 && dCar > 3.0) {
        events.nearMiss++;
      }

      p.y = W.getGroundInfo(p.x, p.z, false).height;
      p.phase += dt * (p.state === 'flee' ? 13.0 : (p.state === 'walk' ? 4.4 * (p.speed / 1.4) : 0));
    }

    function setPartMatrix(inst, i, px, py, pz, yaw, swing) {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(swing, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }

    function update(dt, car) {
      events.hits = 0; events.nearMiss = 0;
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        // Far peds keep walking cheaply (still need matrices, they're instanced anyway)
        updatePed(p, dt, car);
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        const h = p.height;
        const y = p.y;

        if (p.state === 'down') {
          // Lying on the ground
          const ly = y + 0.30 * h;
          setPartMatrix(torsoInst, i, p.x, ly, p.z, p.yaw, -Math.PI * 0.5);
          setPartMatrix(headInst, i, p.x + fx * 0.55, y + 0.22 * h, p.z + fz * 0.55, p.yaw, 0);
          setPartMatrix(armLInst, i, p.x - rx * 0.32, ly + 0.1, p.z - rz * 0.32, p.yaw, -Math.PI * 0.5);
          setPartMatrix(armRInst, i, p.x + rx * 0.32, ly + 0.1, p.z + rz * 0.32, p.yaw, -Math.PI * 0.5);
          setPartMatrix(legLInst, i, p.x - fx * 0.42 - rx * 0.13, ly, p.z - fz * 0.42 - rz * 0.13, p.yaw, -Math.PI * 0.5);
          setPartMatrix(legRInst, i, p.x - fx * 0.42 + rx * 0.13, ly, p.z - fz * 0.42 + rz * 0.13, p.yaw, -Math.PI * 0.5);
          continue;
        }

        const run = p.state === 'flee';
        const sw = Math.sin(p.phase) * (run ? 0.95 : 0.52);
        const bob = Math.abs(Math.sin(p.phase)) * (run ? 0.09 : 0.04);

        setPartMatrix(torsoInst, i, p.x, y + (1.02 + bob) * h, p.z, p.yaw, 0);
        setPartMatrix(headInst, i, p.x, y + (1.48 + bob) * h, p.z, p.yaw, 0);
        setPartMatrix(armLInst, i, p.x - rx * 0.30 * h, y + (1.28 + bob) * h, p.z - rz * 0.30 * h, p.yaw, -sw);
        setPartMatrix(armRInst, i, p.x + rx * 0.30 * h, y + (1.28 + bob) * h, p.z + rz * 0.30 * h, p.yaw, sw);
        setPartMatrix(legLInst, i, p.x - rx * 0.12 * h, y + (0.72 + bob) * h, p.z - rz * 0.12 * h, p.yaw, sw);
        setPartMatrix(legRInst, i, p.x + rx * 0.12 * h, y + (0.72 + bob) * h, p.z + rz * 0.12 * h, p.yaw, -sw);
      }
      torsoInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      armLInst.instanceMatrix.needsUpdate = true;
      armRInst.instanceMatrix.needsUpdate = true;
      legLInst.instanceMatrix.needsUpdate = true;
      legRInst.instanceMatrix.needsUpdate = true;
      return events;
    }

    return { update: update, peds: peds };
  }

  // Single on-foot humanoid (player character) — returns a group + pose setter
  function createHumanoid(scene, palette) {
    const pal = palette || { cloth: 0x1d3557, pants: 0x2b2f3a, skin: 0xc68642, hair: 0x14110f };
    const g = new THREE.Group();
    const mat = function (c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }); };

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.3), mat(pal.cloth));
    torso.position.y = 1.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat(pal.skin));
    head.position.y = 1.58;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(pal.hair));
    hair.position.y = 1.60;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.16), mat(pal.cloth));
    const armR = armL.clone();
    armL.geometry.translate(0, -0.29, 0); armR.geometry.translate(0, -0.29, 0);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.66, 0.2), mat(pal.pants));
    const legR = legL.clone();
    legL.geometry.translate(0, -0.33, 0); legR.geometry.translate(0, -0.33, 0);

    [torso, head, hair, armL, armR, legL, legR].forEach(function (m) { m.castShadow = true; g.add(m); });
    scene.add(g);

    const state = { phase: 0, speed: 0, yaw: 0 };

    function setPose(x, y, z, yaw, speed, dt) {
      g.position.set(x, y, z);
      g.rotation.y = yaw;
      state.yaw = yaw;
      state.speed = speed;
      state.phase += dt * (speed > 4.5 ? 12.0 : 4.6 * Math.max(0.4, speed));
      const sw = Math.sin(state.phase) * (speed > 4.5 ? 0.95 : 0.55) * Math.min(1, speed / 1.2 + 0.2);
      const bob = Math.abs(Math.sin(state.phase)) * (speed > 4.5 ? 0.07 : 0.035);
      torso.position.y = 1.08 + bob;
      head.position.y = 1.58 + bob;
      hair.position.y = 1.60 + bob;
      armL.position.set(-0.32, 1.34 + bob, 0); armR.position.set(0.32, 1.34 + bob, 0);
      armL.rotation.x = -sw; armR.rotation.x = sw;
      legL.position.set(-0.13, 0.72 + bob, 0); legR.position.set(0.13, 0.72 + bob, 0);
      legL.rotation.x = sw; legR.rotation.x = -sw;
    }

    function setVisible(v) { g.visible = v; }

    return { group: g, setPose: setPose, setVisible: setVisible };
  }

  HD.Peds = { buildPeds: buildPeds, createHumanoid: createHumanoid, MAX_PEDS: MAX_PEDS };
})(window.HD);
