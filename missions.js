/* MAX THEFT AUTO — jobs / missions (chai delivery, bank heist, ring-road sprint) */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;
  const W = HD.World;

  const POI = [
    { name: 'India Gate Park', x: 140, z: 150 },
    { name: 'Chandni Bazaar', x: 140, z: -420 },
    { name: 'City Temple', x: -420, z: 420 },
    { name: 'Police HQ', x: 420, z: -420 },
    { name: 'Village Chaupal', x: 0, z: -1620 },
    { name: 'Village Temple', x: 0, z: -1960 },
    { name: 'NH-48 Gate', x: 0, z: -840 },
    { name: 'Water Tank', x: 250, z: -1560 },
    { name: 'Marine Beach', x: 120, z: 1120 },
    { name: 'Old Market', x: -140, z: -420 },
    { name: 'North Block', x: -420, z: -420 },
    { name: 'East Block', x: 420, z: 420 }
  ];

  function buildMissions(scene, opts) {
    // opts: { onBanner, onCash, onWanted, onStartRace, onFail }
    const marker = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.5, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd400 }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 1.4;
    marker.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 46, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.3, depthWrite: false }));
    beam.position.y = 23;
    marker.add(beam);
    marker.visible = false;
    scene.add(marker);

    let job = null;
    let rotation = 0;

    function placeMarker(x, z) {
      const gy = W.getGroundInfo(x, z, false).height;
      marker.position.set(x, gy, z);
      marker.visible = true;
    }

    function currentTarget() {
      if (!job) return null;
      return job.stages[job.stageIndex];
    }

    function pickPoi(exclude) {
      for (let tries = 0; tries < 20; tries++) {
        const p = POI[Math.floor(Math.random() * POI.length)];
        if (exclude && Math.hypot(p.x - exclude.x, p.z - exclude.z) < 250) continue;
        return p;
      }
      return POI[0];
    }

    function start(kind) {
      if (kind === 'auto') {
        kind = ['delivery', 'heist', 'race'][rotation % 3];
        rotation++;
      }
      if (kind === 'race') {
        job = {
          kind: 'race', title: 'Ring Road Sprint', reward: 5000,
          stageIndex: 0, timeLeft: 0,
          stages: [{ label: 'Sprint Race — reach the finish', x: W.raceCheckpoints[0].x, z: W.raceCheckpoints[0].z, r: 18 }]
        };
        placeMarker(job.stages[0].x, job.stages[0].z);
        if (opts.onStartRace) opts.onStartRace();
        if (opts.onBanner) opts.onBanner('JOB: RING ROAD SPRINT', '₹5000 • Beat the 16 checkpoints', 2.6);
        return job;
      }
      if (kind === 'heist') {
        const safe = W.safehouse;
        job = {
          kind: 'heist', title: 'Bank Heist', reward: 8000,
          stageIndex: 0, timeLeft: 240,
          stages: [
            { label: 'Rob the bank', x: -140, z: -140, r: 16, wanted: 2 },
            { label: 'Escape to the Safehouse', x: safe.x, z: safe.z, r: 18 }
          ]
        };
        placeMarker(job.stages[0].x, job.stages[0].z);
        if (opts.onBanner) opts.onBanner('JOB: BANK HEIST', '₹8000 • Hit the bank, then lose the cops', 2.8);
        return job;
      }
      // delivery
      const from = pickPoi(null);
      const to = pickPoi(from);
      job = {
        kind: 'delivery', title: 'Chai Delivery', reward: 2500,
        stageIndex: 0, timeLeft: 210,
        stages: [
          { label: 'Pick up chai at ' + from.name, x: from.x, z: from.z, r: 16 },
          { label: 'Deliver to ' + to.name, x: to.x, z: to.z, r: 16 }
        ]
      };
      placeMarker(job.stages[0].x, job.stages[0].z);
      if (opts.onBanner) opts.onBanner('JOB: CHAI DELIVERY', '₹2500 • Pick up then deliver', 2.6);
      return job;
    }

    function complete() {
      if (!job) return;
      const reward = job.reward;
      const title = job.title;
      job = null;
      marker.visible = false;
      if (opts.onCash) opts.onCash(reward);
      if (opts.onBanner) opts.onBanner('JOB COMPLETE — ' + title.toUpperCase(), '+₹' + reward.toLocaleString('en-IN'), 3.4);
      if (HD.Audio && HD.Audio.playChime) HD.Audio.playChime('finish');
    }

    function fail(reason) {
      if (!job) return;
      const title = job.title;
      job = null;
      marker.visible = false;
      if (opts.onBanner) opts.onBanner('JOB FAILED — ' + title.toUpperCase(), reason || 'Out of time', 3.0);
      if (opts.onFail) opts.onFail();
    }

    function update(dt, pos) {
      if (!job) { marker.visible = false; return; }
      marker.rotation.y += dt * 0.9;
      beam.material.opacity = 0.22 + 0.12 * Math.sin(performance.now() * 0.004);

      if (job.kind !== 'race') {
        job.timeLeft -= dt;
        if (job.timeLeft <= 0) { fail('Out of time'); return; }
      }

      const t = job.stages[job.stageIndex];
      if (Math.hypot(pos.x - t.x, pos.z - t.z) < t.r) {
        if (t.wanted && opts.onWanted) opts.onWanted(t.wanted);
        job.stageIndex++;
        if (job.stageIndex >= job.stages.length) {
          complete();
        } else {
          const nt = job.stages[job.stageIndex];
          placeMarker(nt.x, nt.z);
          if (opts.onBanner) opts.onBanner('NEXT: ' + nt.label.toUpperCase(), '₹' + job.reward.toLocaleString('en-IN') + ' reward', 2.4);
          if (HD.Audio && HD.Audio.playChime) HD.Audio.playChime('trap');
        }
      }
    }

    function notifyRaceFinished() {
      if (job && job.kind === 'race') complete();
    }

    function cancel() {
      job = null;
      marker.visible = false;
    }

    return {
      start: start,
      update: update,
      cancel: cancel,
      notifyRaceFinished: notifyRaceFinished,
      current: function () { return job; },
      marker: marker
    };
  }

  HD.Missions = { buildMissions: buildMissions, POI: POI };
})(window.HD);
