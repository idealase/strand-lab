# Hair engine changelog

The engine's version is `ENGINE_VERSION` in `index.js`. Bump it for any change to the public API or to the rendered look, and regenerate the golden images when the look changes.

## 1.0.0 (12 December 2026)

First versioned release, moved from `js/hair/` with no change to the rendered look (all ten golden scenes byte-identical before and after).

- Public API in `index.js`: `createHairEngine`, `webgl2Supported`, `ENGINE_VERSION`, with JSDoc types checked in CI.
- Look presets (shades, patterns, thicknesses) and app concepts (goal, treated hair, drops in the palm) moved out of the engine. The engine takes numeric look parameters through `setLook()`.
- Injected clock (`real` or `manual`) with `advance()` and `render()`.
- `setFrame()` frames the hair inside the visible part of the canvas.
- Physics uses `Math.sqrt` of the sum of squares instead of `Math.hypot`. A step fell from 2.7 ms to 0.85 ms in Node, with bit-identical positions and golden images.
- Collision is resolved in place (`collideAt`) during the constraint passes, with identical results.
