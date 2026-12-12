// @ts-check
// The oil practice step: drops in the client's palm, converted to engine units.
// One drop holds enough oil to bring the lengths of fine hair to 1.0 unit. Thicker hair has
// more surface (capacity in js/data/looks.js), so the same drop spreads thinner.
import { createPalm } from './tools/palm.js';

/**
 * @param {import('../engine/index.js').HairEngine} engine
 * @param {{ capacity: () => number }} options  capacity of the current hair, from TEXTURES
 */
export function createOilPractice(engine, { capacity }) {
  let drops = 0;
  const listeners = new Set();
  const palm = createPalm(engine, { channel: 'oil' });
  const unitsPerDrop = () => engine.lengthPoints / capacity();
  const coverage = () => ({
    lengths: engine.read('oil', 'lengths'), roots: engine.read('oil', 'roots'),
    supply: palm.supply / unitsPerDrop(), drops,
  });
  const notify = () => { for (const cb of listeners) cb(coverage()); };
  engine.on('change', (e) => { if (e.channel === 'oil' || e.channel === 'all') notify(); });
  return {
    palm,
    /** Put n drops in the palm. */
    dispense(n = 1) { drops += n; palm.load(n * unitsPerDrop()); },
    /** Remove all oil from the hair and the palm. */
    clear() { drops = 0; engine.clear('oil'); notify(); },
    /** Fill the lengths as if `level` drops had been worked through evenly (tests and stills). */
    fill(level) { engine.fill('oil', level / capacity(), 'lengths'); },
    coverage,
    /** @param {(c: ReturnType<typeof coverage>) => void} cb */
    on(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };
}
