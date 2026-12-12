// Real-time hair. createHair(canvas) → controller.
// The look is driven by a small set of parameters that tween smoothly, so
// changing "straight" to "curly" lets the hair visibly curl rather than snap.
import { createSim } from './sim.js';
import { VERT, FRAG } from './shaders.js';
import { perspective, lookAt, mul, v3, rng, clamp, lerp, smoothstep } from './math.js';

export const SHADES = {
  noir:     { albedo: [0.030, 0.024, 0.022], tint: [0.55, 0.42, 0.36], root: 0.85, tip: 1.15 },
  brunette: { albedo: [0.062, 0.033, 0.021], tint: [0.9, 0.6, 0.42], root: 0.8, tip: 1.3 },
  copper:   { albedo: [0.25, 0.075, 0.03], tint: [1.00, 0.55, 0.3], root: 0.75, tip: 1.2 },
  blonde:   { albedo: [0.46, 0.31, 0.16], tint: [1.00, 0.86, 0.62], root: 0.55, tip: 1.15 },
  silver:   { albedo: [0.26, 0.26, 0.28], tint: [0.85, 0.88, 0.95], root: 0.85, tip: 1.08 },
};

export const PATTERNS = {
  straight: { curlAmp: 0.0, curlFreq: 0.8, waveAmp: 0.006, waveFreq: 0.35, frizz: 0.18, length: 4.4, volume: 0.28, fly: 0.35, rsegs: 32, puff: 0.0 },
  wavy:     { curlAmp: 0.0, curlFreq: 0.8, waveAmp: 0.075, waveFreq: 0.62, frizz: 0.42, length: 4.1, volume: 0.4, fly: 0.55, rsegs: 36, puff: 0.06 },
  curly:    { curlAmp: 0.085, curlFreq: 2.4, waveAmp: 0.015, waveFreq: 0.5, frizz: 0.55, length: 3.3, volume: 0.62, fly: 0.7, rsegs: 72, puff: 0.3 },
  coily:    { curlAmp: 0.05, curlFreq: 5.2, waveAmp: 0.0, waveFreq: 0.5, frizz: 0.75, length: 2.6, volume: 0.85, fly: 0.85, rsegs: 104, puff: 0.5 },
};

export const TEXTURES = {
  fine:   { width: 0.78, spread: 0.13, clump: 0.22, capacity: 1.0, volume: -0.1 },
  medium: { width: 1.0, spread: 0.15, clump: 0.18, capacity: 1.7, volume: 0.0 },
  thick:  { width: 1.32, spread: 0.17, clump: 0.14, capacity: 2.2, volume: 0.12 },
};

const VIEWS = {
  portrait: { target: [0, -0.95, 0], dist: 9.6, yaw: 0.32, pitch: 0.05, fov: 30 },
  lengths:  { target: [0, -2.1, 0], dist: 6.6, yaw: 0.22, pitch: 0.02, fov: 30, follow: true },
};

export function webgl2Supported() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

