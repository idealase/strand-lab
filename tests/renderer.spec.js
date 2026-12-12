import { test, expect } from '@playwright/test';

// The lab bench must render visible hair (non-transparent pixels in the hair region) with no errors.
test('renderer draws hair', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/lab/renderer.html?preserve&snap&hideui&tier=0&frames=12');
  const hasGL = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  test.skip(!hasGL, 'WebGL2 not available in this browser build');
  await page.waitForTimeout(2500);
  const coverage = await page.evaluate(() => {
    const src = document.getElementById('hair');
    const c = document.createElement('canvas'); c.width = 120; c.height = 120;
    const x = c.getContext('2d'); x.drawImage(src, 0, 0, 120, 120);
    const d = x.getImageData(30, 10, 60, 100).data; let on = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) on++;
    return on / (d.length / 4);
  });
  expect(errors).toEqual([]);
  expect(coverage).toBeGreaterThan(0.35);
});

// Picking and depositing through the engine API, in a real browser.
test('pick finds hair under the pointer and deposit puts substance there', async ({ page }) => {
  await page.goto('/lab/renderer.html?clock=manual&t=1&tier=0&hideui');
  await expect(page.locator('body[data-ready="true"]')).toHaveCount(1, { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const box = document.getElementById('hair').getBoundingClientRect();
    const hit = window.hair.pick(box.left + box.width * 0.5, box.top + box.height * 0.45);
    const miss = window.hair.pick(box.left + 4, box.top + 4);
    const done = window.hair.deposit({ channel: 'water', at: hit, amount: 5, radius: 0.5 });
    return { kind: hit.kind, miss: miss.kind, done, total: window.hair.total('water') };
  });
  expect(r.kind).toBe('strand');
  expect(r.miss).toBe('none');
  expect(r.done).toBeCloseTo(5, 3);
  expect(r.total).toBeCloseTo(5, 2);
});

test('the palm deposits only what it holds while strokes work it through', async ({ page }) => {
  await page.goto('/lab/renderer.html?tier=0&frames=400&hideui&view=lengths&mode=apply');
  await page.waitForFunction(() => !!window.hair);
  const r = await page.evaluate(async () => {
    window.oil.dispense(2);
    const loaded = window.hair.brush.supply;
    window.hair.autoApply();
    await new Promise((res) => setTimeout(res, 4000));
    return { loaded, left: window.hair.brush.supply, onHair: window.hair.total('oil') };
  });
  expect(r.left).toBeLessThan(r.loaded);
  // Within 0.1 percent: float32 storage and spreading round a little, but nothing is lost.
  expect(Math.abs((r.onHair + r.left) / r.loaded - 1)).toBeLessThan(0.001);
});

test('a fast sideways swipe flings the hair, a slow drag does not', async ({ page }) => {
  // Few frames and a small page, so software rendering does not starve the pointer events.
  await page.setViewportSize({ width: 480, height: 600 });
  await page.goto('/lab/renderer.html?tier=0&frames=5&hideui');
  await page.waitForFunction(() => !!window.hair);
  const box = await page.locator('#hair').boundingBox();
  const y = box.y + box.height * 0.45;
  // Slow: 300 px over about 1.5 s.
  await page.mouse.move(box.x + box.width * 0.2, y); await page.mouse.down();
  for (let i = 1; i <= 15; i++) { await page.mouse.move(box.x + box.width * 0.2 + i * 20, y); await page.waitForTimeout(100); }
  await page.mouse.up();
  expect(await page.evaluate(() => window.hair.stats().swinging)).toBe(false);
  // Fast: the width of the hair in a few frames.
  await page.mouse.move(box.x + box.width * 0.15, y); await page.mouse.down();
  for (let i = 1; i <= 4; i++) { await page.mouse.move(box.x + box.width * (0.15 + i * 0.17), y); await page.waitForTimeout(16); }
  await page.mouse.up();
  expect(await page.evaluate(() => window.hair.stats().swinging)).toBe(true);
});

test('an open parting exposes a narrow strip of scalp, and only there', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 600 });
  await page.goto('/lab/renderer.html?clock=manual&t=1&tier=0&hideui&view=scalp&parts=1');
  await expect(page.locator('body[data-ready="true"]')).toHaveCount(1, { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const box = document.getElementById('hair').getBoundingClientRect();
    let scalp = 0, exposed = 0;
    for (let x = 0; x < box.width; x += 2) {
      const hit = window.hair.pickScalp(box.left + x, box.top + box.height * 0.4);
      if (hit.kind === 'scalp') { scalp++; if (hit.exposed) exposed++; }
    }
    window.hair.setPartings([], { instant: true });
    const closed = window.hair.pickScalp(box.left + box.width / 2, box.top + box.height * 0.4);
    return { scalp, exposed, closedExposed: closed.exposed };
  });
  expect(r.exposed).toBeGreaterThan(0);
  expect(r.exposed / r.scalp).toBeLessThan(0.15);
  expect(r.closedExposed).toBe(false);
});
