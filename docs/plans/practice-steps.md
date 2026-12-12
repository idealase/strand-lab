# Plan: practice steps for every prescribed product, on a locked-down hair engine

Status: proposed, 12 December 2026. Not started.

## Summary

Strand Lab currently lets a client practise one thing: working oil through her hair. This plan extends that to every product a stylist can prescribe. When a stylist's routine arrives, each product gets a short hands-on step on the rendered hair: placing serum along partings on the scalp, lathering and rinsing shampoo, leaving a mask in for its time, misting heat protectant before drying, and so on.

The larger goal is to turn the hair renderer and the model of how products behave into a stable foundation. The app's screens and visual design will change, possibly a lot, once Emma sets the design and Jel tests the stylist side. The engine underneath must carry over unchanged: same API, same behaviour, proven by tests. This plan therefore starts with engineering work that changes nothing on screen, then builds the feature on top in phases.

## Contents

1. What the engine does well today and what has to change
2. Principles
3. Target architecture
4. The product model
5. How each product type is simulated and shown
6. Interaction tools
7. How the engine is locked down
8. Phased delivery
9. Content and accuracy rules for practice steps
10. Risks
11. Open questions

## 1. What the engine does well today and what has to change

### Keep

- Guide-strand physics (112 guides of 24 points) with rendered strands blended from four guides each. This scales well and separates physics cost from visual detail.
- Analytic curl and wave in the vertex shader, with render resolution independent of simulation resolution.
- Dual-lobe Kajiya-Kay shading, volume shadowing and per-lock variation. The look is good enough to build on.
- Per-guide-point storage of a substance (oil) that strokes deposit and that diffuses along and between strands.
- Smoothly tweened look parameters, quality tiers and automatic step-down.

### Change

These couplings would make every future feature and every redesign harder.

| Problem | Where | Why it matters |
| --- | --- | --- |
| Oil is the only substance and is hard-wired through all three engine files | `sim.js` (array and weight), `shaders.js` (`vOil`, `o1`, `o2`, `uBare`), `renderer.js` (supply, deposit, coverage) | Every new product would mean editing the shader, the physics and the renderer by hand |
| App concepts live inside the engine | `renderer.js` reads `concern` and `treated` and holds the palm supply and drop count | The engine cannot be reused in another design, and app changes risk engine regressions |
| Look presets are hard-coded tables in the renderer | `SHADES`, `PATTERNS`, `TEXTURES` | Emma cannot tune colours or presets without touching engine code |
| Animation depends on wall-clock time | `uTime` and the wind use `performance.now()` | Renders are never identical, so visual regression tests are impossible |
| There is no head surface | Hair is drawn over empty space | Scalp products and partings cannot be shown |
| Picking is approximate | Strokes find guide points near a ray from the camera | Fine for oil on the lengths, not precise enough for scalp sections or partings |
| Tests only check that something renders | `tests/renderer.spec.js` counts non-transparent pixels | A change that makes the hair look wrong would still pass |
| The engine has no types and no version | Plain JavaScript, no API contract | Breaking changes are invisible until something fails at runtime |

## 2. Principles

1. The engine knows hair, not products or screens. It simulates strands, a scalp and generic substances, and exposes a stable API. Product knowledge lives in data. Screens live in the app.
2. Products are data. Each product is described by a definition that says where it goes, how it is applied, how much, and how the hair responds. Adding a product should not need engine changes.
3. Facts and illustration are separated. How a product is applied (zone, amount, timing, rinse or not) comes only from kerastase.com.au, with a source on every value. How the hair looks afterwards is illustrative, conservative and labelled as such. The app never shows an outcome the brand does not claim, and never shows numbers.
4. Everything is deterministic. Same inputs, same seed and same clock give the same pixels. This is what makes the engine testable and lockable.
5. No build step. The site stays static. Types come from JSDoc checked by the TypeScript compiler in CI, not from compiling TypeScript.
6. Every phase ships something and keeps the site working. Each phase is one or more pull requests with acceptance criteria and tests.

