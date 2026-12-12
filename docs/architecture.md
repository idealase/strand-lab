# Architecture

This document explains how Strand Lab is built: the page and its screens, how the client and stylist pass information through links, the hair renderer, the product content, and how it is tested and deployed. Read [README.md](../README.md) first for what the app does.

## Overview

Strand Lab is a static site with no build step and no server. The browser loads `index.html`, two stylesheets and a set of ES modules. All state lives in memory and in the link that opened the page.

```
index.html          every screen, as static markup
css/tokens.css      design tokens (colour, type, space, motion)
css/app.css         layout and components
js/app.js           screen flow, state, links, routine builder
js/content.js       products, goals, labels, stylist starting template
js/data/looks.js    shade, pattern and thickness presets, and lookParams()
js/data/substances.js  how water and oil behave and look on the hair
js/practice/oil.js  the oil step: drops in the palm, converted to engine units
js/practice/serum.js  the scalp serum step: one parting at a time, one dose per section
js/practice/tools/palm.js  the palm tool: loads the engine's brush with a substance
js/practice/tools/pipette.js  the pipette tool: places serum where a parting shows the scalp
js/engine/
  index.js          public API of the hair engine, its version and JSDoc types
  hair-engine.js    WebGL2 setup, look tweening, camera, interaction, draw loop
  sim/strands.js    guide-strand physics and substance channels
  sim/scalp.js      the scalp's substance map and ray casting onto the head
  pick.js           screen-space picking of guide points
  render/shaders.js vertex and fragment shaders for the strands
  math.js           vector and matrix helpers, seeded random numbers
  CHANGELOG.md      engine versions
```

Imports go one way. `app.js` uses `data`, `practice` and the engine. `practice` uses the engine. The engine imports nothing from outside `js/engine/`, and everything else imports it only through `js/engine/index.js`. ESLint enforces both rules (`no-restricted-imports` in `eslint.config.js`). This keeps the engine reusable when the screens are redesigned.

## Screens and flow

All screens are `<section class="scene">` elements in `index.html`. `js/app.js` shows one at a time through `go(name)`, which hides the others, moves focus to the screen's heading, updates the progress dots and calls an `enter` handler that adjusts the hair (camera view, interaction mode, look). Each screen change is pushed to browser history, so the phone's back button works.

| Scene | Who sees it | Purpose |
| --- | --- | --- |
| `accueil` | Client | Introduction |
| `shade`, `pattern`, `texture`, `concern` | Client | Hair colour (and whether it is coloured or lightened), pattern, thickness and one goal. Each choice re-renders the hair. |
| `habits` | Client | Time spent most mornings, heat styling, current products, note |
| `sent` | Client | Summary, the "Send to stylist" share link, and what happens next |
| `stylist` | Stylist | Client summary, routine builder, stylist name and note, "Send to client" link |
| `routine` | Client | The stylist's routine and note |
| `finish` | Client | Practise applying the oil. Offered only when the routine includes the oil. |
| `serum` | Client | Practise placing the Genesis scalp serum along partings, section by section. Offered only when the routine includes it. |

State is a single object in `js/app.js`: hair answers (`shade`, `state`, `pattern`, `texture`, `concern`), habits (`time`, `heat`, `current`, `note`), the routine (`routine`, an ordered list of product ids) and the stylist's `stylistName` and `stylistNote`.

## Links between client and stylist

There is no backend. Each hand-off is a link that carries the state in its query string. `boot()` reads the link and opens the matching screen.

| Parameter | Meaning | Values |
| --- | --- | --- |
| `v` | View to open | `brief` (stylist screen) or `routine` (client routine) |
| `shade` | Hair colour | `noir`, `brunette`, `copper`, `blonde`, `silver` |
| `c` | Colour treatment | `natural`, `coloured`, `lightened` |
| `fall` | Pattern | `straight`, `wavy`, `curly`, `coily` |
| `feel` | Thickness | `fine`, `medium`, `thick` |
| `wish` | Goal | `shine`, `frizz`, `dryness`, `damage`, `fall`, `body` |
| `time` | Minutes most mornings | `5`, `15`, `30` |
| `heat` | Heat styling | `rarely`, `weekly`, `daily` |
| `cur` | Products used now | Free text, up to 120 characters |
| `note` | Client's note | Free text, up to 280 characters |
| `r` | Routine (routine links only) | Comma-separated product ids from `js/content.js` |
| `sn` | Stylist's name (routine links only) | Free text, up to 40 characters |
| `sm` | Stylist's note (routine links only) | Free text, up to 400 characters |

