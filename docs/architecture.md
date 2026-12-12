# Architecture

This document explains how Strand Lab is built: the page and its screens, how the client and stylist pass information through links, the hair renderer, the product content, and how it is tested and deployed. Read [README.md](../README.md) first for what the app does.

## Overview

Strand Lab is a static site with no build step and no server. The browser loads `index.html`, two stylesheets and a set of ES modules. All state lives in memory and in the link that opened the page.

```
index.html          every screen, as static markup
css/tokens.css      design tokens (colour, type, space, motion)
css/app.css         layout and components
js/app.js           screen flow, state, links, routine builder, oil step
js/content.js       products, goals, labels, stylist starting template
js/hair/renderer.js WebGL2 setup, look parameters, camera, interaction, draw loop
js/hair/sim.js      guide-strand physics and oil storage
js/hair/shaders.js  vertex and fragment shaders for the strands
js/hair/math.js     vector and matrix helpers, seeded random numbers
```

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

## Hair renderer

The renderer draws a head of hair from behind, in real time, with WebGL2. `createHair(canvas, options)` returns a controller.

### Simulation

`js/hair/sim.js` simulates 112 guide strands (16 around the head by 7 from crown to nape), each a chain of 24 points. Each frame runs Verlet integration with gravity and gentle wind, then seven passes of constraints:

- the root point is pinned to the scalp and the second point sets the root angle, which controls volume
- neighbouring points keep their segment length
- points two apart resist bending, more strongly near the root
- points are pushed out of an ellipsoid head and a neck and shoulder shape

The simulation also stores oil per guide point and spreads it slowly to neighbouring points and along the strand, as combing would.

After each step it computes a tangent and an outward normal for every guide point and packs positions, oil, tangents and normals into three floating-point textures.

### Drawing

Each visible hair is one instance of a camera-facing ribbon. The vertex shader blends its position from four nearby guides, then adds an offset within its clump, curl (a helix around the guide), wave, frizz and flyaways. Curl and wave are analytic, so tight patterns use more vertices per strand (32 for straight, up to 104 for coily) without more physics.

Strands are drawn in two layers: a darker, wider inner layer that fills gaps, then the fine outer layer. Counts depend on the quality tier: 1,800, 4,200 or 7,600 outer strands. Phones start at tier 1 and desktops at tier 2. If early frames are slow, the renderer drops to about half the strands.

The fragment shader uses Kajiya-Kay hair shading with two shifted specular highlights (a white primary and a tinted secondary), per-lock tone variation, shadowing for strands deep in the volume or facing away from the light, a warm rim light and ACES tone mapping.

### Look parameters

`set({ shade, pattern, texture, concern, treated, age })` sets target values that the renderer moves towards over about a second, so changing "straight" to "curly" shows the hair curling.

- `shade`, `pattern` and `texture` choose colour, curl, frizz, length, volume and strand width from the tables at the top of `renderer.js`.
- `concern` gives a believable "before": dull, frizzy, flat or with more flyaways.
- `treated` removes most of that effect, to show the hair after the stylist's routine.
- `age` (0 or 1) shows day three, with less shine and some frizz returning.

### Oil model

Oil is measured in units per guide point. About 1.0 reads as well oiled and above about 1.3 as heavy. Each drop adds enough oil to bring the lengths of fine hair to about 1.0. Medium and thick hair have more surface (capacity 1.7 and 2.2), so the same drop spreads thinner.

Strokes in apply mode deposit oil from the client's palm supply onto the points they pass. Oil then:

- reduces frizz and flyaways and clumps strands together
- makes the highlight brighter and slightly sharper
- deepens and warms the colour
- makes the hair hang heavier and swing more slowly

Beyond the hair's capacity, the highlight turns broad and dull and the strands go stringy, which reads as greasy.

In apply mode the unoiled hair is shown matte and the light drifts across the lengths, so the gain in shine is easy to see. `compare(true)` shows the hair without oil while held.

### Controller methods

| Method | Purpose |
| --- | --- |
| `set(look)` | Change the look parameters above |
| `setView('portrait' or 'lengths')` | Whole head or a closer view of the lengths |
| `setMode('light' or 'apply')` | Pointer moves the light, or strokes apply oil |
| `dispense(n)`, `clearOil()`, `fillOil(level)` | Add drops to the palm, reset, or fill the lengths directly (tests and stills) |
| `autoApply()` | Queue stylist-style strokes ("Do it for me") |
| `compare(on)` | Show the hair without oil |
| `coverage()` | Average oil on lengths and roots, palm supply and drops |
| `on('oil', callback)` | Notified as oil is applied |
| `setFrame(fraction)` | Frame the hair inside the top part of the canvas (see below) |
| `advance(seconds)`, `render()` | Manual clock: run the simulation forward, draw one frame |
| `swish()`, `pause()`, `resume()`, `snap()`, `stats()`, `destroy()` | Motion, loop control, jump to targets, strand counts, cleanup |

Options: `tier`, `maxFrames`, `preserve` (keep the drawing buffer for screenshots), `reducedMotion` and `clock`.

With `clock: 'manual'` the renderer never runs on its own. `advance(seconds)` moves the simulation forward in fixed steps of 1/60 second and `render()` draws one frame. All animation (wind, frizz, the light drift in the oil step) reads this simulated time, never the wall clock, so the same seed, inputs and time produce identical pixels.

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
| `tests/flow.spec.js` | Client brief, the stylist editing the routine, the client receiving it, the oil step, demo shortcuts, browser back, and axe on each screen |
| `tests/content.spec.js` | The starting template is valid for every one of the 216 profiles, every product is sourced from kerastase.com.au, and no copy claims hair growth |
| `tests/renderer.spec.js` | The lab page renders visible hair |
| `tests/cache.spec.js` | Every stylesheet and module is requested by its content hash |
| `tests/golden.spec.js` | Ten renderer scenes (patterns, shades, oil levels, a goal) match committed golden images |

Page tests use `?tier=0&frames=N` so software WebGL does not starve the page, and run axe with reduced motion so it never measures text mid-fade.

Golden images are rendered on the lab page with `?clock=manual&t=3`. Baselines are generated only in CI's Linux container by the "Update golden images" workflow (`.github/workflows/update-goldens.yml`), triggered by a commit message containing `[update-goldens]` or by hand. Software rendering differs slightly between platforms, so baselines are never made on a laptop. If a change alters the hair on purpose, regenerate the baselines and show the before and after images in the pull request.

## CI and deployment

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`:

1. ESLint, html-validate, the asset hash check and the payload budget (HTML, JS and CSS under 250 KB, excluding fonts and images)
2. Playwright and axe, with the HTML report uploaded as an artifact

`main` is served by GitHub Pages from the repository root. The site is reached at https://www.sandford.systems/strand-lab/ (the `idealase.github.io` address redirects there).

## Planned changes

The engine is due to move into `js/engine/` behind a versioned API, with generic substance channels, a visible scalp and deterministic tests. See [plans/practice-steps.md](plans/practice-steps.md).

## Known limits

- Rendering has been verified in software WebGL on CI and in headless Chrome. Real-device performance, especially iOS Safari, needs checking by hand.
- State is not saved between visits. Closing the page loses unsent answers.
- Notes travel in the link, as described above.
- The visual identity is a neutral placeholder until the designer sets it.
