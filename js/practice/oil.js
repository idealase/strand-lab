// @ts-check
// The oil practice step: drops in the client's palm, converted to engine units.
// One drop holds enough oil to bring the lengths of fine hair to 1.0 unit. Thicker hair has
// more surface (capacity in js/data/looks.js), so the same drop spreads thinner.

/**
 * @param {import('../engine/index.js').HairEngine} engine
 * @param {{ capacity: () => number }} options  capacity of the current hair, from TEXTURES
 */
export function createOilPractice(engine, { capacity }) {
  let drops = 0;
  const listeners = new Set();
  const unitsPerDrop = () => engine.lengthPoints / capacity();
  const coverage = () => {
    const c = engine.coverage();
    return { lengths: c.lengths, roots: c.roots, supply: c.brush / unitsPerDrop(), drops };
  };
  engine.on('oil', () => { for (const cb of listeners) cb(coverage()); });
  return {
    /** Put n drops in the palm. */
    dispense(n = 1) { drops += n; engine.addToBrush(n * unitsPerDrop()); },
    /** Remove all oil from the hair and the palm. */
    clear() { drops = 0; engine.clearOil(); for (const cb of listeners) cb(coverage()); },
    /** Fill the lengths as if `level` drops had been worked through evenly (tests and stills). */
    fill(level) { engine.fillOil(level / capacity()); },
    coverage,
    /** @param {(c: ReturnType<typeof coverage>) => void} cb */
    on(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };
}
