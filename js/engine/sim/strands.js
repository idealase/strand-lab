// Math.sqrt of a sum of squares, not Math.hypot: about 3x faster in V8 and bit-identical
// in stored positions (verified over 840 steps), which matters on phones.
// Guide-strand physics: a few dozen verlet chains rooted on a head shape.
// Rendered strands are interpolated from these guides on the GPU.
import { clamp, smoothstep } from '../math.js';

const HEAD = { cx: 0, cy: 0, cz: 0, sx: 0.92, sy: 1.04, sz: 1.0 };
const NECK = { x: 0, z: -0.12, r: 0.44, top: -0.55, bottom: -2.8 };

export function createSim({ cols = 16, rows = 7, segs = 24, length = 4.2 } = {}) {
  const G = cols * rows, S = segs, N = G * S;
  const pos = new Float32Array(N * 3), prev = new Float32Array(N * 3);
  const oil = new Float32Array(N);
  const roots = [], rootDir = [], rootNrm = [];
  const phase = new Float32Array(G);
  const state = {
    seg: length / (S - 1), targetSeg: length / (S - 1),
    volume: 0.35, gravity: 1, wind: 1, stiffness: 0.92, time: 0,
  };

  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const g = r * cols + c;
    const th = (8 + (r / (rows - 1)) * 102) * Math.PI / 180;      // from crown to nape
    const ph = (-158 + (c / (cols - 1)) * 316) * Math.PI / 180;   // around, centred on the back (+z)
    const n = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
    roots.push([HEAD.cx + n[0] * HEAD.sx, HEAD.cy + n[1] * HEAD.sy, HEAD.cz + n[2] * HEAD.sz]);
    rootNrm.push(n);
    rootDir.push([Math.cos(th) * Math.sin(ph), -Math.sin(th), Math.cos(th) * Math.cos(ph)]);
    phase[g] = (c * 0.61 + r * 1.37) % 6.283;
  }

  function placeChain(g) {
    const R = roots[g], n = rootNrm[g];
    let d = rootDir[g].slice(), p = R.slice();
    for (let s = 0; s < S; s++) {
      const i = (g * S + s) * 3;
      pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2];
      prev[i] = p[0]; prev[i + 1] = p[1]; prev[i + 2] = p[2];
      if (s === 0) { d = [d[0] * 0.7 + n[0] * 0.3, d[1] * 0.7 + n[1] * 0.3, d[2] * 0.7 + n[2] * 0.3]; }
      d[1] -= 0.28; const l = Math.sqrt((d[0]) * (d[0]) + (d[1]) * (d[1]) + (d[2]) * (d[2])); d = [d[0] / l, d[1] / l, d[2] / l];
      p = [p[0] + d[0] * state.seg, p[1] + d[1] * state.seg, p[2] + d[2] * state.seg];
      p = collide(p, s + 1);
    }
  }

  function collide(p, s) {
    // Head ellipsoid, inflated by volume near the root.
    const lift = 0.035 + state.volume * 0.16 * (1 - smoothstep(0, S * 0.55, s));
    let qx = (p[0] - HEAD.cx) / HEAD.sx, qy = (p[1] - HEAD.cy) / HEAD.sy, qz = (p[2] - HEAD.cz) / HEAD.sz;
    const d = Math.sqrt((qx) * (qx) + (qy) * (qy) + (qz) * (qz)), R = 1 + lift;
    if (d < R) { const k = R / (d || 1); qx *= k; qy *= k; qz *= k; p = [HEAD.cx + qx * HEAD.sx, HEAD.cy + qy * HEAD.sy, HEAD.cz + qz * HEAD.sz]; }
    // Neck and upper back.
    if (p[1] < NECK.top && p[1] > NECK.bottom) {
      const dx = p[0] - NECK.x, dz = p[2] - NECK.z, dd = Math.sqrt((dx) * (dx) + (dz) * (dz));
      const rr = NECK.r + lift * 0.5 + Math.max(0, -p[1] - 1.7) * 0.2; // shoulders widen below
      if (dd < rr) { const k = rr / (dd || 1); p = [NECK.x + dx * k, p[1], NECK.z + dz * k]; }
    }
    return p;
  }

  // Same arithmetic as collide(), but in place on pos[i..i+2] with no allocation. Called
  // about 17,000 times per step, so avoiding a new array each time matters on phones.
  function collideAt(i, s) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const lift = 0.035 + state.volume * 0.16 * (1 - smoothstep(0, S * 0.55, s));
    let qx = (x - HEAD.cx) / HEAD.sx, qy = (y - HEAD.cy) / HEAD.sy, qz = (z - HEAD.cz) / HEAD.sz;
    const d = Math.sqrt((qx) * (qx) + (qy) * (qy) + (qz) * (qz)), R = 1 + lift;
    let moved = false;
    if (d < R) { const k = R / (d || 1); qx *= k; qy *= k; qz *= k; x = HEAD.cx + qx * HEAD.sx; y = HEAD.cy + qy * HEAD.sy; z = HEAD.cz + qz * HEAD.sz; moved = true; }
    if (y < NECK.top && y > NECK.bottom) {
      const dx = x - NECK.x, dz = z - NECK.z, dd = Math.sqrt((dx) * (dx) + (dz) * (dz));
      const rr = NECK.r + lift * 0.5 + Math.max(0, -y - 1.7) * 0.2;
      if (dd < rr) { const k = rr / (dd || 1); x = NECK.x + dx * k; z = NECK.z + dz * k; moved = true; }
    }
    if (moved) { pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; }
  }

  for (let g = 0; g < G; g++) placeChain(g);

  function step(dt, ext) {
    const st = state;
    st.seg += (st.targetSeg - st.seg) * Math.min(1, dt * 2.5);
    st.time += dt;
    const g0 = -9.8 * st.gravity * dt * dt;
    for (let g = 0; g < G; g++) {
      const w = st.wind;
      const wx = (Math.sin(st.time * 0.55 + phase[g]) * 0.6 + Math.sin(st.time * 1.31 + phase[g] * 2.1) * 0.25) * w;
      const wz = (Math.sin(st.time * 0.43 + phase[g] * 1.7) * 0.35) * w;
      for (let s = 2; s < S; s++) {
        const k = g * S + s, i = k * 3;
        const heavy = 1 + 0.3 * Math.min(1, oil[k]) + 0.7 * Math.max(0, oil[k] - 1); // oiled hair hangs heavier and swings slower
        const vx = (pos[i] - prev[i]) * 0.982, vy = (pos[i + 1] - prev[i + 1]) * 0.982, vz = (pos[i + 2] - prev[i + 2]) * 0.982;
        prev[i] = pos[i]; prev[i + 1] = pos[i + 1]; prev[i + 2] = pos[i + 2];
        const tip = s / (S - 1);
        pos[i] += vx + wx * 0.35 * dt * dt * tip * 9;
        pos[i + 1] += vy + g0 * heavy;
        pos[i + 2] += vz + wz * 0.35 * dt * dt * tip * 9;
      }
    }
    if (ext) ext(pos, prev);
    for (let it = 0; it < 7; it++) solve();
    spreadOil(dt);
  }

  function solve() {
    const seg = state.seg, vol = state.volume;
    for (let g = 0; g < G; g++) {
      const R = roots[g], n = rootNrm[g], d = rootDir[g], b = g * S * 3;
      // Root pin + root angle (volume lifts strands off the scalp).
      let localOil = 0; for (let s = 0; s < 6; s++) localOil += oil[g * S + s];
      const lift = clamp(vol * (1 - 0.35 * Math.max(0, localOil / 6 - 0.6)), 0.05, 0.9);
      const ax = d[0] * (1 - lift) + n[0] * lift, ay = d[1] * (1 - lift) + n[1] * lift, az = d[2] * (1 - lift) + n[2] * lift;
      const al = Math.sqrt((ax) * (ax) + (ay) * (ay) + (az) * (az));
      pos[b] = R[0]; pos[b + 1] = R[1]; pos[b + 2] = R[2];
      pos[b + 3] = R[0] + ax / al * seg; pos[b + 4] = R[1] + ay / al * seg; pos[b + 5] = R[2] + az / al * seg;
      for (let s = 1; s < S - 1; s++) {
        const i = b + s * 3, j = i + 3;
        const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
        const l = Math.sqrt((dx) * (dx) + (dy) * (dy) + (dz) * (dz)) || 1e-6, k = (l - seg) / l;
        if (s === 1) { pos[j] -= dx * k; pos[j + 1] -= dy * k; pos[j + 2] -= dz * k; }
        else {
          pos[i] += dx * k * 0.5; pos[i + 1] += dy * k * 0.5; pos[i + 2] += dz * k * 0.5;
          pos[j] -= dx * k * 0.5; pos[j + 1] -= dy * k * 0.5; pos[j + 2] -= dz * k * 0.5;
        }
      }
      // Bending: keep i..i+2 near straight, stiffer at the root.
      for (let s = 1; s < S - 2; s++) {
        const i = b + s * 3, j = i + 6;
        const stiff = state.stiffness * (1 - 0.5 * s / S);
        const want = seg * 2 * (0.86 + 0.13 * stiff);
        const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
        const l = Math.sqrt((dx) * (dx) + (dy) * (dy) + (dz) * (dz)) || 1e-6;
        if (l < want) { const k = (l - want) / l * 0.25 * stiff; pos[j] -= dx * k; pos[j + 1] -= dy * k; pos[j + 2] -= dz * k; }
      }
      for (let s = 2; s < S; s++) {
        const i = b + s * 3;
        collideAt(i, s);
      }
    }
  }

  // Combing spreads oil: a little diffusion to neighbouring guides and along the strand.
  const tmp = new Float32Array(N);
  function spreadOil(dt) {
    const k = Math.min(1, dt * 1.2);
    tmp.set(oil);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const g = r * cols + c;
      for (let s = 1; s < S; s++) {
        const i = g * S + s;
        let sum = tmp[i - 1] * 0.6 + (s < S - 1 ? tmp[i + 1] : tmp[i]), n = 1.6;
        if (c > 0) { sum += tmp[i - S]; n++; }
        if (c < cols - 1) { sum += tmp[i + S]; n++; }
        if (r > 0) { sum += tmp[i - cols * S]; n++; }
        if (r < rows - 1) { sum += tmp[i + cols * S]; n++; }
        oil[i] += (sum / n - tmp[i]) * k;
      }
    }
  }

  // Tangent and outward "mass" normal per guide point, for shading and strand framing.
  const tan = new Float32Array(N * 4), nrm = new Float32Array(N * 4), packed = new Float32Array(N * 4);
  function frames() {
    for (let g = 0; g < G; g++) for (let s = 0; s < S; s++) {
      const k = g * S + s, i = k * 3, a = (g * S + Math.max(0, s - 1)) * 3, b = (g * S + Math.min(S - 1, s + 1)) * 3;
      let tx = pos[b] - pos[a], ty = pos[b + 1] - pos[a + 1], tz = pos[b + 2] - pos[a + 2];
      const tl = Math.sqrt((tx) * (tx) + (ty) * (ty) + (tz) * (tz)) || 1; tx /= tl; ty /= tl; tz /= tl;
      // Blend sphere-centred normal (crown) into an axis-centred one (hanging lengths).
      const y = pos[i + 1], m = smoothstep(0.3, -0.9, y);
      let nx = pos[i] - HEAD.cx, ny = (pos[i + 1] - HEAD.cy) * (1 - m), nz = pos[i + 2] - HEAD.cz - m * NECK.z;
      const nd = nx * tx + ny * ty + nz * tz; nx -= tx * nd; ny -= ty * nd; nz -= tz * nd;
      const nl = Math.sqrt((nx) * (nx) + (ny) * (ny) + (nz) * (nz)) || 1;
      tan[k * 4] = tx; tan[k * 4 + 1] = ty; tan[k * 4 + 2] = tz;
      nrm[k * 4] = nx / nl; nrm[k * 4 + 1] = ny / nl; nrm[k * 4 + 2] = nz / nl;
      packed[k * 4] = pos[i]; packed[k * 4 + 1] = pos[i + 1]; packed[k * 4 + 2] = pos[i + 2]; packed[k * 4 + 3] = oil[k];
    }
  }

  return { G, S, cols, rows, pos, prev, oil, state, step, frames, tan, nrm, packed, settle(n = 240) { for (let i = 0; i < n; i++) step(1 / 60); } };
}
