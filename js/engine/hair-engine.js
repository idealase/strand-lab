// @ts-check
// Real-time hair engine. Internal module: import from ./index.js.
// The engine knows hair, not products or screens. Its look is a set of numeric parameters
// (see HairLook in index.js) that tween smoothly, so changing curl lets the hair visibly curl.
import { createSim, CHANNELS } from './sim/strands.js';
import { pickGuidePoint } from './pick.js';
import { VERT, FRAG, HEAD_VERT, HEAD_FRAG } from './render/shaders.js';
import { createScalp, MAX_POLAR, SCALP_DEFAULTS } from './sim/scalp.js';
import { perspective, lookAt, mul, v3, rng, clamp, lerp } from './math.js';

/** @typedef {{ target: number[], dist: number, yaw: number, pitch: number, fov: number, follow?: boolean }} View */
/** @type {Record<string, View>} */
const VIEWS = {
  portrait: { target: [0, -0.95, 0], dist: 9.6, yaw: 0.32, pitch: 0.05, fov: 30 },
  lengths:  { target: [0, -2.1, 0], dist: 6.6, yaw: 0.22, pitch: 0.02, fov: 30, follow: true },
  // Looking down at the back and top of the head, for partings and scalp steps.
  scalp:    { target: [0, 0.15, 0], dist: 5.4, yaw: 0.0, pitch: 0.62, fov: 30 },
};

export function webgl2Supported() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {import('./index.js').EngineOptions} [opts]
 * @returns {import('./index.js').HairEngine}
 */
