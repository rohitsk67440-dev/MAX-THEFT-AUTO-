/* MAX THEFT AUTO world builder: Indian city grid (Mumbai/Delhi feel), ring road, NH highway, village, coast, traffic */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;
  const W = HD.World;

  const TOD_PRESETS = [
    {
      name: 'Golden Hour',
      sunPos: [260, 96, 175],
      sunColor: 0xffd79e, sunIntensity: 2.55,
      hemiSky: 0x86c0f5, hemiGround: 0x6b583d, hemiIntensity: 1.25,
      fogColor: 0xdcc09b, fogNear: 380, fogFar: 2250,
      skyTop: '#194f9c', skyMid: '#68a4d9', skyHorizon: '#f5c78e',
      cloudLight: '#fff3dc', cloudShade: '#8c9fb8', starAmt: 0.0,
      groundRefl: '#584a34', waterShallow: '#1aa6b5', waterDeep: '#094366',
      lampsOn: false, exposure: 1.06
    },
    {
      name: 'Midday',
      sunPos: [110, 310, 125],
      sunColor: 0xfff8eb, sunIntensity: 2.75,
      hemiSky: 0x99d0ff, hemiGround: 0x6b734e, hemiIntensity: 1.08,
      fogColor: 0xc2dced, fogNear: 440, fogFar: 2500,
      skyTop: '#175bb8', skyMid: '#62ace8', skyHorizon: '#d9ecf7',
      cloudLight: '#ffffff', cloudShade: '#a4b9d1', starAmt: 0.0,
      groundRefl: '#525f41', waterShallow: '#16b3c2', waterDeep: '#0a5282',
      lampsOn: false, exposure: 1.02
    },
    {
      name: 'Sunset',
      sunPos: [-290, 42, 95],
      sunColor: 0xff7b42, sunIntensity: 2.25,
      hemiSky: 0x9160a3, hemiGround: 0x4a2f2b, hemiIntensity: 0.72,
      fogColor: 0xc97458, fogNear: 320, fogFar: 1950,
      skyTop: '#182459', skyMid: '#8a4378', skyHorizon: '#ff8a4c',
      cloudLight: '#ffc18c', cloudShade: '#543c66', starAmt: 0.25,
      groundRefl: '#3b2622', waterShallow: '#21758a', waterDeep: '#0f2847',
      lampsOn: true, exposure: 1.08
    },
    {
      name: 'Night',
      sunPos: [-160, 190, -140],
      sunColor: 0xa4c0ff, sunIntensity: 0.68,
      hemiSky: 0x1e3059, hemiGround: 0x0e121a, hemiIntensity: 0.48,
      fogColor: 0x0c1428, fogNear: 240, fogFar: 1550,
      skyTop: '#030612', skyMid: '#09152e', skyHorizon: '#18284a',
      cloudLight: '#283d63', cloudShade: '#0b1224', starAmt: 1.0,
      groundRefl: '#080c16', waterShallow: '#0c2c44', waterDeep: '#040e1f',
      lampsOn: true, exposure: 1.18
    }
  ];

  // ------------------------------------------------------------ geometry helpers
  function Builder(useUV, useColor) {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = [];
    this.useUV = !!useUV; this.useColor = !!useColor;
  }
  Builder.prototype.quad = function (p0, p1, p2, p3, n, uvs, c) {
    const base = this.pos.length / 3;
    const ps = [p0, p1, p2, p3];
    for (let i = 0; i < 4; i++) {
      this.pos.push(ps[i][0], ps[i][1], ps[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      if (this.useUV) this.uv.push(uvs ? uvs[i][0] : 0, uvs ? uvs[i][1] : 0);
      if (this.useColor) this.col.push(c[0], c[1], c[2]);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  Builder.prototype.build = function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.useUV) geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.useColor) geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    return geo;
  };

  const _c = new THREE.Color();
  function rgb(hex) { _c.setHex(hex); return [_c.r, _c.g, _c.b]; }

  // Add an oriented box to a builder: walls to wallBuilder, roof to roofBuilder
  function addBuildingBox(wallB, roofB, cx, cz, w, d, h, yaw, baseY, colorHex, roofHex, roofH) {
    const cy = Math.cos(yaw || 0), sy = Math.sin(yaw || 0);
    const rot = function (lx, lz) { return [cx + lx * cy + lz * sy, cz - lx * sy + lz * cy]; };
    const rotN = function (nx, nz) { return [nx * cy + nz * sy, -nx * sy + nz * cy]; };
    const hw = w * 0.5, hd = d * 0.5;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const wc = rgb(colorHex);
    const rc = rgb(roofHex || 0x8a8378);
    for (let s = 0; s < 4; s++) {
      const a = corners[s], b = corners[(s + 1) % 4];
      const A = rot(a[0], a[1]), B = rot(b[0], b[1]);
      const dx = B[0] - A[0], dz = B[1] - A[1];
      const len = Math.hypot(dx, dz) || 1;
      const n = rotN(dz / len, -dx / len);
      const y0 = baseY, y1 = baseY + h;
      const u1 = len / 8.0, v0 = 0, v1 = h / 12.0;
      // p0 = B bottom, p1 = A bottom, p2 = A top, p3 = B top  (outward CCW)
      wallB.quad(
        [B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]],
        [n[0], 0, n[1]],
        [[u1, v0], [0, v0], [0, v1], [u1, v1]],
        wc
      );
    }
    // Roof (parapet slab slightly above the wall top)
    const yT = baseY + h + (roofH === undefined ? 0.55 : roofH);
    const r0 = rot(-hw, -hd), r1 = rot(-hw, hd), r2 = rot(hw, hd), r3 = rot(hw, -hd);
    roofB.quad([r0[0], yT, r0[1]], [r1[0], yT, r1[1]], [r2[0], yT, r2[1]], [r3[0], yT, r3[1]], [0, 1, 0], null, rc);
  }

  // Road ribbon (works for closed loops and open polylines)
  function buildRoadRibbon(road, halfWidth, yOffset, mat, tileLength) {
    const group = new THREE.Group();
    const pts = road.pts;
    const n = pts.length;
    const closed = road.closed;
    const segCount = closed ? n : n - 1;
    const positions = [], normals = [], uvs = [], indices = [];
    const skPos = [], skIdx = [];
    const skirtW = 4.2, skirtDrop = 1.4;
    let accDist = 0;
    for (let k = 0; k <= segCount; k++) {
      const p = pts[k % n];
      const lx = p.x - p.nx * halfWidth, lz = p.z - p.nz * halfWidth;
      const rx = p.x + p.nx * halfWidth, rz = p.z + p.nz * halfWidth;
      const ry = p.y + yOffset;
      positions.push(lx, ry, lz, rx, ry, rz);
      normals.push(0, 1, 0, 0, 1, 0);
      const v = accDist / tileLength;
      uvs.push(0, v, 1, v);
      skPos.push(
        lx - p.nx * skirtW, ry - skirtDrop, lz - p.nz * skirtW,
        lx, ry - 0.02, lz,
        rx, ry - 0.02, rz,
        rx + p.nx * skirtW, ry - skirtDrop, rz + p.nz * skirtW
      );
      if (k < segCount) {
        const base = k * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        const sb = k * 4;
        skIdx.push(sb, sb + 1, sb + 4, sb + 1, sb + 5, sb + 4);
        skIdx.push(sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6);
        accDist += p.segLen;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const roadMesh = new THREE.Mesh(geo, mat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    const skGeo = new THREE.BufferGeometry();
    skGeo.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
    skGeo.setIndex(skIdx);
    skGeo.computeVertexNormals();
    const skMat = new THREE.MeshStandardMaterial({ color: 0x8c8578, roughness: 0.96, side: THREE.DoubleSide });
    const skMesh = new THREE.Mesh(skGeo, skMat);
    skMesh.receiveShadow = true;
    group.add(skMesh);
    return group;
  }

  // ------------------------------------------------------------ WORLD
  function buildWorld(scene) {
    const rand = M.seededRandom(2026);
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // 1. SKY DOME
    const skyGeo = new THREE.SphereGeometry(3200, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        topColor: { value: new THREE.Color(TOD_PRESETS[0].skyTop) },
        midColor: { value: new THREE.Color(TOD_PRESETS[0].skyMid) },
        horizonColor: { value: new THREE.Color(TOD_PRESETS[0].skyHorizon) },
        cloudLight: { value: new THREE.Color(TOD_PRESETS[0].cloudLight) },
        cloudShade: { value: new THREE.Color(TOD_PRESETS[0].cloudShade) },
        sunDir: { value: new THREE.Vector3(0.7, 0.28, 0.5).normalize() },
        sunColor: { value: new THREE.Color(0xffd79e) },
        uStarAmt: { value: 0.0 }
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 topColor;',
        'uniform vec3 midColor;',
        'uniform vec3 horizonColor;',
        'uniform vec3 cloudLight;',
        'uniform vec3 cloudShade;',
        'uniform vec3 sunDir;',
        'uniform vec3 sunColor;',
        'uniform float uStarAmt;',
        'varying vec3 vDir;',
        'float hash(vec2 p) {',
        '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
        '}',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0; float a = 0.5;',
        '  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }',
        '  return v;',
        '}',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        '  vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));',
        '  col = mix(col, topColor, smoothstep(0.24, 0.85, h));',
        '  float sunAmt = max(dot(d, sunDir), 0.0);',
        '  col += sunColor * pow(sunAmt, 7.0) * 0.28;',
        '  col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9990, 0.9996, sunAmt) * 0.9;',
        '  if (d.y > 0.03) {',
        '    vec2 cuv = d.xz / (d.y + 0.20) * 1.45 + vec2(uTime * 0.009, uTime * 0.004);',
        '    float n = fbm(cuv);',
        '    float n2 = fbm(cuv + sunDir.xz * 0.14);',
        '    float dens = smoothstep(0.47, 0.78, n);',
        '    float rim = clamp(0.55 + (n - n2) * 3.0 + pow(sunAmt, 4.0) * 0.55, 0.0, 1.0);',
        '    vec3 cCol = mix(cloudShade, cloudLight, rim);',
        '    float fade = smoothstep(0.03, 0.24, d.y) * (1.0 - smoothstep(0.85, 1.0, d.y) * 0.2);',
        '    col = mix(col, cCol, dens * fade * 0.86);',
        '  }',
        '  if (uStarAmt > 0.01 && d.y > 0.08) {',
        '    vec2 suv = floor(d.xz / (d.y + 0.35) * 180.0);',
        '    float s = hash(suv);',
        '    if (s > 0.9945) {',
        '      float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 200.0);',
        '      col += vec3(0.9, 0.95, 1.0) * tw * uStarAmt * smoothstep(0.08, 0.38, d.y);',
        '    }',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    worldGroup.add(skyDome);

    // 2. TERRAIN HEIGHTFIELD
    const segs = 256;
    const tGeo = new THREE.PlaneGeometry(W.WORLD_SIZE, W.WORLD_SIZE, segs, segs);
    tGeo.rotateX(-Math.PI * 0.5);
    const pos = tGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand = new THREE.Color(0xe2cc9a);
    const cWetSand = new THREE.Color(0x9b8864);
    const cMeadow = new THREE.Color(0x7f8f4a);
    const cGrass = new THREE.Color(0x5f7a3f);
    const cHill = new THREE.Color(0x4b6b3c);
    const cCliff = new THREE.Color(0x967c66);
    const cPeak = new THREE.Color(0xb8afa0);
    const cDust = new THREE.Color(0xb79a72);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const g = W.getGroundInfo(x, z, false);
      let underRoad = 0;
      if (g.roadBlend > 0.35) underRoad = 0.18;
      pos.setY(i, g.height - underRoad);
    }
    tGeo.computeVertexNormals();
    const norms = tGeo.attributes.normal;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norms.getY(i);
      const nVar = M.fbm2D(x * 0.014, z * 0.014, 3);
      tmpCol.copy(cMeadow).lerp(cGrass, M.clamp(nVar * 1.15 - 0.15, 0, 1));
      if (y > 14) tmpCol.lerp(cHill, M.smoothstep(14, 40, y) * 0.8);
      if (y > 50) tmpCol.lerp(cPeak, M.smoothstep(50, 90, y));
      // Village bowl: dusty dry earth
      const vAmt = 1 - M.smoothstep(380, 620, Math.hypot(x, z + 1620));
      if (vAmt > 0.01) tmpCol.lerp(cDust, vAmt * 0.45);
      // Beach & wet sand
      if (y < 2.9 && (z > 1030 || x > 1500)) tmpCol.lerp(cSand, 1 - M.smoothstep(0.5, 2.9, y));
      if (y < 0.45) tmpCol.lerp(cWetSand, M.clamp((0.45 - y) / 1.4, 0, 1));
      if (ny < 0.90) tmpCol.lerp(cCliff, M.smoothstep(0.90, 0.66, ny));
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainTex = HD.Textures.createTerrainTextures();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrainTex.map,
      normalMap: terrainTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.94, metalness: 0.02
    });
    const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    worldGroup.add(terrainMesh);

    // Register exact rendered terrain sampler
    const tCols = segs + 1;
    const tHeights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) tHeights[i] = pos.getY(i);
    const tCell = W.WORLD_SIZE / segs;
    W.setVisualTerrainSampler(function (wx, wz) {
      const fx = M.clamp((wx + W.HALF_WORLD) / tCell, 0, segs - 0.0001);
      const fz = M.clamp((wz + W.HALF_WORLD) / tCell, 0, segs - 0.0001);
      const ix = Math.floor(fx), iz = Math.floor(fz);
      const u = fx - ix, v = fz - iz;
      const h00 = tHeights[iz * tCols + ix];
      const h10 = tHeights[iz * tCols + ix + 1];
      const h01 = tHeights[(iz + 1) * tCols + ix];
      const h11 = tHeights[(iz + 1) * tCols + ix + 1];
      if (u + v <= 1.0) return h00 + u * (h10 - h00) + v * (h01 - h00);
      return h11 + (1.0 - u) * (h01 - h11) + (1.0 - v) * (h10 - h11);
    });

    // 3. OCEAN
    const waterGeo = new THREE.PlaneGeometry(7600, 7600, 1, 1);
    waterGeo.rotateX(-Math.PI * 0.5);
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.7, 0.28, 0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xffd79e) },
        uSkyHorizon: { value: new THREE.Color(TOD_PRESETS[0].skyHorizon) },
        uShallow: { value: new THREE.Color(TOD_PRESETS[0].waterShallow) },
        uDeep: { value: new THREE.Color(TOD_PRESETS[0].waterDeep) },
        uFogColor: { value: new THREE.Color(TOD_PRESETS[0].fogColor) },
        uFogFar: { value: TOD_PRESETS[0].fogFar }
      },
      vertexShader: [
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSunColor;',
        'uniform vec3 uSkyHorizon;',
        'uniform vec3 uShallow;',
        'uniform vec3 uDeep;',
        'uniform vec3 uFogColor;',
        'uniform float uFogFar;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec2 p = vWorldPos.xz;',
        '  vec2 d1 = vec2(0.86, 0.51);',
        '  vec2 d2 = vec2(-0.42, 0.91);',
        '  vec2 d3 = vec2(0.24, -0.97);',
        '  float w1 = sin(dot(p, d1) * 0.095 + uTime * 1.35);',
        '  float w2 = sin(dot(p, d2) * 0.145 + uTime * 1.05);',
        '  float w3 = sin(dot(p, d3) * 0.265 + uTime * 1.95);',
        '  vec3 n = normalize(vec3(w1 * d1.x * 0.13 + w2 * d2.x * 0.11 + w3 * d3.x * 0.06, 1.0, w1 * d1.y * 0.13 + w2 * d2.y * 0.11 + w3 * d3.y * 0.06));',
        '  vec3 viewDir = normalize(cameraPosition - vWorldPos);',
        '  float fresnel = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 3.8);',
        '  float shoreSouth = smoothstep(1180.0, 1420.0, p.y);',
        '  float shoreEast = smoothstep(1620.0, 1860.0, p.x) * smoothstep(-700.0, 300.0, p.y);',
        '  float depth = clamp(max(shoreSouth, shoreEast), 0.0, 1.0);',
        '  vec3 baseCol = mix(uShallow, uDeep, depth);',
        '  vec3 coolSkyRefl = mix(vec3(0.54, 0.78, 0.94), uSkyHorizon, 0.28);',
        '  vec3 col = mix(baseCol, coolSkyRefl, clamp(fresnel * 0.56 + 0.05, 0.0, 0.62));',
        '  vec3 halfV = normalize(uSunDir + viewDir);',
        '  float spec = pow(max(dot(n, halfV), 0.0), 110.0);',
        '  float glint = pow(max(dot(n, halfV), 0.0), 18.0);',
        '  col += uSunColor * (spec * 1.8 + glint * 0.22);',
        '  float surfEdge = (1.0 - smoothstep(0.0, 0.24, depth)) * smoothstep(0.45, 0.92, sin(length(p) * 0.14 - uTime * 2.1 + w1 * 1.5));',
        '  col = mix(col, vec3(0.95, 0.98, 1.0), surfEdge * 0.55);',
        '  float dist = length(cameraPosition - vWorldPos);',
        '  float fogAmt = smoothstep(140.0, uFogFar, dist);',
        '  col = mix(col, uFogColor, fogAmt);',
        '  gl_FragColor = vec4(col, mix(0.82, 0.98, clamp(depth + fresnel * 0.4, 0.0, 1.0)));',
        '}'
      ].join('\n')
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = W.WATER_LEVEL;
    worldGroup.add(waterMesh);

    // 4. ROADS (all asphalt roads + village dirt loop)
    const asphaltTex = HD.Textures.createAsphaltTextures();
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex.map, normalMap: asphaltTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.92, metalness: 0.02,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    const dirtTex = HD.Textures.createDirtTextures();
    const dirtMat = new THREE.MeshStandardMaterial({
      map: dirtTex.map, normalMap: dirtTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.96, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    for (let i = 0; i < W.roads.length; i++) {
      const road = W.roads[i];
      const isDirt = road.kind === 'dirt';
      const mat = isDirt ? dirtMat : asphaltMat;
      const hw = road.halfWidth + (isDirt ? 0.5 : 0.7);
      worldGroup.add(buildRoadRibbon(road, hw, 0.16 + road.yOffset, mat, isDirt ? 14 : 18));
    }

    // 5. CITY FOOTPATH SLABS (raised pavements inside every block)
    const slabB = new Builder(false, true);
    const slabColor = rgb(0x9d968a);
    const slabEdge = rgb(0xb3ac9e);
    for (let k = 0; k < W.cityBlocks.length; k++) {
      const b = W.cityBlocks[k];
      const x0 = b.x0 + 7, x1 = b.x1 - 7, z0 = b.z0 + 7, z1 = b.z1 - 7;
      const y = W.GROUND_Y + 0.09;
      slabB.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0], null, slabColor);
    }
    const slabMesh = new THREE.Mesh(slabB.build(), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.96, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    }));
    slabMesh.receiveShadow = true;
    worldGroup.add(slabMesh);

    // 6. CITY BUILDINGS (merged: windowed walls + flat roofs)
    const wallB = new Builder(true, true);
    const roofB = new Builder(false, true);
    const hutRoofB = new Builder(false, true);
    for (let i = 0; i < W.buildings.length; i++) {
      const b = W.buildings[i];
      const roofCol = (b.color & 0xfefefe) * 0.55 + 0x3a3a3a;
      addBuildingBox(wallB, roofB, b.x, b.z, b.w, b.d, b.h, b.yaw, W.GROUND_Y + 0.1, b.color, roofCol, 0.5);
      // Rooftop water tank / mumty on some roofs
      if (b.kind !== 'shop' && ((i * 7919) % 5) < 2) {
        const tankW = Math.min(b.w * 0.32, 4.2), tankD = Math.min(b.d * 0.32, 3.6);
        addBuildingBox(roofB, roofB, b.x + (b.w * 0.18), b.z - (b.d * 0.15), tankW, tankD, 2.2, 0,
          W.GROUND_Y + 0.1 + b.h + 0.55, 0x6f7d86, 0x55606a, 0.25);
      }
    }
    // Village huts: plastered walls + pitched thatch/tile roofs
    for (let i = 0; i < W.village.huts.length; i++) {
      const h = W.village.huts[i];
      addBuildingBox(wallB, hutRoofB, h.x, h.z, h.w, h.d, h.h, h.yaw, W.GROUND_Y + 0.1, h.wall, h.roof, 0.1);
      // Pyramid roof
      const y0 = W.GROUND_Y + 0.1 + h.h + 0.1;
      const apex = [h.x, y0 + h.w * 0.42, h.z];
      const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw);
      const rot = function (lx, lz) { return [h.x + lx * cy + lz * sy, h.z - lx * sy + lz * cy]; };
      const hw = h.w * 0.58, hd = h.d * 0.58;
      const cs = [rot(-hw, -hd), rot(hw, -hd), rot(hw, hd), rot(-hw, hd)];
      const rc = rgb(h.roof);
      const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3();
      for (let s = 0; s < 4; s++) {
        const a = cs[s], b = cs[(s + 1) % 4];
        const P0 = [b[0], y0, b[1]], P1 = [a[0], y0, a[1]], P2 = apex;
        vA.set(P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]);
        vB.set(P2[0] - P0[0], P2[1] - P0[1], P2[2] - P0[2]);
        vN.crossVectors(vA, vB).normalize();
        if (vN.y < 0) {
          vN.negate();
          hutRoofB.quad(P1, P0, P2, P2, [vN.x, vN.y, vN.z], null, rc);
        } else {
          hutRoofB.quad(P0, P1, P2, P2, [vN.x, vN.y, vN.z], null, rc);
        }
      }
    }

    const facadeTex = HD.Textures.createCityFacadeTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeTex, vertexColors: true, roughness: 0.88, metalness: 0.02
    });
    const wallMesh = new THREE.Mesh(wallB.build(), wallMat);
    wallMesh.castShadow = true; wallMesh.receiveShadow = true;
    worldGroup.add(wallMesh);

    const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 });
    const roofMesh = new THREE.Mesh(roofB.build(), roofMat);
    roofMesh.castShadow = true; roofMesh.receiveShadow = true;
    worldGroup.add(roofMesh);
    const hutRoofMesh = new THREE.Mesh(hutRoofB.build(), roofMat);
    hutRoofMesh.castShadow = true; hutRoofMesh.receiveShadow = true;
    worldGroup.add(hutRoofMesh);

    // 7. LANDMARKS
    const stoneB = new Builder(false, true);
    // 7a. India-Gate style arch in the central park
    (function () {
      const ax = W.park.arch.x, az = W.park.arch.z;
      const stone = rgb(0xd8cdb8), dark = rgb(0xb9ad96);
      addBuildingBox(stoneB, stoneB, ax - 9, az, 4, 5, 17, 0, W.GROUND_Y + 0.1, 0xd8cdb8, 0xc4b8a1, 0.3);
      addBuildingBox(stoneB, stoneB, ax + 9, az, 4, 5, 17, 0, W.GROUND_Y + 0.1, 0xd8cdb8, 0xc4b8a1, 0.3);
      addBuildingBox(stoneB, stoneB, ax, az, 22, 5, 3.2, 0, W.GROUND_Y + 17.1, 0xd8cdb8, 0xc4b8a1, 0.3);
      addBuildingBox(stoneB, stoneB, ax, az, 12, 4, 2.2, 0, W.GROUND_Y + 20.4, 0xe0d5c0, 0xc4b8a1, 0.3);
      // Park lawn
      const y = W.GROUND_Y + 0.12;
      stoneB.quad([10, y, 10], [10, y, 270], [270, y, 270], [270, y, 10], [0, 1, 0], null, rgb(0x5f8a45));
      // Paths
      stoneB.quad([130, y + 0.02, 12], [130, y + 0.02, 268], [150, y + 0.02, 268], [150, y + 0.02, 12], [0, 1, 0], null, rgb(0xc9c0ab));
      stoneB.quad([12, y + 0.02, 132], [12, y + 0.02, 168], [268, y + 0.02, 168], [268, y + 0.02, 132], [0, 1, 0], null, rgb(0xc9c0ab));
      // Park boundary wall (low)
      for (let s = 0; s < 4; s++) {
        const cx = s < 2 ? 140 : (s === 2 ? 12 : 268);
        const cz = s < 2 ? (s === 0 ? 12 : 268) : 140;
        addBuildingBox(stoneB, stoneB, cx, cz, s < 2 ? 256 : 1.2, s < 2 ? 1.2 : 256, 1.1, 0, W.GROUND_Y + 0.1, 0xcfc5ae, 0xbdb39c, 0.15);
      }
    })();

    // 7b. Temple (stepped shikhara) at the temple block
    (function () {
      const tx = W.temple.x, tz = W.temple.z;
      addBuildingBox(stoneB, stoneB, tx, tz, 30, 26, 5, 0, W.GROUND_Y + 0.1, 0xe8c9a0, 0xc9a97c, 0.4);
      addBuildingBox(stoneB, stoneB, tx, tz, 20, 17, 6, 0, W.GROUND_Y + 5.1, 0xf0d7b4, 0xc9a97c, 0.4);
      addBuildingBox(stoneB, stoneB, tx, tz, 12, 10, 7, 0, W.GROUND_Y + 11.1, 0xf6e0c0, 0xd7a05a, 0.4);
      addBuildingBox(stoneB, stoneB, tx, tz, 7, 6, 6, 0, W.GROUND_Y + 18.1, 0xffd08a, 0xe0a24a, 0.4);
      addBuildingBox(stoneB, stoneB, tx, tz, 3, 3, 4, 0, W.GROUND_Y + 24.1, 0xffc46b, 0xe0a24a, 0.6);
      // Flag pole
      addBuildingBox(stoneB, stoneB, tx, tz, 0.35, 0.35, 9, 0, W.GROUND_Y + 28.1, 0xcfd6dd, 0xcfd6dd, 0.1);
    })();

    // 7c. City gate on the NH highway (two pillars + sign beam)
    (function () {
      const gx = W.cityGate.x, gz = W.cityGate.z;
      addBuildingBox(stoneB, stoneB, gx - 14, gz, 4, 4, 14, 0, W.GROUND_Y + 0.1, 0xe7e2d6, 0xc9c2b3, 0.4);
      addBuildingBox(stoneB, stoneB, gx + 14, gz, 4, 4, 14, 0, W.GROUND_Y + 0.1, 0xe7e2d6, 0xc9c2b3, 0.4);
      addBuildingBox(stoneB, stoneB, gx, gz, 32, 3, 2.6, 0, W.GROUND_Y + 14.1, 0xd94f2b, 0x8f2f1a, 0.4);
      const signMat = new THREE.MeshStandardMaterial({
        map: HD.Textures.createBannerTexture('MAX CITY', 'Welcome to the city', '#ffb703'),
        roughness: 0.8, emissive: 0x221100, emissiveIntensity: 0.3
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.2), signMat);
      sign.position.set(gx, W.GROUND_Y + 17.4, gz - 1.7);
      sign.rotation.y = Math.PI;
      worldGroup.add(sign);
      const sign2 = sign.clone();
      sign2.position.z = gz + 1.7;
      sign2.rotation.y = 0;
      worldGroup.add(sign2);
    })();

    // 7d. Safehouse yard (green lawn + garage sign) & Police HQ beacon
    (function () {
      const y = W.GROUND_Y + 0.12;
      stoneB.quad([-268, y, 10], [-268, y, 268], [-12, y, 268], [-12, y, 10], [0, 1, 0], null, rgb(0x7d8f63));
    })();

    const stoneMesh = new THREE.Mesh(stoneB.build(), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.9, metalness: 0.02
    }));
    stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
    worldGroup.add(stoneMesh);

    // 7e. Police HQ blue sign
    (function () {
      const p = W.policeStation;
      const signMat = new THREE.MeshStandardMaterial({
        map: HD.Textures.createBannerTexture('POLICE', 'Thana', '#1d4ed8'),
        roughness: 0.7, emissive: 0x0a1a44, emissiveIntensity: 0.6
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 4), signMat);
      sign.position.set(p.x, W.GROUND_Y + 13, p.z - p.d * 0.5 - 0.2);
      sign.rotation.y = Math.PI;
      worldGroup.add(sign);
      const sign2 = sign.clone();
      sign2.position.z = p.z + p.d * 0.5 + 0.2;
      sign2.rotation.y = 0;
      worldGroup.add(sign2);
    })();

    // 8. VILLAGE: fields, well, water tank, pond, village temple
    (function () {
      const mustardTex = HD.Textures.createFieldTexture('mustard');
      const paddyTex = HD.Textures.createFieldTexture('paddy');
      for (let i = 0; i < W.village.fields.length; i++) {
        const f = W.village.fields[i];
        const geo = new THREE.PlaneGeometry(f.w, f.d);
        geo.rotateX(-Math.PI * 0.5);
        const tex = f.kind === 'mustard' ? mustardTex : paddyTex;
        const t2 = tex.clone();
        t2.needsUpdate = true;
        t2.repeat.set(f.w / 22, f.d / 22);
        t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t2, roughness: 0.95 }));
        mesh.position.set(f.x, W.GROUND_Y + 0.12, f.z);
        mesh.receiveShadow = true;
        worldGroup.add(mesh);
      }
      // Well
      const wellBody = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.4, 14),
        new THREE.MeshStandardMaterial({ color: 0x9b8f7c, roughness: 0.95 }));
      wellBody.position.set(W.village.well.x, W.GROUND_Y + 0.7, W.village.well.z);
      worldGroup.add(wellBody);
      const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 2.2, 4),
        new THREE.MeshStandardMaterial({ color: 0x8c5a3c, roughness: 0.9 }));
      wellRoof.position.set(W.village.well.x, W.GROUND_Y + 4.6, W.village.well.z);
      wellRoof.rotation.y = Math.PI * 0.25;
      worldGroup.add(wellRoof);
      // Overhead water tank on legs
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x2f3d4a, roughness: 0.7, metalness: 0.3 });
      const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 4.4, 16), tankMat);
      tankBody.position.set(W.village.tank.x, W.GROUND_Y + 7.6, W.village.tank.z);
      tankBody.castShadow = true;
      worldGroup.add(tankBody);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x7c838c, roughness: 0.8 });
      for (let s = 0; s < 4; s++) {
        const a = s * Math.PI * 0.5 + Math.PI * 0.25;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.6, 0.55), legMat);
        leg.position.set(W.village.tank.x + Math.cos(a) * 3.0, W.GROUND_Y + 2.8, W.village.tank.z + Math.sin(a) * 3.0);
        worldGroup.add(leg);
      }
      // Village pond
      const pond = new THREE.Mesh(new THREE.CircleGeometry(W.village.pond.r, 24),
        new THREE.MeshStandardMaterial({ color: 0x2f7f8c, roughness: 0.25, metalness: 0.1 }));
      pond.rotation.x = -Math.PI * 0.5;
      pond.position.set(W.village.pond.x, W.GROUND_Y + 0.05, W.village.pond.z);
      worldGroup.add(pond);
      // Village temple (own builder — stoneB was already baked above)
      const vtB = new Builder(false, true);
      addBuildingBox(vtB, vtB, W.village.temple.x, W.village.temple.z, 14, 12, 5, 0, W.GROUND_Y + 0.1, 0xe8c9a0, 0xc9a97c, 0.4);
      addBuildingBox(vtB, vtB, W.village.temple.x, W.village.temple.z, 8, 7, 5, 0, W.GROUND_Y + 5.1, 0xf6e0c0, 0xd7a05a, 0.4);
      addBuildingBox(vtB, vtB, W.village.temple.x, W.village.temple.z, 3, 3, 4, 0, W.GROUND_Y + 10.1, 0xffc46b, 0xe0a24a, 0.6);
      const vtMesh = new THREE.Mesh(vtB.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
      vtMesh.castShadow = true; vtMesh.receiveShadow = true;
      worldGroup.add(vtMesh);
    })();

    // 9. STREET LAMPS (instanced poles + glowing heads)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffd27a, emissiveIntensity: 0.05, roughness: 0.4 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.8, metalness: 0.3 });
    const lampCount = W.lamps.length;
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.16, 8.4, 6);
    const headGeo = new THREE.BoxGeometry(1.5, 0.28, 0.55);
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const headInst = new THREE.InstancedMesh(headGeo, lampMat, lampCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lampCount; i++) {
      const l = W.lamps[i];
      dummy.position.set(l.x, W.GROUND_Y + 4.2, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(l.x + Math.sin(l.yaw + Math.PI * 0.5) * 0.6, W.GROUND_Y + 8.4, l.z + Math.cos(l.yaw + Math.PI * 0.5) * 0.6);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    worldGroup.add(poleInst);
    worldGroup.add(headInst);

    // 10. TREES (instanced: trunk + canopy) — park, ring road verges, village, hills
    (function () {
      const treePos = [];
      const rnd = M.seededRandom(4242);
      // Park
      for (let i = 0; i < 46; i++) {
        const x = 20 + rnd() * 240, z = 20 + rnd() * 240;
        if (Math.abs(x - 140) < 16 || Math.abs(z - 140) < 16) continue;
        treePos.push({ x: x, z: z, s: 0.9 + rnd() * 0.7 });
      }
      // Ring road verges
      for (let i = 0; i < W.mainRoad.length; i += 5) {
        const p = W.mainRoad[i];
        const side = (i % 10 === 0) ? 1 : -1;
        const off = W.RING_HALF_WIDTH + 9 + rnd() * 7;
        treePos.push({ x: p.x + p.nx * off * side, z: p.z + p.nz * off * side, s: 0.9 + rnd() * 0.8 });
      }
      // Village & countryside
      for (let i = 0; i < 260; i++) {
        const x = (rnd() - 0.5) * 2400;
        const z = -1250 - rnd() * 900;
        const h = W.getRawTerrainHeight(x, z);
        if (h < 3.0 || h > 55) continue;
        const q = W.queryNearestRoad(x, z);
        if (q && q.dist < 18) continue;
        if (Math.hypot(x, z + 1620) < 420 && rnd() < 0.5) continue;
        treePos.push({ x: x, z: z, s: 0.9 + rnd() * 1.0 });
      }
      // Scattered greenery around the city outskirts
      for (let i = 0; i < 120; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 900 + rnd() * 500;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const h = W.getRawTerrainHeight(x, z);
        if (h < 3.0) continue;
        const q = W.queryNearestRoad(x, z);
        if (q && q.dist < 16) continue;
        treePos.push({ x: x, z: z, s: 0.9 + rnd() * 0.9 });
      }
      const n = treePos.length;
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.4, 6);
      const canopyGeo = new THREE.IcosahedronGeometry(2.5, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6a5136, roughness: 0.95 });
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, n);
      const greens = [0x3f7a34, 0x4c8b3a, 0x2f6b2c, 0x5a9140, 0x3a6f3a];
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const t = treePos[i];
        const gy = W.getRawTerrainHeight(t.x, t.z);
        dummy.position.set(t.x, gy + 1.7 * t.s, t.z);
        dummy.rotation.set(0, rnd() * 6.28, 0);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(t.x, gy + 4.6 * t.s, t.z);
        dummy.scale.set(t.s * (0.9 + rnd() * 0.5), t.s * (0.9 + rnd() * 0.4), t.s * (0.9 + rnd() * 0.5));
        dummy.updateMatrix();
        canopyInst.setMatrixAt(i, dummy.matrix);
        col.setHex(greens[Math.floor(rnd() * greens.length)]);
        canopyInst.setColorAt(i, col);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      canopyInst.castShadow = true;
      worldGroup.add(trunkInst);
      worldGroup.add(canopyInst);
    })();

    // 11. STUNT RAMPS
    const rampMat = new THREE.MeshStandardMaterial({ map: HD.Textures.createRampTexture(), roughness: 0.85 });
    const rampGroup = new THREE.Group();
    for (let i = 0; i < W.ramps.length; i++) {
      const rp = W.ramps[i];
      const geo = new THREE.BoxGeometry(rp.width, 0.5, rp.length);
      const m = new THREE.Mesh(geo, rampMat);
      const gy = W.getGroundInfo(rp.x, rp.z, false).height;
      m.position.set(rp.x, gy + rp.height * 0.5, rp.z);
      m.rotation.order = 'YXZ';
      m.rotation.y = rp.yaw;
      m.rotation.x = -Math.atan2(rp.height, rp.length);
      m.castShadow = true; m.receiveShadow = true;
      rampGroup.add(m);
    }
    worldGroup.add(rampGroup);

    // 12. SPEED TRAP ARCHES
    const trapMeshes = [];
    for (let i = 0; i < W.speedTraps.length; i++) {
      const st = W.speedTraps[i];
      const grp = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: 0x2b3240, roughness: 0.7, metalness: 0.4 });
      const strobeMat = new THREE.MeshBasicMaterial({ color: 0x00eaff });
      const postGeo = new THREE.BoxGeometry(0.7, 8.5, 0.7);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(st.nx * (W.ASPHALT_HALF_WIDTH + 1.6) * side, 4.2, st.nz * (W.ASPHALT_HALF_WIDTH + 1.6) * side);
        grp.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, (W.ASPHALT_HALF_WIDTH + 2.2) * 2), postMat);
      beam.rotation.y = Math.PI * 0.5;
      beam.position.set(0, 8.6, 0);
      grp.add(beam);
      const strobe = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, (W.ASPHALT_HALF_WIDTH + 2) * 1.6), strobeMat);
      strobe.rotation.y = Math.PI * 0.5;
      strobe.position.set(0, 8.1, 0);
      grp.add(strobe);
      grp.position.set(st.x, st.y, st.z);
      grp.rotation.y = st.yaw;
      worldGroup.add(grp);
      trapMeshes.push({ trap: st, group: grp, strobeMat: strobeMat, flash: 0 });
    }

    // 13. RACE CHECKPOINT BEACON
    const cpBeacon = new THREE.Group();
    const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(9, 0.55, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe600 }));
    beaconRing.rotation.x = Math.PI * 0.5;
    beaconRing.position.y = 1.2;
    cpBeacon.add(beaconRing);
    const beaconCol = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 60, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.35, depthWrite: false }));
    beaconCol.position.y = 30;
    cpBeacon.add(beaconCol);
    cpBeacon.visible = false;
    worldGroup.add(cpBeacon);

    // 14. DESTRUCTIBLE TRAFFIC CONES
    const destructibleObjects = [];
    const coneGeo = new THREE.ConeGeometry(0.32, 0.78, 8);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.7 });
    for (let i = 0; i < W.destructibles.length; i++) {
      const d = W.destructibles[i];
      const mesh = new THREE.Mesh(coneGeo, coneMat);
      const dy = W.getGroundInfo(d.x, d.z, false).height;
      mesh.position.set(d.x, dy + 0.39, d.z);
      mesh.castShadow = true;
      worldGroup.add(mesh);
      destructibleObjects.push({
        kind: d.kind, homeX: d.x, homeY: dy + 0.39, homeZ: d.z,
        x: d.x, y: dy + 0.39, z: d.z, r: d.r,
        vx: 0, vy: 0, vz: 0, rotVel: 0, alive: true, mesh: mesh
      });
    }

    // 15. AI TRAFFIC CARS
    const trafficSpecs = HD.Cars.TRAFFIC_SPECS || [];
    const traffic = [];
    const trafficRoutes = [];
    (function () {
      const ring = W.mainRoad, ringRoad = W.getRoad('ring');
      const highway = W.getRoad('highway');
      const dirt = W.dirtRoad;
      const route = function (road) { trafficRoutes.push(road); return road; };
      const plan = [];
      for (let i = 0; i < 6; i++) plan.push({ road: ringRoad, frac: i / 6 });
      plan.push({ road: highway, frac: 0.2 });
      plan.push({ road: highway, frac: 0.72 });
      plan.push({ road: W.getRoad('village-loop'), frac: 0.1 });
      plan.push({ road: W.getRoad('village-loop'), frac: 0.58 });
      ['ns-3', 'ns-1', 'ns-5', 'ns-0', 'ns-6', 'ew-3', 'ew-1', 'ew-5', 'ew-0', 'ew-6'].forEach(function (id, k) {
        plan.push({ road: W.getRoad(id), frac: (k * 0.37) % 1 });
      });
      for (let i = 0; i < plan.length; i++) {
        const p = plan[i];
        const spec = trafficSpecs[i % trafficSpecs.length];
        const meshObj = HD.Cars.createTrafficCarMesh(spec);
        const total = p.road.pts.totalLength;
        const tObj = {
          route: p.road,
          lane: (i % 2 === 0) ? 1 : -1,
          dist: p.frac * total,
          baseSpeed: 12.0 + (i % 4) * 2.2,
          speed: 12.0,
          x: 0, y: 0, z: 0, yaw: 0,
          wheelRadius: spec.wheelRadius || 0.35,
          meshObj: meshObj
        };
        worldGroup.add(meshObj.root);
        traffic.push(tObj);
      }
    })();

    function sampleRoute(road, dist, lane) {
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
      const cy = M.lerp(p0.y, p1.y, frac);
      const nx = M.lerp(p0.nx, p1.nx, frac);
      const nz = M.lerp(p0.nz, p1.nz, frac);
      const tx = M.lerp(p0.tx, p1.tx, frac) * lane;
      const tz = M.lerp(p0.tz, p1.tz, frac) * lane;
      const laneOff = Math.min(3.2, road.halfWidth * 0.42) * lane;
      return { x: cx + nx * laneOff, y: cy, z: cz + nz * laneOff, yaw: Math.atan2(tx, tz) };
    }

    function updateTraffic(dt, playerCar, lampsOn) {
      for (let i = 0; i < traffic.length; i++) {
        const tr = traffic[i];
        const s = sampleRoute(tr.route, tr.dist, tr.lane);
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
        const dx = playerCar.x - s.x, dz = playerCar.z - s.z;
        const forwardDist = dx * fx + dz * fz;
        const sideDist = Math.abs(dx * fz - dz * fx);
        const blocked = forwardDist > 2.5 && forwardDist < 20 && sideDist < 3.6;

        tr.speed = M.damp(tr.speed, blocked ? 0 : tr.baseSpeed, blocked ? 6.5 : 1.8, dt);
        tr.dist += tr.speed * tr.lane * dt;

        const ns = sampleRoute(tr.route, tr.dist, tr.lane);
        const nf = sampleRoute(tr.route, tr.dist + 2.0 * tr.lane, tr.lane);
        const nb = sampleRoute(tr.route, tr.dist - 2.0 * tr.lane, tr.lane);
        const pitch = Math.atan2(nb.y - nf.y, 4.0);
        tr.x = ns.x; tr.y = ns.y; tr.z = ns.z; tr.yaw = ns.yaw;

        tr.meshObj.root.position.set(tr.x, tr.y + 0.16, tr.z);
        tr.meshObj.root.rotation.order = 'YXZ';
        tr.meshObj.root.rotation.set(pitch, tr.yaw, 0);
        tr.meshObj.taillightMat.emissiveIntensity = blocked ? 3.0 : (lampsOn ? 1.15 : 0.45);
        tr.meshObj.headlightMat.emissiveIntensity = lampsOn ? 2.4 : 0.6;
        for (let w = 0; w < 4; w++) {
          tr.meshObj.wheels[w].spinGroup.rotation.x += (tr.speed / (tr.wheelRadius || 0.35)) * dt;
        }
      }
    }

    // 16. TIME OF DAY
    let pmremGen = null;
    let prevEnvRT = null;
    let prevEnvFallbackTex = null;
    function applyTimeOfDay(todIndex, sceneRef, renderer, sunLight, hemiLight) {
      const t = TOD_PRESETS[todIndex % TOD_PRESETS.length];
      const sunDir = new THREE.Vector3(t.sunPos[0], t.sunPos[1], t.sunPos[2]).normalize();
      sunLight.position.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]);
      sunLight.color.setHex(t.sunColor);
      sunLight.intensity = t.sunIntensity;
      hemiLight.color.setHex(t.hemiSky);
      hemiLight.groundColor.setHex(t.hemiGround);
      hemiLight.intensity = t.hemiIntensity;
      sceneRef.fog.color.setHex(t.fogColor);
      sceneRef.fog.near = t.fogNear;
      sceneRef.fog.far = t.fogFar;
      sceneRef.background.setHex(t.fogColor);

      skyMat.uniforms.topColor.value.set(t.skyTop);
      skyMat.uniforms.midColor.value.set(t.skyMid);
      skyMat.uniforms.horizonColor.value.set(t.skyHorizon);
      skyMat.uniforms.cloudLight.value.set(t.cloudLight);
      skyMat.uniforms.cloudShade.value.set(t.cloudShade);
      skyMat.uniforms.sunDir.value.copy(sunDir);
      skyMat.uniforms.sunColor.value.setHex(t.sunColor);
      skyMat.uniforms.uStarAmt.value = t.starAmt;

      waterMat.uniforms.uSunDir.value.copy(sunDir);
      waterMat.uniforms.uSunColor.value.setHex(t.sunColor);
      waterMat.uniforms.uSkyHorizon.value.set(t.skyHorizon);
      waterMat.uniforms.uShallow.value.set(t.waterShallow);
      waterMat.uniforms.uDeep.value.set(t.waterDeep);
      waterMat.uniforms.uFogColor.value.setHex(t.fogColor);
      waterMat.uniforms.uFogFar.value = t.fogFar;

      lampMat.emissiveIntensity = t.lampsOn ? 2.4 : 0.05;
      if (renderer) renderer.toneMappingExposure = t.exposure;

      if (prevEnvRT) { prevEnvRT.dispose(); prevEnvRT = null; }
      if (prevEnvFallbackTex) { prevEnvFallbackTex.dispose(); prevEnvFallbackTex = null; }
      if (renderer && THREE.PMREMGenerator) {
        try {
          if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer);
          const envScene = new THREE.Scene();
          const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 14), skyMat);
          envScene.add(envSky);
          const gDisc = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: t.groundRefl }));
          gDisc.rotation.x = -Math.PI * 0.5;
          gDisc.position.y = -2;
          envScene.add(gDisc);
          prevEnvRT = pmremGen.fromScene(envScene, 0.02);
          sceneRef.environment = prevEnvRT.texture;
          envSky.geometry.dispose();
          gDisc.geometry.dispose();
          gDisc.material.dispose();
        } catch (e) {
          prevEnvFallbackTex = HD.Textures.createEnvTexture(t.skyTop, t.skyMid, t.skyHorizon, t.groundRefl);
          sceneRef.environment = prevEnvFallbackTex;
        }
      } else {
        prevEnvFallbackTex = HD.Textures.createEnvTexture(t.skyTop, t.skyMid, t.skyHorizon, t.groundRefl);
        sceneRef.environment = prevEnvFallbackTex;
      }
      return t;
    }

    function updateWorld(time, dt, playerCar, lampsOn) {
      skyMat.uniforms.uTime.value = time;
      waterMat.uniforms.uTime.value = time;

      for (let i = 0; i < trapMeshes.length; i++) {
        const tm = trapMeshes[i];
        if (tm.flash > 0) {
          tm.flash = Math.max(0, tm.flash - dt * 2.5);
          tm.strobeMat.color.setHex(tm.flash > 0.2 ? 0xffffff : 0x00eaff);
        }
      }
      if (cpBeacon.visible) {
        cpBeacon.rotation.y += dt * 0.8;
        cpBeacon.children[1].material.opacity = 0.25 + 0.15 * Math.sin(time * 4.0);
      }
      for (let i = 0; i < destructibleObjects.length; i++) {
        const d = destructibleObjects[i];
        if (!d.alive) {
          d.vy -= 22 * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          const gy = W.getGroundInfo(d.x, d.z, false).height + 0.26;
          if (d.y < gy) { d.y = gy; d.vy = -d.vy * 0.32; d.vx *= 0.65; d.vz *= 0.65; d.rotVel *= 0.7; }
          d.mesh.position.set(d.x, d.y, d.z);
          d.mesh.rotation.x += d.rotVel * dt;
          d.mesh.rotation.z += d.rotVel * 0.6 * dt;
        }
      }
      updateTraffic(dt, playerCar, lampsOn);
    }

    function resetDestructibles() {
      for (let i = 0; i < destructibleObjects.length; i++) {
        const d = destructibleObjects[i];
        d.alive = true;
        d.x = d.homeX; d.y = d.homeY; d.z = d.homeZ;
        d.vx = d.vy = d.vz = 0; d.rotVel = 0;
        d.mesh.position.set(d.homeX, d.homeY, d.homeZ);
        d.mesh.rotation.set(0, 0, 0);
      }
    }

    return {
      TOD_PRESETS: TOD_PRESETS,
      applyTimeOfDay: applyTimeOfDay,
      updateWorld: updateWorld,
      resetDestructibles: resetDestructibles,
      traffic: traffic,
      destructibleObjects: destructibleObjects,
      trapMeshes: trapMeshes,
      cpBeacon: cpBeacon,
      skyDome: skyDome,
      sampleRoute: sampleRoute
    };
  }

  HD.WorldBuilder = { buildWorld: buildWorld, TOD_PRESETS: TOD_PRESETS };
})(window.HD);
