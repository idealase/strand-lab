import { test, expect } from '@playwright/test';
import { composeRitual, PRODUCTS, CONCERNS } from '../js/content.js';

const patterns = ['straight', 'wavy', 'curly', 'coily'];
const textures = ['fine', 'medium', 'thick'];
const states = ['natural', 'coloured', 'lightened'];
const shades = ['noir', 'brunette', 'copper', 'blonde', 'silver'];

test('every profile gets a sound ritual', () => {
  let n = 0;
  for (const concern of Object.keys(CONCERNS)) for (const pattern of patterns) for (const texture of textures) for (const state of states) {
    const shade = shades[n++ % shades.length];
    const r = composeRitual({ concern, pattern, texture, state, shade });
    const ids = r.map((s) => s.id);
    expect(r.length, `${concern}/${pattern}/${texture}/${state}`).toBeGreaterThanOrEqual(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r[0].kind).toBe('cleanse');
    expect(ids.at(-1)).toBe('elixir');
    if (concern === 'fall') expect(ids).toContain('genesisSerum');
    if (pattern === 'curly' || pattern === 'coily') expect(ids).toContain('curlCreme');
    for (const s of r) expect(s.why, s.id).toBeTruthy();
  }
  expect(n).toBe(6 * 4 * 3 * 3);
});

test('every product is sourced from kerastase.com.au', () => {
  for (const [id, p] of Object.entries(PRODUCTS)) {
    expect(p.url, id).toMatch(/^https:\/\/www\.kerastase\.com\.au\//);
    expect(p.src, id).toMatch(/^https:\/\/www\.kerastase\.com\.au\//);
    expect(p.name, id).toBeTruthy();
  }
});

test('Genesis is never framed as hair growth', () => {
  const text = JSON.stringify(PRODUCTS) + JSON.stringify(CONCERNS);
  expect(text.toLowerCase()).not.toMatch(/regrow|grow(s|th)? (new|more) hair/);
});