## 3. Target architecture

```
js/engine/            the hair engine. No imports from outside this folder.
  index.js            public API: createHairEngine(), ENGINE_VERSION, types
  sim/strands.js      guide-strand physics (from sim.js)
  sim/scalp.js        head surface, scalp map, partings
  sim/materials.js    substance channels on strands and scalp: deposit, diffuse, evaporate, rinse
  render/hair.js      strand drawing (from renderer.js and shaders.js)
  render/head.js      scalp and head drawing
  render/particles.js droplets, foam, mist
  render/shaders/     GLSL source, one file per program
  camera.js           views, framing, picking (screen to hair or scalp)
  clock.js            fixed-step clock, real or simulated time
  look.js             look parameters and their tweening (no presets)

js/practice/          practice steps. Uses the engine API only.
  tools/              palm, pipette, spray, shower, comb, dryer, timer
  steps.js            builds a step from a product definition
  feedback.js         declarative checks: coverage, zone accuracy, dose, timing

js/data/              data only, no logic
  looks.js            shade, pattern and thickness presets (moved from renderer.js)
  products.js         product definitions (grows from content.js)
  substances.js       visual response presets for each substance channel

js/app.js             screens, state and links. Uses practice and data.
```

The dependency direction is one way: `app` uses `practice` and `data`, `practice` uses `engine` and `data`, and `engine` uses nothing. A redesign replaces `index.html`, the CSS and most of `app.js`. The engine, practice tools and data carry over.

### Engine API (version 1)

```js
const engine = createHairEngine(canvas, {
  seed: 1,                 // same seed, same hair
  clock: 'real',           // or 'manual' for tests and stills
  tier: 'auto',            // 0, 1, 2 or 'auto'
  reducedMotion: false,
});

engine.setLook({ albedo, tint, curl, wave, frizz, flyaways, length, volume, width, clump, shine });
engine.setView('portrait' | 'lengths' | 'crown' | { target, distance, yaw, pitch });
engine.setLight({ x, y } | 'drift' | 'pointer');
engine.channels;           // ['water', 'oil', 'film', 'foam', 'protect'] on strands, ['serum', 'foam', 'water'] on scalp
engine.deposit({ channel, at: hit, amount, radius, falloff });
engine.read({ channel, region: 'roots' | 'mids' | 'ends' | 'scalp' | sectionId }); // average amount
engine.pick(screenX, screenY);  // returns { kind: 'strand' | 'scalp' | 'none', guide, segment, u, v, point }
engine.part({ from: [u, v], to: [u, v], width });   // open a parting on the scalp
engine.applyForce({ kind: 'stroke' | 'wind' | 'comb', ... });
engine.advance(seconds);   // run the simulation forward without drawing (manual clock)
engine.render();           // draw one frame (manual clock)
engine.snapshot();         // full state, serialisable, for tests and undo
engine.restore(snapshot);
engine.on('frame' | 'change', callback);
engine.destroy();
```

The engine has no notion of drops, products, goals or treated hair. "Treated" becomes a look the app sets. "One drop of Elixir Ultime" becomes a deposit the practice layer makes from a product definition.

### Material channels on the GPU

Superseded in Phase 1 (decision 15): measurement showed extra textures cost 10 to 15 percent of draw time, so oil, water and film use spare components of existing textures and only foam and protect have a material texture. See docs/architecture.md. The original design follows.

Today oil rides in the fourth component of the position texture. It moves to a dedicated material texture, so new substances cost nothing in the position path.

| Texture | Size | Format | Contents |
| --- | --- | --- | --- |
| `uPos` | 24 × 112 | RGBA32F | position xyz, spare |
| `uTan`, `uNrm` | 24 × 112 | RGBA32F | tangent, outward normal |
| `uMatA` | 24 × 112 | RGBA16F | water, oil, film, foam |
| `uMatB` | 24 × 112 | RGBA16F | protect, spare |
| `uScalp` | 64 × 32 | RGBA16F | serum, foam, water, parting mask, in scalp (u, v) |