Every value is checked against its allowed list or trimmed to its length. Unknown product ids are dropped. Free text is escaped before it is shown.

Two limits come from this design. Anything written in a note is visible to whoever has the link, and long notes make long links. This is acceptable for a pilot and should be revisited before real client data is involved.

The test and debugging parameters `tier` (renderer quality, 0 to 2) and `frames` (stop rendering after this many frames) can be added to any link.

## Hair engine

The hair engine draws a head of hair from behind, in real time, with WebGL2. It knows about hair and oil, not about products, screens, goals or the client's answers. `createHairEngine(canvas, options)` from `js/engine/index.js` returns a controller. The API and the rendered look are versioned together as `ENGINE_VERSION` (now 1.0.0), with changes recorded in `js/engine/CHANGELOG.md`.

### Simulation

`js/engine/sim/strands.js` simulates 112 guide strands (16 around the head by 7 from crown to nape), each a chain of 24 points. Each frame runs Verlet integration with gravity and gentle wind, then seven passes of constraints:

- the root point is pinned to the scalp and the second point sets the root angle, which controls volume
- neighbouring points keep their segment length
- points two apart resist bending, more strongly near the root
- points are pushed out of an ellipsoid head and a neck and shoulder shape

The simulation also stores substances per guide point (see Substances below).

After each step it computes a tangent and an outward normal for every guide point and packs positions, tangents, normals and the common substances into three floating-point textures.

One step takes about 0.75 ms in Node on a two-core machine with dry hair, and about 0.85 ms with oil and water on it. Channels that hold nothing cost nothing per step. It took 2.7 ms until version 1.0.0 replaced `Math.hypot` with `Math.sqrt` of the sum of squares, which V8 runs about three times faster and which gave bit-identical positions over 840 steps.

### Drawing

Each visible hair is one instance of a camera-facing ribbon. The vertex shader blends its position from four nearby guides, then adds an offset within its clump, curl (a helix around the guide), wave, frizz and flyaways. Curl and wave are analytic, so tight patterns use more vertices per strand (32 for straight, up to 104 for coily) without more physics.

Strands are drawn in two layers: a darker, wider inner layer that fills gaps, then the fine outer layer. Counts depend on the quality tier: 1,800, 4,200 or 7,600 outer strands. Phones start at tier 1 and desktops at tier 2. If early frames are slow, the renderer drops to about half the strands.

Strands differ in length, set by the look parameter `ragged` (0.22 for straight hair down to 0.08 for coily, in `PATTERNS`). The ends finish unevenly, as a real cut does, and fade over a short band. With all strands one length, the ends had to fade over a long band, which read as a grey haze at phone size.

The fragment shader uses Kajiya-Kay hair shading with two shifted specular highlights (a white primary and a tinted secondary), per-lock tone variation, shadowing for strands deep in the volume or facing away from the light, a warm rim light and ACES tone mapping. The rim light is limited to where the hair turns away from the viewer, so it is a thin halo at the outline rather than a pale cap across the crown. Highlights vary by up to 15 percent per short segment so they break up like real hair. Wider variation produced isolated white flecks on dark hair.

### The crown

The top row of guides starts 8 degrees below the crown, which left a small hole at the very top of the head. It showed as a notch at the top of the head in the normal view and as an obvious hole from above. About 45 percent of the strands rooted between the top two rows now root nearer the crown and fan out into the hair, so the hair radiates from a single point. Each strand's root is passed to the shader as an attribute, computed once, because guide roots are pinned and never move.

### Partings

`setPartings([{ azimuth, width }])` opens up to four vertical partings. Azimuth is the angle around the head in radians, 0 at the back centre and positive to the client's right. Width is in world units (0.035 by default, about 3.5 percent of the head's width). `setPartings([])` closes them. They ease open and closed over about a second.

