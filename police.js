/* MAX THEFT AUTO — wanted level + police pursuit */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;
  const W = HD.World;

  const MAX_WANTED = 5;
  const COP_SPEC = { body: 'sedan', paint: 0xf2f4f8, accent: 0x1c3f94, rim: 0xc8ced8, width: 1.92, length: 4.78, wheelbase: 2.86, track: 1.70, wheelRadius: 0.35, wheelWidth: 0.24 };

  function buildPolice(scene) {
    const cars = [];
    let wanted = 0;
    let heat = 0;            // seconds since last wanted crime
    let bustTimer = 0;
    let evadeTimer = 0;
    let spawnCooldown = 0;
    const events = { busted: false, starChanged: false };

    function makeCopCar() {
      const meshObj = HD.Cars.createTrafficCarMesh(COP_SPEC);
      // Light bar
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      const blueMat = new THREE.MeshBasicMaterial({ color: 0x2244ff });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 1.15), redMat);
      bar.position.set(-0.30, 1.42, 0);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 1.15), blueMat);
      bar2.position.set(0.30, 1.42, 0);
      meshObj.root.add(bar);
      meshObj.root.add(bar2);
      scene.add(meshObj.root);
      return { meshObj: meshObj, redMat: redMat, blueMat: blueMat };
    }

    function spawnCop(player) {
      // Pick a road point 70..220 m away from the player
      for (let tries = 0; tries < 30; tries++) {
        const road = W.roads[Math.floor(Math.random() * W.roads.length)];
        const total = road.pts.totalLength;
        const d = Math.random() * total;
        const pts = road.pts;
        let lo = 0, hi = pts.length - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (pts[mid].dist <= d) lo = mid; else hi = mid - 1;
        }
        const p = pts[lo];
        const dist = Math.hypot(p.x - player.x, p.z - player.z);
        if (dist < 60 || dist > 230) continue;
        const c = makeCopCar();
        const obj = {
          x: p.x, z: p.z, y: W.getGroundInfo(p.x, p.z, false).height, yaw: Math.atan2(p.tx, p.tz),
          speed: 0, vx: 0, vz: 0,
          wheelRadius: 0.35,
          meshObj: c.meshObj, redMat: c.redMat, blueMat: c.blueMat,
          isCop: true
        };
        c.meshObj.root.position.set(obj.x, obj.y + 0.16, obj.z);
        cars.push(obj);
        return obj;
      }
      return null;
    }

    function clearCops() {
      for (let i = 0; i < cars.length; i++) {
        scene.remove(cars[i].meshObj.root);
      }
      cars.length = 0;
      bustTimer = 0;
      evadeTimer = 0;
    }

    function setWanted(n) {
      const nv = M.clamp(n, 0, MAX_WANTED);
      if (nv !== wanted) events.starChanged = true;
      wanted = nv;
      heat = 0;
      if (wanted === 0) clearCops();
    }

    function addWanted(n) {
      if (wanted === 0) heat = 0;
      setWanted(wanted + n);
    }

    function update(dt, player, playerOnFoot) {
      events.busted = false;
      events.starChanged = false;
      if (spawnCooldown > 0) spawnCooldown -= dt;
      if (wanted <= 0) return events;

      heat += dt;

      // Spawn pursuit cars up to min(wanted + 1, 5)
      const want = Math.min(wanted + 1, 5);
      if (cars.length < want && spawnCooldown <= 0) {
        if (spawnCop(player)) spawnCooldown = 1.6;
        else spawnCooldown = 0.6;
      }

      const flash = Math.floor(performance.now() / 180) % 2 === 0;
      let nearest = 9999;

      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const dx = player.x - c.x, dz = player.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist < nearest) nearest = dist;
        const targetYaw = Math.atan2(dx, dz);
        c.yaw = M.dampAngle(c.yaw, targetYaw, 2.1 + wanted * 0.25, dt);

        const maxSpeed = 18 + wanted * 3.2;   // up to ~120 km/h
        let wantSpeed = M.clamp(dist * 0.9, 4, maxSpeed);
        if (dist < 7) wantSpeed = 2;
        c.speed = M.damp(c.speed, wantSpeed, 1.6, dt);

        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
        c.vx = fx * c.speed; c.vz = fz * c.speed;
        c.x += c.vx * dt; c.z += c.vz * dt;
        c.y = W.getGroundInfo(c.x, c.z, false).height;

        c.meshObj.root.position.set(c.x, c.y + 0.16, c.z);
        c.meshObj.root.rotation.order = 'YXZ';
        c.meshObj.root.rotation.set(0, c.yaw, 0);
        for (let w = 0; w < 4; w++) {
          c.meshObj.wheels[w].spinGroup.rotation.x += (c.speed / 0.35) * dt;
        }
        c.redMat.color.setHex(flash ? 0xff2222 : 0x330000);
        c.blueMat.color.setHex(flash ? 0x000011 : 0x2244ff);
        c.meshObj.headlightMat.emissiveIntensity = 2.4;
        c.meshObj.taillightMat.emissiveIntensity = 1.2;
      }

      // BUSTED: cops close and player nearly stationary (or on foot next to a cop)
      const playerSpeed = playerOnFoot ? 0 : Math.hypot(player.vx || 0, player.vz || 0);
      if (nearest < 6.0 && playerSpeed < 2.5) {
        bustTimer += dt;
        if (bustTimer > 1.1) {
          events.busted = true;
          bustTimer = 0;
          setWanted(0);
        }
      } else {
        bustTimer = Math.max(0, bustTimer - dt);
      }

      // EVADE: stay far away for a while -> lose a star
      if (nearest > 230) {
        evadeTimer += dt;
        if (evadeTimer > 14) {
          evadeTimer = 0;
          setWanted(wanted - 1);
        }
      } else {
        evadeTimer = 0;
      }

      // Slow heat decay for minor crimes (1-star after 45s)
      if (wanted === 1 && heat > 45) setWanted(0);

      return events;
    }

    return {
      cars: cars,
      update: update,
      addWanted: addWanted,
      setWanted: setWanted,
      getWanted: function () { return wanted; },
      clear: function () { setWanted(0); }
    };
  }

  HD.Police = { buildPolice: buildPolice, MAX_WANTED: MAX_WANTED };
})(window.HD);