All channels use the same unit: 1.0 means the amount the label describes, spread as the label describes. Above 1.0 is too much. This keeps the shader's response curves and the practice feedback in one consistent scale.

The shader reads channels through a small set of response functions with parameters from `js/data/substances.js` (Section 5), not through product-specific code.

## 4. The product model

`js/data/products.js` replaces the product half of `content.js`. Each definition has four parts. Values marked with a source come from kerastase.com.au. Values in `visual` are illustrative.

```js
genesisSerum: {
  schema: 1,
  name: 'Genesis Anti Hair-Fall Fortifying Serum',
  kind: 'treatment',
  url: SOURCES.genesisSerum,
  directions: {                          // facts, each with a source
    zone: 'scalp',
    hairState: ['dry', 'towel-dried'],
    technique: 'section-by-section',
    dose: { amount: 4, unit: 'marked pipette', note: '90 ml bottle' },
    frequency: 'once a day for six weeks',
    rinse: false,
    source: SOURCES.genesisSerum,
  },
  practice: {                            // how the step is played
    tool: 'pipette',
    setup: { hairState: 'dry', view: 'crown', partings: 4 },
    target: { channel: 'serum', region: 'partings', amount: 1.0 },
    feedback: ['onScalpNotHair', 'spreadAcrossSections', 'doseMatchesLabel'],
  },
  visual: {                              // illustrative only
    preset: 'scalpSerum',
    illustrative: true,
  },
},
```

Rules enforced by tests:

- Every value in `directions` has a source on kerastase.com.au.
- If the source gives no amount, `dose` is absent and the practice step teaches placement only. The feedback cannot mention quantity.
- `visual` never claims an outcome. There are no presets for growth, less breakage, colour protection or repair.
- A product without a `practice` block still appears in the routine. It simply has no hands-on step.

### Which products get a practice step first

| Step type | Example products (sources in `content.js`) | What the client practises |
| --- | --- | --- |
| Finish oil | Elixir Ultime Hair Oil | Amount and placement on mid-lengths and ends (exists today) |
| Scalp serum | Genesis Anti Hair-Fall Fortifying Serum | Opening partings and placing doses section by section on the scalp |
| Shampoo | Gloss Absolu, Curl Manifesto, Chroma Absolu shampoos | Lathering at the scalp, letting the lather move through the lengths, rinsing |
| Conditioner and mask | Gloss Absolu Insta Glaze Conditioner (3 to 5 minutes), Nutritive Masquintense | Mid-lengths and ends only, leave-in time, rinse |
| Shine treatment between shampoo and conditioner | Chroma Absolu Soin Acid (1 to 2 minutes) | Towel-dried lengths, massage time, rinse |
| Heat protectant | Gloss Absolu Anti-Frizz Glaze All-in-1 Spray | Misting damp lengths before blow-drying |
| Leave-in cream | Curl Manifesto Crème de Jour | Working through wet curls to define them |
| Night serum | Nutritive Magic 8H Night Serum | Towel-dried lengths, leave in overnight |

## 5. How each product type is simulated and shown

Each substance has a physical behaviour in the simulation and a visual response in the shader. Physical behaviours are generic. Visual responses are presets in `js/data/substances.js`, tuned on the lab page and covered by golden images.

