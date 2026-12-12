// Physics invariants and determinism of the guide-strand simulation. Runs in Node, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim, CHANNELS } from '../../js/engine/sim/strands.js';
import { SUBSTANCES } from '../../js/data/substances.js';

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
  sim.setPhysical('oil', SUBSTANCES.oil.physical);
  for (let g = 0; g < sim.G; g++) for (let s = 10; s < 16; s++) sim.oil[g * sim.S + s] = 1;
  sim.touch('oil');
  const before = sim.total('oil');
  for (let i = 0; i < 600; i++) sim.step(1 / 60);
  assert.ok(Math.abs(sim.total('oil') / before - 1) < 0.001, `before ${before}, after ${sim.total('oil')}`);
});

// Strand channels only: serum lives on the scalp (sim/scalp.js).
const wired = () => { const sim = make(); for (const [c, d] of Object.entries(SUBSTANCES)) if (CHANNELS.includes(c)) sim.setPhysical(c, d.physical); return sim; };

test('a deposit adds exactly the amount asked for, unless points are full', () => {
  const sim = wired(), i = (40 * sim.S + 14) * 3, at = [sim.pos[i], sim.pos[i + 1], sim.pos[i + 2]];
  const done = sim.deposit('oil', at, 3, 0.5);
  assert.ok(Math.abs(done - 3) < 1e-4, `deposited ${done}`);
  assert.ok(Math.abs(sim.total('oil') - 3) < 1e-3, `total ${sim.total('oil')}`);
  // A huge deposit in a small radius stops at each point's maximum and reports what went on.
  const big = sim.deposit('oil', at, 1e6, 0.3);
  assert.ok(big < 1e6 && big > 0);
  assert.ok(Math.abs(sim.total('oil') - 3 - big) < 1e-2);
  for (const v of sim.ch.oil) assert.ok(v <= SUBSTANCES.oil.physical.max + 1e-6);
});

test('water evaporates at its set rate and nothing else is lost', () => {
  const sim = wired();
  sim.fill('water', 1, 'all');
  const before = sim.total('water');
  for (let i = 0; i < 600; i++) sim.step(1 / 60);
  const expected = before * Math.exp(-SUBSTANCES.water.physical.evaporate * 10);
  assert.ok(Math.abs(sim.total('water') / expected - 1) < 0.002, `${sim.total('water')} vs ${expected}`);
});

test('wet hair hangs lower and lies flatter at the crown than dry hair', () => {
  const dry = wired(), wet = wired();
  wet.fill('water', 1.8, 'all');
  for (let i = 0; i < 600; i++) { dry.step(1 / 60); wet.step(1 / 60); }
  const meanY = (sim, s) => { let y = 0; for (let g = 0; g < sim.G; g++) y += sim.pos[(g * sim.S + s) * 3 + 1]; return y / sim.G; };
  const crownLift = (sim) => { let d = 0; for (let g = 0; g < sim.cols; g++) { const i = (g * sim.S + 4) * 3; d += Math.hypot(sim.pos[i] / HEAD.sx, sim.pos[i + 1] / HEAD.sy, sim.pos[i + 2] / HEAD.sz); } return d / sim.cols; };
  assert.ok(meanY(wet, wet.S - 1) < meanY(dry, dry.S - 1), "tips hang lower");
  assert.ok(crownLift(wet) < crownLift(dry), 'crown lies flatter');
});

test('an empty channel costs nothing: dry steps skip substance work', () => {
  const sim = wired();
  for (const c of CHANNELS) assert.equal(sim.total(c), 0);
  assert.equal(sim.active.size, 0);
  sim.fill('oil', 1); sim.clear('oil');
  assert.equal(sim.active.size, 0);
});

test('a step with oil and water on the hair stays under 2 ms', () => {
  const sim = wired();
  sim.fill('oil', 1); sim.fill('water', 1, 'all');
  for (let i = 0; i < 60; i++) sim.step(1 / 60);
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) sim.step(1 / 60);
  const ms = (performance.now() - t0) / 300;
  console.log(`# physics step with oil and water: ${ms.toFixed(3)} ms`);
  assert.ok(ms < 2, `${ms.toFixed(3)} ms per step`);
});

test('unknown channels and parameters are rejected', () => {
  const sim = make();
  assert.throws(() => sim.fill('glitter', 1), /Unknown channel/);
  assert.throws(() => sim.setPhysical('oil', { stickiness: 1 }), /Unknown physical parameter/);
});
