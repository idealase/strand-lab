// The mapping from hair descriptions to engine look parameters. Runs in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookParams, SHADES, PATTERNS, TEXTURES } from '../../js/data/looks.js';

const KEYS = ['albedo', 'tint', 'root', 'tip', 'curlAmp', 'curlFreq', 'waveAmp', 'waveFreq', 'length', 'rsegs', 'puff', 'ragged',
  'width', 'spread', 'clump', 'frizz', 'fly', 'volume', 'specExp', 'specStr', 'channelScale', 'bare'];

test('every combination gives a complete set of finite parameters', () => {
  for (const shade of Object.keys(SHADES)) for (const pattern of Object.keys(PATTERNS)) for (const texture of Object.keys(TEXTURES))
    for (const concern of [null, 'shine', 'frizz', 'dryness', 'damage', 'fall', 'body']) for (const treated of [false, true]) {
      const p = lookParams({ shade, pattern, texture, concern, treated, age: 1, apply: true });
      assert.deepEqual(Object.keys(p).sort(), [...KEYS].sort());
      for (const [k, v] of Object.entries(p)) for (const n of [].concat(v)) assert.ok(Number.isFinite(n), `${k} for ${shade}/${pattern}/${texture}/${concern}`);
      assert.ok(p.volume >= 0.08 && p.volume <= 0.95);
    }
});

test('comparing removes the oil, and the oil step shows bare hair matte', () => {
  const base = { shade: 'brunette', pattern: 'wavy', texture: 'fine' };
  assert.equal(lookParams({ ...base, comparing: true }).channelScale[1], 0);
  assert.equal(lookParams({ ...base, apply: true }).bare, 0.38);
  assert.equal(lookParams(base).bare, 1);
});

test('a goal makes the "before" worse, and treatment mostly resolves it', () => {
  const base = { shade: 'brunette', pattern: 'wavy', texture: 'medium' };
  const none = lookParams(base), frizz = lookParams({ ...base, concern: 'frizz' }), treated = lookParams({ ...base, concern: 'frizz', treated: true });
  assert.ok(frizz.frizz > none.frizz);
  assert.ok(treated.frizz < frizz.frizz);
});
