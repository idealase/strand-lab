// Physics invariants and determinism of the guide-strand simulation. Runs in Node, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../../js/engine/sim/strands.js';

const make = () => { const sim = createSim({ cols: 16, rows: 7, segs: 24, length: 4.2 }); sim.settle(240); return sim; };
const HEAD = { sx: 0.92, sy: 1.04, sz: 1.0 };

test('same inputs give identical state (determinism)', () => {
  const a = make(), b = make();
  for (let i = 0; i < 120; i++) { a.step(1 / 60); b.step(1 / 60); }
  assert.deepEqual(Array.from(a.pos), Array.from(b.pos));
});

test('segments keep their length within 6 percent after settling', () => {
  const sim = make(), { G, S, pos, state } = sim;
  let worst = 0;
  for (let g = 0; g < G; g++) for (let s = 1; s < S - 1; s++) {
    const i = (g * S + s) * 3, j = i + 3;
    const l = Math.hypot(pos[j] - pos[i], pos[j + 1] - pos[i + 1], pos[j + 2] - pos[i + 2]);
    worst = Math.max(worst, Math.abs(l - state.seg) / state.seg);
  }
  assert.ok(worst < 0.06, `worst segment error ${(worst * 100).toFixed(2)}%`);
});

test('no strand point sits inside the head', () => {
  const sim = make(), { G, S, pos } = sim;
  let min = Infinity;
  for (let g = 0; g < G; g++) for (let s = 2; s < S; s++) {
    const i = (g * S + s) * 3;
    min = Math.min(min, Math.hypot(pos[i] / HEAD.sx, pos[i + 1] / HEAD.sy, pos[i + 2] / HEAD.sz));
  }
  assert.ok(min >= 0.999, `closest point at ${min.toFixed(4)} head radii`);
});

test('roots stay pinned to the scalp', () => {
  const sim = make(), { G, S, pos } = sim;
  for (let g = 0; g < G; g++) {
    const i = g * S * 3;
    const r = Math.hypot(pos[i] / HEAD.sx, pos[i + 1] / HEAD.sy, pos[i + 2] / HEAD.sz);
    assert.ok(Math.abs(r - 1) < 1e-5, `root ${g} at ${r} head radii`);
  }
});

test('hair settles: motion dies down without wind', () => {
  // Tips keep swinging for a while after the wind stops (about 1e-3 per step after 10 s),
  // so check after 20 simulated seconds.
  const sim = make(); sim.state.wind = 0;
  for (let i = 0; i < 1200; i++) sim.step(1 / 60);
  // Points 0 and 1 of each strand are placed by the solver (root and root angle), not
  // integrated, so their prev values are not velocities. Measure integrated points only.
  let speed = 0;
  for (let g = 0; g < sim.G; g++) for (let s = 2; s < sim.S; s++) for (let c = 0; c < 3; c++) {
    const k = (g * sim.S + s) * 3 + c;
    speed = Math.max(speed, Math.abs(sim.pos[k] - sim.prev[k]));
  }
  assert.ok(speed < 1e-4, `largest per-step movement ${speed}`);
});

// About 0.9 ms on a 2-core CI runner. The old Math.hypot version took 2.7 ms, so this catches that regression.
test('a simulation step stays under 2 ms', () => {
  const sim = make();
  const t0 = performance.now();
  for (let i = 0; i < 120; i++) sim.step(1 / 60);
  const ms = (performance.now() - t0) / 120;
  assert.ok(ms < 2, `${ms.toFixed(3)} ms per step`);
  console.log(`physics step: ${ms.toFixed(3)} ms`);
});

test('spreading oil along and between strands conserves it (within 0.1 percent over 10 s)', () => {
  const sim = make();
  for (let g = 0; g < sim.G; g++) for (let s = 10; s < 16; s++) sim.oil[g * sim.S + s] = 1;
  const total = () => sim.oil.reduce((a, b) => a + b, 0);
  const before = total();
  for (let i = 0; i < 600; i++) sim.step(1 / 60);
  assert.ok(Math.abs(total() / before - 1) < 0.001, `before ${before}, after ${total()}`);
});
