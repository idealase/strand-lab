// @ts-check
// Look presets and the mapping from the app's hair description to engine look parameters.
// Emma can tune colours and presets here without touching the engine.

/** Linear colours for each shade. */
export const SHADES = {
  noir:     { albedo: [0.030, 0.024, 0.022], tint: [0.55, 0.42, 0.36], root: 0.85, tip: 1.15 },
  brunette: { albedo: [0.062, 0.033, 0.021], tint: [0.9, 0.6, 0.42], root: 0.8, tip: 1.3 },
  copper:   { albedo: [0.25, 0.075, 0.03], tint: [1.00, 0.55, 0.3], root: 0.75, tip: 1.2 },
  blonde:   { albedo: [0.46, 0.31, 0.16], tint: [1.00, 0.86, 0.62], root: 0.55, tip: 1.15 },
  silver:   { albedo: [0.26, 0.26, 0.28], tint: [0.85, 0.88, 0.95], root: 0.85, tip: 1.08 },
};

/** Shape of each curl pattern. */
export const PATTERNS = {
  straight: { curlAmp: 0.0, curlFreq: 0.8, waveAmp: 0.006, waveFreq: 0.35, frizz: 0.18, length: 4.4, volume: 0.28, fly: 0.35, rsegs: 32, puff: 0.0, ragged: 0.22 },
  wavy:     { curlAmp: 0.0, curlFreq: 0.8, waveAmp: 0.075, waveFreq: 0.62, frizz: 0.42, length: 4.1, volume: 0.4, fly: 0.55, rsegs: 36, puff: 0.06, ragged: 0.2 },
  curly:    { curlAmp: 0.085, curlFreq: 2.4, waveAmp: 0.015, waveFreq: 0.5, frizz: 0.55, length: 3.3, volume: 0.62, fly: 0.7, rsegs: 72, puff: 0.3, ragged: 0.14 },
  coily:    { curlAmp: 0.05, curlFreq: 5.2, waveAmp: 0.0, waveFreq: 0.5, frizz: 0.75, length: 2.6, volume: 0.85, fly: 0.85, rsegs: 104, puff: 0.5, ragged: 0.08 },
};

/** Strand thickness. `capacity` is how much oil the lengths take relative to fine hair. */
export const TEXTURES = {
  fine:   { width: 0.78, spread: 0.13, clump: 0.22, capacity: 1.0, volume: -0.1 },
  medium: { width: 1.0, spread: 0.15, clump: 0.18, capacity: 1.7, volume: 0.0 },
  thick:  { width: 1.32, spread: 0.17, clump: 0.14, capacity: 2.2, volume: 0.12 },
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * @typedef {object} HairDescription
 * @property {keyof typeof SHADES} shade
 * @property {keyof typeof PATTERNS} pattern
 * @property {keyof typeof TEXTURES} texture
 * @property {string|null} [concern]  the client's goal; gives a believable "before"
 * @property {boolean} [treated]      after the stylist's routine; removes most of the "before"
 * @property {number} [age]           0 for day one, 1 for day three
 * @property {boolean} [apply]        the oil step: bare hair shown matte so oil reads clearly
 * @property {boolean} [comparing]    show the hair without oil
 */

/**
 * Engine look parameters for a hair description.
 * @param {HairDescription} look
 * @returns {import('../engine/index.js').HairLook}
 */
export function lookParams(look) {
  const sh = SHADES[look.shade], pa = PATTERNS[look.pattern], tx = TEXTURES[look.texture];
  const age = look.age || 0;
  const c = look.treated ? 0.25 : 1;
  const dull = { shine: 0.45, dryness: 0.3, damage: 0.3 }[look.concern] || 0;
  const frizzy = { frizz: 0.9, dryness: 0.45, damage: 0.35 }[look.concern] || 0;
  const flat = look.concern === 'body' ? 0.18 : 0;
  return {
    albedo: [...sh.albedo], tint: [...sh.tint], root: sh.root, tip: sh.tip,
    curlAmp: pa.curlAmp, curlFreq: pa.curlFreq, waveAmp: pa.waveAmp, waveFreq: pa.waveFreq,
    length: pa.length, rsegs: pa.rsegs, puff: pa.puff, ragged: pa.ragged, width: tx.width, spread: tx.spread, clump: tx.clump,
    frizz: pa.frizz * (1 + frizzy * c) * (1 + 0.6 * age) * (look.treated ? 0.8 : 1),
    fly: pa.fly * (1 + (look.concern === 'damage' || look.concern === 'fall' ? 0.8 : 0.3 * frizzy) * c),
    volume: clamp(pa.volume + tx.volume - flat * c, 0.08, 0.95),
    specExp: (look.shade === 'blonde' || look.shade === 'silver' ? 140 : 220) * (1 - 0.35 * dull * c),
    specStr: (look.shade === 'noir' ? 0.8 : 0.6) * (1 - dull * c) * (1 - 0.25 * age) * (look.treated ? 1.15 : 1),
    // Channel order: water, oil, film, foam, protect (CHANNELS in the engine).
    channelScale: [1, look.comparing ? 0 : 1 - 0.42 * age, 1, 1, 1],
    bare: look.apply ? 0.38 : 1,
  };
}
