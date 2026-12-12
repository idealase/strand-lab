import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const axeClean = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.target})`);
};

// Reduced motion: no mid-animation opacity for axe to measure, and it exercises that path.
test.use({ reducedMotion: 'reduce' });

test('a full ritual, then the stylist link', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?tier=0&frames=8');
  await page.getByRole('button', { name: /^Start$/ }).click();
  await expect(page.getByRole('heading', { name: /what colour is your hair/i })).toBeVisible();

  await page.locator('label:has(input[value="copper"])').click();
  await page.locator('label:has(input[value="coloured"])').click();
  await page.locator('.scene[data-scene="shade"] [data-go]').click();
  await page.locator('label:has(input[value="curly"])').click();
  await page.locator('.scene[data-scene="pattern"] [data-go]').click();
  await page.locator('label:has(input[value="fine"])').click();
  await page.locator('.scene[data-scene="texture"] [data-go]').click();

  const compose = page.getByRole('button', { name: /See my routine/ });
  await expect(compose).toBeDisabled();
  await page.locator('label:has(input[value="frizz"])').click();
  await expect(compose).toBeEnabled();
  await compose.click();

  const steps = page.locator('#steps > li');
  await expect(steps.first()).toContainText('Curl Manifesto');
  await expect(steps.last()).toContainText('Elixir Ultime');
  expect(await steps.count()).toBeGreaterThanOrEqual(4);
  expect(await axeClean(page)).toEqual([]);

  await page.getByRole('button', { name: /Try the finishing oil/ }).click();
  await page.locator('#drop').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#drops')).toHaveText('1');
  expect(await axeClean(page)).toEqual([]);

  await page.getByRole('button', { name: /See my summary/ }).click();
  await expect(page.locator('#carte')).toContainText('Frizz');
  await page.locator('#note').fill('Growing it out.');
  await expect(page.locator('#carte')).toContainText('Growing it out.');
  expect(await axeClean(page)).toEqual([]);

  // The link a stylist opens shows the same card.
  const url = await page.evaluate(() => window.strandLab.shareURL);
  await page.goto(url.replace(/\?/, '?tier=0&frames=8&'));
  await expect(page.getByRole('heading', { name: /shared with you/i })).toBeVisible();
  await expect(page.locator('#carte')).toContainText('Copper, coloured');
  await expect(page.locator('#carte')).toContainText('Growing it out.');
  expect(errors).toEqual([]);
});

test('browser back returns to the previous step', async ({ page }) => {
  await page.goto('/?tier=0&frames=8');
  await page.getByRole('button', { name: /^Start$/ }).click();
  await page.locator('.scene[data-scene="shade"] [data-go]').click();
  await expect(page.getByRole('heading', { name: /how does your hair fall/i })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: /what colour is your hair/i })).toBeVisible();
});