| Channel | Where it lives | Simulation behaviour | Visual response (illustrative) |
| --- | --- | --- | --- |
| `water` | Strands and scalp | Deposited by the shower tool. Adds weight, lowers volume and stiffness, raises clumping. Evaporates slowly, quickly under the dryer. | Darker colour, tighter and brighter highlight, strands clumped into wet locks, frizz suppressed while wet |
| `oil` | Strands | As today: deposit, diffuse, weight above capacity | As today: gloss, deeper colour, settled frizz, heavy and stringy above capacity |
| `film` | Strands | Conditioner, mask, cream or night serum. Deposited by palm. Mostly removed by rinsing, a residue stays. | While on: smooth, slightly glossy, clumped. Residue after rinse and dry: slightly smoother, less frizz. Curl creams raise clump definition. |
| `foam` | Strands and scalp | Grows when shampoo is worked in with water. Advected with the hair. Removed by rinsing. | White lather particles. No effect on dry hair. |
| `protect` | Strands | Deposited by the spray tool as droplets on damp hair. Evaporates during drying. | No visible change. Coverage is shown in the practice feedback, not as a claimed outcome. |
| `serum` | Scalp | Deposited by the pipette as drops. Spreads a little and absorbs over about a minute of simulated time. | Small droplets on the scalp, then a faint sheen that fades. Hair is unchanged. |

### Hair states

The practice layer moves the hair between dry, wet and towel-dried by setting `water`. A product definition says which state its step needs (`hairState`). If the hair is in the wrong state, the step first asks the client to wet, towel or dry it, which teaches the order of a routine.

### Scalp, head and partings

The head becomes a visible ellipsoid mesh with a skin shader, drawn before the hair. It only shows where hair has been moved aside.

A parting is a line on the scalp in (u, v). Guides whose roots fall within the parting's width have their root direction turned away from the line, with a collision barrier along it, so the hair falls to either side and the scalp shows. This uses the root-angle constraint that already exists. The guide grid near the crown grows from 7 to 10 rows so partings look clean, which raises guides from 112 to 160 (about 1.4 times the physics cost, still under a millisecond).

### Time

Some steps have waiting times from the label, such as 3 to 5 minutes for the Gloss Absolu conditioner. The practice layer shows the real time and offers "hold to skip ahead", which runs `engine.advance()` quickly so absorption, evaporation or drying can be seen. The real time stays on screen so nobody takes away the wrong duration.

## 6. Interaction tools

Tools live in `js/practice/tools/` and use only `engine.pick`, `engine.deposit`, `engine.applyForce` and `engine.read`.

| Tool | Input | Engine calls |
| --- | --- | --- |
| Palm | Drag across hair | Stroke force plus deposit of the palm's substance, as oil works today |
| Pipette | Tap on the scalp | Pick the scalp, then deposit serum in a small radius. One tap is one marked dose. |
| Spray | Press and hold, aimed at the hair | Cone of droplet particles. Each droplet that hits a strand deposits a small amount. |
| Shower | Drag from crown downwards | Deposit water along the path, rinse film and foam where it passes, downward force |
| Comb | Drag | Strong stroke force that detangles and spreads substances along strands. Also opens a parting when dragged across the crown in the crown view. |
| Dryer | Press and hold, aimed | Wind force field plus fast water evaporation near the aim point |
| Timer | Hold to skip ahead | `advance()` at speed, with the real time shown |

Every tool has a keyboard and assistive alternative: a "Do it for me" action that plays a correct application, and text feedback that says what changed. This is the same pattern the oil step uses today.

### Picking

`engine.pick` replaces the current approximation.

1. Scalp: intersect the camera ray with the head ellipsoid and convert the hit to scalp (u, v). Only accepted where the parting mask or a thin hairline shows scalp.
2. Strands: project all guide points to screen space each frame (160 × 24 points, about 4,000, trivial on the CPU) and take the nearest within a radius scaled to the view. This matches what the client sees.
3. Return both candidates. The tool decides which it wants, for example the pipette rejects strand hits and reports "on the hair, not the scalp".

## 7. How the engine is locked down

These are the measures that make the engine safe to carry through any redesign.

### Boundary and contract