Partings are drawn, not simulated. There are only 16 guides around the head, so splitting hair at the guides would leave a gap about a sixth of the head wide. Instead the vertex shader turns each point on the scalp around the head's vertical axis, away from the line, on the side its strand's root is on. Points within the half-width are pushed clear, and hair beside the line is compressed into the section as a comb would leave it. Lengths hanging below the nape are left to fall together. With no parting open the code is skipped, so the hair is unchanged.

### The scalp

The head is drawn under the hair only while a parting is open or serum is on the scalp, and only where a parting exposes it: everywhere else its pixels are discarded, so the hair looks exactly as it does without a head. The scalp colour is the look parameter `skin`, a neutral medium tone by default.

`js/engine/sim/scalp.js` keeps a 128 by 64 map over the head (azimuth around, polar angle from the crown down) with two amounts of serum per cell, fresh and absorbed. `depositScalp({ at, amount, radius })` spreads an amount around a point and returns it. Fresh serum absorbs at the `absorb` rate and absorbed serum stops showing at the `fade` rate (both in `substances.js`). Fresh serum darkens the skin a little and catches a tight highlight from the key light and from a soft overhead source, so a wet line reads from any angle. Absorbed serum leaves a faint sheen.

`pickScalp(clientX, clientY)` casts a ray from the camera onto the head ellipsoid and returns the hit, with `exposed: true` when an open parting shows the scalp there. The `scalp` view looks down at the back and top of the head.

### Touch

In light mode, moving the pointer moves the light, and dragging pushes nearby strands. A fast sideways swipe (faster than about 1.4 widths of the hair area per second) swings the whole head of hair that way on release, scaled to the speed, as when someone turns their head. In apply mode, dragging works product through instead. Reduced motion turns the swing off.

### Look parameters

The engine takes only numeric look parameters, listed with their meaning in the `HairLook` type in `js/engine/index.js`: colour, curl, wave, frizz, length, volume, strand width, highlight strength and a few more. `setLook(params)` moves each one towards its new value over about a second, so changing "straight" to "curly" shows the hair curling. Parameters named in `{ instant: [...] }` change at once. Unknown names throw an error, so a typo cannot fail silently.

The words the app uses live in `js/data/looks.js`. `lookParams(description)` turns a hair description into engine parameters:

- `shade`, `pattern` and `texture` choose colour, curl, frizz, length, volume and strand width from the `SHADES`, `PATTERNS` and `TEXTURES` tables.
- `concern` gives a believable "before": dull, frizzy, flat or with more flyaways.
- `treated` removes most of that effect, to show the hair after the stylist's routine.
- `age` (0 or 1) shows day three, with less shine and some frizz returning.
- `apply` shows uncoated hair matte during the oil step, and `comparing` hides the oil while the client holds the compare button.

### Substances

The engine stores five substance channels on every guide point: `water`, `oil`, `film`, `foam` and `protect` (`CHANNELS` in `js/engine/index.js`). All use one unit: 1.0 is the amount the label describes, spread as the label describes, and above 1.0 is too much. Film, foam and protect are stored and can be deposited and read, but have no look or behaviour yet. They are for conditioner and masks, shampoo lather and heat protection in later phases.

The engine has no built-in substances. A channel does nothing until `setSubstance(channel, { physical, visual })` describes it. `js/data/substances.js` holds the descriptions and `applySubstances(engine)` gives them to an engine. Its numbers are visual tuning set on the lab page, not product claims.

Physical coefficients drive generic behaviour in `js/engine/sim/strands.js`:

- `weight` and `excessWeight` make hair hang heavier and swing more slowly
- `flatten` lowers lift at the roots and lets hair lie closer to the head
- `soften` lowers bending stiffness
- `spread` diffuses the substance along and between strands, as combing would, without changing the total
- `evaporate` removes a fraction per second
- `max` caps what one point can hold

Visual coefficients drive generic response functions in the vertex shader. Amounts up to 1 unit drive clump, settle (frizz), tame (flyaways), relax (puff), darken, warm, gloss, sharpen, coat and loosen (waves and curls drop). The amount above 1 drives excess clump, relax, darken and greasy (a broad, dull highlight). Each response is a dot product of its coefficients with the channel amounts, so a channel with zero coefficients adds exactly nothing. That is why the oil scenes rendered byte-identical after oil moved from hard-coded shader terms to these functions.

Oil, as described in `substances.js`, reduces frizz and flyaways, clumps strands, brightens and sharpens the highlight, deepens and warms the colour and adds weight. Beyond the hair's capacity the highlight turns broad and dull and the strands go stringy, which reads as greasy.

