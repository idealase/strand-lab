// The scalp map and ray casting onto the head. Runs in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScalp, HEAD } from '../../js/engine/sim/scalp.js';

const onHead = (az, polar) => [Math.sin(polar) * Math.sin(az) * HEAD.sx, Math.cos(polar) * HEAD.sy, Math.sin(polar) * Math.cos(az) * HEAD.sz];

test('a ray from behind hits the back of the head', () => {
  const s = createScalp();
  const hit = s.raycast([0, 0.5, 8], [0, 0, -1]);
  assert.ok(hit, 'hit');
  assert.ok(Math.abs(hit.az) < 1e-6, `azimuth ${hit.az}`);
  assert.ok(hit.point[2] > 0.5, 'on the back, facing the camera');
  assert.equal(s.raycast([0, 3, 8], [0, 0, -1]), null);
});

test('a deposit adds exactly its amount, wherever it lands', () => {
  for (const [az, polar] of [[0, 0.6], [0.4, 1.2], [-2.9, 1.0], [3.1, 0.3]]) {
    const s = createScalp();
    assert.equal(s.deposit(onHead(az, polar), 0.75, 0.05), 0.75);
    assert.ok(Math.abs(s.total() - 0.75) < 1e-3, `total ${s.total()} at ${az}, ${polar}`);
    assert.equal(s.placed, 0.75);
  }
});

test('below the scalp map (the neck) nothing is deposited', () => {
  const s = createScalp();
  assert.equal(s.deposit([0, -1.5, 0.3], 1, 0.05), 0);
  assert.equal(s.active(), false);
});

test('serum absorbs at its rate and conserves until it fades', () => {
  const s = createScalp();
  s.params.absorb = 1 / 25;
  s.deposit(onHead(0, 0.8), 1, 0.05);
  for (let i = 0; i < 600; i++) s.step(1 / 60);
  let fresh = 0; for (const v of s.fresh) fresh += v;
  let all = 0; for (const v of s.fresh) all += v; for (const v of s.absorbed) all += v;
  assert.ok(Math.abs(fresh / all - Math.exp(-10 / 25)) < 0.01, `fresh share ${fresh / all}`);
  assert.ok(Math.abs(s.total() - 1) < 2e-3, `total ${s.total()}`);
  s.params.fade = 1 / 10;
  for (let i = 0; i < 6000; i++) s.step(1 / 60);
  assert.ok(s.total() < 0.05, 'faded');
  s.clear(); assert.equal(s.active(), false); assert.equal(s.placed, 0);
});