export function createHairEngine(canvas, opts = {}) {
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
  const texPos = mkTex(), texTan = mkTex(), texNrm = mkTex(), texMatA = mkTex();

  // --- the scalp: a substance map over the head, and the head mesh it is drawn on
  const scalp = createScalp();
  let scalpSheen = 0, scalpVersion = -1;
  const headProg = link(gl, HEAD_VERT, HEAD_FRAG);
  const UH = {};
  for (let i = 0, n = gl.getProgramParameter(headProg, gl.ACTIVE_UNIFORMS); i < n; i++) { const nm = gl.getActiveUniform(headProg, i).name; UH[nm] = gl.getUniformLocation(headProg, nm); }
  const headMesh = buildHead(gl);
  const texScalp = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texScalp);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, scalp.su, scalp.sv, 0, gl.RG, gl.FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const scalpRG = new Float32Array(scalp.su * scalp.sv * 2);

  // --- substance responses (see the uR layout in render/shaders.js)
  const VISUAL_KEYS = ['clump', 'settle', 'tame', 'relax', 'darken', 'warm', 'gloss', 'sharpen', 'coat', 'excessClump', 'excessRelax', 'excessDarken', 'greasy', 'loosen'];
  // Coefficients by response: uR[n] = water, oil, film, foam, and uRP[n] = protect.
  const respR = new Float32Array(VISUAL_KEYS.length * 4), respP = new Float32Array(VISUAL_KEYS.length);
  /** Describe how a channel behaves (physical) and looks (visual). Unknown names throw. */
  function setSubstance(channel, { physical = {}, visual = {} } = {}) {
    if (channel === 'serum') {
      // The scalp channel: absorption and fading, and how strongly it catches the light.
      for (const [key, value] of Object.entries(physical)) {
        if (!(key in SCALP_DEFAULTS)) throw new Error(`Unknown physical parameter for serum: ${key}`);
        scalp.params[key] = value;
      }
      for (const [key, value] of Object.entries(visual)) {
        if (key !== 'sheen') throw new Error(`Unknown visual parameter for serum: ${key}`);
        scalpSheen = value;
      }
      return;
    }
    const c = CHANNELS.indexOf(channel);
    if (c < 0) throw new Error(`Unknown channel: ${channel}`);
    sim.setPhysical(channel, physical);
    for (const [key, value] of Object.entries(visual)) {
      const n = VISUAL_KEYS.indexOf(key);
      if (n < 0) throw new Error(`Unknown visual parameter for ${channel}: ${key}`);
      if (c < 4) respR[n * 4 + c] = value; else respP[n] = value;
    }
  }

  // --- strands
  const vaoOuter = buildStrands(gl, sim, outerN, 7, 1.0);
  const vaoInner = buildStrands(gl, sim, innerN, 11, 0.75);

  // --- parameters (current tweens towards target)
  const P = {
    albedo: [0.062, 0.033, 0.021], tint: [0.9, 0.6, 0.42], root: 0.75, tip: 1.25,
    rsegs: 36, puff: 0.06, curlAmp: 0, curlFreq: 0.8, waveAmp: 0.075, waveFreq: 0.62, frizz: 0.42, fly: 0.55, length: 4.1, volume: 0.4,
    width: 1, spread: 0.15, clump: 0.18, specExp: 90, specStr: 0.55, exposure: 1.0, bare: 1, frame: 1, ragged: 0, partOpen: 0,
    skin: [0.4, 0.26, 0.19],
    channelScale: CHANNELS.map(() => 1),
  };
  const T = structuredClone(P);
  const cam = { ...VIEWS.portrait }, camT = { ...VIEWS.portrait };
  const light = { x: -0.35, y: 0.15 }, lightT = { x: -0.35, y: 0.15 };
  let mode = 'light';
  const parallax = { x: 0, y: 0 };

  // Partings: vertical lines on the scalp. Drawn only, no physics (see render/shaders.js).
  let partings = [];
  const partData = new Float32Array(8);
  /**
   * Open partings, or close them with an empty list. They ease open over about a second.
   * @param {{ azimuth: number, width?: number }[]} list  azimuth in radians, 0 at the back centre, positive to the client's right
   */
  function setPartings(list, { instant = false } = {}) {
    if (list.length > 4) throw new Error('At most four partings');
    if (list.length) {
      partings = list.map((p) => ({ azimuth: p.azimuth, width: p.width ?? 0.035 }));
      partData.fill(0); partings.forEach((p, i) => { partData[i * 2] = p.azimuth; partData[i * 2 + 1] = p.width; });
    }
    T.partOpen = list.length ? 1 : 0;
    if (instant) P.partOpen = T.partOpen;
  }

  /** Set target look parameters. Keys in `instant` jump straight to the new value. */
  function setLook(params, { instant = [] } = {}) {
    for (const [key, value] of Object.entries(params)) {
      if (!(key in T)) throw new Error(`Unknown look parameter: ${key}`);
      T[key] = Array.isArray(value) ? [...value] : value;
      if (instant.includes(key)) P[key] = Array.isArray(value) ? [...value] : value;
    }
  }

  // --- the brush: whatever is on the client's palm, deposited by strokes in apply mode.
  // The engine knows nothing about drops or products. The practice layer converts to units.
  const brush = { channel: 'oil', supply: 0, rate: 0.26 };
  const listeners = { change: new Set() };
  const emit = (channel, source) => { for (const cb of listeners.change) cb({ channel, source }); };

  // --- interaction
  const strokes = []; // pending {x,y,dx,dy} in NDC
  let swishT = -1, swishAmp = 1, dragging = false, lastPt = null;
  // Recent pointer samples, for the speed of a swipe at release (a fling).
  const trail = [];
  const auto = []; // queued synthetic strokes for "do it for me"

  // Pointer position in the visible region's coordinates (see setFrame), -1..1 on both axes.
  function ndc(e) {
    const r = canvas.getBoundingClientRect();
    const f = Math.max(0.05, P.frame);
    const yFull = -(((e.clientY - r.top) / r.height) * 2 - 1);
    return [((e.clientX - r.left) / r.width) * 2 - 1, (yFull - (1 - f)) / f];
  }
  const onMove = (e) => {
    if (mode === 'tool') return; // a practice tool handles the pointer itself
    const [x, y] = ndc(e);
    if (mode === 'light' || !dragging) { lightT.x = clamp(x, -1, 1); lightT.y = clamp(y, -1, 1); parallax.x = x; parallax.y = y; }
    if (dragging && lastPt) strokes.push({ x, y, dx: x - lastPt[0], dy: y - lastPt[1] });
    lastPt = [x, y];
    if (dragging) { trail.push([e.timeStamp, x]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift(); }
  };
  const onDown = (e) => { dragging = true; trail.length = 0; lastPt = ndc(e); canvas.setPointerCapture?.(e.pointerId); onMove(e); };
  const onUp = (e) => {
    // A quick sideways swipe swings the whole head of hair that way, scaled to its speed, as
    // when someone turns their head. Not while working product through, nor with reduced motion.
    if (dragging && mode === 'light' && !reduced && trail.length > 1 && e?.timeStamp) {
      const [t0, x0] = trail[0], dt = (e.timeStamp - t0) / 1000;
      const v = dt > 0.008 ? (trail[trail.length - 1][1] - x0) / dt : 0; // visible-region widths per second
      if (Math.abs(v) > 1.4) { swishT = 0; swishAmp = clamp(v / 2.5, -1.8, 1.8); }
    }
    dragging = false; lastPt = null; trail.length = 0;
  };
  const onCancel = () => { dragging = false; lastPt = null; trail.length = 0; };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', () => { if (!dragging) { lightT.x = -0.35; lightT.y = 0.15; parallax.x = 0; parallax.y = 0; } });

  let eye = [0, 0, 10], basis = null, viewProj = null, pxWorld = 0.01;

  function applyStrokes(pos, prev) {
    if (swishT >= 0) {
      // A gentle side-to-side sway, decaying: like a head turning.
      const k = Math.sin(swishT * Math.PI * 2.2) * Math.exp(-swishT * 2.2) * 0.0045 * swishAmp;
      for (let g = 0; g < G; g++) for (let s = 4; s < S; s++) { const i = (g * S + s) * 3; pos[i] += k * (s / S); }
    }
    if (!strokes.length || !basis) return;
    const { f, r, u, tanH, aspect } = basis;
    let deposited = false;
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
          // Combing settles the strand (damps sideways motion) and deposits whatever is on the brush.
          prev[i] = lerp(prev[i], pos[i], 0.3 * w); prev[i + 2] = lerp(prev[i + 2], pos[i + 2], 0.3 * w);
          if (brush.supply > 0) {
            // Deposit only what the point can hold, so nothing on the brush is lost.
            const a = sim.ch[brush.channel], cap = sim.physical(brush.channel).max;
            const amt = Math.min(brush.supply, brush.rate * w * Math.min(3, Math.hypot(st.dx, st.dy) / 0.015), Math.max(0, cap - a[k]));
            a[k] += amt; brush.supply -= amt; deposited = true;
          }
        }
      }
    }
    if (deposited) { sim.touch(brush.channel); emit(brush.channel, 'brush'); }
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
      if (Array.isArray(T[key])) for (let i = 0; i < T[key].length; i++) P[key][i] += (T[key][i] - P[key][i]) * k;
      else P[key] += (T[key] - P[key]) * k;
    }
    if (camT.follow) camT.target[1] = 0.1 - P.length * 0.52;
    for (let i = 0; i < 3; i++) cam.target[i] += (camT.target[i] - cam.target[i]) * k;
    for (const key of ['dist', 'yaw', 'pitch', 'fov']) cam[key] += (camT[key] - cam[key]) * k;
    if (mode === 'apply' && !dragging) {
      // In apply mode, keep the highlight band on the lengths and drift it slowly,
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
    if (scalp.active()) scalp.step(dt);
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
    const matOn = sim.active.has('foam') || sim.active.has('protect');
    if (matOn && sim.packMaterials()) {
      // Foam and protect change only while on the hair, so most frames upload nothing here.
      gl.bindTexture(gl.TEXTURE_2D, texMatA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, G, gl.RGBA, gl.FLOAT, sim.matA);
    }

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    if (P.partOpen > 0.001 || scalp.active()) drawHead(L1);

    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texPos); gl.uniform1i(U.uPos, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texTan); gl.uniform1i(U.uTan, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texNrm); gl.uniform1i(U.uNrm, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texMatA); gl.uniform1i(U.uMatA, 3);
    gl.uniform4fv(U['uR[0]'], respR); gl.uniform1fv(U['uRP[0]'], respP); gl.uniform1fv(U['uChScale[0]'], P.channelScale);
    gl.uniform1i(U.uMatOn, matOn ? 1 : 0);
    const nPart = P.partOpen > 0.001 ? partings.length : 0;
    gl.uniform1i(U.uNPart, nPart); gl.uniform1f(U.uPartOpen, P.partOpen);
    if (nPart) gl.uniform2fv(U['uPart[0]'], partData);
    let anyMat = false;
    for (let c = 0; c < CHANNELS.length && !anyMat; c++) {
      if (!sim.active.has(CHANNELS[c]) || !P.channelScale[c]) continue;
      for (let n = 0; n < respP.length; n++) if (c < 4 ? respR[n * 4 + c] : respP[n]) { anyMat = true; break; }
    }
    gl.uniform1i(U.uAnyMat, anyMat ? 1 : 0);

    gl.uniformMatrix4fv(U.uViewProj, false, viewProj);
    gl.uniform3fv(U.uEye, eye);
    const R = Math.round(T.rsegs);
    gl.uniform1i(U.uSegs, S); gl.uniform1i(U.uRSegs, R);
    gl.uniform1f(U.uSpread, P.spread); gl.uniform1f(U.uClump, P.clump);
    gl.uniform1f(U.uFrizz, P.frizz); gl.uniform1f(U.uFly, P.fly);
    gl.uniform1f(U.uCurlAmp, P.curlAmp); gl.uniform1f(U.uCurlFreq, P.curlFreq);
    gl.uniform1f(U.uWaveAmp, P.waveAmp); gl.uniform1f(U.uWaveFreq, P.waveFreq);
    gl.uniform1f(U.uLen, P.length); gl.uniform1f(U.uRagged, P.ragged); gl.uniform1f(U.uRaggedF, Math.min(1, P.ragged / 0.2)); gl.uniform1f(U.uPuff, P.puff); gl.uniform1f(U.uTime, reduced ? 0 : time);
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

  function drawHead(L1) {
    if (scalp.version !== scalpVersion) {
      for (let k = 0; k < scalp.fresh.length; k++) { scalpRG[k * 2] = scalp.fresh[k]; scalpRG[k * 2 + 1] = scalp.absorbed[k]; }
      gl.bindTexture(gl.TEXTURE_2D, texScalp); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, scalp.su, scalp.sv, gl.RG, gl.FLOAT, scalpRG);
      scalpVersion = scalp.version;
    }
    gl.useProgram(headProg);
    gl.uniformMatrix4fv(UH.uViewProj, false, viewProj);
    gl.uniform3fv(UH.uEye, eye); gl.uniform3fv(UH.uL1, L1); gl.uniform3fv(UH.uL1Col, [1.55, 1.38, 1.18]); gl.uniform3fv(UH.uAmb, [0.13, 0.115, 0.11]);
    gl.uniform3fv(UH.uSkin, P.skin); gl.uniform1f(UH.uExposure, P.exposure); gl.uniform1f(UH.uSheen, scalpSheen); gl.uniform1f(UH.uMaxPolar, MAX_POLAR);
    gl.uniform1i(UH.uNPart, partings.length); gl.uniform1f(UH.uPartOpen, P.partOpen);
    if (partings.length) gl.uniform2fv(UH['uPart[0]'], partData);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, texScalp); gl.uniform1i(UH.uScalp, 5);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.bindVertexArray(headMesh.vao);
    gl.drawElements(gl.TRIANGLES, headMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  /** Which open parting, if any, exposes the scalp at this azimuth and height. */
  function exposedBy(hit) {
    if (P.partOpen < 0.8 || hit.polar > 1.75) return -1;
    const rxz = Math.max(Math.hypot(hit.point[0], hit.point[2]), 0.3);
    for (let i = 0; i < partings.length; i++) {
      let d = hit.az - partings[i].azimuth; d -= 2 * Math.PI * Math.floor((d + Math.PI) / (2 * Math.PI));
      if (Math.abs(d) < partings[i].width / rxz) return i;
    }
    return -1;
  }

  const onVis = () => { running = !document.hidden; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);
  if (!manual) raf = requestAnimationFrame(tick);

  return {
    setLook,
    setView(name) { const v = structuredClone(VIEWS[name] || VIEWS.portrait); camT.follow = !!v.follow; Object.assign(camT, v); },
    setFrame(fraction) { T.frame = clamp(fraction, 0.05, 1); },
    setMode(m) {
      mode = m; canvas.dataset.mode = m;
      if (m === 'light') { lightT.x = -0.35; lightT.y = 0.15; }
    },
    setLight(x, y) { lightT.x = x; lightT.y = y; },
    channels: CHANNELS,
    setPartings,
    pickScalp(clientX, clientY) {
      if (!basis) return { kind: 'none' };
      const [x, y] = ndc({ clientX, clientY });
      const { f, r, u, tanH, aspect } = basis;
      const d = v3.norm(v3.add(f, v3.add(v3.scale(r, x * tanH * aspect), v3.scale(u, y * tanH))));
      const hit = scalp.raycast(eye, d);
      if (!hit || hit.polar > MAX_POLAR) return { kind: 'none' };
      const parting = exposedBy(hit);
      return { kind: 'scalp', exposed: parting >= 0, parting, point: hit.point, az: hit.az, polar: hit.polar };
    },
    depositScalp({ at, amount, radius = 0.06 }) {
      const point = Array.isArray(at) ? at : at?.point;
      if (!point) return 0;
      const done = scalp.deposit(point, amount, radius);
      if (done > 0) emit('serum', 'deposit');
      return done;
    },
    clearScalp() { scalp.clear(); emit('serum', 'clear'); },
    scalpTotal: () => scalp.total(),
    get scalpPlaced() { return scalp.placed; },
    get partings() { return partings.map((p) => ({ ...p })); },
    setSubstance,
    fill(channel, units, where = 'lengths') { sim.fill(channel, units, where); emit(channel, 'fill'); },
    clear(channel) { sim.clear(channel); if (!channel || channel === brush.channel) brush.supply = 0; emit(channel || 'all', 'clear'); },
    read: (channel, where = 'lengths') => sim.read(channel, where),
    total: (channel) => sim.total(channel),
    deposit({ channel, at, amount, radius = 0.4 }) {
      const point = Array.isArray(at) ? at : at?.point;
      if (!point) return 0;
      const done = sim.deposit(channel, point, amount, radius);
      if (done > 0) emit(channel, 'deposit');
      return done;
    },
    pick(clientX, clientY, { radius = 28 } = {}) {
      if (!viewProj) return { kind: 'none' };
      const r = canvas.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * 2 - 1, y = -(((clientY - r.top) / r.height) * 2 - 1);
      const hit = pickGuidePoint(sim.pos, G, S, viewProj, x, y, r.width, r.height, radius);
      return hit ? { kind: 'strand', ...hit } : { kind: 'none' };
    },
    lengthPoints: sim.lengthPoints,
    setBrush({ channel, rate }) {
      if (channel !== undefined) { if (!CHANNELS.includes(channel)) throw new Error(`Unknown channel: ${channel}`); if (channel !== brush.channel) brush.supply = 0; brush.channel = channel; }
      if (rate !== undefined) brush.rate = rate;
    },
    loadBrush(units) { brush.supply += units; emit(brush.channel, 'brush'); },
    get brush() { return { ...brush }; },
    swish() { if (!reduced) { swishT = 0; swishAmp = 1; } },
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
    stats: () => ({ outerN, innerN, tier, swinging: swishT >= 0 }),
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onCancel);
    },
  };
}