Water at 1.0 is towel-dried hair and at 1.8 hair straight from the shower. It darkens the colour, tightens the highlight, clumps strands into locks, settles frizz, loosens waves, adds weight and flattens the crown. It evaporates with a time constant of about 25 minutes.

`fill(channel, units, 'lengths' or 'all')` sets a channel directly, for stills, tests and hair states. `read(channel, region)` returns the average over the roots, the lengths or all points, and `total(channel)` the sum. `deposit({ channel, at, amount, radius })` spreads an amount around a point and returns how much went on. Points that are full take no more, so nothing is created or lost.

### The brush and the palm tool

Strokes in apply mode push the hair and deposit from the engine's brush. `setBrush({ channel, rate })` chooses what the brush carries and `loadBrush(units)` loads it. A stroke deposits only what each point can hold and takes exactly that from the brush.

`createPalm(engine, { channel })` in `js/practice/tools/palm.js` is the practice layer's palm tool. It selects the channel and loads the brush. The oil step uses it through `createOilPractice(engine, { capacity })` in `js/practice/oil.js`, which converts drops to units. One drop brings the lengths of fine hair to about 1.0. Medium and thick hair have more surface (capacity 1.7 and 2.2 in `TEXTURES`), so the same drop spreads thinner.

In apply mode the light drifts across the lengths, so the gain in shine is easy to see.

### Picking

`pick(clientX, clientY, { radius })` returns the guide point under a screen position, or `{ kind: 'none' }`. It projects all guide points (112 by 24) with the matrix the strands are drawn with and, among points within the radius (28 CSS pixels by default), takes the one nearest the camera. That is the hair the client sees on top. The projection is the pure function `pickGuidePoint` in `js/engine/pick.js`, tested in Node. Tools in later phases use it to aim deposits.

### How substances reach the GPU

Oil, water and film ride in the spare fourth component of the position, tangent and normal textures, which are uploaded every frame anyway. Foam and protect sit in a separate material texture that is read and uploaded only while one of them is on the hair. The response sums are computed once per vertex, because substances vary only along a strand, never across its width. They reach the fragment shader as four values: an albedo multiplier, warmth, highlight strength and highlight sharpness. While no substance with a visual response is on the hair, the shader skips the block entirely.

This layout was chosen by measurement. A first version with two material textures and a per-pixel loop over channels drew 10 to 15 percent slower. The final version draws within measurement noise of engine 1.0 (see `npm run bench`).

### Engine methods

| Method | Purpose |
| --- | --- |
| `setLook(params, { instant })` | Change look parameters |
| `setView('portrait', 'lengths' or 'scalp')` | Whole head, a closer view of the lengths, or looking down at the back and top of the head |
| `setMode('light', 'apply' or 'tool')` | Pointer moves the light, strokes push the hair and deposit from the brush, or a practice tool handles the pointer |
| `setSubstance(channel, { physical, visual })` | Describe how a channel behaves and looks |
| `fill(channel, units, where)`, `clear(channel)` | Set or empty a channel directly (stills, tests, hair states) |
| `read(channel, region)`, `total(channel)` | Average over roots, lengths or all, and the total |
| `deposit({ channel, at, amount, radius })` | Put substance around a point or a pick result. Returns units deposited |
| `pick(clientX, clientY, { radius })` | The guide point under a screen position |
| `setPartings(list)`, `partings` | Open up to four partings, or close them with `[]` |
| `pickScalp(clientX, clientY)` | The scalp under a screen position, and whether a parting exposes it |
| `depositScalp({ at, amount, radius })`, `clearScalp()`, `scalpTotal()`, `scalpPlaced` | Serum on the scalp |
| `setBrush({ channel, rate })`, `loadBrush(units)`, `brush` | What strokes deposit, and how much is left |
| `lengthPoints` | Units needed for 1.0 on every point of the lengths |
| `autoApply()` | Queue stylist-style strokes ("Do it for me") |
| `on('change', callback)` | Notified with `{ channel, source }` when a channel changes |
| `setFrame(fraction)` | Frame the hair inside the top part of the canvas (see below) |
| `advance(seconds)`, `render()`, `time` | Manual clock: run the simulation forward, draw one frame, simulated seconds |
| `swish()`, `pause()`, `resume()`, `snap()`, `stats()`, `destroy()` | Motion, loop control, jump to targets, strand counts and whether a swing is running, cleanup |

