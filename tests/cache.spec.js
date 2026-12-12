import { test, expect } from '@playwright/test';

// After a deploy, browsers must load one consistent set of files. Every stylesheet
// and module the page requests should carry its content hash (see scripts/stamp.mjs).
test('every stylesheet and module is requested by its content hash', async ({ page }) => {
  const assets = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/\.(js|css)$/.test(u.pathname)) assets.push(u.pathname + u.search);
  });
  await page.goto('/?tier=0&frames=4');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(500);
  expect(assets.length).toBeGreaterThanOrEqual(7);
  const unversioned = assets.filter((a) => !/\?v=[0-9a-f]{10}$/.test(a));
  expect(unversioned).toEqual([]);
});
