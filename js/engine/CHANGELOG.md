# Hair engine changelog

The engine's version is `ENGINE_VERSION` in `index.js`. Bump it for any change to the public API or to the rendered look, and regenerate the golden images when the look changes.

## 2.2.0 (12 December 2026)

Partings, the scalp and the crown. Golden images regenerated (the crown changed on purpose).

- `setPartings`, `partings`: up to four vertical partings, drawn in the vertex shader, easing open and closed. Skipped while none is open.
- The head is drawn under the hair only where a parting exposes it, with a skin shader and the look parameter `skin`.
- Scalp substance map (`sim/scalp.js`) with serum that absorbs and fades. `depositScalp`, `clearScalp`, `scalpTotal`, `scalpPlaced`, `pickScalp`. `setSubstance('serum', ...)` sets its behaviour.
- New view `scalp` and mode `tool`.
- The crown is filled: some top-row strands root nearer the top of the head. Each strand's root is now an attribute.
- Drawing speed within noise of 2.1.

## 2.1.0 (12 December 2026)

Changes the look on purpose. Golden images regenerated.

- New look parameter `ragged`: strands end at uneven lengths, with a shorter fade at the tips. At 0 the output is byte-identical to 2.0.
- The rim light is limited to the outline. Highlight variation per segment is narrower (0.85 to 1.15, was 0.6 to 1.4).
- A fast sideways swipe in light mode swings the hair, scaled to the swipe's speed. `stats()` reports `swinging`.
- Drawing is the same speed or slightly faster (shorter strands draw fewer pixels).

## 2.0.0 (12 December 2026)

Substance channels. Oil renders the same as in 1.0 (dry and one-drop golden scenes byte-identical, the two-drop scene within tolerance).

- Five channels on every guide point: `water`, `oil`, `film`, `foam`, `protect` (`CHANNELS`). The engine has no built-in substances: `setSubstance(channel, { physical, visual })` describes each one.
- Generic physics per channel: weight, flattening at the roots (now also letting hair lie closer to the head), softening, spreading, evaporation and a per-point maximum. Empty channels cost nothing per step.
- Generic visual responses in the vertex shader, as dot products over channels, including the new `loosen`.
- New: `fill`, `clear`, `read`, `total`, `deposit`, `pick` (and the pure `pickGuidePoint`), `setBrush`, `loadBrush`, `brush`, `on('change')`, look parameter `channelScale`.
- Removed: `fillOil`, `clearOil`, `addToBrush`, `coverage`, `on('oil')`, look parameter `oilScale`.
- Strokes deposit only what a point can hold and take exactly that from the brush, so nothing is lost.
- Drawing time within measurement noise of 1.0. Physics 0.75 ms per step dry, 0.85 ms with oil and water.

## 1.0.0 (12 December 2026)

First versioned release, moved from `js/hair/` with no change to the rendered look (all ten golden scenes byte-identical before and after).

- Public API in `index.js`: `createHairEngine`, `webgl2Supported`, `ENGINE_VERSION`, with JSDoc types checked in CI.
- Look presets (shades, patterns, thicknesses) and app concepts (goal, treated hair, drops in the palm) moved out of the engine. The engine takes numeric look parameters through `setLook()`.
- Injected clock (`real` or `manual`) with `advance()` and `render()`.
- `setFrame()` frames the hair inside the visible part of the canvas.
- Physics uses `Math.sqrt` of the sum of squares instead of `Math.hypot`. A step fell from 2.7 ms to 0.85 ms in Node, with bit-identical positions and golden images.
- Collision is resolved in place (`collideAt`) during the constraint passes, with identical results.
