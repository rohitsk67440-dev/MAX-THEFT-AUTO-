/* High-detail procedural PBR textures (albedo, normal, roughness, foliage cutouts, bark, roofs, signage) */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function setupTex(canvas, rx, ry, isColor) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx || 1, ry || 1);
    tex.anisotropy = 8;
    if (isColor && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Generate tangent-space normal map from a grayscale height canvas (Sobel-like)
  function heightToNormalCanvas(hCanvas, strength) {
    const w = hCanvas.width;
    const h = hCanvas.height;
    const hCtx = hCanvas.getContext('2d');
    const src = hCtx.getImageData(0, 0, w, h).data;
    const out = makeCanvas(w, h);
    const oCtx = out.getContext('2d');
    const dst = oCtx.createImageData(w, h);
    const d = dst.data;
    const s = strength || 2.2;

    function sample(x, y) {
      const ix = ((x % w) + w) % w;
      const iy = ((y % h) + h) % h;
      return src[(iy * w + ix) * 4] / 255;
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * s;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * s;
        let nx = -dx;
        let ny = -dy;
        let nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv; ny *= inv; nz *= inv;
        const i = (y * w + x) * 4;
        d[i] = Math.round((nx * 0.5 + 0.5) * 255);
        d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        d[i + 3] = 255;
      }
    }
    oCtx.putImageData(dst, 0, 0);
    return out;
  }

  // High-detail asphalt (albedo + roughness + normal)
  function createAsphaltTextures() {
    const w = 512, h = 512;
    const colC = makeCanvas(w, h);
    const ctx = colC.getContext('2d');
    const rghC = makeCanvas(w, h);
    const rctx = rghC.getContext('2d');
    const hgtC = makeCanvas(w, h);
    const hctx = hgtC.getContext('2d');
    const rand = M.seededRandom(1101);

    // Rich dark charcoal asphalt (sun-lit contrast makes markings & car reflections pop!)
    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = '#c2c2c2';
    rctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, w, h);

    // Subtle macro tonal patching (repaired road tar variation)
    for (let i = 0; i < 42; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pr = 22 + rand() * 58;
      const dark = rand() > 0.5;
      ctx.fillStyle = dark ? 'rgba(20,22,26,0.16)' : 'rgba(68,72,80,0.14)';
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 0.7, pr, 0, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = dark ? 'rgba(130,130,130,0.2)' : 'rgba(220,220,220,0.16)';
      rctx.beginPath();
      rctx.ellipse(px, py, pr * 0.7, pr, 0, 0, Math.PI * 2);
      rctx.fill();
    }

    // Fine mineral stone aggregate grain (color + roughness + bump height)
    for (let i = 0; i < 28000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const s = 1 + (rand() > 0.75 ? 1.5 : 0.7);
      const v = 32 + Math.floor(rand() * 44);
      const glint = rand() > 0.96 ? 24 : 0;
      ctx.fillStyle = `rgb(${v + glint},${v + glint + 1},${v + glint + 4})`;
      ctx.fillRect(x, y, s, s);
      const hv = 90 + Math.floor(rand() * 90);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, s, s);
      const rv = 155 + Math.floor(rand() * 82);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, s, s);
    }

    // Smooth glossy worn tire tracks in both lanes (catches golden low sunlight!)
    const tracks = [0.22, 0.36, 0.64, 0.78];
    for (let t = 0; t < tracks.length; t++) {
      const tx = tracks[t] * w;
      const grad = ctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
      grad.addColorStop(0, 'rgba(16,18,22,0)');
      grad.addColorStop(0.5, 'rgba(14,15,19,0.34)');
      grad.addColorStop(1, 'rgba(16,18,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx - 24, 0, 48, h);

      const rg = rctx.createLinearGradient(tx - 22, 0, tx + 22, 0);
      rg.addColorStop(0, 'rgba(92,92,92,0)');
      rg.addColorStop(0.5, 'rgba(92,92,92,0.58)');
      rg.addColorStop(1, 'rgba(92,92,92,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(tx - 22, 0, 44, h);
    }

    // Subtle thin longitudinal tar seal cracks
    ctx.strokeStyle = 'rgba(18,19,22,0.45)';
    ctx.lineWidth = 1.4;
    for (let c = 0; c < 4; c++) {
      let cx = 70 + rand() * (w - 140);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      for (let y = 0; y <= h; y += 32) {
        cx += (rand() - 0.5) * 14;
        ctx.lineTo(cx, y);
      }
      ctx.stroke();
    }

    // Gravelly blended dusty outer shoulder bands (integrates naturally with terrain!)
    const edges = [
      { x0: 0, x1: 42 },
      { x0: w, x1: w - 42 }
    ];
    for (let e = 0; e < edges.length; e++) {
      const g = ctx.createLinearGradient(edges[e].x0, 0, edges[e].x1, 0);
      g.addColorStop(0, 'rgba(138,116,84,0.92)');
      g.addColorStop(0.45, 'rgba(94,82,64,0.46)');
      g.addColorStop(1, 'rgba(44,47,54,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(edges[e].x0, edges[e].x1), 0, 42, h);
    }

    // Crisp outer reflective white shoulder lines
    ctx.fillStyle = 'rgba(244, 240, 228, 0.92)';
    ctx.fillRect(36, 0, 9, h);
    ctx.fillRect(w - 45, 0, 9, h);

    // Horizon-style double amber center line with dashed passing lane + reflectors
    ctx.fillStyle = 'rgba(245, 192, 66, 0.94)';
    for (let y = 18; y < h; y += 128) {
      ctx.fillRect(w * 0.5 - 5, y, 10, 78);
    }
    // Embedded road cat-eye reflector studs
    ctx.fillStyle = '#ffdf88';
    ctx.fillRect(w * 0.5 - 4, 106, 8, 6);
    ctx.fillRect(w * 0.5 - 4, 362, 8, 6);

    // Light weathering wear speckles over road paint
    ctx.fillStyle = 'rgba(44,47,54,0.28)';
    for (let i = 0; i < 900; i++) {
      ctx.fillRect(32 + rand() * 18, rand() * h, 2, 2);
      ctx.fillRect(w - 50 + rand() * 18, rand() * h, 2, 2);
      ctx.fillRect(w * 0.5 - 7 + rand() * 14, rand() * h, 2, 2);
    }

    const normC = heightToNormalCanvas(hgtC, 2.8);
    return {
      map: setupTex(colC, 1, 1, true),
      roughnessMap: setupTex(rghC, 1, 1, false),
      normalMap: setupTex(normC, 1, 1, false)
    };
  }

  // Packed ochre gravel / dirt rally road with stones & bump normal
  function createDirtTextures() {
    const w = 256, h = 256;
    const colC = makeCanvas(w, h);
    const ctx = colC.getContext('2d');
    const hgtC = makeCanvas(w, h);
    const hctx = hgtC.getContext('2d');
    const rand = M.seededRandom(2202);

    ctx.fillStyle = '#9e7248';
    ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, w, h);

    // Deep tire rut bands
    for (const rx of [0.28, 0.72]) {
      const px = rx * w;
      const g = ctx.createLinearGradient(px - 26, 0, px + 26, 0);
      g.addColorStop(0, 'rgba(84,54,28,0)');
      g.addColorStop(0.5, 'rgba(66,40,18,0.48)');
      g.addColorStop(1, 'rgba(84,54,28,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 26, 0, 52, h);

      const hg = hctx.createLinearGradient(px - 26, 0, px + 26, 0);
      hg.addColorStop(0, 'rgba(128,128,128,0)');
      hg.addColorStop(0.5, 'rgba(68,68,68,0.65)');
      hg.addColorStop(1, 'rgba(128,128,128,0)');
      hctx.fillStyle = hg;
      hctx.fillRect(px - 26, 0, 52, h);
    }

    for (let i = 0; i < 12000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const s = 1 + rand() * 2.4;
      const t = rand();
      ctx.fillStyle = t > 0.7 ? 'rgba(208,168,118,0.5)' : (t > 0.3 ? 'rgba(128,88,52,0.48)' : 'rgba(76,48,26,0.45)');
      ctx.fillRect(x, y, s, s);
      const hv = Math.floor(80 + t * 140);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, s, s);
    }

    // Feathered earthy edge
    for (const [x0, x1] of [[0, 34], [w, w - 34]]) {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(116,112,62,0.75)');
      g.addColorStop(1, 'rgba(158,114,72,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), 0, 34, h);
    }

    return {
      map: setupTex(colC, 1, 1, true),
      normalMap: setupTex(heightToNormalCanvas(hgtC, 2.2), 1, 1, false)
    };
  }

  // Organic terrain detail albedo + normal (grass tufts, soil patches, micro stones)
  function createTerrainTextures() {
    const w = 512, h = 512;
    const colC = makeCanvas(w, h);
    const ctx = colC.getContext('2d');
    const hgtC = makeCanvas(w, h);
    const hctx = hgtC.getContext('2d');
    const rand = M.seededRandom(3303);

    ctx.fillStyle = '#e0e0d8';
    ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, w, h);

    // Subtle clumpy variation
    for (let i = 0; i < 180; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const r = 10 + rand() * 34;
      const v = 185 + Math.floor(rand() * 62);
      ctx.fillStyle = `rgba(${v},${v},${Math.floor(v * 0.94)},0.26)`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine grass blade / grit strokes
    for (let i = 0; i < 24000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const v = 165 + Math.floor(rand() * 90);
      ctx.fillStyle = `rgb(${v},${v},${Math.floor(v * 0.95)})`;
      ctx.fillRect(x, y, 1.8, 3.2);
      const hv = 65 + Math.floor(rand() * 145);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 2, 2.5);
    }

    return {
      map: setupTex(colC, 46, 46, true),
      normalMap: setupTex(heightToNormalCanvas(hgtC, 1.9), 46, 46, false)
    };
  }

  // Alpha-cutout serrated palm frond texture (realistic arching feathery leaves!)
  function createPalmFrondTexture() {
    const w = 128, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    // Central woody rib
    const ribGrad = ctx.createLinearGradient(0, h, 0, 0);
    ribGrad.addColorStop(0, '#6c7c35');
    ribGrad.addColorStop(1, '#8ca844');
    ctx.strokeStyle = ribGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h);
    ctx.lineTo(w * 0.5, 6);
    ctx.stroke();

    // 26 pairs of slender pointed leaflets fanning outward
    const pairs = 26;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = h * (0.94 - t * 0.88);
      const len = Math.sin(Math.pow(t, 0.72) * Math.PI) * 56 + 6;
      const droop = (1 - t) * 14 + 6;
      for (const side of [-1, 1]) {
        const g = ctx.createLinearGradient(w * 0.5, y, w * 0.5 + side * len, y - droop);
        g.addColorStop(0, '#2e5c24');
        g.addColorStop(0.55, '#467a32');
        g.addColorStop(1, '#799c42');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y + 3);
        ctx.quadraticCurveTo(w * 0.5 + side * len * 0.55, y - droop * 0.9, w * 0.5 + side * len, y + 4);
        ctx.quadraticCurveTo(w * 0.5 + side * len * 0.5, y - droop * 0.25 + 6, w * 0.5, y - 3);
        ctx.closePath();
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Alpha-cutout organic foliage cluster texture (for Mediterranean oaks, pines & roadside bushes!)
  function createFoliageClusterTexture(mode) {
    const s = 128;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(mode === 'pine' ? 7701 : 7702);
    ctx.clearRect(0, 0, s, s);

    const leaves = mode === 'pine' ? 115 : 85;
    for (let i = 0; i < leaves; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 44;
      const lx = s * 0.5 + Math.cos(ang) * rad;
      const ly = s * 0.5 + Math.sin(ang) * rad * (mode === 'pine' ? 0.85 : 0.92);
      const sz = mode === 'pine' ? (5 + rand() * 8) : (7 + rand() * 11);
      // Darker inside bottom, sunlit warm olive/emerald top outer
      const light = M.clamp((1 - ly / s) * 0.65 + (rad / 46) * 0.35 + (rand() - 0.5) * 0.2, 0, 1);
      if (mode === 'pine') {
        const r = Math.round(28 + light * 42);
        const g = Math.round(54 + light * 62);
        const b = Math.round(30 + light * 28);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      } else {
        const r = Math.round(56 + light * 68);
        const g = Math.round(82 + light * 74);
        const b = Math.round(34 + light * 30);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.beginPath();
      ctx.ellipse(lx, ly, sz, sz * 0.58, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Bark texture (ringed palm or rough vertical oak/pine bark)
  function createBarkTexture(isPalm) {
    const w = 128, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(isPalm ? 881 : 882);
    ctx.fillStyle = isPalm ? '#7c6750' : '#4f3a2a';
    ctx.fillRect(0, 0, w, h);

    if (isPalm) {
      for (let y = 0; y < h; y += 14) {
        ctx.fillStyle = y % 28 === 0 ? 'rgba(54,42,30,0.45)' : 'rgba(162,138,108,0.25)';
        ctx.fillRect(0, y, w, 5);
      }
    } else {
      for (let i = 0; i < 400; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(32,20,12,0.42)' : 'rgba(108,82,58,0.3)';
        ctx.fillRect(x, y, 2 + rand() * 3, 18 + rand() * 30);
      }
    }
    return setupTex(c, 1, 2, true);
  }

  function createApronTexture() {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(404);
    ctx.fillStyle = '#33373f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8500; i++) {
      const v = 42 + Math.floor(rand() * 38);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    return setupTex(c, 14, 10, true);
  }

  function createCheckeredTexture() {
    const w = 256, h = 64;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const sq = 16;
    for (let y = 0; y < h; y += sq) {
      for (let x = 0; x < w; x += sq) {
        ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#f7f5f0' : '#181a21';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.fillStyle = '#ff2f6e';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createBannerTexture(title, subtitle, accentHex) {
    const w = 512, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#10141f');
    grad.addColorStop(0.55, '#1b2030');
    grad.addColorStop(1, accentHex || '#ff2f6e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accentHex || '#ff2f6e';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w * 0.5, h * 0.42);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(subtitle, w * 0.5, h * 0.77);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Highway green directional signboard texture
  function createHighwaySignTexture(line1, line2) {
    const w = 320, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e5b3e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2f5f2';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(line1, w * 0.5, 52);
    ctx.fillStyle = '#ffdf78';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(line2, w * 0.5, 92);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createBuildingFacadeTexture(baseHex) {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(baseHex || 505);
    ctx.fillStyle = '#' + (baseHex || 0xd99b72).toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, w, h);

    // Stone base plinth + weathering
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.74, 'rgba(0,0,0,0.0)');
    g.addColorStop(1, 'rgba(48,30,18,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(130,118,104,0.65)';
    ctx.fillRect(0, h - 28, w, 28);

    for (let i = 0; i < 2800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(55,32,18,0.08)';
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }

    // Mediterranean arched windows & shutters
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const wx = 30 + col * 74;
        const wy = 40 + row * 88;
        ctx.fillStyle = '#3f5650';
        ctx.fillRect(wx - 9, wy, 8, 48);
        ctx.fillRect(wx + 37, wy, 8, 48);
        ctx.fillStyle = '#f2ebde';
        ctx.fillRect(wx - 2, wy - 2, 40, 52);
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + 48);
        wg.addColorStop(0, '#4f7ca3');
        wg.addColorStop(0.55, '#1e2c3b');
        wg.addColorStop(1, '#e69f67');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, 36, 48);
        ctx.fillStyle = '#e5dccb';
        ctx.fillRect(wx + 17, wy, 2, 48);
        ctx.fillRect(wx, wy + 22, 36, 2);
        // Balcony ledge
        ctx.fillStyle = '#dfd4c2';
        ctx.fillRect(wx - 6, wy + 48, 48, 6);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function createRoofTileTexture() {
    const w = 128, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(990);
    ctx.fillStyle = '#a34530';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const shade = Math.round((rand() - 0.5) * 32);
        ctx.fillStyle = `rgb(${164 + shade},${72 + Math.round(shade * 0.5)},${48 + Math.round(shade * 0.3)})`;
        ctx.fillRect(x, y, 14, 15);
        ctx.fillStyle = 'rgba(40,12,6,0.35)';
        ctx.fillRect(x, y + 14, 16, 2);
      }
    }
    return setupTex(c, 3, 3, true);
  }

  function createSoftSprite() {
    const s = 64;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 2, s * 0.5, s * 0.5, s * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.48)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(c);
  }

  function createCarShadowTexture() {
    const w = 128, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, w * 0.55);
    g.addColorStop(0, 'rgba(4, 6, 10, 0.80)');
    g.addColorStop(0.62, 'rgba(4, 6, 10, 0.45)');
    g.addColorStop(1, 'rgba(4, 6, 10, 0)');
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1, 1.85);
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return new THREE.CanvasTexture(c);
  }

  function createRampTexture() {
    const w = 128, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#252830';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ff5a1f';
    ctx.lineWidth = 10;
    for (let y = 30; y < h + 40; y += 52) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(w * 0.5, y - 24);
      ctx.lineTo(w - 16, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(0, 0, 8, h);
    ctx.fillRect(w - 8, 0, 8, h);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Fallback quick env texture
  function createEnvTexture(topHex, midHex, horizonHex, groundHex) {
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, topHex);
    g.addColorStop(0.38, midHex);
    g.addColorStop(0.50, horizonHex);
    g.addColorStop(0.55, '#59554b');
    g.addColorStop(1.0, groundHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Bright specular reflection bands so car bodywork shows crisp glossy liquid highlights!
    const sg = ctx.createRadialGradient(w * 0.25, h * 0.34, 4, w * 0.25, h * 0.34, 62);
    sg.addColorStop(0, 'rgba(255,252,235,1)');
    sg.addColorStop(0.22, 'rgba(255,214,148,0.82)');
    sg.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);

    // Crisp bright cloud streaks for realistic automotive studio-like clearcoat sheen
    ctx.fillStyle = 'rgba(255,250,242,0.34)';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 41) % w, h * 0.26 + (i % 3) * 14, 34 + (i % 4) * 14, 6 + (i % 2) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Crisp BMW Roundel emblem texture (chrome bezel, gloss black ring, blue/white quarters)
  function createBMWRoundelTexture() {
    const s = 128;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const cx = s * 0.5, cy = s * 0.5;
    ctx.clearRect(0, 0, s, s);
    // Outer chrome ring
    ctx.beginPath();
    ctx.arc(cx, cy, 60, 0, Math.PI * 2);
    ctx.fillStyle = '#dce3ec';
    ctx.fill();
    // Gloss black inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, 54, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1016';
    ctx.fill();
    // Inner silver separator
    ctx.beginPath();
    ctx.arc(cx, cy, 37, 0, Math.PI * 2);
    ctx.fillStyle = '#dfe6f0';
    ctx.fill();
    // Four classic blue & white quarters
    const r = 34;
    const qCols = ['#0b66c3', '#f4f8fc', '#0b66c3', '#f4f8fc'];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, i * Math.PI * 0.5 - Math.PI, (i + 1) * Math.PI * 0.5 - Math.PI);
      ctx.closePath();
      ctx.fillStyle = qCols[i];
      ctx.fill();
    }
    // Thin crosshair
    ctx.strokeStyle = '#d0d7e2';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
    // Subtle top specular sheen
    const gloss = ctx.createRadialGradient(cx - 14, cy - 18, 4, cx, cy, 58);
    gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
    gloss.addColorStop(0.55, 'rgba(255,255,255,0.04)');
    gloss.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fillStyle = gloss; ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  // Tileable Indian city facade: neutral wall (tinted per-building by vertex colour) + 4x4 window grid
  function createCityFacadeTexture() {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(812);
    ctx.fillStyle = '#f1efe9';
    ctx.fillRect(0, 0, w, h);

    // Concrete staining
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(90,80,70,0.05)';
      ctx.fillRect(rand() * w, rand() * h, 3 + rand() * 5, 2 + rand() * 4);
    }
    // Floor bands
    for (let row = 0; row < 4; row++) {
      const y0 = row * 64;
      ctx.fillStyle = 'rgba(120,110,100,0.20)';
      ctx.fillRect(0, y0 + 56, w, 8);
      for (let col = 0; col < 4; col++) {
        const x0 = col * 64;
        // Window recess + frame
        ctx.fillStyle = '#6e6358';
        ctx.fillRect(x0 + 12, y0 + 10, 40, 42);
        ctx.fillStyle = '#d8d2c6';
        ctx.fillRect(x0 + 14, y0 + 12, 36, 38);
        const g = ctx.createLinearGradient(x0, y0 + 12, x0, y0 + 50);
        g.addColorStop(0, '#3d5f7c');
        g.addColorStop(0.55, '#1c2a37');
        g.addColorStop(1, '#7c6a4c');
        ctx.fillStyle = g;
        ctx.fillRect(x0 + 17, y0 + 15, 30, 32);
        ctx.fillStyle = '#d8d2c6';
        ctx.fillRect(x0 + 31, y0 + 15, 2, 32);
        ctx.fillRect(x0 + 17, y0 + 30, 30, 2);
        // Balcony ledge
        ctx.fillStyle = '#b9b2a5';
        ctx.fillRect(x0 + 8, y0 + 50, 48, 5);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  // Tiling crop-field texture (mustard yellow or paddy green rows)
  function createFieldTexture(kind) {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = M.seededRandom(kind === 'mustard' ? 4411 : 5522);
    const base = kind === 'mustard' ? '#d8b233' : '#5f9c3a';
    const dark = kind === 'mustard' ? '#a8821f' : '#3f6f26';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = dark;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y, w, 5);
      ctx.globalAlpha = 1;
      for (let x = 0; x < w; x += 5) {
        const v = rand();
        ctx.fillStyle = v > 0.5 ? 'rgba(255,255,200,0.35)' : 'rgba(40,70,20,0.25)';
        ctx.fillRect(x + rand() * 3, y + 6 + rand() * 8, 2, 3);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  HD.Textures = {
    createCityFacadeTexture,
    createFieldTexture,
    createAsphaltTextures,
    createDirtTextures,
    createTerrainTextures,
    createPalmFrondTexture,
    createFoliageClusterTexture,
    createBarkTexture,
    createApronTexture,
    createCheckeredTexture,
    createBannerTexture,
    createHighwaySignTexture,
    createBuildingFacadeTexture,
    createRoofTileTexture,
    createSoftSprite,
    createCarShadowTexture,
    createRampTexture,
    createEnvTexture,
    createBMWRoundelTexture
  };
})(window.HD);
