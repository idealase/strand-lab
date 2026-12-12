// @ts-check
// Public API of the Strand Lab hair engine. Import only from this file.
// The engine knows hair, not products, screens or goals. See docs/architecture.md.

export { createHairEngine, webgl2Supported } from './hair-engine.js';

/** Semantic version of the engine API and its rendered look. Bump on any change to
 *  either, record it in CHANGELOG.md, and regenerate golden images if the look changed. */
export const ENGINE_VERSION = '1.0.0';

/**
 * Numeric look parameters. All are tweened over about a second, unless set as instant.
 * @typedef {object} HairLook
 * @property {number[]} [albedo]   linear base colour [r, g, b]
 * @property {number[]} [tint]     colour of the secondary highlight
 * @property {number} [root]       colour multiplier at the roots
 * @property {number} [tip]        colour multiplier at the ends
 * @property {number} [curlAmp]    curl radius (helix around the guide)
 * @property {number} [curlFreq]   curls per unit length
 * @property {number} [waveAmp]    wave amplitude
 * @property {number} [waveFreq]   waves per unit length
 * @property {number} [frizz]      frizz amount
 * @property {number} [fly]        flyaway amount
 * @property {number} [length]     hair length (head radius is about 1)
 * @property {number} [volume]     lift at the roots, 0.08 to 0.95
 * @property {number} [width]      strand width multiplier
 * @property {number} [spread]     clump spread
 * @property {number} [clump]      clumping towards the ends
 * @property {number} [specExp]    primary highlight sharpness
 * @property {number} [specStr]    highlight strength
 * @property {number} [exposure]   overall exposure
 * @property {number} [oilScale]   multiplier on stored oil (0 shows the hair without oil)
 * @property {number} [bare]       shine of unoiled hair relative to oiled (below 1 shows bare hair matte)
 * @property {number} [rsegs]      rendered segments per strand
 * @property {number} [puff]       how far textured hair stands away from the head
 * @property {number} [frame]      visible fraction of the canvas, from the top (see setFrame)
 */

/**
 * @typedef {object} EngineOptions
 * @property {'real'|'manual'} [clock]  'manual' moves only through advance(); used for tests and stills
 * @property {0|1|2} [tier]             quality tier; default 1 on touch devices, 2 otherwise
 * @property {number} [maxFrames]       stop the real-time loop after this many frames
 * @property {boolean} [preserve]       keep the drawing buffer, for screenshots
 * @property {boolean} [reducedMotion]  default follows prefers-reduced-motion
 */

/**
 * @typedef {object} OilCoverage
 * @property {number} lengths  average oil on the mid-lengths and ends, in units
 * @property {number} roots    average oil at the roots, in units
 * @property {number} brush    oil left on the brush (the client's palm), in units
 */

/**
 * @typedef {object} HairEngine
 * @property {(params: HairLook, options?: { instant?: string[] }) => void} setLook
 * @property {(name: 'portrait'|'lengths') => void} setView
 * @property {(mode: 'light'|'apply') => void} setMode   pointer moves the light, or strokes apply oil
 * @property {(fraction: number) => void} setFrame       frame the hair in the top fraction of the canvas
 * @property {(x: number, y: number) => void} setLight
 * @property {(units: number) => void} fillOil            set the lengths to this many units of oil
 * @property {() => void} clearOil
 * @property {(units: number) => void} addToBrush         put oil on the brush for strokes to deposit
 * @property {() => OilCoverage} coverage
 * @property {number} lengthPoints                        units needed for 1.0 everywhere on the lengths
 * @property {() => void} autoApply                       queue stylist-style strokes
 * @property {() => void} swish
 * @property {(seconds: number) => void} advance          manual clock: run the simulation forward
 * @property {() => void} render                          manual clock: draw one frame
 * @property {number} time                                simulated seconds
 * @property {(event: 'oil', callback: (c: OilCoverage) => void) => () => void} on
 * @property {() => void} pause
 * @property {() => void} resume
 * @property {() => void} snap                            jump every tween to its target
 * @property {() => { outerN: number, innerN: number, tier: number }} stats
 * @property {() => void} destroy
 */
