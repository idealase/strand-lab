// @ts-check
// The scalp serum practice step. The label says to apply the doses on dry or towel-dried scalp,
// section by section, and not to rinse (directions and dose count come from js/content.js).
// Here one parting is open at a time. Each filled pipette is placed along the parting, then
// the parting closes and opens over the next section, until every dose is on.
import { createPipette } from './tools/pipette.js';

/** Section positions: azimuth around the back of the head, in radians. */
export const SECTIONS = [-0.42, -0.14, 0.14, 0.42];

/**
 * @param {import('../engine/index.js').HairEngine} engine
 * @param {HTMLElement} canvas
 * @param {{ doses: number, doseUnits?: number, wait?: (ms: number) => Promise<void> }} options
 */
export function createSerumPractice(engine, canvas, { doses, doseUnits = 1, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const s = { filled: 0, loaded: 0, section: 0, placed: SECTIONS.map(() => 0), onHair: 0, last: '' };
  const listeners = new Set();
  let run = 0; // increments to cancel a running "do it for me"
  let moving = false, auto = false;

  const coverage = () => ({
    doses, filled: s.filled, loaded: s.loaded / doseUnits, section: s.section, onHair: s.onHair, last: s.last,
    sectionsDone: s.placed.filter((u) => u >= 0.6 * doseUnits).length,
    done: s.filled >= doses && s.loaded <= 1e-6,
    busy: moving || auto,   // the parting is moving, or "do it for me" is running
  });
  const notify = () => { for (const cb of listeners) cb(coverage()); };
  const openSection = (i, instant = false) => engine.setPartings([{ azimuth: SECTIONS[i % SECTIONS.length] }], { instant });

  async function nextSection() {
    if (s.filled >= doses || moving) return;
    moving = true;
    engine.setPartings([]);            // close, then open over the next section
    await wait(900);
    s.section = Math.min(SECTIONS.length - 1, s.section + 1);
    openSection(s.section);
    moving = false;
    notify();
  }

  const pipette = createPipette(engine, canvas, {
    available: () => (moving ? 0 : s.loaded),
    onRelease(units) {
      s.loaded = Math.max(0, s.loaded - units);
      s.placed[s.section] += units;
      s.last = 'placed';
      if (s.loaded < 1e-3) { s.loaded = 0; s.last = 'dose-done'; nextSection(); }
      notify();
    },
    onMiss(why) { if (why === 'hair') s.onHair++; s.last = why; notify(); },
  });

  /** Fill the pipette to the mark. Returns false once every dose on the label is used. */
  function fill() {
    if (s.filled >= doses || s.loaded > 0 || moving) return false;
    s.filled++; s.loaded = doseUnits; s.last = 'filled'; notify();
    return true;
  }

  /** Place every remaining dose along each section in turn, as a stylist would. */
  async function place(id) {
    while (s.filled < doses || s.loaded > 0) {
      while (moving) { await wait(100); if (id !== run) return; }
      if (s.loaded <= 0 && !fill()) break;
      const az = SECTIONS[s.section];
      for (let k = 0; k < 10 && s.loaded > 0; k++) {
        const polar = 0.45 + k * 0.11, d = [Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)];
        const units = k === 9 ? s.loaded : Math.min(s.loaded, doseUnits / 10);
        const done = engine.depositScalp({ at: [d[0] * 0.92, d[1] * 1.04, d[2]], amount: units, radius: 0.04 });
        s.loaded = Math.max(0, s.loaded - done); s.placed[s.section] += done;
        notify();
        await wait(70); if (id !== run) return;
      }
      s.loaded = 0; s.last = 'dose-done'; notify();
      await nextSection(); if (id !== run) return;
    }
  }

  return {
    start() {
      run++; auto = false; moving = false;
      Object.assign(s, { filled: 0, loaded: 0, section: 0, placed: SECTIONS.map(() => 0), onHair: 0, last: '' });
      engine.clearScalp(); engine.setView('scalp'); engine.setMode('tool');
      openSection(0);
      pipette.attach();
      notify();
    },
    stop() {
      run++; moving = false; auto = false;
      pipette.detach(); engine.setPartings([]); engine.clearScalp(); engine.setMode('light');
    },
    fill,
    async autoApply() {
      const id = ++run;
      auto = true; notify();
      try { await place(id); } finally { if (id === run) { auto = false; notify(); } }
    },
    coverage,
    /** @param {(c: ReturnType<typeof coverage>) => void} cb */
    on(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };
}
