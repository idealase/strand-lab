// @ts-check
// The pipette tool: places a scalp substance where the client touches an open parting.
// Dragging along the parting releases the dose progressively. Touching hair, or scalp that a
// parting does not show, places nothing and is reported, so the step can say why.

/**
 * @param {import('../../engine/index.js').HairEngine} engine
 * @param {HTMLElement} canvas
 * @param {{ available: () => number, onRelease: (units: number, hit: import('../../engine/index.js').ScalpPick) => void, onMiss: (why: 'empty'|'hair'|'off') => void, unitsPerPx?: number, tap?: number, radius?: number }} options
 *   available: units still in the pipette. unitsPerPx: how much a drag releases per CSS pixel.
 *   tap: units placed by a touch without moving. radius: spread on the scalp, in radians.
 */
export function createPipette(engine, canvas, { available, onRelease, onMiss, unitsPerPx = 1 / 160, tap = 0.12, radius = 0.04 }) {
  let down = false, last = null, missedThisStroke = false;
  const release = (want, hit) => {
    const units = Math.min(available(), want);
    if (units <= 0) return;
    const done = engine.depositScalp({ at: hit, amount: units, radius });
    if (done > 0) onRelease(done, hit);
  };
  const onDown = (e) => {
    if (!(available() > 0)) { onMiss('empty'); return; }
    const hit = engine.pickScalp(e.clientX, e.clientY);
    down = true; last = [e.clientX, e.clientY]; missedThisStroke = false;
    canvas.setPointerCapture?.(e.pointerId);
    if (hit.kind === 'none') { missedThisStroke = true; onMiss('off'); return; }
    if (!hit.exposed) { missedThisStroke = true; onMiss('hair'); return; }
    release(tap, hit);
  };
  const onMove = (e) => {
    if (!down || !last) return;
    const dist = Math.hypot(e.clientX - last[0], e.clientY - last[1]);
    last = [e.clientX, e.clientY];
    if (!(available() > 0)) return;
    const hit = engine.pickScalp(e.clientX, e.clientY);
    if (hit.kind === 'scalp' && hit.exposed) release(dist * unitsPerPx, hit);
    else if (!missedThisStroke) { missedThisStroke = true; onMiss(hit.kind === 'none' ? 'off' : 'hair'); }
  };
  const onUp = () => { down = false; last = null; };
  return {
    attach() {
      canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
    },
    detach() {
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      down = false; last = null;
    },
  };
}
