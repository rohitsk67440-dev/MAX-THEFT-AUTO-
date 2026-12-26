/* Refined BMW M4 Competition (G82) + Rally & Hypercar 3D models with flush fenders, crisp M details & realistic accel curves */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  // Realistic Forza-calibrated acceleration (normal drive feels weighty & real; NITRO gives the dramatic rocket kick!)
  const CAR_PRESETS = [
    {
      id: 'm4-green',
      name: 'BMW M4 Competition',
      tag: 'Isle of Man Green',
      paint: 0x06634f,
      accent: 0x11151c,
      caliper: 0xd9a11b,
      rimColor: 0x262c36,
      length: 4.79,
      width: 2.04,
      height: 1.38,
      wheelbase: 2.86,
      track: 1.80,
      wheelRadius: 0.355,
      wheelWidth: 0.29,
      engineForce: 6.9,
      topSpeedKmh: 290,
      gripMul: 1.24,
      dirtGripMul: 0.88,
      driftAssist: 1.12,
      mass: 1725,
      carTone: 0.92,
      style: 'm4'
    },
    {
      id: 'm4-yellow',
      name: 'BMW M4 CSL',
      tag: 'Sao Paulo Yellow',
      paint: 0xdcd926,
      accent: 0x101318,
      caliper: 0xd92626,
      rimColor: 0x1d2128,
      length: 4.79,
      width: 2.06,
      height: 1.36,
      wheelbase: 2.86,
      track: 1.82,
      wheelRadius: 0.355,
      wheelWidth: 0.31,
      engineForce: 8.6,
      topSpeedKmh: 308,
      gripMul: 1.30,
      dirtGripMul: 0.86,
      driftAssist: 1.15,
      mass: 1625,
      carTone: 1.04,
      style: 'm4'
    },
    {
      id: 'rally',
      name: 'Apex Rallye RS',
      tag: 'Gravel AWD',
      paint: 0x0e62e8,
      accent: 0xf4f7fb,
      caliper: 0xff3b30,
      rimColor: 0xe6ecf5,
      length: 4.42,
      width: 2.00,
      height: 1.42,
      wheelbase: 2.66,
      track: 1.80,
      wheelRadius: 0.37,
      wheelWidth: 0.30,
      engineForce: 8.1,
      topSpeedKmh: 262,
      gripMul: 1.22,
      dirtGripMul: 1.32,
      driftAssist: 1.20,
      mass: 1320,
      carTone: 1.16,
      style: 'rally'
    },
    {
      id: 'valkyrie',
      name: 'Valkyrie V10',
      tag: 'Hypercar',
      paint: 0xeef3f8,
      accent: 0x12161d,
      caliper: 0x00e5ff,
      rimColor: 0x20252e,
      length: 4.76,
      width: 2.12,
      height: 1.18,
      wheelbase: 2.80,
      track: 1.88,
      wheelRadius: 0.36,
      wheelWidth: 0.33,
      engineForce: 9.8,
      topSpeedKmh: 342,
      gripMul: 1.34,
      dirtGripMul: 0.78,
      driftAssist: 0.98,
      mass: 1240,
      carTone: 1.36,
      style: 'hyper'
    }
  ];

  // Smooth watertight lofted shell (outward normals mathematically verified!)
  function buildRingPoints(st) {
    const yb = st.yb, ym = st.ym, yt = st.yt;
    const wb = st.wb, wm = st.wm, wt = st.wt;
    const crown = st.crown || 0.028;
    return [
      [0.0,         yb],
      [wb * 0.72,   yb],
      [wb * 0.98,   yb + (ym - yb) * 0.16],
      [wm,          yb + (ym - yb) * 0.58],
      [wm * 0.97,   ym],
      [wt * 1.01,   ym + (yt - ym) * 0.52],
      [wt * 0.80,   yt - crown * 0.12],
      [0.0,         yt + crown],
      [-wt * 0.80,  yt - crown * 0.12],
      [-wt * 1.01,  ym + (yt - ym) * 0.52],
      [-wm * 0.97,  ym],
      [-wm,         yb + (ym - yb) * 0.58],
      [-wb * 0.98,  yb + (ym - yb) * 0.16],
      [-wb * 0.72,  yb]
    ];
  }

  function createLoftedMesh(stations, material) {
    const ringCount = stations.length;
    const ptsPerRing = 14;
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i < ringCount; i++) {
      const st = stations[i];
      const pts = buildRingPoints(st);
      const v = i / (ringCount - 1);
      for (let k = 0; k < ptsPerRing; k++) {
        positions.push(pts[k][0], pts[k][1], st.z);
        uvs.push(k / ptsPerRing, v);
      }
    }
    for (let i = 0; i < ringCount - 1; i++) {
      for (let k = 0; k < ptsPerRing; k++) {
        const kn = (k + 1) % ptsPerRing;
        const a = i * ptsPerRing + k, b = i * ptsPerRing + kn;
        const c = (i + 1) * ptsPerRing + k, d = (i + 1) * ptsPerRing + kn;
        indices.push(a, b, c, b, d, c);
      }
    }
    const rC = positions.length / 3;
    positions.push(0, (stations[0].yb + stations[0].yt) * 0.48, stations[0].z - 0.01);
    uvs.push(0.5, 0);
    for (let k = 0; k < ptsPerRing; k++) indices.push(rC, (k + 1) % ptsPerRing, k);

    const fC = positions.length / 3;
    const sL = stations[ringCount - 1];
    const bL = (ringCount - 1) * ptsPerRing;
    positions.push(0, (sL.yb + sL.yt) * 0.48, sL.z + 0.01);
    uvs.push(0.5, 1);
    for (let k = 0; k < ptsPerRing; k++) indices.push(fC, bL + k, bL + ((k + 1) % ptsPerRing));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Deep-dish forged BMW Style 826M wheel
  function createWheel(radius, width, caliperColor, rimHex, isTraffic) {
    const steerGroup = new THREE.Group();
    const spinGroup = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x13151a, roughness: 0.90, metalness: 0.05 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.80, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: rimHex || 0x262c36, roughness: 0.22, metalness: 0.92, envMapIntensity: 1.65 });
    const machinedMat = new THREE.MeshStandardMaterial({ color: 0xdde3ec, roughness: 0.16, metalness: 0.96, envMapIntensity: 1.8 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0x9097a2, roughness: 0.34, metalness: 0.88 });
    const calMat = new THREE.MeshPhysicalMaterial({ color: caliperColor || 0xd9a11b, roughness: 0.22, metalness: 0.55, clearcoat: 0.9 });

    const treadGeo = new THREE.CylinderGeometry(radius, radius, width * 0.88, 24);
    treadGeo.rotateZ(Math.PI * 0.5);
    const tread = new THREE.Mesh(treadGeo, tireMat);
    tread.castShadow = true;
    tread.receiveShadow = true;
    spinGroup.add(tread);

    const shGeo = new THREE.TorusGeometry(radius * 0.855, width * 0.15, 8, 24);
    shGeo.rotateY(Math.PI * 0.5);
    const shL = new THREE.Mesh(shGeo, sideMat); shL.position.x = -width * 0.30; spinGroup.add(shL);
    const shR = shL.clone(); shR.position.x = width * 0.30; spinGroup.add(shR);

    const rimR = radius * 0.72;
    const lipGeo = new THREE.TorusGeometry(rimR, 0.020, 7, 24);
    lipGeo.rotateY(Math.PI * 0.5);
    const lipOut = new THREE.Mesh(lipGeo, machinedMat); lipOut.position.x = width * 0.44; spinGroup.add(lipOut);
    const lipIn = lipOut.clone(); lipIn.position.x = -width * 0.44; spinGroup.add(lipIn);

    const spokeGeo = new THREE.BoxGeometry(0.022, rimR * 0.95, 0.024);
    for (let i = 0; i < 5; i++) {
      const baseAng = (i / 5) * Math.PI * 2;
      for (const off of [-0.15, 0.15]) {
        const ang = baseAng + off;
        const so = new THREE.Mesh(spokeGeo, rimMat);
        so.position.set(width * 0.36, Math.cos(ang) * rimR * 0.49, Math.sin(ang) * rimR * 0.49);
        so.rotation.x = -ang - Math.PI * 0.5; so.rotation.z = -0.14; spinGroup.add(so);
        const si = so.clone(); si.position.x = -width * 0.36; si.rotation.z = 0.14; spinGroup.add(si);
      }
    }

    const hubGeo = new THREE.CylinderGeometry(0.070, 0.082, width * 0.86, 12);
    hubGeo.rotateZ(Math.PI * 0.5);
    spinGroup.add(new THREE.Mesh(hubGeo, rimMat));
    const capGeo = new THREE.CylinderGeometry(0.042, 0.042, width * 0.90, 10);
    capGeo.rotateZ(Math.PI * 0.5);
    spinGroup.add(new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: isTraffic ? 0x555c68 : 0x0b63d6, metalness: 0.7, roughness: 0.35 })));

    const discGeo = new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.045, 18);
    discGeo.rotateZ(Math.PI * 0.5);
    const disc = new THREE.Mesh(discGeo, discMat); disc.position.x = 0.02; spinGroup.add(disc);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.21, 0.12), calMat);
    cal.position.set(0.035, 0.02, radius * 0.38); steerGroup.add(cal);

    steerGroup.add(spinGroup);
    return { steerGroup, spinGroup };
  }

  function createCarMesh(preset, options) {
    const opts = options || {};
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const W = preset.width, hw = W * 0.5;
    const L = preset.length, hl = L * 0.5;
    const wr = preset.wheelRadius;
    const halfWB = preset.wheelbase * 0.5;
    const halfT = preset.track * 0.5;
    const isM4 = preset.style === 'm4';
    const isHyper = preset.style === 'hyper';
    const isRally = preset.style === 'rally';
    // Raised slightly higher ground clearance so splitter/exhaust never clip into sloped asphalt!
    const baseY = wr * 0.66;

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: preset.paint,
      metalness: isM4 ? 0.58 : (isHyper ? 0.62 : 0.52),
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      envMapIntensity: 1.8
    });
    const carbonMat = new THREE.MeshPhysicalMaterial({
      color: preset.accent || 0x11151c,
      metalness: 0.36, roughness: 0.30, clearcoat: 0.85, clearcoatRoughness: 0.12
    });
    const matteMat = new THREE.MeshStandardMaterial({ color: 0x0f1217, roughness: 0.84, metalness: 0.12 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x09131e, metalness: 0.22, roughness: 0.04, clearcoat: 1.0,
      clearcoatRoughness: 0.02, transparent: true, opacity: 0.90, envMapIntensity: 2.0
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xeef6ff, emissiveIntensity: 1.9, roughness: 0.08
    });
    const drlMat = new THREE.MeshBasicMaterial({ color: preset.id === 'm4-yellow' ? 0xffe042 : 0xf4fbff });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0x700614, emissive: 0xff1026, emissiveIntensity: 1.0, roughness: 0.1
    });
    const reverseMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0ea, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.15
    });
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.92, roughness: 0.20 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x42d8ff, transparent: true, opacity: 0.0 });

    // 1. Clean Flush-Fit Lofted Body Shell (smooth wide hips, clean square M fascia, zero floating pieces!)
    const bH = isM4 ? 0.64 : (isHyper ? 0.54 : 0.68);
    const bodyStations = isM4 ? [
      { z: -hl,            yb: baseY + 0.08, ym: baseY + 0.44, yt: baseY + bH - 0.02, wb: hw * 0.86, wm: hw * 0.92, wt: hw * 0.86, crown: 0.020 },
      { z: -hl + 0.24,     yb: baseY + 0.03, ym: baseY + 0.49, yt: baseY + bH + 0.03, wb: hw * 0.94, wm: hw * 0.99, wt: hw * 0.90, crown: 0.026 },
      { z: -halfWB,        yb: baseY + 0.02, ym: baseY + 0.50, yt: baseY + bH + 0.04, wb: hw * 0.96, wm: hw * 1.02, wt: hw * 0.91, crown: 0.028 },
      { z: -halfWB + 0.68, yb: baseY,        ym: baseY + 0.48, yt: baseY + bH + 0.03, wb: hw * 0.95, wm: hw * 0.99, wt: hw * 0.89, crown: 0.025 },
      { z:  0.0,           yb: baseY,        ym: baseY + 0.46, yt: baseY + bH,        wb: hw * 0.94, wm: hw * 0.96, wt: hw * 0.88, crown: 0.020 },
      { z:  0.76,          yb: baseY,        ym: baseY + 0.46, yt: baseY + bH - 0.01, wb: hw * 0.94, wm: hw * 0.98, wt: hw * 0.89, crown: 0.026 },
      { z:  halfWB,        yb: baseY + 0.01, ym: baseY + 0.45, yt: baseY + bH - 0.05, wb: hw * 0.95, wm: hw * 1.01, wt: hw * 0.90, crown: 0.034 },
      { z:  hl - 0.42,     yb: baseY + 0.02, ym: baseY + 0.40, yt: baseY + bH - 0.11, wb: hw * 0.92, wm: hw * 0.96, wt: hw * 0.86, crown: 0.030 },
      { z:  hl - 0.075,    yb: baseY + 0.04, ym: baseY + 0.34, yt: baseY + bH - 0.18, wb: hw * 0.84, wm: hw * 0.88, wt: hw * 0.78, crown: 0.018 }
    ] : isRally ? [
      { z: -hl,            yb: baseY + 0.08, ym: baseY + 0.46, yt: baseY + bH - 0.02, wb: hw * 0.88, wm: hw * 0.94, wt: hw * 0.88, crown: 0.020 },
      { z: -halfWB,        yb: baseY + 0.03, ym: baseY + 0.50, yt: baseY + bH + 0.03, wb: hw * 0.96, wm: hw * 1.02, wt: hw * 0.92, crown: 0.028 },
      { z:  0.0,           yb: baseY + 0.02, ym: baseY + 0.48, yt: baseY + bH,        wb: hw * 0.95, wm: hw * 0.98, wt: hw * 0.90, crown: 0.022 },
      { z:  halfWB,        yb: baseY + 0.02, ym: baseY + 0.46, yt: baseY + bH - 0.04, wb: hw * 0.95, wm: hw * 1.01, wt: hw * 0.90, crown: 0.030 },
      { z:  hl - 0.36,     yb: baseY + 0.03, ym: baseY + 0.40, yt: baseY + bH - 0.12, wb: hw * 0.92, wm: hw * 0.95, wt: hw * 0.86, crown: 0.024 },
      { z:  hl,            yb: baseY + 0.05, ym: baseY + 0.34, yt: baseY + bH - 0.20, wb: hw * 0.84, wm: hw * 0.88, wt: hw * 0.78, crown: 0.016 }
    ] : [
      { z: -hl,            yb: baseY + 0.08, ym: baseY + 0.42, yt: baseY + bH - 0.02, wb: hw * 0.82, wm: hw * 0.88, wt: hw * 0.82, crown: 0.020 },
      { z: -hl + 0.24,     yb: baseY + 0.03, ym: baseY + 0.48, yt: baseY + bH + 0.03, wb: hw * 0.92, wm: hw * 0.98, wt: hw * 0.88, crown: 0.025 },
      { z: -halfWB,        yb: baseY + 0.02, ym: baseY + 0.49, yt: baseY + bH + 0.05, wb: hw * 0.96, wm: hw * 1.02, wt: hw * 0.90, crown: 0.032 },
      { z: -0.05,          yb: baseY,        ym: baseY + 0.44, yt: baseY + bH - 0.01, wb: hw * 0.92, wm: hw * 0.94, wt: hw * 0.86, crown: 0.020 },
      { z:  halfWB,        yb: baseY + 0.01, ym: baseY + 0.44, yt: baseY + bH - 0.06, wb: hw * 0.94, wm: hw * 1.00, wt: hw * 0.88, crown: 0.032 },
      { z:  hl - 0.42,     yb: baseY + 0.02, ym: baseY + 0.34, yt: baseY + bH - 0.16, wb: hw * 0.90, wm: hw * 0.94, wt: hw * 0.82, crown: 0.028 },
      { z:  hl,            yb: baseY + 0.04, ym: baseY + 0.24, yt: baseY + bH - 0.28, wb: hw * 0.78, wm: hw * 0.82, wt: hw * 0.68, crown: 0.015 }
    ];
    bodyGroup.add(createLoftedMesh(bodyStations, paintMat));

    // 2. Crisp Flush Greenhouse Canopy (BMW G82 long-hood setback!)
    const cabBase = baseY + bH - 0.08;
    const peak = isM4 ? baseY + 1.12 : (isHyper ? baseY + 0.92 : baseY + 1.14);
    const cabStations = isM4 ? [
      { z: -hl + 0.56, yb: cabBase + 0.02, ym: cabBase + 0.10, yt: cabBase + 0.15, wb: hw * 0.78, wm: hw * 0.74, wt: hw * 0.62, crown: 0.025 },
      { z: -1.16,      yb: cabBase,        ym: cabBase + 0.24, yt: peak - 0.05,    wb: hw * 0.82, wm: hw * 0.76, wt: hw * 0.62, crown: 0.035 },
      { z: -0.32,      yb: cabBase,        ym: cabBase + 0.27, yt: peak + 0.02,    wb: hw * 0.83, wm: hw * 0.76, wt: hw * 0.62, crown: 0.040 },
      { z:  0.26,      yb: cabBase,        ym: cabBase + 0.24, yt: peak - 0.01,    wb: hw * 0.82, wm: hw * 0.75, wt: hw * 0.61, crown: 0.035 },
      { z:  0.92,      yb: cabBase - 0.04, ym: cabBase + 0.02, yt: cabBase + 0.06, wb: hw * 0.78, wm: hw * 0.72, wt: hw * 0.60, crown: 0.020 }
    ] : isRally ? [
      { z: -hl + 0.48, yb: cabBase, ym: cabBase + 0.18, yt: peak - 0.04, wb: hw * 0.79, wm: hw * 0.75, wt: hw * 0.64, crown: 0.035 },
      { z: -halfWB,    yb: cabBase, ym: cabBase + 0.26, yt: peak,        wb: hw * 0.82, wm: hw * 0.77, wt: hw * 0.66, crown: 0.045 },
      { z: -0.10,      yb: cabBase, ym: cabBase + 0.26, yt: peak + 0.02, wb: hw * 0.82, wm: hw * 0.76, wt: hw * 0.65, crown: 0.045 },
      { z:  0.52,      yb: cabBase, ym: cabBase + 0.22, yt: peak - 0.03, wb: hw * 0.80, wm: hw * 0.73, wt: hw * 0.62, crown: 0.035 },
      { z:  1.12,      yb: cabBase - 0.04, ym: cabBase + 0.04, yt: cabBase + 0.08, wb: hw * 0.76, wm: hw * 0.70, wt: hw * 0.58, crown: 0.020 }
    ] : [
      { z: -hl + 0.56, yb: cabBase + 0.03, ym: cabBase + 0.08, yt: cabBase + 0.13, wb: hw * 0.74, wm: hw * 0.68, wt: hw * 0.54, crown: 0.025 },
      { z: -1.16,      yb: cabBase,        ym: cabBase + 0.16, yt: peak - 0.10,    wb: hw * 0.79, wm: hw * 0.72, wt: hw * 0.56, crown: 0.035 },
      { z: -0.32,      yb: cabBase,        ym: cabBase + 0.22, yt: peak + 0.02,    wb: hw * 0.80, wm: hw * 0.73, wt: hw * 0.58, crown: 0.042 },
      { z:  0.34,      yb: cabBase,        ym: cabBase + 0.20, yt: peak - 0.02,    wb: hw * 0.79, wm: hw * 0.72, wt: hw * 0.56, crown: 0.038 },
      { z:  1.16,      yb: cabBase - 0.04, ym: cabBase + 0.02, yt: cabBase + 0.05, wb: hw * 0.76, wm: hw * 0.69, wt: hw * 0.54, crown: 0.020 }
    ];
    bodyGroup.add(createLoftedMesh(cabStations, glassMat));

    // Exposed Carbon Double-Bubble Roof (M4 & Hyper) + full matching hatchback roof for Rally!
    const roofStations = isM4 ? [
      { z: -0.96, yb: peak - 0.03, ym: peak + 0.01, yt: peak + 0.05, wb: hw * 0.61, wm: hw * 0.60, wt: hw * 0.54, crown: 0.025 },
      { z: -0.25, yb: peak - 0.01, ym: peak + 0.03, yt: peak + 0.068, wb: hw * 0.62, wm: hw * 0.61, wt: hw * 0.55, crown: 0.032 },
      { z:  0.26, yb: peak - 0.03, ym: peak + 0.00, yt: peak + 0.035, wb: hw * 0.60, wm: hw * 0.59, wt: hw * 0.52, crown: 0.024 }
    ] : isRally ? [
      { z: -halfWB - 0.08, yb: peak - 0.02, ym: peak + 0.02, yt: peak + 0.06, wb: hw * 0.65, wm: hw * 0.64, wt: hw * 0.58, crown: 0.030 },
      { z: -0.10,          yb: peak - 0.01, ym: peak + 0.03, yt: peak + 0.072, wb: hw * 0.65, wm: hw * 0.64, wt: hw * 0.58, crown: 0.035 },
      { z:  0.48,          yb: peak - 0.04, ym: peak + 0.00, yt: peak + 0.035, wb: hw * 0.62, wm: hw * 0.61, wt: hw * 0.55, crown: 0.025 }
    ] : [
      { z: -0.68, yb: peak - 0.04, ym: peak - 0.01, yt: peak + 0.03, wb: hw * 0.58, wm: hw * 0.56, wt: hw * 0.49, crown: 0.025 },
      { z: -0.10, yb: peak - 0.01, ym: peak + 0.03, yt: peak + 0.06, wb: hw * 0.59, wm: hw * 0.57, wt: hw * 0.50, crown: 0.030 },
      { z:  0.34, yb: peak - 0.04, ym: peak - 0.01, yt: peak + 0.025, wb: hw * 0.56, wm: hw * 0.54, wt: hw * 0.47, crown: 0.022 }
    ];
    bodyGroup.add(createLoftedMesh(roofStations, (isM4 || isHyper) ? carbonMat : paintMat));

    // Detailed matte black wheel wells + flush sculpted wheel arch eyebrow lips
    const wellGeo = new THREE.CylinderGeometry(wr + 0.075, wr + 0.075, 0.36, 16);
    wellGeo.rotateZ(Math.PI * 0.5);
    const archLipGeo = new THREE.TorusGeometry(wr + 0.055, 0.036, 8, 22, Math.PI * 1.04);
    archLipGeo.rotateY(Math.PI * 0.5);
    for (const [wx, wz, side] of [
      [-halfT + 0.14, halfWB, -1], [halfT - 0.14, halfWB, 1],
      [-halfT + 0.14, -halfWB, -1], [halfT - 0.14, -halfWB, 1]
    ]) {
      const well = new THREE.Mesh(wellGeo, matteMat);
      well.position.set(wx, wr + 0.02, wz);
      bodyGroup.add(well);
      const archLip = new THREE.Mesh(archLipGeo, paintMat);
      archLip.position.set(side * (hw * 0.965), wr + 0.035, wz);
      bodyGroup.add(archLip);
    }

    // Flush carbon front splitter & side rockers + visible door panel lines & handles
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.045, 0.36), carbonMat);
    splitter.position.set(0, baseY + 0.02, isM4 ? hl - 0.16 : hl - 0.10);
    bodyGroup.add(splitter);

    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, preset.wheelbase - 0.62), carbonMat);
      skirt.position.set(side * (hw * 0.95), baseY + 0.025, 0);
      bodyGroup.add(skirt);

      // Recessed door panel shut lines matched to curved body haunches + flush door handle
      const seamFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.016), matteMat);
      seamFront.position.set(side * (hw * 0.968), baseY + 0.32, 0.68);
      bodyGroup.add(seamFront);
      const seamRear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.016), matteMat);
      seamRear.position.set(side * (hw * 0.980), baseY + 0.33, -0.58);
      bodyGroup.add(seamRear);
      const seamBot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 1.26), matteMat);
      seamBot.position.set(side * (hw * 0.946), baseY + 0.13, 0.05);
      bodyGroup.add(seamBot);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.19), paintMat);
      handle.position.set(side * (hw * 0.978), baseY + 0.44, -0.34);
      bodyGroup.add(handle);

      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.045), carbonMat);
      stalk.position.set(side * (hw * 0.87), cabBase + 0.08, 0.44);
      bodyGroup.add(stalk);
      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.12), isM4 ? carbonMat : paintMat);
      mirrorCap.position.set(side * (hw * 0.97), cabBase + 0.11, 0.40);
      mirrorCap.rotation.y = side * -0.22;
      bodyGroup.add(mirrorCap);
    }

    // Helper: rounded BMW kidney grille capsule shape
    function createRoundedRectShape(w, h, r) {
      const sh = new THREE.Shape();
      const x = -w * 0.5, y = -h * 0.5;
      sh.moveTo(x + r, y);
      sh.lineTo(x + w - r, y);
      sh.quadraticCurveTo(x + w, y, x + w, y + r);
      sh.lineTo(x + w, y + h - r);
      sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      sh.lineTo(x + r, y + h);
      sh.quadraticCurveTo(x, y + h, x, y + h - r);
      sh.lineTo(x, y + r);
      sh.quadraticCurveTo(x, y, x + r, y);
      return sh;
    }

    // Iconic BMW M4 G82 Front Face (rounded twin kidney grilles shifted -0.07 back along Z, proud of hl - 0.075 nose cap!)
    if (isM4) {
      const grilleZ = hl - 0.08; // shifted ~0.07 back from hl - 0.01
      const surroundGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.29, 0.39, 0.095), { depth: 0.042, bevelEnabled: true, bevelThickness: 0.010, bevelSize: 0.012, bevelSegments: 3 });
      const coreGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.23, 0.33, 0.075), { depth: 0.045, bevelEnabled: false });
      for (const side of [-1, 1]) {
        const surround = new THREE.Mesh(surroundGeo, carbonMat);
        surround.position.set(side * 0.185, baseY + 0.25, grilleZ - 0.012);
        bodyGroup.add(surround);

        const core = new THREE.Mesh(coreGeo, matteMat);
        core.position.set(side * 0.185, baseY + 0.25, grilleZ - 0.010);
        bodyGroup.add(core);

        for (let r = -2; r <= 2; r++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.015, 0.05), carbonMat);
          slat.position.set(side * 0.185, baseY + 0.25 + r * 0.058, grilleZ + 0.022);
          bodyGroup.add(slat);
        }

        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), matteMat);
        intake.position.set(side * (hw * 0.62), baseY + 0.17, hl - 0.09);
        intake.rotation.y = side * 0.22;
        bodyGroup.add(intake);

        // Twin-L BMW Laser DRL headlights flush-proud on front edge
        const hlBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.09), matteMat);
        hlBack.position.set(side * (hw * 0.56), baseY + 0.37, hl - 0.09);
        hlBack.rotation.y = side * 0.24;
        bodyGroup.add(hlBack);
        for (const uOff of [-0.075, 0.075]) {
          const drl = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.026, 0.10), drlMat);
          drl.position.set(side * (hw * 0.56 + uOff), baseY + 0.36, hl - 0.085);
          drl.rotation.y = side * 0.24;
          bodyGroup.add(drl);
        }

        // Subtle side M gill
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.10, 0.30), matteMat);
        gill.position.set(side * (hw * 0.96), baseY + 0.41, halfWB - 0.62);
        bodyGroup.add(gill);
      }

      // Iconic M tri-color vertical grille accent badge (shifted -0.07 back with grille!)
      const mColors = [0x0066b1, 0x1e2c5c, 0xe01d28];
      for (let mc = 0; mc < 3; mc++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.055), new THREE.MeshBasicMaterial({ color: mColors[mc] }));
        stripe.position.set(0.24 + mc * 0.024, baseY + 0.31, grilleZ + 0.026);
        bodyGroup.add(stripe);
      }

      // Flush M Performance carbon ducktail lip spoiler
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.055, 0.18), carbonMat);
      lip.position.set(0, baseY + bH + 0.025, -hl + 0.08);
      lip.rotation.x = -0.32;
      lip.castShadow = true;
      bodyGroup.add(lip);
    } else {
      const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.16, 0.08), matteMat);
      grille.position.set(0, baseY + 0.14, hl - 0.02);
      bodyGroup.add(grille);
      for (const side of [-1, 1]) {
        const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.12), headlightMat);
        hlMesh.position.set(side * (hw * 0.58), baseY + 0.29, hl - 0.18);
        hlMesh.rotation.y = side * 0.28;
        bodyGroup.add(hlMesh);
      }
      const tailY = baseY + bH - 0.02;
      const wingY = isRally ? peak + 0.08 : tailY + 0.32;
      const wingZ = isRally ? -hl + 0.52 : -hl + 0.24;
      const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.04, 0.32), carbonMat);
      wingBlade.position.set(0, wingY, wingZ);
      wingBlade.rotation.x = 0.08;
      wingBlade.castShadow = true;
      bodyGroup.add(wingBlade);
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.25, 0.11), carbonMat);
        strut.position.set(side * 0.38, wingY - 0.13, wingZ + 0.05);
        bodyGroup.add(strut);
      }
    }

    // Rear 3D L-shaped OLED taillights + wide carbon diffuser + quad black-chrome M exhaust tips
    const tailY = baseY + bH - 0.06;
    for (const side of [-1, 1]) {
      const tOut = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.058, 0.08), taillightMat);
      tOut.position.set(side * (hw * 0.56), tailY - 0.05, -hl - 0.01);
      bodyGroup.add(tOut);
      const tVert = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.08), taillightMat);
      tVert.position.set(side * (hw * 0.72), tailY - 0.08, -hl - 0.008);
      bodyGroup.add(tVert);
    }
    const revGeo = new THREE.BoxGeometry(0.20, 0.04, 0.06);
    const revL = new THREE.Mesh(revGeo, reverseMat); revL.position.set(-0.44, tailY - 0.16, -hl - 0.012); bodyGroup.add(revL);
    const revR = revL.clone(); revR.position.x = 0.44; bodyGroup.add(revR);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, 0.20, 0.18), carbonMat);
    diffuser.position.set(0, baseY + 0.13, -hl + 0.02);
    bodyGroup.add(diffuser);
    for (const fx of [-0.50, -0.15, 0.15, 0.50]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.22), matteMat);
      fin.position.set(fx, baseY + 0.12, -hl - 0.02);
      bodyGroup.add(fin);
    }

    const pipeGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.20, 12);
    pipeGeo.rotateX(Math.PI * 0.5);
    const flameGeo = new THREE.ConeGeometry(0.085, 0.96, 8);
    flameGeo.rotateX(-Math.PI * 0.5);
    const flames = [];
    for (const ex of [-0.46, -0.31, 0.31, 0.46]) {
      const pipe = new THREE.Mesh(pipeGeo, exhaustMat);
      pipe.position.set(ex, baseY + 0.15, -hl - 0.06);
      bodyGroup.add(pipe);
    }
    for (const ex of [-0.38, 0.38]) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(ex, baseY + 0.15, -hl - 0.50);
      bodyGroup.add(flame);
      flames.push(flame);
    }

    let headSpotL = null, headSpotR = null, brakeGlow = null;
    if (!opts.isTraffic && !opts.isDisplay) {
      const targetL = new THREE.Object3D(); targetL.position.set(-1.0, 0.05, 36); bodyGroup.add(targetL);
      headSpotL = new THREE.SpotLight(0xfff1d4, 0, 92, Math.PI * 0.27, 0.58, 1.45);
      headSpotL.position.set(-hw * 0.58, baseY + 0.40, hl);
      headSpotL.target = targetL;
      bodyGroup.add(headSpotL);

      const targetR = new THREE.Object3D(); targetR.position.set(1.0, 0.05, 36); bodyGroup.add(targetR);
      headSpotR = new THREE.SpotLight(0xfff1d4, 0, 92, Math.PI * 0.27, 0.58, 1.45);
      headSpotR.position.set(hw * 0.58, baseY + 0.40, hl);
      headSpotR.target = targetR;
      bodyGroup.add(headSpotR);

      brakeGlow = new THREE.PointLight(0xff1830, 0, 11, 2.0);
      brakeGlow.position.set(0, 0.58, -hl - 0.65);
      bodyGroup.add(brakeGlow);
    }

    const wheels = [];
    for (const wd of [
      { x: -halfT, z: halfWB, front: true },
      { x:  halfT, z: halfWB, front: true },
      { x: -halfT, z: -halfWB, front: false },
      { x:  halfT, z: -halfWB, front: false }
    ]) {
      const wObj = createWheel(wr, preset.wheelWidth, preset.caliper, preset.rimColor, !!opts.isTraffic);
      wObj.steerGroup.position.set(wd.x, wr, wd.z);
      root.add(wObj.steerGroup);
      wheels.push({ steerGroup: wObj.steerGroup, spinGroup: wObj.spinGroup, baseX: wd.x, baseY: wr, baseZ: wd.z, front: wd.front });
    }

    // Crisp BMW Roundel hood emblem on procedural M4 fallback
    if (isM4 && HD.Textures.createBMWRoundelTexture) {
      const rTex = HD.Textures.createBMWRoundelTexture();
      const roundelMat = new THREE.MeshPhysicalMaterial({ map: rTex, transparent: true, roughness: 0.14, metalness: 0.35, clearcoat: 1.0, polygonOffset: true, polygonOffsetFactor: -2 });
      const fallbackBadge = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24), roundelMat);
      fallbackBadge.rotation.x = -Math.PI * 0.5 + 0.18;
      fallbackBadge.position.set(0, baseY + bH - 0.12, hl - 0.25);
      bodyGroup.add(fallbackBadge);
    }

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 1.15, L + 1.3),
      new THREE.MeshBasicMaterial({
        map: HD.Textures.createCarShadowTexture(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      })
    );
    shadowPlane.rotation.x = -Math.PI * 0.5;
    shadowPlane.position.y = 0.05;
    root.add(shadowPlane);

    const carObj = {
      root, bodyGroup, wheels, shadowPlane,
      headlightMat, taillightMat, reverseMat,
      headSpotL, headSpotR, brakeGlow,
      flames, flameMat, preset,
      gt3LightsMat: null,
      disposed: false
    };

    // Upgrade BMW M4 presets (and Festival display plinth) to the uploaded real BMW M4 GT3 EVO GLB!
    if (isM4 && !opts.isTraffic && HD.GLBLoader) {
      HD.GLBLoader.load('assets/bmw_m4_gt3.glb').then(function (glb) {
        if (carObj.disposed) return;

        // Swap body shell while keeping SpotLights, PointLight & exhaust flames attached
        const keep = new Set();
        if (headSpotL) { keep.add(headSpotL); keep.add(headSpotL.target); }
        if (headSpotR) { keep.add(headSpotR); keep.add(headSpotR.target); }
        if (brakeGlow) keep.add(brakeGlow);
        for (let i = 0; i < flames.length; i++) keep.add(flames[i]);

        for (let i = bodyGroup.children.length - 1; i >= 0; i--) {
          const ch = bodyGroup.children[i];
          if (!keep.has(ch)) bodyGroup.remove(ch);
        }

        const gt3Body = glb.nodesByName['body'];
        if (gt3Body) bodyGroup.add(gt3Body);

        // Flush-mounted crisp BMW Roundel badge on the real GT3 nose/hood above the kidney grilles!
        if (HD.Textures.createBMWRoundelTexture) {
          const bTex = HD.Textures.createBMWRoundelTexture();
          const bMat = new THREE.MeshPhysicalMaterial({
            map: bTex, transparent: true, roughness: 0.12, metalness: 0.35, clearcoat: 1.0,
            polygonOffset: true, polygonOffsetFactor: -3
          });
          const badge = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24), bMat);
          badge.rotation.x = -Math.PI * 0.5 + 0.61;
          badge.position.set(0, 0.608, 2.382);
          bodyGroup.add(badge);
        }

        // Apply preset paint color (Isle of Man Green / Sao Paulo Yellow) & headlight texture handle
        const paintMatGT3 = glb.materialsByName['BMW:MAT_GT3_EVO_car_paint1'];
        if (paintMatGT3) paintMatGT3.color.setHex(preset.paint);
        carObj.gt3LightsMat = glb.materialsByName['BMW:MAT_Lights1'] || null;
        if (opts.isDisplay && carObj.gt3LightsMat) carObj.gt3LightsMat.emissiveIntensity = 1.6;

        // Align lights & Nitro flames to real GT3 EVO nose/tail (Z = -2.50..+2.51)
        if (headSpotL) headSpotL.position.set(-0.72, 0.62, 2.52);
        if (headSpotR) headSpotR.position.set( 0.72, 0.62, 2.52);
        if (brakeGlow) brakeGlow.position.set(0, 0.65, -2.55);
        if (flames.length === 2) {
          flames[0].position.set(-0.44, 0.24, -2.55);
          flames[1].position.set( 0.44, 0.24, -2.55);
        }

        // Swap 4 wheels matching physics.js order: [0]=fr, [1]=fl, [2]=rr, [3]=rl
        const wheelKeys = ['fr', 'fl', 'rr', 'rl'];
        for (let i = 0; i < 4; i++) {
          const key = wheelKeys[i];
          const oldW = wheels[i];
          root.remove(oldW.steerGroup);
          const meta = (glb.wheelMeta && glb.wheelMeta[key]) || { pos: [oldW.baseX, oldW.baseY, oldW.baseZ] };
          const steerGroup = new THREE.Group();
          steerGroup.position.set(meta.pos[0], meta.pos[1], meta.pos[2]);
          const brakeNode = glb.nodesByName['wheel_' + key + '_brake'];
          const spinGroup = glb.nodesByName['wheel_' + key + '_spin'] || new THREE.Group();
          spinGroup.position.set(0, 0, 0);
          if (brakeNode) {
            brakeNode.position.set(0, 0, 0);
            steerGroup.add(brakeNode); // caliper steers with front wheel, never spins!
          }
          steerGroup.add(spinGroup);
          root.add(steerGroup);
          wheels[i] = {
            steerGroup: steerGroup,
            spinGroup: spinGroup,
            baseX: meta.pos[0],
            baseY: meta.pos[1],
            baseZ: meta.pos[2],
            front: i < 2
          };
        }

        // Load seated Gangstar-2255 driver NPC inside the left-hand-drive cockpit (player car!)
        if (!opts.isDisplay) {
          HD.GLBLoader.load('assets/gangster_2255_driver.glb').then(function (npc) {
            if (carObj.disposed) return;
            const driver = npc.root;
            driver.position.set(0.311, 0.56, -0.26); // centered behind steering wheel (+0.311, 0.745, +0.049)
            driver.scale.set(0.82, 0.90, 0.94);      // snug fit inside GT3 bucket seat & under roofline
            bodyGroup.add(driver);
          }).catch(function (err) {
            console.warn('[HorizonDrive] Gangstar-2255 driver GLB load skipped:', err);
          });
        }

        shadowPlane.scale.set(1.02, 1.0, 5.05 / preset.length);
        shadowPlane.position.y = 0.04;
      }).catch(function (err) {
        console.warn('[HorizonDrive] GT3 GLB fallback to procedural model:', err);
      });
    }

    return carObj;
  }

  // 16 completely distinct NPC / Traffic vehicle designs (6 body archetypes!)
  const TRAFFIC_SPECS = [
    { body: 'sedan',  paint: 0xe6e9ef, accent: 0x202630, rim: 0xc2c8d2, width: 1.88, length: 4.72, wheelbase: 2.82, track: 1.66, wheelRadius: 0.34, wheelWidth: 0.23 },
    { body: 'suv',    paint: 0x2a313c, accent: 0x15181e, rim: 0x9aa2b0, width: 2.02, length: 4.86, wheelbase: 2.92, track: 1.78, wheelRadius: 0.40, wheelWidth: 0.27 },
    { body: 'pickup', paint: 0xb82e34, accent: 0x181b20, rim: 0x626a76, width: 2.06, length: 5.32, wheelbase: 3.22, track: 1.80, wheelRadius: 0.43, wheelWidth: 0.29 },
    { body: 'van',    paint: 0xf4f4f0, accent: 0x262a32, rim: 0x8d95a2, width: 2.00, length: 5.08, wheelbase: 3.12, track: 1.76, wheelRadius: 0.37, wheelWidth: 0.24 },
    { body: 'hatch',  paint: 0xe06a22, accent: 0x15181e, rim: 0x2c323c, width: 1.84, length: 4.18, wheelbase: 2.58, track: 1.64, wheelRadius: 0.33, wheelWidth: 0.23 },
    { body: 'coupe',  paint: 0x1a4f96, accent: 0x101318, rim: 0xd0d6df, width: 1.96, length: 4.58, wheelbase: 2.72, track: 1.74, wheelRadius: 0.35, wheelWidth: 0.26 },
    { body: 'suv',    paint: 0xd8c8a8, accent: 0x22201d, rim: 0x3b4048, width: 2.04, length: 4.92, wheelbase: 2.96, track: 1.80, wheelRadius: 0.41, wheelWidth: 0.28 },
    { body: 'sedan',  paint: 0x5c2028, accent: 0x16181e, rim: 0xcbd0d8, width: 1.88, length: 4.78, wheelbase: 2.86, track: 1.68, wheelRadius: 0.34, wheelWidth: 0.23 },
    { body: 'pickup', paint: 0x4b6b82, accent: 0x16191e, rim: 0x808894, width: 2.08, length: 5.38, wheelbase: 3.26, track: 1.82, wheelRadius: 0.44, wheelWidth: 0.30 },
    { body: 'hatch',  paint: 0xd8b422, accent: 0x15181e, rim: 0x262c36, width: 1.86, length: 4.24, wheelbase: 2.60, track: 1.66, wheelRadius: 0.33, wheelWidth: 0.23 },
    { body: 'van',    paint: 0x3c769e, accent: 0x20262e, rim: 0x9fa6b2, width: 2.00, length: 5.02, wheelbase: 3.08, track: 1.76, wheelRadius: 0.37, wheelWidth: 0.24 },
    { body: 'coupe',  paint: 0x8e95a2, accent: 0x14171d, rim: 0x20242c, width: 1.98, length: 4.62, wheelbase: 2.74, track: 1.76, wheelRadius: 0.35, wheelWidth: 0.27 },
    { body: 'suv',    paint: 0x266c62, accent: 0x161a1d, rim: 0xc6ccd6, width: 2.00, length: 4.80, wheelbase: 2.88, track: 1.76, wheelRadius: 0.39, wheelWidth: 0.26 },
    { body: 'sedan',  paint: 0x1f252e, accent: 0x101318, rim: 0xbac2ce, width: 1.90, length: 4.82, wheelbase: 2.88, track: 1.68, wheelRadius: 0.35, wheelWidth: 0.24 },
    { body: 'pickup', paint: 0xd6cfc2, accent: 0x1a1d22, rim: 0x383e48, width: 2.04, length: 5.26, wheelbase: 3.18, track: 1.78, wheelRadius: 0.42, wheelWidth: 0.28 },
    { body: 'coupe',  paint: 0xc83a28, accent: 0x111419, rim: 0x252a33, width: 1.98, length: 4.56, wheelbase: 2.70, track: 1.76, wheelRadius: 0.35, wheelWidth: 0.26 }
  ];

  function createTrafficCarMesh(spec) {
    const root = new THREE.Group();
    const W = spec.width, hw = W * 0.5;
    const L = spec.length, hl = L * 0.5;
    const wr = spec.wheelRadius;
    const halfWB = spec.wheelbase * 0.5;
    const halfT = spec.track * 0.5;
    const baseY = wr * 0.72;
    const body = spec.body;

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: spec.paint, metalness: body === 'van' ? 0.22 : 0.48, roughness: body === 'van' ? 0.38 : 0.20,
      clearcoat: body === 'van' ? 0.45 : 0.92, clearcoatRoughness: 0.08, envMapIntensity: 1.45
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: spec.accent || 0x171b22, roughness: 0.78, metalness: 0.18 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.22, metalness: 0.90 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1624, metalness: 0.18, roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.88
    });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0.9, roughness: 0.1 });
    const taillightMat = new THREE.MeshStandardMaterial({ color: 0x700614, emissive: 0xff1628, emissiveIntensity: 0.65, roughness: 0.12 });

    // Lower chassis body per archetype
    const lowerH = body === 'suv' ? 0.78 : (body === 'pickup' ? 0.80 : (body === 'van' ? 0.86 : (body === 'hatch' ? 0.64 : (body === 'coupe' ? 0.56 : 0.66))));
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(W, lowerH, L), paintMat);
    bodyMesh.position.set(0, baseY + lowerH * 0.5, 0);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    root.add(bodyMesh);

    // Lower dark bumper / cladding band
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.18, L + 0.04), trimMat);
    skirt.position.set(0, baseY + 0.10, 0);
    root.add(skirt);

    // Upper cabin silhouette tailored uniquely to each archetype!
    if (body === 'suv') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.74, L * 0.68), glassMat);
      cab.position.set(0, baseY + lowerH + 0.34, -L * 0.10);
      cab.castShadow = true; root.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.10, L * 0.66), paintMat);
      roof.position.set(0, baseY + lowerH + 0.72, -L * 0.11);
      roof.castShadow = true; root.add(roof);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, L * 0.54), chromeMat);
        rail.position.set(s * (hw * 0.72), baseY + lowerH + 0.80, -L * 0.12);
        root.add(rail);
      }
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.20, 14), trimMat);
      spare.rotation.x = Math.PI * 0.5;
      spare.position.set(0, baseY + lowerH + 0.02, -hl - 0.08);
      root.add(spare);
    } else if (body === 'pickup') {
      // Short crew cab + open rear cargo bed walls!
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.70, L * 0.36), glassMat);
      cab.position.set(0, baseY + lowerH + 0.32, L * 0.08);
      cab.castShadow = true; root.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.89, 0.10, L * 0.35), paintMat);
      roof.position.set(0, baseY + lowerH + 0.69, L * 0.07);
      roof.castShadow = true; root.add(roof);
      const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.08, L * 0.38), trimMat);
      bedFloor.position.set(0, baseY + lowerH - 0.02, -L * 0.28);
      root.add(bedFloor);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, L * 0.39), trimMat);
        rail.position.set(s * (hw * 0.88), baseY + lowerH + 0.10, -L * 0.28);
        root.add(rail);
      }
      const tailgate = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.22, 0.08), paintMat);
      tailgate.position.set(0, baseY + lowerH + 0.10, -hl + 0.04);
      root.add(tailgate);
    } else if (body === 'van') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 1.04, L * 0.80), paintMat);
      box.position.set(0, baseY + lowerH + 0.50, -L * 0.07);
      box.castShadow = true; root.add(box);
      const wind = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.62, 0.12), glassMat);
      wind.position.set(0, baseY + lowerH + 0.38, L * 0.34);
      wind.rotation.x = -0.34; root.add(wind);
      for (const s of [-1, 1]) {
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, L * 0.24), glassMat);
        sWin.position.set(s * (hw * 0.96), baseY + lowerH + 0.44, L * 0.16);
        root.add(sWin);
      }
    } else if (body === 'hatch') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.62, L * 0.60), glassMat);
      cab.position.set(0, baseY + lowerH + 0.28, -L * 0.08);
      cab.castShadow = true; root.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.09, L * 0.56), paintMat);
      roof.position.set(0, baseY + lowerH + 0.60, -L * 0.10);
      roof.castShadow = true; root.add(roof);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.05, 0.24), trimMat);
      wing.position.set(0, baseY + lowerH + 0.66, -hl + 0.22);
      root.add(wing);
    } else if (body === 'coupe') {
      const cabStations = [
        { z: -hl + 0.55, yb: baseY + lowerH - 0.04, ym: baseY + lowerH + 0.10, yt: baseY + lowerH + 0.16, wb: hw * 0.78, wm: hw * 0.74, wt: hw * 0.58, crown: 0.02 },
        { z: -0.95,      yb: baseY + lowerH - 0.04, ym: baseY + lowerH + 0.30, yt: baseY + lowerH + 0.46, wb: hw * 0.84, wm: hw * 0.78, wt: hw * 0.62, crown: 0.03 },
        { z:  0.15,      yb: baseY + lowerH - 0.04, ym: baseY + lowerH + 0.30, yt: baseY + lowerH + 0.48, wb: hw * 0.84, wm: hw * 0.77, wt: hw * 0.62, crown: 0.03 },
        { z:  0.98,      yb: baseY + lowerH - 0.06, ym: baseY + lowerH + 0.04, yt: baseY + lowerH + 0.08, wb: hw * 0.78, wm: hw * 0.72, wt: hw * 0.58, crown: 0.02 }
      ];
      root.add(createLoftedMesh(cabStations, glassMat));
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.05, 0.24), trimMat);
      lip.position.set(0, baseY + lowerH + 0.12, -hl + 0.16);
      lip.rotation.x = -0.22; root.add(lip);
    } else {
      // Executive 4-door sedan
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.56, L * 0.50), glassMat);
      cab.position.set(0, baseY + lowerH + 0.25, -L * 0.03);
      cab.castShadow = true; root.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, L * 0.42), paintMat);
      roof.position.set(0, baseY + lowerH + 0.54, -L * 0.04);
      roof.castShadow = true; root.add(roof);
      const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.04, 0.05), chromeMat);
      grilleBar.position.set(0, baseY + lowerH * 0.52, hl + 0.02);
      root.add(grilleBar);
    }

    // Distinct grille + headlights + taillights
    const gr = new THREE.Mesh(new THREE.BoxGeometry(W * (body === 'van' ? 0.68 : 0.54), lowerH * 0.34, 0.05), trimMat);
    gr.position.set(0, baseY + lowerH * 0.44, hl + 0.01);
    root.add(gr);
    for (const s of [-1, 1]) {
      const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, body === 'coupe' ? 0.08 : 0.13, 0.06), headlightMat);
      hlMesh.position.set(s * (hw * 0.68), baseY + lowerH * (body === 'coupe' ? 0.66 : 0.58), hl + 0.01);
      root.add(hlMesh);
      const tlMesh = new THREE.Mesh(new THREE.BoxGeometry(body === 'pickup' || body === 'van' ? 0.16 : 0.38, body === 'pickup' || body === 'van' ? 0.30 : 0.11, 0.06), taillightMat);
      tlMesh.position.set(s * (hw * (body === 'pickup' || body === 'van' ? 0.84 : 0.64)), baseY + lowerH * 0.64, -hl - 0.01);
      root.add(tlMesh);
      // Side mirrors
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), trimMat);
      mir.position.set(s * (hw + 0.06), baseY + lowerH + 0.08, halfWB * 0.42);
      root.add(mir);
    }

    const wheels = [];
    for (const wd of [
      { x: -halfT, z: halfWB, front: true },
      { x:  halfT, z: halfWB, front: true },
      { x: -halfT, z: -halfWB, front: false },
      { x:  halfT, z: -halfWB, front: false }
    ]) {
      const wObj = createWheel(wr, spec.wheelWidth, 0x505660, spec.rim, true);
      wObj.steerGroup.position.set(wd.x, wr, wd.z);
      root.add(wObj.steerGroup);
      wheels.push({ steerGroup: wObj.steerGroup, spinGroup: wObj.spinGroup });
    }

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 0.9, L + 1.0),
      new THREE.MeshBasicMaterial({
        map: HD.Textures.createCarShadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
      })
    );
    shadowPlane.rotation.x = -Math.PI * 0.5;
    shadowPlane.position.y = 0.05;
    root.add(shadowPlane);

    return { root, wheels, headlightMat, taillightMat };
  }

  HD.Cars = { PRESETS: CAR_PRESETS, TRAFFIC_SPECS, createCarMesh, createTrafficCarMesh };
})(window.HD);
