// @ts-check
// Public API of the Strand Lab hair engine. Import only from this file.
// The engine knows hair, not products, screens or goals. See docs/architecture.md.

export { createHairEngine, webgl2Supported } from './hair-engine.js';
export { CHANNELS } from './sim/strands.js';
export { pickGuidePoint } from './pick.js';

/** Semantic version of the engine API and its rendered look. Bump on any change to
 *  either, record it in CHANGELOG.md, and regenerate golden images if the look changed. */
export const ENGINE_VERSION = '2.2.0';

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
 * @property {number[]} [channelScale] visible multiplier per channel, in CHANNELS order (0 hides a substance, e.g. to compare)
 * @property {number} [bare]       shine of unoiled hair relative to oiled (below 1 shows bare hair matte)
 * @property {number} [rsegs]      rendered segments per strand
 * @property {number} [ragged]     how unevenly strands end, 0 (all one length) to about 0.3
 * @property {number} [puff]       how far textured hair stands away from the head
 * @property {number} [frame]      visible fraction of the canvas, from the top (see setFrame)
 * @property {number[]} [skin]     linear colour of the scalp, seen only through partings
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
 * Physical behaviour of a substance channel. See PHYSICAL_DEFAULTS in sim/strands.js.
 * @typedef {object} SubstancePhysical
 * @property {number} [weight]        extra weight per unit up to 1
 * @property {number} [excessWeight]  extra weight per unit above 1
 * @property {number} [flatten]       how much substance at the roots reduces lift
 * @property {number} [soften]        how much it lowers bending stiffness
 * @property {number} [spread]        diffusion rate along and between strands, per second
 * @property {number} [evaporate]     fraction lost per second
 * @property {number} [max]           most one guide point can hold, in units
 */

/**
 * Visual response of a substance channel. Amounts up to 1 unit drive the first group, the
 * amount above 1 drives the excess group. See the uResp layout in render/shaders.js.
 * @typedef {object} SubstanceVisual
 * @property {number} [clump]
 * @property {number} [settle]
 * @property {number} [tame]
 * @property {number} [relax]
 * @property {number} [darken]
 * @property {number} [warm]
 * @property {number} [gloss]
 * @property {number} [sharpen]
 * @property {number} [coat]
 * @property {number} [excessClump]
 * @property {number} [excessRelax]
 * @property {number} [excessDarken]
 * @property {number} [greasy]
 * @property {number} [loosen]   waves and curls hang longer and looser
 */

/**
 * @typedef {object} ScalpPick
 * @property {'scalp'|'none'} kind
 * @property {boolean} [exposed]   true when an open parting shows the scalp there
 * @property {number} [parting]    index of that parting, or -1
 * @property {number[]} [point]
 * @property {number} [az]         azimuth around the head, 0 at the back centre
 * @property {number} [polar]      angle from the crown
 */

/** @typedef {'water'|'oil'|'film'|'foam'|'protect'} Channel */
/** @typedef {'roots'|'lengths'|'all'} Region */

/**
 * @typedef {object} PickResult
 * @property {'strand'|'none'} kind
 * @property {number} [guide]
 * @property {number} [segment]
 * @property {number[]} [point]       world position of the guide point
 * @property {number} [distancePx]    distance from the pointer, in CSS pixels
 */

/**
 * @typedef {object} HairEngine
 * @property {(params: HairLook, options?: { instant?: string[] }) => void} setLook
 * @property {(name: 'portrait'|'lengths'|'scalp') => void} setView
 * @property {(mode: 'light'|'apply'|'tool') => void} setMode   pointer moves the light, strokes deposit from the brush, or a practice tool handles the pointer
 * @property {(fraction: number) => void} setFrame       frame the hair in the top fraction of the canvas
 * @property {(x: number, y: number) => void} setLight
 * @property {readonly string[]} channels                 CHANNELS
 * @property {(list: { azimuth: number, width?: number }[], options?: { instant?: boolean }) => void} setPartings  up to four vertical partings; [] closes them
 * @property {{ azimuth: number, width: number }[]} partings
 * @property {(clientX: number, clientY: number) => ScalpPick} pickScalp   the scalp under a screen position, and whether a parting exposes it
 * @property {(d: { at: number[]|ScalpPick, amount: number, radius?: number }) => number} depositScalp   serum on the scalp, returns units deposited
 * @property {() => void} clearScalp
 * @property {() => number} scalpTotal                    units on the scalp, fresh and absorbed
 * @property {number} scalpPlaced                         units deposited since the last clearScalp
 * @property {(channel: Channel|'serum', def: { physical?: SubstancePhysical|{ absorb?: number, fade?: number }, visual?: SubstanceVisual|{ sheen?: number } }) => void} setSubstance
 * @property {(channel: Channel, units: number, where?: 'lengths'|'all') => void} fill   set a channel directly (tests, stills, hair states)
 * @property {(channel?: Channel) => void} clear          one channel, or all
 * @property {(channel: Channel, where?: Region) => number} read    average units over a region
 * @property {(channel: Channel) => number} total         total units on the hair
 * @property {(d: { channel: Channel, at: number[]|PickResult, amount: number, radius?: number }) => number} deposit  returns units deposited
 * @property {(clientX: number, clientY: number, options?: { radius?: number }) => PickResult} pick
 * @property {(b: { channel?: Channel, rate?: number }) => void} setBrush   what strokes in apply mode deposit
 * @property {(units: number) => void} loadBrush
 * @property {{ channel: string, supply: number, rate: number }} brush
 * @property {number} lengthPoints                        units needed for 1.0 everywhere on the lengths
 * @property {() => void} autoApply                       queue stylist-style strokes
 * @property {() => void} swish
 * @property {(seconds: number) => void} advance          manual clock: run the simulation forward
 * @property {() => void} render                          manual clock: draw one frame
 * @property {number} time                                simulated seconds
 * @property {(event: 'change', callback: (e: { channel: string, source: string }) => void) => () => void} on
 * @property {() => void} pause
 * @property {() => void} resume
 * @property {() => void} snap                            jump every tween to its target
 * @property {() => { outerN: number, innerN: number, tier: number, swinging: boolean }} stats
 * @property {() => void} destroy
 */
