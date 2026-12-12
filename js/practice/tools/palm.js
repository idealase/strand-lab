// @ts-check
// The palm tool: product in the client's palm, worked through the hair by dragging.
// The engine's brush does the depositing. The palm only chooses the channel and how much is
// loaded, in engine units.

/**
 * @param {import('../../engine/index.js').HairEngine} engine
 * @param {{ channel: import('../../engine/index.js').Channel, rate?: number }} options
 */
export function createPalm(engine, { channel, rate }) {
  const select = () => engine.setBrush({ channel, rate });
  select();
  return {
    channel,
    /** Make this the active tool: strokes in apply mode now deposit this channel. */
    select,
    /** Put product in the palm, in engine units. */
    load(units) { select(); engine.loadBrush(units); },
    /** Units still in the palm. */
    get supply() { const b = engine.brush; return b.channel === channel ? b.supply : 0; },
  };
}
