/* MAX THEFT AUTO — Indian open world data: 5km x 5km city grid (Mumbai/Delhi feel) + ring road + NH highway + village + coast */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;

  const WORLD_SIZE = 5000;
  const HALF_WORLD = WORLD_SIZE * 0.5;
  const WATER_LEVEL = 0.0;
  const PLAYABLE_RADIUS = 2100;
  const GROUND_Y = 2.5;

  // Surface physics & feedback profiles
  const SURFACES = {
    ASPHALT: {
      id: 'ASPHALT', label: 'Tarmac',
      grip: 1.0, lateralGrip: 1.12, rollingDrag: 0.011, bumpAmp: 0.0,
      dustColor: 0x333338, skidPersist: true
    },
    DIRT: {
      id: 'DIRT', label: 'Village Road',
      grip: 0.78, lateralGrip: 0.72, rollingDrag: 0.024, bumpAmp: 0.018,
      dustColor: 0xc2935b, skidPersist: true
    },
    GRASS: {
      id: 'GRASS', label: 'Maidan',
      grip: 0.68, lateralGrip: 0.62, rollingDrag: 0.034, bumpAmp: 0.030,
      dustColor: 0x7e8f4e, skidPersist: false
    },
    SAND: {
      id: 'SAND', label: 'Beach',
      grip: 0.58, lateralGrip: 0.54, rollingDrag: 0.052, bumpAmp: 0.024,
      dustColor: 0xe3cf9a, skidPersist: true
    },
    PAVEMENT: {
      id: 'PAVEMENT', label: 'Footpath',
      grip: 0.95, lateralGrip: 1.02, rollingDrag: 0.014, bumpAmp: 0.004,
      dustColor: 0xb9b2a4, skidPersist: true
    },
    WATER: {
      id: 'WATER', label: 'Sea',
      grip: 0.50, lateralGrip: 0.48, rollingDrag: 0.11, bumpAmp: 0.01,
      dustColor: 0xdff4ff, skidPersist: false
    }
  };

  // ---------------------------------------------------------------- ROADS
  // A road is a polyline of points {x, z, y, tx, tz, nx, nz, segLen, dist} + {closed, halfWidth, kind}
  function finalizeRoad(pts, closed, y) {
    const n = pts.length;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x, tz = next.z - prev.z;
      const l = Math.hypot(tx, tz) || 1;
      p.tx = tx / l; p.tz = tz / l;
      p.nx = -p.tz; p.nz = p.tx;
      p.y = y;
      p.segLen = Math.hypot(next.x - p.x, next.z - p.z);
      p.dist = total;
      total += p.segLen;
    }
    pts.totalLength = total;
    return pts;
  }

  function straightPts(x0, z0, x1, z1, step) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / (step || 20)));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push({ x: M.lerp(x0, x1, t), z: M.lerp(z0, z1, t) });
    }
    return pts;
  }

  const roads = [];
  function addRoad(id, kind, halfWidth, pts, closed, yOffset, name) {
    const road = {
      id: id, kind: kind, halfWidth: halfWidth,
      pts: pts, closed: closed, yOffset: yOffset || 0,
      y: GROUND_Y, name: name || id
    };
    roads.push(road);
    return road;
  }

  // City grid lines (7 avenues x 7 streets -> 6 x 6 blocks)
  const GRID_X = [-840, -560, -280, 0, 280, 560, 840];
  const CITY_HALF = 840;

  for (let i = 0; i < GRID_X.length; i++) {
    const x = GRID_X[i];
    const hw = (x === 0 || Math.abs(x) === 280) ? 9.0 : 7.0;
    addRoad('ns-' + i, 'asphalt', hw,
      finalizeRoad(straightPts(x, -CITY_HALF, x, CITY_HALF, 20), false, GROUND_Y),
      false, 0.03, 'Avenue ' + (i + 1));
  }
  for (let j = 0; j < GRID_X.length; j++) {
    const z = GRID_X[j];
    const hw = (z === 0 || Math.abs(z) === 280) ? 9.0 : 7.0;
    addRoad('ew-' + j, 'asphalt', hw,
      finalizeRoad(straightPts(-CITY_HALF, z, CITY_HALF, z, 20), false, GROUND_Y),
      false, 0.0, 'Street ' + (j + 1));
  }

  // Ring road (6.6 km bypass loop around the city) — also the sprint race circuit
  const RING_HALF_WIDTH = 9.0;
  const ringCP = [
    { x: -1000, y: GROUND_Y, z: -1000 }, { x: 0, y: GROUND_Y, z: -1060 }, { x: 1000, y: GROUND_Y, z: -1000 }, { x: 1090, y: GROUND_Y, z: 0 },
    { x: 1000, y: GROUND_Y, z: 1000 }, { x: 0, y: GROUND_Y, z: 1060 }, { x: -1000, y: GROUND_Y, z: 1000 }, { x: -1090, y: GROUND_Y, z: 0 }
  ];
  const mainRoad = M.sampleClosedSpline(ringCP, 30);
  addRoad('ring', 'asphalt', RING_HALF_WIDTH, mainRoad, true, 0.0, 'Ring Road');

  // NH highway north from the city gate up to the village
  const HIGHWAY_HALF_WIDTH = 10.5;
  addRoad('highway', 'asphalt', HIGHWAY_HALF_WIDTH,
    finalizeRoad(straightPts(0, -CITY_HALF, 0, -1350, 20), false, GROUND_Y),
    false, 0.05, 'NH-48 Highway');

  // City <-> Ring road connectors
  addRoad('link-south', 'asphalt', 9.0,
    finalizeRoad(straightPts(0, CITY_HALF, 0, 1060, 20), false, GROUND_Y), false, 0.0, 'South Link');
  addRoad('link-west', 'asphalt', 9.0,
    finalizeRoad(straightPts(-CITY_HALF, 0, -1090, 0, 20), false, GROUND_Y), false, 0.0, 'West Link');
  addRoad('link-east', 'asphalt', 9.0,
    finalizeRoad(straightPts(CITY_HALF, 0, 1090, 0, 20), false, GROUND_Y), false, 0.0, 'East Link');

  // Village dirt loop around the fields (north)
  const DIRT_HALF_WIDTH = 5.6;
  const villageCP = [
    { x: 0, y: GROUND_Y, z: -1350 }, { x: 300, y: GROUND_Y, z: -1420 }, { x: 380, y: GROUND_Y, z: -1620 }, { x: 300, y: GROUND_Y, z: -1820 },
    { x: 0, y: GROUND_Y, z: -1900 }, { x: -300, y: GROUND_Y, z: -1820 }, { x: -380, y: GROUND_Y, z: -1620 }, { x: -300, y: GROUND_Y, z: -1420 }
  ];
  const dirtRoad = M.sampleClosedSpline(villageCP, 22);
  addRoad('village-loop', 'dirt', DIRT_HALF_WIDTH, dirtRoad, true, 0.0, 'Village Road');

  // Village lanes: N-S lane continuing the highway into the chaupal, and an E-W lane through it
  addRoad('village-ns', 'dirt', 5.0,
    finalizeRoad(straightPts(0, -1350, 0, -1900, 15), false, GROUND_Y), false, 0.02, 'Village Lane');
  addRoad('village-ew', 'dirt', 5.0,
    finalizeRoad(straightPts(-380, -1620, 380, -1620, 15), false, GROUND_Y), false, 0.02, 'Village Lane');

  const ASPHALT_HALF_WIDTH = RING_HALF_WIDTH;

  // ---------------------------------------------------------------- ROAD SPATIAL GRID
  const GRID_CELL = 40;
  const GRID_DIM = Math.ceil(WORLD_SIZE / GRID_CELL);
  const roadGrid = new Array(GRID_DIM * GRID_DIM);

  (function buildRoadGrid() {
    for (let r = 0; r < roads.length; r++) {
      const road = roads[r];
      const pts = road.pts;
      const n = pts.length;
      const segCount = road.closed ? n : n - 1;
      const pad = road.halfWidth + 36;
      for (let i = 0; i < segCount; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad + HALF_WORLD) / GRID_CELL));
        const maxX = Math.min(GRID_DIM - 1, Math.floor((Math.max(a.x, b.x) + pad + HALF_WORLD) / GRID_CELL));
        const minZ = Math.max(0, Math.floor((Math.min(a.z, b.z) - pad + HALF_WORLD) / GRID_CELL));
        const maxZ = Math.min(GRID_DIM - 1, Math.floor((Math.max(a.z, b.z) + pad + HALF_WORLD) / GRID_CELL));
        for (let gz = minZ; gz <= maxZ; gz++) {
          for (let gx = minX; gx <= maxX; gx++) {
            const idx = gz * GRID_DIM + gx;
            if (!roadGrid[idx]) roadGrid[idx] = [];
            roadGrid[idx].push((r << 16) | i);
          }
        }
      }
    }
  })();

  function queryNearestRoad(x, z) {
    const gx = M.clamp(Math.floor((x + HALF_WORLD) / GRID_CELL), 0, GRID_DIM - 1);
    const gz = M.clamp(Math.floor((z + HALF_WORLD) / GRID_CELL), 0, GRID_DIM - 1);
    const bucket = roadGrid[gz * GRID_DIM + gx];
    if (!bucket) return null;
    let bestDistSq = Infinity, bestY = GROUND_Y, bestRoad = null, bestIdx = -1, bestT = 0;
    for (let k = 0; k < bucket.length; k++) {
      const code = bucket[k];
      const road = roads[code >> 16];
      const i = code & 0xFFFF;
      const pts = road.pts;
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const res = M.distToSegmentSq(x, z, a.x, a.z, b.x, b.z);
      if (res.distSq < bestDistSq) {
        bestDistSq = res.distSq;
        bestY = M.lerp(a.y, b.y, res.t);
        bestRoad = road;
        bestIdx = i;
        bestT = res.t;
      }
    }
    if (!bestRoad) return null;
    return { dist: Math.sqrt(bestDistSq), y: bestY, road: bestRoad, idx: bestIdx, t: bestT };
  }

  function queryNearestOnRoad(x, z, road) {
    const pts = road.pts;
    const n = pts.length;
    const segCount = road.closed ? n : n - 1;
    let bestDistSq = Infinity, bestY = GROUND_Y, bestIdx = -1, bestT = 0;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const res = M.distToSegmentSq(x, z, a.x, a.z, b.x, b.z);
      if (res.distSq < bestDistSq) {
        bestDistSq = res.distSq;
        bestY = M.lerp(a.y, b.y, res.t);
        bestIdx = i;
        bestT = res.t;
      }
    }
    if (bestIdx < 0) return null;
    return { dist: Math.sqrt(bestDistSq), y: bestY, idx: bestIdx, t: bestT };
  }

  // ---------------------------------------------------------------- TERRAIN
  function getRawTerrainHeight(x, z) {
    let h = GROUND_Y;

    // Rolling open land outside the city (kept flat inside the city grid and the village bowl)
    const cityMask = 1 - M.smoothstep(900, 1120, Math.max(Math.abs(x), Math.abs(z)));
    const villageMask = 1 - M.smoothstep(430, 620, Math.hypot(x, z + 1620));
    const flat = Math.max(cityMask, villageMask);
    const roll = (M.fbm2D((x + 700) * 0.0016, (z - 300) * 0.0016, 3) - 0.5) * 6.0;
    h += roll * (1 - flat);

    // North-west Aravalli-style hills
    const nwHills = M.smoothstep(-1150, -2150, x) * M.smoothstep(-1100, -2100, z);
    h += nwHills * (88.0 + M.fbm2D(x * 0.0026, z * 0.0026, 3) * 46.0);

    // North-east hills
    const neHills = M.smoothstep(1150, 2150, x) * M.smoothstep(-1100, -2100, z);
    h += neHills * (62.0 + M.fbm2D(x * 0.0030 + 3, z * 0.0030 - 1, 3) * 30.0);

    // Arabian Sea along the south & east shoreline
    const southSea = M.smoothstep(1230, 1400, z);
    const eastSea = M.smoothstep(1680, 1850, x) * M.smoothstep(-700, 300, z);
    const sea = Math.max(southSea, eastSea);
    h = M.lerp(h, -7.0, M.clamp(sea, 0, 1));

    // Soft beach shelf just before the water
    const beachShelf = Math.max(M.smoothstep(1030, 1240, z), M.smoothstep(1520, 1680, x) * M.smoothstep(-700, 300, z));
    if (beachShelf > 0 && sea < 0.02) h = M.lerp(h, 1.4, beachShelf * 0.85);

    return h;
  }

  // Exact rendered terrain-mesh triangle height sampler (registered by worldBuilder.js)
  let visualTerrainSampler = null;
  function setVisualTerrainSampler(fn) { visualTerrainSampler = fn; }
  function getVisualTerrainHeight(x, z) {
    if (visualTerrainSampler) return visualTerrainSampler(x, z);
    return getRawTerrainHeight(x, z);
  }

  // ---------------------------------------------------------------- RAMPS
  const ramps = [
    { id: 'park-ramp',   x: 62,  z: 108,  yaw: 0,              length: 22, width: 11, height: 4.2, surface: 'ASPHALT' },
    { id: 'field-ramp',  x: 560, z: -1560, yaw: Math.PI * 0.5, length: 24, width: 12, height: 4.6, surface: 'DIRT' }
  ];

  // ---------------------------------------------------------------- CITY BLOCKS & BUILDINGS
  const cityBlocks = [];
  const buildings = [];
  const specialBlocks = {
    '3,3': 'park',      // x 0..280,   z 0..280
    '1,4': 'temple',    // x -560..-280, z 280..560
    '2,3': 'safehouse', // x -280..0,  z 0..280
    '4,2': 'police',    // x 280..560, z -560..-280
    '3,2': 'market'     // x 0..280,   z -560..-280
  };

  for (let i = 0; i < GRID_X.length - 1; i++) {
    for (let j = 0; j < GRID_X.length - 1; j++) {
      cityBlocks.push({
        i: i, j: j,
        x0: GRID_X[i], x1: GRID_X[i + 1], z0: GRID_X[j], z1: GRID_X[j + 1],
        cx: (GRID_X[i] + GRID_X[i + 1]) * 0.5, cz: (GRID_X[j] + GRID_X[j + 1]) * 0.5,
        kind: specialBlocks[i + ',' + j] || 'city'
      });
    }
  }
  function getBlock(i, j) {
    for (let k = 0; k < cityBlocks.length; k++) {
      if (cityBlocks[k].i === i && cityBlocks[k].j === j) return cityBlocks[k];
    }
    return null;
  }

  const BUILDING_COLORS = [
    0xe8d9b8, 0xd9b98c, 0xf0c27a, 0xe6a17c, 0xc9d6c0, 0xd8e0e8,
    0xe7c6c1, 0xc7a98a, 0xf2e3c4, 0xb9c8d6, 0xd4a373, 0xa8c4b0,
    0xf2b6a0, 0x9fc4d4, 0xe4c25e
  ];

  function pickHeight(rnd, cx, cz) {
    const dC = Math.hypot(cx, cz);
    if (dC < 430) return 42 + rnd() * 52;   // downtown towers
    if (dC < 780) return 20 + rnd() * 26;
    return 9 + rnd() * 13;                  // outer chawl / shop blocks
  }

  function addBuilding(x, z, w, d, h, yaw, color, kind) {
    buildings.push({ x: x, z: z, w: w, d: d, h: h, yaw: yaw || 0, color: color, kind: kind || 'block' });
  }

  function fillBlockBuildings(b, rnd) {
    const inset = 15; // footpath + setback
    const x0 = b.x0 + inset, x1 = b.x1 - inset, z0 = b.z0 + inset, z1 = b.z1 - inset;
    const edgeDepth = 20;

    // north edge (z = z0, faces -z)
    let x = x0;
    while (x < x1 - 22) {
      const w = 22 + rnd() * 20;
      if (x + w > x1) break;
      const d = 15 + rnd() * 9;
      addBuilding(x + w * 0.5, z0 + d * 0.5, w, d, pickHeight(rnd, x + w * 0.5, z0), 0,
        BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)], 'block');
      x += w + 3 + rnd() * 4;
    }
    // south edge (z = z1)
    x = x0;
    while (x < x1 - 22) {
      const w = 22 + rnd() * 20;
      if (x + w > x1) break;
      const d = 15 + rnd() * 9;
      addBuilding(x + w * 0.5, z1 - d * 0.5, w, d, pickHeight(rnd, x + w * 0.5, z1), 0,
        BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)], 'block');
      x += w + 3 + rnd() * 4;
    }
    // west edge (x = x0) — avoid corner overlap
    let z = z0 + edgeDepth + 4;
    while (z < z1 - edgeDepth - 24) {
      const d = 20 + rnd() * 18;
      if (z + d > z1 - edgeDepth) break;
      const w = 15 + rnd() * 8;
      addBuilding(x0 + w * 0.5, z + d * 0.5, w, d, pickHeight(rnd, x0, z + d * 0.5), 0,
        BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)], 'block');
      z += d + 3 + rnd() * 4;
    }
    // east edge (x = x1)
    z = z0 + edgeDepth + 4;
    while (z < z1 - edgeDepth - 24) {
      const d = 20 + rnd() * 18;
      if (z + d > z1 - edgeDepth) break;
      const w = 15 + rnd() * 8;
      addBuilding(x1 - w * 0.5, z + d * 0.5, w, d, pickHeight(rnd, x1, z + d * 0.5), 0,
        BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)], 'block');
      z += d + 3 + rnd() * 4;
    }
  }

  function fillMarketBuildings(b, rnd) {
    // Dense bazaar: three rows of tiny colourful shops with lanes between
    const cols = 6, rows = 3;
    const cw = (b.x1 - b.x0 - 34) / cols;
    const ch = (b.z1 - b.z0 - 34) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.12) continue;
        const w = cw - 5 - rnd() * 4;
        const d = ch - 8 - rnd() * 6;
        const x = b.x0 + 17 + cw * (c + 0.5);
        const z = b.z0 + 17 + ch * (r + 0.5);
        addBuilding(x, z, w, d, 4.5 + rnd() * 5.5, 0,
          [0xf2c14e, 0xe76f51, 0x2a9d8f, 0xe9c46a, 0xf4a261, 0x8ecae6, 0xffb703, 0xd62828][Math.floor(rnd() * 8)], 'shop');
      }
    }
  }

  for (let k = 0; k < cityBlocks.length; k++) {
    const b = cityBlocks[k];
    const rnd = M.seededRandom(1000 + b.i * 37 + b.j * 101);
    if (b.kind === 'city') fillBlockBuildings(b, rnd);
    else if (b.kind === 'market') fillMarketBuildings(b, rnd);
    // park / temple / safehouse / police blocks are custom landmarks (built in worldBuilder)
  }

  // ---------------------------------------------------------------- LANDMARKS
  const park = { x0: 0, x1: 280, z0: 0, z1: 280, cx: 140, cz: 140, arch: { x: 140, z: 150 } };
  const temple = { x: -420, z: 420, w: 46, d: 40, h: 22 };
  const safehouse = { x: -150, z: 150, r: 26, name: 'Safehouse' };
  const policeStation = { x: 420, z: -420, w: 54, d: 40, h: 16, name: 'Police HQ' };
  const cityGate = { x: 0, z: -840 };

  // Safehouse block: garage + yard, police block: HQ building
  addBuilding(safehouse.x, safehouse.z - 18, 30, 22, 7.5, 0, 0xb8c4cf, 'safehouse');
  addBuilding(policeStation.x, policeStation.z, policeStation.w, policeStation.d, policeStation.h, 0, 0xe9eef5, 'police');

  // ---------------------------------------------------------------- VILLAGE
  const village = {
    x: 0, z: -1620, r: 430,
    huts: [], fields: [],
    temple: { x: 0, z: -1985, w: 20, d: 18, h: 13 },
    well: { x: 150, z: -1500 },
    pond: { x: -170, z: -1450, r: 38 },
    tank: { x: 250, z: -1560 }
  };

  (function buildVillage() {
    const rnd = M.seededRandom(777);
    const pts = dirtRoad;
    for (let i = 0; i < pts.length; i += 9) {
      const p = pts[i];
      const side = (i % 18 === 0) ? 1 : -1;
      const off = DIRT_HALF_WIDTH + 16 + rnd() * 16;
      const hx = p.x + p.nx * off * side;
      const hz = p.z + p.nz * off * side;
      if (Math.hypot(hx, hz + 1620) < 120) continue; // keep the centre clear
      const w = 9 + rnd() * 4, d = 8 + rnd() * 3;
      village.huts.push({
        x: hx, z: hz, w: w, d: d, h: 3.4 + rnd() * 1.2,
        yaw: Math.atan2(p.tx, p.tz) + (rnd() - 0.5) * 0.4,
        wall: [0xd9c39a, 0xc9a97c, 0xe3d2b0, 0xb98d63][Math.floor(rnd() * 4)],
        roof: [0xa8452f, 0x8c5a3c, 0x7a6a4f][Math.floor(rnd() * 3)]
      });
    }
    // Huts lining the village lanes (chaupal cluster)
    for (let l = 0; l < 2; l++) {
      const lane = roads.filter(function (r) { return r.id === (l === 0 ? 'village-ns' : 'village-ew'); })[0];
      const lp = lane.pts;
      for (let i = 2; i < lp.length - 2; i += 3) {
        for (let side = -1; side <= 1; side += 2) {
          if (rnd() < 0.25) continue;
          const off = lane.halfWidth + 9 + rnd() * 12;
          const hx = lp[i].x + lp[i].nx * off * side;
          const hz = lp[i].z + lp[i].nz * off * side;
          if (Math.hypot(hx, hz + 1620) < 45) continue;
          const w = 8.5 + rnd() * 4, d = 7.5 + rnd() * 3;
          village.huts.push({
            x: hx, z: hz, w: w, d: d, h: 3.2 + rnd() * 1.2,
            yaw: Math.atan2(lp[i].tx, lp[i].tz) + (rnd() - 0.5) * 0.3,
            wall: [0xd9c39a, 0xc9a97c, 0xe3d2b0, 0xb98d63][Math.floor(rnd() * 4)],
            roof: [0xa8452f, 0x8c5a3c, 0x7a6a4f][Math.floor(rnd() * 3)]
          });
        }
      }
    }
    village.fields = [
      { x: 620,  z: -1480, w: 280, d: 190, kind: 'mustard' },
      { x: 640,  z: -1800, w: 250, d: 170, kind: 'paddy' },
      { x: -620, z: -1480, w: 260, d: 190, kind: 'paddy' },
      { x: -650, z: -1800, w: 280, d: 170, kind: 'mustard' },
      { x: 0,    z: -2120, w: 320, d: 130, kind: 'paddy' },
      { x: -250, z: -1470, w: 170, d: 110, kind: 'mustard' },
      { x: 250,  z: -1790, w: 170, d: 120, kind: 'paddy' }
    ];
  })();

  // ---------------------------------------------------------------- COLLIDERS
  const staticColliders = [];
  const destructibles = [];

  function addBoxCollider(x, z, w, d, yaw, height, kind) {
    staticColliders.push({
      type: 'box', x: x, z: z, w: w, d: d, yaw: yaw || 0,
      hw: w * 0.5, hd: d * 0.5,
      cos: Math.cos(yaw || 0), sin: Math.sin(yaw || 0),
      height: height || 6, kind: kind || 'building'
    });
  }
  function addCircleCollider(x, z, radius, height, kind) {
    staticColliders.push({ type: 'circle', x: x, z: z, r: radius, height: height || 6, kind: kind || 'tree' });
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    addBoxCollider(b.x, b.z, b.w, b.d, b.yaw, b.h, b.kind);
  }
  for (let i = 0; i < village.huts.length; i++) {
    const h = village.huts[i];
    addBoxCollider(h.x, h.z, h.w, h.d, h.yaw, h.h, 'hut');
  }
  // Landmark colliders
  addBoxCollider(park.arch.x - 9, park.arch.z, 4, 5, 0, 18, 'monument');
  addBoxCollider(park.arch.x + 9, park.arch.z, 4, 5, 0, 18, 'monument');
  addBoxCollider(temple.x, temple.z, temple.w * 0.7, temple.d * 0.7, 0, temple.h, 'temple');
  addCircleCollider(village.temple.x, village.temple.z, 9, village.temple.h, 'temple');
  addCircleCollider(village.well.x, village.well.z, 2.4, 2.0, 'well');
  addCircleCollider(village.tank.x, village.tank.z, 5.0, 8.0, 'tank');
  // City gate pillars
  addBoxCollider(cityGate.x - 14, cityGate.z, 4, 4, 0, 14, 'gate');
  addBoxCollider(cityGate.x + 14, cityGate.z, 4, 4, 0, 14, 'gate');

  // Street lamps along the city grid (also colliders)
  const lamps = [];
  for (let r = 0; r < roads.length; r++) {
    const road = roads[r];
    if (road.kind !== 'asphalt') continue;
    if (road.id.indexOf('link-') === 0) continue;
    const pts = road.pts;
    const step = road.id === 'ring' ? 4 : 5;
    for (let i = 0; i < pts.length; i += step) {
      const p = pts[i];
      const side = (i % (step * 2) === 0) ? 1 : -1;
      const off = road.halfWidth + 1.8;
      const lx = p.x + p.nx * off * side;
      const lz = p.z + p.nz * off * side;
      if (Math.abs(lx) < 1150 && Math.abs(lz) < 1150 && road.id !== 'ring') {
        // keep the city grid tidy: lamps only inside the block edges
      }
      lamps.push({ x: lx, z: lz, yaw: Math.atan2(p.tx, p.tz) });
      addCircleCollider(lx, lz, 0.32, 9, 'lamp');
    }
  }

  // Destructible traffic cones (construction zone + park entrance)
  function addConeLine(x0, z0, x1, z1, count) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      destructibles.push({ kind: 'cone', x: M.lerp(x0, x1, t), z: M.lerp(z0, z1, t), r: 0.42 });
    }
  }
  addConeLine(420, 760, 470, 760, 6);
  addConeLine(420, 790, 470, 790, 6);
  addConeLine(-70, 40, -70, 100, 5);

  // ---------------------------------------------------------------- EVENTS
  const speedTraps = [
    { id: 'trap-ring-n', name: 'Ring Road North', roadIdx: 0 },
    { id: 'trap-ring-e', name: 'Ring Road East', roadIdx: 0 },
    { id: 'trap-ring-s', name: 'Ring Road South', roadIdx: 0 },
    { id: 'trap-highway', name: 'NH-48 Highway', roadIdx: 0 }
  ];
  for (let i = 0; i < speedTraps.length; i++) {
    const st = speedTraps[i];
    const road = st.id === 'trap-highway' ? roads.filter(function (r) { return r.id === 'highway'; })[0] : mainRoad;
    const pts = road.pts || road;
    const idx = st.id === 'trap-highway' ? 12 : Math.floor(mainRoad.length * (0.12 + i * 0.25));
    const p = pts[idx % pts.length];
    st.x = p.x; st.y = p.y; st.z = p.z;
    st.tx = p.tx; st.tz = p.tz; st.nx = p.nx; st.nz = p.nz;
    st.yaw = Math.atan2(p.tx, p.tz);
    st.road = road;
  }

  const driftZones = [
    { id: 'drift-ring-ne', name: 'Ring Road Sweeper', x: 760, z: -760, radius: 140 },
    { id: 'drift-village', name: 'Village Dirt Slide', x: 0, z: -1620, radius: 240 },
    { id: 'drift-market', name: 'Bazaar Lanes', x: 140, z: -420, radius: 120 }
  ];

  // 16 Race Checkpoints around the 6.6km Ring Road
  const raceCheckpoints = [];
  const numCP = 16;
  for (let i = 0; i < numCP; i++) {
    const idx = Math.floor((10 + (i + 1) * (mainRoad.length / numCP)) % mainRoad.length);
    const p = mainRoad[idx];
    raceCheckpoints.push({
      index: i, x: p.x, y: p.y, z: p.z,
      tx: p.tx, tz: p.tz, yaw: Math.atan2(p.tx, p.tz), radius: 18.0
    });
  }

  // ---------------------------------------------------------------- GROUND INFO
  function getGroundInfo(x, z, includeRamps) {
    let h = getRawTerrainHeight(x, z);
    let surface = SURFACES.GRASS;
    let roadBlend = 0;

    const q = queryNearestRoad(x, z);
    let mainDist = 999, dirtDist = 999;
    if (q) {
      const road = q.road;
      if (road.id === 'ring' || road.id === 'highway') mainDist = q.dist;
      if (road.kind === 'dirt') dirtDist = q.dist;
      const blendStart = road.halfWidth + 1.0;
      if (q.dist < 34) {
        const blend = 1 - M.smoothstep(blendStart, 32, q.dist);
        h = M.lerp(h, q.y, blend);
      }
      if (q.dist <= road.halfWidth + 0.45) {
        surface = road.kind === 'dirt' ? SURFACES.DIRT : SURFACES.ASPHALT;
        roadBlend = 1;
      } else if (q.dist <= road.halfWidth + 6.0 && road.kind !== 'dirt') {
        surface = SURFACES.PAVEMENT;
        roadBlend = 0.6;
      }
    }

    if (h < 3.4 && (z > 1080 || x > 1560)) surface = SURFACES.SAND;
    if (h < WATER_LEVEL - 0.12) surface = SURFACES.WATER;

    let onRamp = false;
    let rampLip = false;
    if (includeRamps !== false) {
      for (let i = 0; i < ramps.length; i++) {
        const rp = ramps[i];
        const dx = x - rp.x;
        const dz = z - rp.z;
        const c = Math.cos(rp.yaw);
        const s = Math.sin(rp.yaw);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        if (Math.abs(lx) <= rp.width * 0.5 && Math.abs(lz) <= rp.length * 0.5) {
          const u = (lz + rp.length * 0.5) / rp.length;
          const rampY = h + u * u * rp.height * 0.55 + u * rp.height * 0.45;
          if (rampY > h) {
            h = rampY;
            surface = SURFACES[rp.surface] || SURFACES.ASPHALT;
            onRamp = true;
            if (u > 0.88) rampLip = true;
          }
        }
      }
    }

    return {
      height: h,
      surface: surface,
      roadBlend: roadBlend,
      mainRoadDist: mainDist,
      dirtRoadDist: dirtDist,
      onRamp: onRamp,
      rampLip: rampLip
    };
  }

  // Spawn: on the ring road's north straight, facing along the road (right-hand lane)
  const spawnPt = mainRoad[10];
  const SPAWN = {
    x: spawnPt.x + spawnPt.nx * 3.2,
    z: spawnPt.z + spawnPt.nz * 3.2,
    yaw: Math.atan2(spawnPt.tx, spawnPt.tz)
  };

  HD.World = {
    WORLD_SIZE, HALF_WORLD, WATER_LEVEL, PLAYABLE_RADIUS, GROUND_Y,
    SURFACES, ASPHALT_HALF_WIDTH, DIRT_HALF_WIDTH, RING_HALF_WIDTH, HIGHWAY_HALF_WIDTH,
    mainRoad, dirtRoad, roads, ramps, SPAWN,
    staticColliders, destructibles, buildings, cityBlocks, lamps,
    park, temple, safehouse, policeStation, cityGate,
    village, speedTraps, driftZones, raceCheckpoints,
    getRawTerrainHeight, getGroundInfo, addCircleCollider,
    setVisualTerrainSampler, getVisualTerrainHeight,
    queryNearestRoad,
    queryNearestMainRoad: function (x, z) { return queryNearestOnRoad(x, z, mainRoad); },
    queryNearestDirtRoad: function (x, z) { return queryNearestOnRoad(x, z, dirtRoad); },
    getRoad: function (id) { for (let i = 0; i < roads.length; i++) if (roads[i].id === id) return roads[i]; return null; }
  };
})(window.HD);