The look parameter `channelScale` sets how visible each channel is, in `CHANNELS` order. The compare button sets oil's to 0 to show the hair without oil.

The oil practice adds `dispense(drops)`, `clear()`, `fill(drops)`, `coverage()` (oil on lengths and roots, drops used and drops left in the palm) and `on(callback)`.

### The scalp serum step

`createSerumPractice(engine, canvas, { doses })` in `js/practice/serum.js` runs the step. The label (`genesisSerum` in `js/content.js`) says 4 doses, each one pipette filled to the mark, on dry or towel-dried scalp, section by section, not rinsed. The step opens one parting at a time over four sections across the back of the head. The client fills the pipette and drags along the parting. `createPipette` in `js/practice/tools/pipette.js` places the dose progressively along the drag, but only where `pickScalp` reports exposed scalp. A touch on hair places nothing and the step says why. When a dose is used up the parting closes and opens over the next section. "Do it for me" places every remaining dose along each section in turn. The engine is in `tool` mode throughout, so the pointer moves neither the light nor the hair.

Options: `tier`, `maxFrames`, `preserve` (keep the drawing buffer for screenshots), `reducedMotion` and `clock`.

With `clock: 'manual'` the engine never runs on its own. `advance(seconds)` moves the simulation forward in fixed steps of 1/60 second and `render()` draws one frame. All animation (wind, frizz, the light drift in the oil step) reads this simulated time, never the wall clock, so the same seed, inputs and time produce identical pixels.

If WebGL2 is not available, `js/app.js` shows `assets/poster.webp` instead and the rest of the app still works.

## Product content

`js/content.js` holds:

- `PRODUCTS`: each product's name, step kind, where on the head and when it is applied, and, where kerastase.com.au publishes them, the amount, leave-in time, frequency and directions. Every product records its source URL.
- `CONCERNS`: the goals the client can choose.
- `KINDS`: the step kinds, in order (cleanse, condition, weekly mask, treatment, protect, finish).
- `composeRitual(profile)`: the starting template for the stylist's routine builder. The goal picks the range, then colour treatment and curl pattern adjust it. The client never sees this output unless the stylist sends it.

## Caching and asset hashes

GitHub Pages lets browsers cache files for 10 minutes. Without precautions, a browser that visits soon after a deploy can mix a cached old file with a new one, for example an old `app.js` with a new `index.html`. That happened once and broke the Continue button.

`scripts/stamp.mjs` prevents it. It adds a content hash to each stylesheet and to `app.js` in `index.html` (for example `app.css?v=1a2b3c4d5e`), and writes an import map that sends each imported module, such as `content.js` and the renderer files, to its hashed URL. A browser therefore always loads one matching set of files. At worst, the cached HTML shows the previous version as a whole for a few minutes.

Run `npm run stamp` after changing any CSS or JS. CI runs `npm run stamp:check` and fails if the hashes are out of date, and `tests/cache.spec.js` checks that every stylesheet and module request carries a hash.

## Hair area framing on phones

On phones the hair sits above a bottom sheet whose height changes between screens. The canvas does not follow that height. It stays the full height of the screen behind the sheet, and the CSS variable `--stage-h` on `.app` says how much of it is visible for the current screen. `js/app.js` reads that value on every screen change and passes it to `hair.setFrame(fraction)`. The renderer eases towards the new fraction and shifts its projection so the hair is framed inside the visible part. Pointer positions are mapped into the same region.

This replaced an earlier layout where the canvas itself changed height, which made the hair squash and then jump each time the screen changed. On desktop `--stage-h` is the full height and the fraction is 1.

## Styling

`css/tokens.css` holds every colour, type size, spacing step, radius and motion value. The names are chosen to map one-to-one onto Figma variables. `css/app.css` uses only these tokens. On wide screens the hair fills the left of the page and the screen content sits on the right. On phones the hair sits above a bottom sheet.

## Tests

Playwright runs on desktop Chromium, a Pixel 7 profile and an iPhone 14 profile (WebKit). WebGL runs through SwiftShader on CI.

