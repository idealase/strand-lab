import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const axeClean = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.target})`);
};

// Reduced motion: no mid-animation opacity for axe to measure, and it exercises that path.
test.use({ reducedMotion: 'reduce' });

test('client brief → stylist builds routine → client receives it', async ({ page }) => {
  test.setTimeout(150_000); // three page loads with software WebGL on CI
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 1. Client describes her hair. No products are suggested to her.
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
  const next = page.locator('#to-habits');
  await expect(next).toBeDisabled();
  await page.locator('label:has(input[value="frizz"])').click();
  await next.click();
  await expect(page.getByRole('heading', { name: /how do you look after your hair/i })).toBeVisible();
  await page.locator('label:has(input[value="daily"])').click();
  await page.locator('#current').fill('Supermarket shampoo');
  await page.locator('#note').fill('Growing it out.');
  await page.getByRole('button', { name: /^Review$/ }).click();
  await expect(page.getByRole('heading', { name: /send this to your stylist/i })).toBeVisible();
  await expect(page.locator('#brief')).toContainText('Copper, coloured');
  await expect(page.locator('#brief')).toContainText('Daily');
  await expect(page.locator('#brief')).not.toContainText('Curl Manifesto');
  await expect(page.getByRole('heading', { name: /what happens next/i })).toBeVisible();
  await expect(page.locator('.next-steps')).toContainText('practise applying it');
  expect(await axeClean(page)).toEqual([]);

  // 2. The stylist opens the client's link and builds the routine.
  const brief = await page.evaluate(() => window.strandLab.briefURL);
  await page.goto(brief.replace('?', '?tier=0&frames=8&'));
  await expect(page.getByRole('heading', { name: /client hair summary/i })).toBeVisible();
  await expect(page.locator('#stylist-brief')).toContainText('Supermarket shampoo');
  const rows = page.locator('#editor > li');
  const before = await rows.count();
  expect(before).toBeGreaterThanOrEqual(3);
  await rows.first().getByRole('button', { name: /^Remove/ }).click();
  await expect(rows).toHaveCount(before - 1);
  await page.locator('#add-product').selectOption('nutritiveNight');
  await page.getByRole('button', { name: /^Add$/ }).click();
  await expect(rows).toHaveCount(before);
  await page.locator('#stylist-name').fill('Jel');
  await page.locator('#stylist-note').fill('See you on the 20th.');
  expect(await axeClean(page)).toEqual([]);

  // 3. The client opens the stylist's link.
  const routine = await page.evaluate(() => window.strandLab.routineURL);
  await page.goto(routine.replace('?', '?tier=0&frames=8&'));
  await expect(page.getByRole('heading', { name: /your routine from jel/i })).toBeVisible();
  await expect(page.locator('#stylist-message')).toContainText('See you on the 20th.');
  await expect(page.locator('#steps > li')).toHaveCount(before);
  await expect(page.locator('#steps')).toContainText('Nutritive Magic 8H Night Serum');
  expect(await axeClean(page)).toEqual([]);

  await page.getByRole('button', { name: /try the finishing oil/i }).click();
  await page.locator('#drop').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#drops')).toHaveText('1');
  expect(await axeClean(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the oil step is offered only when the routine includes the oil', async ({ page }) => {
  const base = '/?tier=0&frames=8&v=routine&shade=noir&c=natural&fall=straight&feel=thick&wish=shine&time=5&heat=rarely';
  await page.goto(`${base}&r=glossShampoo,glossConditioner`);
  await expect(page.getByRole('heading', { name: /your routine from your stylist/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /try the finishing oil/i })).toBeHidden();
  await page.goto(`${base}&r=glossShampoo,elixir`);
  await expect(page.getByRole('button', { name: /try the finishing oil/i })).toBeVisible();
});

test('demo shortcuts show both sides', async ({ page }) => {
  await page.goto('/?tier=0&frames=8&v=brief&shade=noir&c=natural&fall=straight&feel=thick&wish=shine&time=5&heat=rarely');
  await expect(page.getByRole('heading', { name: /client hair summary/i })).toBeVisible();
  await page.getByRole('button', { name: /see what the client receives/i }).click();
  await expect(page.getByRole('heading', { name: /your routine from your stylist/i })).toBeVisible();
});

test('browser back returns to the previous step', async ({ page }) => {
  await page.goto('/?tier=0&frames=8');
  await page.getByRole('button', { name: /^Start$/ }).click();
  await page.locator('.scene[data-scene="shade"] [data-go]').click();
  await expect(page.getByRole('heading', { name: /how does your hair fall/i })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: /what colour is your hair/i })).toBeVisible();
});

test('the serum step is offered when prescribed, and "Do it for me" places every dose', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const base = '/?tier=0&frames=8&v=routine&shade=brunette&c=natural&fall=straight&feel=fine&wish=fall&time=15&heat=weekly';
  await page.goto(`${base}&r=genesisShampooThin,genesisSerum`);
  await expect(page.getByRole('button', { name: /try the scalp serum/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /try the finishing oil/i })).toBeHidden();
  await page.getByRole('button', { name: /try the scalp serum/i }).click();
  await expect(page.getByRole('heading', { name: /try the scalp serum/i })).toBeVisible();
  await expect(page.locator('#serum-label')).toContainText('4 doses');
  await expect(page.locator('#serum-label')).toContainText('section by section');
  expect(await axeClean(page)).toEqual([]);
  await page.getByRole('button', { name: /fill the pipette/i }).click();
  await expect(page.locator('#doses')).toHaveText('1');
  await expect(page.getByRole('button', { name: /fill the pipette/i })).toBeDisabled();
  await page.getByRole('button', { name: /do it for me/i }).click();
  await expect(page.locator('#serum-advice')).toContainText('All 4 doses are on the scalp', { timeout: 60_000 });
  await expect(page.locator('#doses')).toHaveText('4');
  expect(await page.evaluate(() => window.strandLab.hair.scalpPlaced)).toBeCloseTo(4, 3);
  await page.getByRole('button', { name: /back to my routine/i }).click();
  await expect(page.getByRole('heading', { name: /your routine from your stylist/i })).toBeVisible();
  expect(errors).toEqual([]);
});