- `js/engine/` imports nothing outside itself. A lint rule (`no-restricted-imports`) fails CI if it does.
- The public API is `js/engine/index.js` only. Other files are internal.
- `ENGINE_VERSION` follows semantic versioning. Any change to the API or to golden images is a version bump with an entry in `js/engine/CHANGELOG.md`.
- JSDoc types on every public function and data structure, checked by `tsc --noEmit --checkJs` in CI. This catches breaking changes before runtime, without a build step.

### Determinism

- The clock is injected. In `manual` mode, time only moves through `advance()`. Wind, frizz animation and drift read the engine clock, never `performance.now()`.
- All randomness comes from the seeded generator that already exists.
- The physics runs at a fixed 60 steps per second regardless of frame rate, as it does today.

### Tests

| Layer | Test | Runs in |
| --- | --- | --- |
| Physics invariants | Segment lengths stay within 2 percent, no point inside the head, roots stay pinned, total energy settles at rest | Node (`node:test`), no browser |
| Material conservation | Deposited amount equals palm or tool supply used. Diffusion conserves the total. Rinsing removes the expected share. | Node |
| Determinism | Two runs with the same seed and inputs produce identical state, compared with `snapshot()` | Node |
| Product data | Every `directions` value has a kerastase.com.au source, no `visual` preset claims an outcome, every `practice.feedback` rule exists | Node |
| Golden images | About 30 fixed scenes (each pattern and shade, oil at 0, 1 and 2, wet, foam, parting, serum) rendered with a manual clock, compared to committed baselines within a tolerance | Playwright, Chromium on Linux |
| Practice steps | Each step played by its "Do it for me" path reaches the target, plus axe on each step screen | Playwright, all three browser profiles |
| Performance | Physics step time in Node under 2 ms (0.85 ms measured on a two-core runner), frame time on the lab page recorded per tier | Node and a manual real-device checklist |

Golden baselines are generated in CI's Linux container by a manually triggered workflow, never on a laptop, because software rendering differs slightly between platforms. Updating a baseline needs the before and after images in the pull request.

### Real-device checks

Software rendering on CI cannot measure real performance. Before each phase ships, the lab page is checked by hand on a recent iPhone (Safari), an older iPhone, a mid-range Android phone and a desktop browser, recording frame time per tier in the pull request.

### Calibration

Visual presets are tuned on the lab page, which gains controls for every channel and every look parameter. The tuned values are saved into `js/data/substances.js` and `js/data/looks.js`. Emma can tune colour and look presets there without touching engine code.

## 8. Phased delivery

Each phase is one or more pull requests, merged on green CI, with docs updated in the same pull request.

### Phase 0: lock down the engine (done 12 December 2026, no visible change)

- Move the engine into `js/engine/` behind the version 1 API. The app keeps working through a thin adapter.
- Move look presets to `js/data/looks.js`. Move `concern`, `treated` and the palm supply out of the engine into the app and practice layers.
- Inject the clock. Replace wall-clock time everywhere.
- Add JSDoc types and the `tsc` check, the import boundary rule, `node:test` physics and determinism tests, and the golden image workflow with baselines for today's looks.

Acceptance: golden images of the current site match before and after the move. All existing tests pass. The engine imports nothing from outside its folder.

Result: met. All ten golden scenes were byte-identical. The engine kept a single file for drawing (`hair-engine.js` and `render/shaders.js`) rather than the split shown in section 3. That split happens in Phase 1, when material channels change the shaders anyway. Measuring the physics showed a step took 2.7 ms, not under 1 ms. Replacing `Math.hypot` brought it to 0.85 ms with identical results.

### Phase 1: material channels and the palm tool (done 12 December 2026)

- Material textures and the generic response functions in the shader.
- Move oil onto the `oil` channel and the palm tool. Add `water` and the wet look.
- `engine.pick` with screen-space strand picking.

Acceptance: the oil step's golden images match Phase 0 within tolerance. Wet hair has golden images. Conservation tests pass.

