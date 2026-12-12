// Performance check for the hair engine. Not part of CI: timings on shared runners vary too
// much to gate on. Run it before and after any engine change and put the numbers in the PR.
//
//   npm run bench                                   # needs a Playwright browser
//   LOCAL_CHROME=/usr/bin/google-chrome npm run bench
//
// Physics is timed in Node. Drawing is timed in Chrome with software WebGL (SwiftShader),
// which runs shaders on the CPU, so its times track shader cost rather than a phone's GPU.
// Compare runs on the same machine only.
import { chromium } from '@playwright/test';
import { createSim } from '../js/engine/sim/strands.js';

const PORT = Number(process.env.PORT || 4173);

function physics(label, prepare) {
  const sim = createSim({ cols: 16, rows: 7, segs: 24, length: 4.2 });
  prepare?.(sim);
  for (let i = 0; i < 120; i++) sim.step(1 / 60);
  const runs = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) sim.step(1 / 60);
    runs.push((performance.now() - t0) / 300);
  }
  runs.sort((a, b) => a - b);
  return { label, ms: runs[2] };
}

const results = [physics('physics step, dry')];
if (typeof createSim({}).fill === 'function') {
  results.push(physics('physics step, oil and water', (sim) => { sim.fill('oil', 1, 'lengths'); sim.fill('water', 1, 'all'); }));
}

const SCENES = {
  'draw, straight, tier 2': 'shade=brunette&pattern=straight',
  'draw, coily, tier 2': 'shade=copper&pattern=coily',
  'draw, oil 2 drops, lengths': 'shade=brunette&pattern=wavy&texture=fine&view=lengths&mode=apply&oil=2',
};
if (process.env.BENCH_WET !== '0') SCENES['draw, wet, tier 2'] = 'shade=brunette&pattern=wavy&water=1';

const browser = await chromium.launch({
  executablePath: process.env.LOCAL_CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const [label, query] of Object.entries(SCENES)) {
  const page = await browser.newPage({ viewport: { width: 480, height: 600 } });
  await page.goto(`http://localhost:${PORT}/lab/renderer.html?clock=manual&t=1&tier=2&hideui&${query}`);
  await page.waitForSelector('body[data-ready="true"]', { state: 'attached', timeout: 90_000 });
  const ms = await page.evaluate(() => {
    const gl = document.getElementById('hair').getContext('webgl2');
    // readPixels waits for the frame to finish. gl.finish() alone returns early in Chrome.
    const px = new Uint8Array(4), times = [];
    for (let i = 0; i < 12; i++) {
      const t0 = performance.now();
      window.hair.advance(1 / 60); window.hair.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    return times[6];
  });
  results.push({ label, ms });
  await page.close();
}
await browser.close();

for (const r of results) console.log(`${r.label.padEnd(32)} ${r.ms.toFixed(2).padStart(8)} ms`);
