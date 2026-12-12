import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('smoke', () => {
  test('loads without console errors', async ({ page }, info) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/?tier=0&frames=20');
    await expect(page).toHaveTitle(/Strand Lab/);
    await page.waitForTimeout(800);
    await info.attach('first-view', { body: await page.screenshot(), contentType: 'image/png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('has no serious accessibility violations', async ({ page }) => {
    // Reduced motion so axe never measures text mid-fade (flaky contrast on CI).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?tier=0&frames=20');
    await page.waitForTimeout(300);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