| File | Covers |
| --- | --- |
| `tests/smoke.spec.js` | The home page loads without console errors and passes axe |
| `tests/flow.spec.js` | Client brief, the stylist editing the routine, the client receiving it, the oil step, the serum step (offered only when prescribed, "Do it for me" places all 4 doses), demo shortcuts, browser back, and axe on each screen |
| `tests/content.spec.js` | The starting template is valid for every one of the 216 profiles, every product is sourced from kerastase.com.au, and no copy claims hair growth |
| `tests/renderer.spec.js` | The lab page renders visible hair. Pick and deposit work through the engine in a browser, the palm puts on exactly what it held, a fast swipe swings the hair while a slow drag does not, and an open parting exposes a narrow strip of scalp |
| `tests/cache.spec.js` | Every stylesheet and module is requested by its content hash |
| `tests/golden.spec.js` | Fourteen renderer scenes (patterns, shades, oil levels, a goal, wet and damp hair, a parting, serum on curly hair) match committed golden images |
| `tests/unit/strands.test.mjs` | Physics in Node: identical results for identical input, segment lengths held, no point inside the head, roots pinned, motion settling without wind, oil conserved while it spreads, and step time under 2 ms |
| `tests/unit/strands.test.mjs` (substances) | Deposits add exactly what was asked unless points are full, water evaporates at its set rate, wet hair hangs lower and lies flatter, empty channels cost nothing, a step with oil and water stays under 2 ms, unknown names are rejected |
| `tests/unit/scalp.test.mjs` | Rays hit the head, scalp deposits add exactly their amount, nothing lands on the neck, serum absorbs at its rate and conserves until it fades |
| `tests/unit/pick.test.mjs` | Picking finds the point under the pointer, prefers hair nearest the camera, and misses cleanly |
| `tests/unit/looks.test.mjs` | `lookParams()` gives valid engine parameters for every shade, pattern and thickness |

`npm run bench` times a physics step in Node and a frame in software WebGL for four scenes. It is not run in CI, because shared runners vary too much to gate on. Run it before and after any engine change, on the same machine, and put both sets of numbers in the pull request. Software WebGL runs shaders on the CPU, so its times track shader cost rather than a phone's GPU.

`npm run test:unit` runs the Node tests and `npm run types` checks the JSDoc types in `js/engine`, `js/data` and `js/practice` with TypeScript (`jsconfig.json`). Neither changes what ships.

Page tests use `?tier=0&frames=N` so software WebGL does not starve the page, and run axe with reduced motion so it never measures text mid-fade.

Golden images are rendered on the lab page with `?clock=manual&t=3`. The lab page marks itself ready only after the GPU has finished that frame and it has been shown, because slow CI runners otherwise timed out waiting for the canvas to settle. Baselines are generated only in CI's Linux container by the "Update golden images" workflow (`.github/workflows/update-goldens.yml`), triggered by a commit message containing `[update-goldens]` or by hand. Software rendering differs slightly between platforms, so baselines are never made on a laptop. If a change alters the hair on purpose, regenerate the baselines and show the before and after images in the pull request.

## CI and deployment

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`:

1. ESLint (including the engine import rules), html-validate, the asset hash check, the type check, the Node unit tests and the payload budget (HTML, JS and CSS under 250 KB, excluding fonts and images)
2. Playwright and axe, with the HTML report uploaded as an artifact

`main` is served by GitHub Pages from the repository root. The site is reached at https://www.sandford.systems/strand-lab/ (the `idealase.github.io` address redirects there).

## Planned changes

Phases 0 to 2 of [plans/practice-steps.md](plans/practice-steps.md) are done: a versioned engine with substance channels, water and the wet look, picking, the palm tool, partings, the scalp and the serum step. Phase 3 adds the wash steps: shower, lather and rinsing.

## Known limits

- Rendering has been verified in software WebGL on CI and in headless Chrome. Real-device performance, especially iOS Safari, needs checking by hand.
- State is not saved between visits. Closing the page loses unsent answers.
- Notes travel in the link, as described above.
- The scalp colour is one neutral default. The app does not ask about skin tone. Whether and how to let the client choose is an open question.
- Partings are vertical lines only. Horizontal sections, as some stylists use, would need hair held up above the line.
- The visual identity is a neutral placeholder until the designer sets it.