Result: met. The dry and one-drop scenes stayed byte-identical. The two-drop scene changed slightly, far inside the golden tolerance. Material data reaches the GPU through spare texture components rather than the textures in section 3, a change made after measuring (decision 15). `engine.applyForce` is not needed yet: the palm uses the engine's brush and the existing stroke force.

### Phase 2: scalp, partings and the serum step (done 12 December 2026)

- Head mesh and skin shader, 160 guides, partings, scalp map, scalp picking.
- Pipette tool, serum droplets and absorption.
- Genesis serum practice step with its sourced directions.

Acceptance: partings look clean on all four patterns in golden images. The serum step's "Do it for me" path reaches the target. Real-device frame time stays within each tier's budget.

Result: met, except the real-device check, which is still to do. Partings are drawn in the shader with the existing 112 guides rather than 160 (decision 17). The serum step opens one parting at a time. Golden scenes cover a parting on straight hair and serum on curly hair. The lab page shows partings on all four patterns.

### Phase 3: wash steps (about 4 days)

- Shower tool, foam particles, rinsing, film channel.
- Shampoo, conditioner, mask and shine treatment steps, with leave-in timers and "hold to skip ahead".

Acceptance: a full wash sequence (shampoo, rinse, conditioner, wait, rinse) runs on the lab page and in the practice flow. Rinsing removes film and foam as specified.

### Phase 4: styling steps (about 3 to 4 days)

- Spray tool and the protect channel. Dryer tool with wind and evaporation.
- Heat protectant, leave-in cream and night serum steps.

Acceptance: damp hair dries under the dryer in golden images. Curl cream raises curl definition visibly on curly and coily hair.

### Phase 5: practice flow in the app (about 3 days)

- The client's routine screen shows a "Practise" action on each product with a `practice` block, in routine order, handling hair state between steps.
- The stylist's builder shows which products have a practice step.
- Docs, decision log and the one-page proposal updated.

Acceptance: a routine with oil, serum and a mask can be practised end to end on a phone. Each step passes axe. The client still receives no recommendation from the app itself.

Total: about 21 to 24 working days. Phase 0 is worth doing even if the feature changes, because it protects everything already built.

## 9. Content and accuracy rules for practice steps

- Instructions in a practice step quote or closely follow the product's directions on kerastase.com.au. The source is recorded in the product definition.
- Where the source gives no amount, the step teaches where and when, not how much.
- Feedback is about technique only: on the scalp or on the hair, mid-lengths or roots, how much compared with the label, how long compared with the label.
- No step shows or implies an outcome the brand does not claim. In particular, no step shows hair growth, less breakage or repaired hair. Genesis steps show placement on the scalp only.
- Every visual response is labelled "illustration" somewhere on the step screen.
- The stylist chooses the products. A practice step never suggests a different or additional product.

## 10. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Extra rendering passes are too slow on older phones | Choppy steps, poor first impression | Per-tier budgets, particles and head drawn at lower cost on tier 0, measured on real devices before each phase ships |
| Partings look artificial | Serum step feels like a toy | More guides near the crown, golden images reviewed by Emma and Jel before Phase 2 merges |
| Golden images are flaky across environments | Noise in CI, ignored failures | Baselines generated only in CI's container, tolerance thresholds, manual clock |
| Directions are missing for many products | Fewer practice steps than hoped | Placement-only steps where no amount is published, and a clear list of covered products |
| A redesign changes interactions, not just looks | Practice tools need rework | Tools are small and use only the engine API. The engine itself is unaffected. |
| Scope grows with each new product idea | Delays | Product types are generic. A new product is usually a data entry, not code. |

## 11. Open questions

- Which steps matter most to Jel's clients? This decides the order of Phases 2 to 4.
- Should the stylist be able to adjust the practised amount, for example "two drops for you", overriding the label's range?
- Is the visual design Emma sets compatible with the practice screens, or do practice steps need a different layout, such as a full-screen hair view?
- Do we want sound or haptics for tools such as the spray and the pump?
