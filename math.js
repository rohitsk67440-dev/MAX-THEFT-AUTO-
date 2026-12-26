/* Deterministic math, noise, and spline helpers for Horizon Drive */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function damp(current, target, lambda, dt) {
    return lerp(current, target, 1 - Math.exp(-lambda * dt));
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function dampAngle(current, target, lambda, dt) {
    const diff = wrapAngle(target - current);
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  // Deterministic 2D hash -> [0, 1)
  function hash2(ix, iz) {
    let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function seededRandom(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function valueNoise2D(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
  }

  function fbm2D(x, z, octaves) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    const count = octaves || 4;
    for (let i = 0; i < count; i++) {
      sum += amp * valueNoise2D(x * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }

  // Closed Catmull-Rom spline sampling
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  function sampleClosedSpline(controlPoints, samplesPerSegment) {
    const n = controlPoints.length;
    const out = [];
    const steps = samplesPerSegment || 24;
    for (let i = 0; i < n; i++) {
      const p0 = controlPoints[(i - 1 + n) % n];
      const p1 = controlPoints[i];
      const p2 = controlPoints[(i + 1) % n];
      const p3 = controlPoints[(i + 2) % n];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push({
          x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
          y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
          z: catmullRom(p0.z, p1.z, p2.z, p3.z, t)
        });
      }
    }
    // Precompute tangents, arc lengths, and cumulative length
    let totalLen = 0;
    for (let i = 0; i < out.length; i++) {
      const prev = out[(i - 1 + out.length) % out.length];
      const curr = out[i];
      const next = out[(i + 1) % out.length];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const ty = next.y - prev.y;
      const lenXZ = Math.hypot(tx, tz) || 1;
      curr.tx = tx / lenXZ;
      curr.tz = tz / lenXZ;
      curr.ty = ty / lenXZ;
      // Right-hand perpendicular normal in XZ
      curr.nx = -curr.tz;
      curr.nz = curr.tx;
      const segLen = Math.hypot(next.x - curr.x, next.z - curr.z);
      curr.segLen = segLen;
      curr.dist = totalLen;
      totalLen += segLen;
    }
    out.totalLength = totalLen;
    return out;
  }

  // Shortest distance from point (px, pz) to segment (ax, az)-(bx, bz)
  function distToSegmentSq(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const apx = px - ax;
    const apz = pz - az;
    const abLenSq = abx * abx + abz * abz;
    const t = abLenSq > 1e-6 ? clamp((apx * abx + apz * abz) / abLenSq, 0, 1) : 0;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { distSq: dx * dx + dz * dz, t: t, cx: cx, cz: cz };
  }

  HD.Math = {
    clamp,
    lerp,
    smoothstep,
    damp,
    wrapAngle,
    dampAngle,
    hash2,
    seededRandom,
    valueNoise2D,
    fbm2D,
    sampleClosedSpline,
    distToSegmentSq
  };
})(window.HD);