function buildHead(gl) {
  // A grid over azimuth (around) and polar angle (crown to neck), as triangles.
  const NU = 64, NV = 36, verts = new Float32Array((NU + 1) * (NV + 1) * 2), idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const k = j * (NU + 1) + i;
    verts[k * 2] = (i / NU) * 2 * Math.PI - Math.PI; verts[k * 2 + 1] = (j / NV) * MAX_POLAR;
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length };
}

function buildStrands(gl, sim, n, seed, spreadScale) {
  const R = rng(seed), R2 = rng(seed + 101), { cols, rows } = sim;
  const root = new Float32Array(n * 4); // blended root xyz (guide roots are pinned) and crown shift
  const guides = new Uint16Array(n * 4), weights = new Float32Array(n * 4), offs = new Float32Array(n * 2), rand = new Float32Array(n * 4);
  const clusters = Math.max(60, Math.round(n / 7));
  const cl = [];
  for (let c = 0; c < clusters; c++) {
    const u = R() * (cols - 1), v = Math.pow(R(), 0.85) * (rows - 1);
    const c0 = Math.min(cols - 2, Math.floor(u)), r0 = Math.min(rows - 2, Math.floor(v)), fu = u - c0, fv = v - r0;
    cl.push({
      g: [r0 * cols + c0, r0 * cols + c0 + 1, (r0 + 1) * cols + c0, (r0 + 1) * cols + c0 + 1],
      w: [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv], phase: R(), top: v < 0.6,
    });
  }
  for (let i = 0; i < n; i++) {
    const c = cl[Math.floor(R() * clusters)];
    guides.set(c.g, i * 4); weights.set(c.w, i * 4);
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * spreadScale;
    offs[i * 2] = Math.cos(a) * rr; offs[i * 2 + 1] = Math.sin(a) * rr;
    rand[i * 4] = R(); rand[i * 4 + 1] = c.phase; rand[i * 4 + 2] = R(); rand[i * 4 + 3] = R() < 0.045 ? 1 : 0;
    // About 45 percent of strands from the top row root nearer the crown (own random stream,
    // so every other strand keeps its attributes).
    if (c.top && R2() < 0.45) root[i * 4 + 3] = 0.3 + 0.7 * R2();
    for (let k = 0; k < 4; k++) for (let a = 0; a < 3; a++) root[i * 4 + a] += sim.pos[c.g[k] * sim.S * 3 + a] * c.w[k];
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
  buf(root, 4, 4, gl.FLOAT, false);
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
