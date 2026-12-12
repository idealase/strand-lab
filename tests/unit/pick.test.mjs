// Screen-space picking of guide points. Runs in Node with a hand-built camera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickGuidePoint } from '../../js/engine/pick.js';
import { perspective, lookAt, mul } from '../../js/engine/math.js';

// Camera at z = 10 looking at the origin, square 400 x 400 canvas.
const viewProj = mul(perspective(30 * Math.PI / 180, 1, 0.1, 50), lookAt([0, 0, 10], [0, 0, 0], [0, 1, 0]));
// Two guides of three points. Guide 0 runs along x at z = 0, guide 1 sits directly behind it at z = -2.
const S = 3;
const pos = new Float32Array([
  0, 0, 0,   0.5, 0, 0,   1, 0, 0,
  0, 0, -2,  0.5, 0, -2,  1, 0, -2,
]);

test('picks the point under the pointer', () => {
  const hit = pickGuidePoint(pos, 2, S, viewProj, 0, 0, 400, 400, 40);
  // Segment 0 (the root) is never picked, so the nearest pickable point is segment 1.
  assert.equal(hit?.guide, 0);
  assert.equal(hit?.segment, 1);
});

test('prefers the hair nearest the camera when two overlap on screen', () => {
  // Pointer over guide 0's last point. Guide 1's points project nearer the centre, behind it.
  const x = 1 / (10 * Math.tan(15 * Math.PI / 180));
  const hit = pickGuidePoint(pos, 2, S, viewProj, x, 0, 400, 400, 60);
  assert.equal(hit?.guide, 0);
});

test('returns nothing when no point is within the radius', () => {
  assert.equal(pickGuidePoint(pos, 2, S, viewProj, -0.9, 0.9, 400, 400, 20), null);
});