export function createHair(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  if (!gl) throw new Error('WebGL2 unavailable');
  const reduced = opts.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const tier = opts.tier ?? (coarse ? 1 : 2);
  const COUNTS = [[1800, 500], [4200, 900], [7600, 1500]];
  let [outerN, innerN] = COUNTS[tier];

  const sim = createSim({ cols: 16, rows: 7, segs: 24, length: 4.2 });
  const { G, S } = sim;

  // --- program
  const prog = link(gl, VERT, FRAG);
  const U = {};
  const nUni = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nUni; i++) { const n = gl.getActiveUniform(prog, i).name; U[n] = gl.getUniformLocation(prog, n); }

  // --- guide textures (S wide × G tall)
  const mkTex = () => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, S, G, 0, gl.RGBA, gl.FLOAT, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const texPos = mkTex(), texTan = mkTex(), texNrm = mkTex();

  // --- strands
  const vaoOuter = buildStrands(gl, sim, outerN, 7, 1.0);
  const vaoInner = buildStrands(gl, sim, innerN, 11, 0.75);

  // --- parameters (current tweens towards target)
  const P = {
    albedo: [...SHADES.brunette.albedo], tint: [...SHADES.brunette.tint], root: 0.75, tip: 1.25,
    rsegs: 36, puff: 0.06, curlAmp: 0, curlFreq: 0.8, waveAmp: 0.075, waveFreq: 0.62, frizz: 0.42, fly: 0.55, length: 4.1, volume: 0.4,
    width: 1, spread: 0.15, clump: 0.18, specExp: 90, specStr: 0.55, exposure: 1.0, oilScale: 1, bare: 1, frame: 1,
  };
  const T = structuredClone(P);
  const look = { shade: 'brunette', pattern: 'wavy', texture: 'medium', age: 0, concern: null, treated: false };
  const cam = { ...VIEWS.portrait }, camT = { ...VIEWS.portrait };
  const light = { x: -0.35, y: 0.15 }, lightT = { x: -0.35, y: 0.15 };
  let comparing = false, mode = 'light';
  const parallax = { x: 0, y: 0 };

  function applyLook() {
    const sh = SHADES[look.shade], pa = PATTERNS[look.pattern], tx = TEXTURES[look.texture];
    T.albedo = [...sh.albedo]; T.tint = [...sh.tint]; T.root = sh.root; T.tip = sh.tip;
    Object.assign(T, { curlAmp: pa.curlAmp, curlFreq: pa.curlFreq, waveAmp: pa.waveAmp, waveFreq: pa.waveFreq,
      fly: pa.fly, length: pa.length, rsegs: pa.rsegs, puff: pa.puff, width: tx.width, spread: tx.spread, clump: tx.clump });
    // The concern sets the "before"; the ritual (treated) mostly resolves it.
    const c = look.treated ? 0.25 : 1;
    const dull = { shine: 0.45, dryness: 0.3, damage: 0.3 }[look.concern] || 0;
    const frizzy = { frizz: 0.9, dryness: 0.45, damage: 0.35 }[look.concern] || 0;
    const flat = look.concern === 'body' ? 0.18 : 0;
    T.frizz = pa.frizz * (1 + frizzy * c) * (1 + 0.6 * look.age) * (look.treated ? 0.8 : 1);
    T.fly = pa.fly * (1 + (look.concern === 'damage' || look.concern === 'fall' ? 0.8 : 0.3 * frizzy) * c);
    T.volume = clamp(pa.volume + tx.volume - flat * c, 0.08, 0.95);
    T.specExp = (look.shade === 'blonde' || look.shade === 'silver' ? 140 : 220) * (1 - 0.35 * dull * c);
    T.specStr = (look.shade === 'noir' ? 0.8 : 0.6) * (1 - dull * c) * (1 - 0.25 * look.age) * (look.treated ? 1.15 : 1);
    T.oilScale = comparing ? 0 : 1 - 0.42 * look.age;
    T.bare = mode === 'apply' ? 0.38 : 1;
  }
  applyLook();

  // --- oil supply and application
  const oilState = { supply: 0, drops: 0 };
  const mid = new Float32Array(S); for (let s = 0; s < S; s++) mid[s] = smoothstep(0.22, 0.5, s / (S - 1));
  // Oil is tracked in "units": 1.0 on a point = well-oiled; >1.3 = heavy. One drop holds
  // enough for the whole length region of fine hair; thicker hair has more surface to cover.
  let lenPoints = 0; for (let s = 0; s < S; s++) lenPoints += mid[s]; lenPoints *= G;
  const unitsPerDrop = () => lenPoints / TEXTURES[look.texture].capacity;
  function fillOil(level) {
    const cap = TEXTURES[look.texture].capacity;
    for (let g = 0; g < G; g++) for (let s = 0; s < S; s++) sim.oil[g * S + s] = (level / cap) * mid[s];
    oilState.supply = 0;
  }
  function coverage() {
    let lengths = 0, nl = 0, roots = 0, nr = 0;
    for (let g = 0; g < G; g++) for (let s = 0; s < S; s++) {
      const o = sim.oil[g * S + s];
      if (s / (S - 1) < 0.22) { roots += o; nr++; } else { lengths += o; nl++; }
    }
    return { lengths: lengths / nl, roots: roots / nr, supply: oilState.supply / unitsPerDrop(), drops: oilState.drops };
  }

  // --- interaction
  const strokes = []; // pending {x,y,dx,dy} in NDC
  let swishT = -1, dragging = false, lastPt = null;
  const auto = []; // queued synthetic strokes for "do it for me"
  const listeners = { oil: new Set() };

  // Pointer position in the visible region's coordinates (see setFrame), -1..1 on both axes.
  function ndc(e) {
    const r = canvas.getBoundingClientRect();
    const f = Math.max(0.05, P.frame);
    const yFull = -(((e.clientY - r.top) / r.height) * 2 - 1);
    return [((e.clientX - r.left) / r.width) * 2 - 1, (yFull - (1 - f)) / f];
  }
  const onMove = (e) => {
    const [x, y] = ndc(e);
    if (mode === 'light' || !dragging) { lightT.x = clamp(x, -1, 1); lightT.y = clamp(y, -1, 1); parallax.x = x; parallax.y = y; }
    if (dragging && lastPt) strokes.push({ x, y, dx: x - lastPt[0], dy: y - lastPt[1] });
    lastPt = [x, y];
  };
  const onDown = (e) => { dragging = true; lastPt = ndc(e); canvas.setPointerCapture?.(e.pointerId); onMove(e); };
  const onUp = () => { dragging = false; lastPt = null; };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => { if (!dragging) { lightT.x = -0.35; lightT.y = 0.15; parallax.x = 0; parallax.y = 0; } });

  let eye = [0, 0, 10], basis = null, viewProj = null, pxWorld = 0.01;

  function applyStrokes(pos, prev) {
    if (swishT >= 0) {
      // A gentle side-to-side sway, decaying: like a head turning.
      const k = Math.sin(swishT * Math.PI * 2.2) * Math.exp(-swishT * 2.2) * 0.0045;
      for (let g = 0; g < G; g++) for (let s = 4; s < S; s++) { const i = (g * S + s) * 3; pos[i] += k * (s / S); }
    }
    if (!strokes.length || !basis) return;
    const { f, r, u, tanH, aspect } = basis;
    for (const st of strokes.splice(0)) {
      const dir = v3.norm(v3.add(f, v3.add(v3.scale(r, st.x * tanH * aspect), v3.scale(u, st.y * tanH))));
      const push = v3.add(v3.scale(r, st.dx * cam.dist * tanH * aspect), v3.scale(u, st.dy * cam.dist * tanH));
      const radius = mode === 'apply' ? 0.5 : 0.42;
      for (let g = 0; g < G; g++) for (let s = 2; s < S; s++) {
        const k = g * S + s, i = k * 3;
        const rel = [pos[i] - eye[0], pos[i + 1] - eye[1], pos[i + 2] - eye[2]];
        const along = v3.dot(rel, dir);
        const d = v3.len(v3.sub(rel, v3.scale(dir, along)));
        if (d > radius) continue;
        const w = (1 - d / radius) ** 2;
        const gain = mode === 'apply' ? 0.5 : 0.7;
        pos[i] += push[0] * w * gain; pos[i + 1] += push[1] * w * gain; pos[i + 2] += push[2] * w * gain;
        if (mode === 'apply') {
          // Combing settles the strand (damps sideways motion), and deposits oil from the palms.
          prev[i] = lerp(prev[i], pos[i], 0.3 * w); prev[i + 2] = lerp(prev[i + 2], pos[i + 2], 0.3 * w);
          if (oilState.supply > 0) {
            const amt = Math.min(oilState.supply, 0.26 * w * Math.min(3, Math.hypot(st.dx, st.dy) / 0.015));
            sim.oil[k] = Math.min(2.6, sim.oil[k] + amt);
            oilState.supply -= amt;
          }
        }
      }
    }
    if (mode === 'apply') for (const cb of listeners.oil) cb(coverage());
  }

  // --- size
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 2 : 1.75);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  // --- loop
  // Time comes from an injected clock. 'real' runs on requestAnimationFrame. 'manual' moves
  // only through advance(), so the same seed, inputs and time give the same pixels (tests, stills).
  const manual = opts.clock === 'manual';
  let raf = 0, last = performance.now(), acc = 0, running = true, frames = 0, slow = 0, simTime = 0;
  sim.state.volume = P.volume; sim.state.targetSeg = P.length / (S - 1); sim.state.seg = sim.state.targetSeg;
  sim.settle(reduced ? 300 : 200);

  function update(dt) {
    // Tween parameters (critically damped feel, ~1.1 s).
    const k = 1 - Math.exp(-dt / 0.38);
    for (const key of Object.keys(T)) {
      if (Array.isArray(T[key])) for (let i = 0; i < 3; i++) P[key][i] += (T[key][i] - P[key][i]) * k;
      else P[key] += (T[key] - P[key]) * k;
    }
    if (camT.follow) camT.target[1] = 0.1 - P.length * 0.52;
    for (let i = 0; i < 3; i++) cam.target[i] += (camT.target[i] - cam.target[i]) * k;
    for (const key of ['dist', 'yaw', 'pitch', 'fov']) cam[key] += (camT[key] - cam[key]) * k;
    if (mode === 'apply' && !dragging) {
      // In the oil step, keep the highlight band on the lengths and drift it slowly,
      // so glints move across the hair and the gain in shine is easy to see.
      lightT.x = -0.28 + Math.sin(simTime * 0.35) * 0.12;
      lightT.y = -0.2 + Math.sin(simTime * 0.55) * 0.14;
    }
    const lk = 1 - Math.exp(-dt / 0.18);
    light.x += (lightT.x - light.x) * lk; light.y += (lightT.y - light.y) * lk;

    sim.state.volume = P.volume; sim.state.targetSeg = P.length / (S - 1);
    sim.state.wind = reduced ? 0 : 1;
    if (swishT >= 0) { swishT += dt * 1.6; if (swishT > 1.4) swishT = -1; }
    if (auto.length) strokes.push(auto.shift());
    acc += dt;
    let steps = 0;
    while (acc >= 1 / 60 - 1e-9 && steps < 3) { sim.step(1 / 60, applyStrokes); acc -= 1 / 60; steps++; }
    if (steps === 3) acc = 0;
    simTime += dt;
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!running) return;
    frames++;
    if (opts.maxFrames && frames >= opts.maxFrames) running = false; // tests and stills
    if (frames > 30 && frames < 150 && dt > 0.028) slow++;
    if (frames === 150 && slow > 60 && outerN > COUNTS[0][0]) { outerN = Math.round(outerN * 0.55); innerN = Math.round(innerN * 0.6); }
    update(dt);
    sim.frames();
    draw(simTime);
  }

  function draw(time) {
    // The camera frames the hair inside the visible region: the top `frame` fraction of the
    // canvas. On phones the canvas stays full height behind the sheet and only this fraction
    // changes between screens, so the drawing buffer never resizes mid-transition.
    const w = canvas.width, h = canvas.height, fr = Math.max(0.05, P.frame), hv = h * fr, aspect = w / hv;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Narrow screens: pull back so the head fits the width.
    const fit = aspect < 0.8 ? 0.8 / aspect : 1;
    const yaw = cam.yaw + parallax.x * 0.08, pitch = cam.pitch - parallax.y * 0.04, dist = cam.dist * Math.min(fit, 1.6);
    eye = [cam.target[0] + Math.sin(yaw) * Math.cos(pitch) * dist, cam.target[1] + Math.sin(pitch) * dist, cam.target[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
    const fov = cam.fov * Math.PI / 180;
    const view = lookAt(eye, cam.target, [0, 1, 0]);
    const proj = perspective(fov, aspect, 0.1, 50);
    // Map the region's clip space onto the top of the canvas: y' = fr*y + (1-fr)*w.
    for (const c of [1, 5, 9, 13]) proj[c] = fr * proj[c] + (1 - fr) * proj[c + 2];
    viewProj = mul(proj, view);
    const f = v3.norm(v3.sub(cam.target, eye)), r = v3.norm(v3.cross(f, [0, 1, 0])), u = v3.cross(r, f);
    basis = { f, r, u, tanH: Math.tan(fov / 2), aspect };
    pxWorld = (2 * dist * Math.tan(fov / 2)) / hv;

    // Light follows the pointer across the front of the head.
    const L1 = v3.norm([light.x * 1.5 - 0.15, 0.3 + light.y * 0.9, 0.7]);
    const L2 = v3.norm([-light.x * 0.6, 0.9, -0.5]);

    gl.bindTexture(gl.TEXTURE_2D, texPos); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, G, gl.RGBA, gl.FLOAT, sim.packed);
    gl.bindTexture(gl.TEXTURE_2D, texTan); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, G, gl.RGBA, gl.FLOAT, sim.tan);
    gl.bindTexture(gl.TEXTURE_2D, texNrm); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, G, gl.RGBA, gl.FLOAT, sim.nrm);

    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texPos); gl.uniform1i(U.uPos, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texTan); gl.uniform1i(U.uTan, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texNrm); gl.uniform1i(U.uNrm, 2);
    gl.uniformMatrix4fv(U.uViewProj, false, viewProj);
    gl.uniform3fv(U.uEye, eye);
    const R = Math.round(T.rsegs);
    gl.uniform1i(U.uSegs, S); gl.uniform1i(U.uRSegs, R);
    gl.uniform1f(U.uSpread, P.spread); gl.uniform1f(U.uClump, P.clump);
    gl.uniform1f(U.uFrizz, P.frizz); gl.uniform1f(U.uFly, P.fly);
    gl.uniform1f(U.uCurlAmp, P.curlAmp); gl.uniform1f(U.uCurlFreq, P.curlFreq);
    gl.uniform1f(U.uWaveAmp, P.waveAmp); gl.uniform1f(U.uWaveFreq, P.waveFreq);
    gl.uniform1f(U.uOilScale, P.oilScale); gl.uniform1f(U.uLen, P.length); gl.uniform1f(U.uPuff, P.puff); gl.uniform1f(U.uTime, reduced ? 0 : time);
    gl.uniform3fv(U.uL1, L1); gl.uniform3fv(U.uL1Col, [1.55, 1.38, 1.18]);
    gl.uniform3fv(U.uL2, L2); gl.uniform3fv(U.uL2Col, [1.6, 1.25, 0.9]);
    gl.uniform3fv(U.uAmb, [0.13, 0.115, 0.11]);
    gl.uniform3fv(U.uAlbedo, P.albedo); gl.uniform3fv(U.uTint, P.tint);
    gl.uniform1f(U.uSpecExp, P.specExp); gl.uniform1f(U.uSpecStr, P.specStr);
    gl.uniform1f(U.uRootDark, P.root); gl.uniform1f(U.uTipLight, P.tip); gl.uniform1f(U.uExposure, P.exposure); gl.uniform1f(U.uBare, P.bare);

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const px = Math.max(1.1, 1.25 * (window.devicePixelRatio > 1.5 ? 1.35 : 1));
    gl.uniform1f(U.uWidth, px * pxWorld * P.width);

    gl.uniform1f(U.uLayer, 1); gl.bindVertexArray(vaoInner.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, R * 2, Math.min(innerN, vaoInner.n));
    gl.uniform1f(U.uLayer, 0); gl.bindVertexArray(vaoOuter.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, R * 2, Math.min(Math.round(outerN * (R > 60 ? 0.7 : 1)), vaoOuter.n));
    gl.bindVertexArray(null);
  }

  const onVis = () => { running = !document.hidden; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);
  if (!manual) raf = requestAnimationFrame(tick);

  return {
    set(next) { Object.assign(look, next); applyLook(); },
    get look() { return { ...look }; },
    setView(name) { const v = structuredClone(VIEWS[name] || VIEWS.portrait); camT.follow = !!v.follow; Object.assign(camT, v); },
    setFrame(fraction) { T.frame = clamp(fraction, 0.05, 1); },
    setMode(m) {
      mode = m; canvas.dataset.mode = m; applyLook();
      if (m === 'light') { lightT.x = -0.35; lightT.y = 0.15; }
    },
    compare(on) {
      // Hold to see the hair without oil. Snaps rather than tweens, so the difference reads.
      comparing = !!on; applyLook(); P.oilScale = T.oilScale;
    },
    setLight(x, y) { lightT.x = x; lightT.y = y; },
    fillOil, coverage,
    clearOil() { sim.oil.fill(0); oilState.supply = 0; oilState.drops = 0; },
    dispense(n = 1) { oilState.drops += n; oilState.supply += n * unitsPerDrop(); for (const cb of listeners.oil) cb(coverage()); },
    swish() { if (!reduced) swishT = 0; },
    // Manual clock: run the simulation forward in fixed 1/60 s steps, then draw one frame.
    advance(seconds) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) update(1 / 60); },
    render() { sim.frames(); draw(simTime); },
    get time() { return simTime; },
    autoApply() {
      // Six downward passes across the lengths, the way a stylist works oil through.
      const lanes = [-0.32, 0.18, -0.08, 0.34, -0.22, 0.06];
      for (const x of lanes) for (let k = 0; k < 26; k++) {
        const y = 0.15 - k * 0.04;
        auto.push({ x: x + Math.sin(k * 0.4) * 0.02, y, dx: 0.0, dy: -0.04 });
      }
    },
    on(ev, cb) { listeners[ev]?.add(cb); return () => listeners[ev]?.delete(cb); },
    pause() { running = false; }, resume() { running = true; last = performance.now(); },
    snap() { Object.assign(P, structuredClone(T)); Object.assign(cam, structuredClone(camT)); light.x = lightT.x; light.y = lightT.y; },
    stats: () => ({ outerN, innerN, tier }),
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
    },
  };
}

