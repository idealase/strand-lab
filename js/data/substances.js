// @ts-check
// How each substance channel behaves and looks on the hair engine. Data only.
// Units: 1.0 is the amount the label describes, spread as the label describes. Above 1.0 is too much.
// These numbers are illustrative visual tuning, not product claims. They were set on the lab
// page (lab/renderer.html) and are guarded by golden images.

/** @type {Record<string, { physical: Record<string, number>, visual: Record<string, number> }>} */
export const SUBSTANCES = {
  // Hair oil. These values reproduce the oil behaviour that was hard-coded before engine 2.0.
  oil: {
    physical: { weight: 0.3, excessWeight: 0.7, flatten: 0.35, spread: 1.2, max: 2.6 },
    visual: {
      clump: 0.32, settle: 0.85, tame: 0.9, relax: 0.45,
      darken: 0.2, warm: 1, gloss: 1.1, sharpen: 0.45,
      coat: 1, excessClump: 0.5, excessRelax: 0.3, excessDarken: 0.2, greasy: 1.4,
    },
  },
  // Water. 1.0 is towel-dried (damp) hair, about 1.8 is hair straight from the shower.
  // Wet hair is darker, clumps into locks, lies flat, loses frizz and has a tight highlight.
  // It dries slowly by itself, with a time constant of about 25 minutes.
  water: {
    physical: { weight: 0.55, excessWeight: 0.25, flatten: 0.9, soften: 0.45, spread: 2, evaporate: 1 / 1500, max: 2 },
    visual: {
      clump: 0.5, settle: 0.95, tame: 0.95, relax: 0.7,
      darken: 0.52, warm: 0, gloss: 0.85, sharpen: 0.8,
      coat: 1, excessClump: 0.15, excessRelax: 0.1, excessDarken: 0.18, greasy: 0, loosen: 0.3,
    },
  },
  // Scalp serum. Fresh serum shows as liquid on the skin, then absorbs (time constant about
  // 25 seconds, shortened from real life so the change is visible) and its sheen fades.
  serum: {
    physical: { absorb: 1 / 25, fade: 1 / 90 },
    visual: { sheen: 1 },
  },
};

/** Water levels for the hair states a practice step can ask for. */
export const HAIR_STATES = { dry: 0, damp: 1, wet: 1.8 };

/**
 * Give an engine every substance described here.
 * @param {{ setSubstance: (channel: string, def: object) => void }} engine
 */
export function applySubstances(engine) {
  for (const [channel, def] of Object.entries(SUBSTANCES)) engine.setSubstance(channel, def);
}
