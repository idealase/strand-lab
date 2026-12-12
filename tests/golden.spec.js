import { test, expect } from '@playwright/test';

// Golden images of the hair renderer. Each scene is rendered with the manual clock, so the
// same code gives the same pixels. Baselines are generated only in CI's Linux container by
// the "Update golden images" workflow, never on a laptop. A failure means the hair looks
// different: if that was intended, regenerate the baselines and show before and after in the PR.

const SCENES = {
  'brunette-straight': 'shade=brunette&pattern=straight',
  'brunette-wavy': 'shade=brunette&pattern=wavy',
  'noir-curly': 'shade=noir&pattern=curly',
  'copper-coily': 'shade=copper&pattern=coily',
  'blonde-wavy-thick': 'shade=blonde&pattern=wavy&texture=thick',
  'silver-straight-fine': 'shade=silver&pattern=straight&texture=fine',
  'oil-0-fine-lengths': 'shade=brunette&pattern=wavy&texture=fine&view=lengths&mode=apply&oil=0',
  'oil-1-fine-lengths': 'shade=brunette&pattern=wavy&texture=fine&view=lengths&mode=apply&oil=1',
  'oil-2-fine-lengths': 'shade=brunette&pattern=wavy&texture=fine&view=lengths&mode=apply&oil=2',
  'concern-frizz-curly': 'shade=brunette&pattern=curly&concern=frizz',
  'wet-wavy-brunette': 'shade=brunette&pattern=wavy&water=1.8',
  'damp-curly-noir': 'shade=noir&pattern=curly&water=1',
  'parted-straight-brunette': 'shade=brunette&pattern=straight&view=scalp&parts=1',
  'serum-curly-noir': 'shade=noir&pattern=curly&view=scalp&parts=1&serum=1',
};

test.use({ viewport: { width: 480, height: 600 } });

for (const [name, query] of Object.entries(SCENES)) {
  test(`golden: ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Golden images are kept for one browser profile');
    test.skip(!!process.env.LOCAL_CHROME, 'Baselines come from CI\'s Chromium build. A local Chrome renders slightly differently.');
    await page.goto(`/lab/renderer.html?clock=manual&t=3&tier=2&preserve&hideui&${query}`);
    await expect(page.locator('body[data-ready="true"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#hair')).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.003, animations: 'disabled', timeout: 20_000 });
  });
}