function buildStrands(gl, sim, n, seed, spreadScale) {
  const R = rng(seed), { cols, rows } = sim;
  const guides = new Uint16Array(n * 4), weights = new Float32Array(n * 4), offs = new Float32Array(n * 2), rand = new Float32Array(n * 4);
  const clusters = Math.max(60, Math.round(n / 7));
  const cl = [];
  for (let c = 0; c < clusters; c++) {
    const u = R() * (cols - 1), v = Math.pow(R(), 0.85) * (rows - 1);
    const c0 = Math.min(cols - 2, Math.floor(u)), r0 = Math.min(rows - 2, Math.floor(v)), fu = u - c0, fv = v - r0;
    cl.push({
      g: [r0 * cols + c0, r0 * cols + c0 + 1, (r0 + 1) * cols + c0, (r0 + 1) * cols + c0 + 1],
      w: [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv], phase: R(),
    });
  }
  for (let i = 0; i < n; i++) {
    const c = cl[Math.floor(R() * clusters)];
    guides.set(c.g, i * 4); weights.set(c.w, i * 4);
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * spreadScale;
    offs[i * 2] = Math.cos(a) * rr; offs[i * 2 + 1] = Math.sin(a) * rr;
    rand[i * 4] = R(); rand[i * 4 + 1] = c.phase; rand[i * 4 + 2] = R(); rand[i * 4 + 3] = R() < 0.045 ? 1 : 0;
  }
  // Shuffle-free: strands are already in random order, so drawing fewer instances degrades evenly.
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = (data, loc, size, type, integer) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    if (integer) gl.vertexAttribIPointer(loc, size, type, 0, 0); else gl.vertexAttribPointer(loc, size, type, false, 0, 0);
    gl.vertexAttribDivisor(loc, 1);
  };
  buf(guides, 0, 4, gl.UNSIGNED_SHORT, true);
  buf(weights, 1, 4, gl.FLOAT, false);
  buf(offs, 2, 2, gl.FLOAT, false);
  buf(rand, 3, 4, gl.FLOAT, false);
  gl.bindVertexArray(null);
  return { vao, n };
}

function link(gl, vs, fs) {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n'));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
