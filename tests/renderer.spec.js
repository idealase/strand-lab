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
