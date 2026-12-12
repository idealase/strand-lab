# Decision log

This log records what was decided on Strand Lab, when and why. Decisions that were later reversed stay in the log, marked as superseded, so the reasoning is not lost. Newest entries are at the bottom.

## 1. Take the project over from the first build (11 December 2026)

The first version was built by OpenAI Dots in three commits over 13 minutes. It was a single 50-line HTML file with all CSS minified onto one line. The hair was about 150 SVG curves forming one S-shaped ribbon, and the only interaction was three oil amounts times three hair thicknesses. Its README described an earlier version that had already been replaced.

Decision: rebuild from scratch, keeping three good parts of the first build: accessible pressed-state buttons, support for reduced motion, and careful wording that Genesis reduces breakage rather than growing hair.

## 2. Pull requests and CI before any change reaches the live site (12 December 2026)

Context: an earlier agent had overwritten the owner's main site by deploying to the wrong repository.

Decision: every change goes through a branch, a pull request and CI (lint, HTML validation, payload budget, Playwright on three browser profiles, axe). The agent merges on green. Nothing is pushed directly to `main`, and no other repository is touched.

## 3. A real-time hair renderer, without a framework (12 December 2026)

Decision: write the renderer directly in WebGL2 instead of using three.js, to keep the page small and give full control of the hair shading. Simulate a small number of guide strands and draw thousands of rendered strands blended from them. Keep the site static with no build step.

Status: the renderer turned out to be the part people respond to most, as the owner put it, letting people play with their hair and see how it moves.

## 4. Product content only from kerastase.com.au (12 December 2026)

Decision: product names, directions, amounts and claims come only from the Australian Kérastase site, with a source URL recorded for each product. Where the site gives no directions, the app says to follow the label.

Details:
- The Discipline range is not sold on the Australian site, so frizz maps to Gloss Absolu, which the Australian site describes as anti-frizz.
- Genesis is described as reducing hair fall from breakage. Its published breakage figure is for the shampoo, mask and serum used together.

## 5. Independent, not a copy of the brand (12 December 2026)

Decision: name products descriptively and link to the official pages, but do not use the Kérastase logo, wordmark, product photography or replicas of its packaging, and show that the project is not affiliated. The hair render is the main image instead of product photography.

## 6. Parisian salon voice and editorial design (12 December 2026)

Superseded by decision 8.

The first full version used a "Parisian salon, light touch" voice with French step names, a Didone display face, italic words in headlines, small uppercase labels above each heading and a cream palette.

## 7. Make the oil's effect visible (12 December 2026)

Context: the owner could not see any change when working oil through the hair. Rendering the same hair at 0, 0.5 and 1 drop showed three almost identical images, because the light in the oil step put the highlight off the lengths.

Decision: in the oil step, light the lengths and drift the light slowly, show unoiled hair as matte, and make oil add strong gloss, a deeper colour and more weight. Add an unbranded pump bottle (one press is one drop) and a "Hold to see without oil" control.

## 8. Remove the patterns that read as AI-generated (12 December 2026)

Context: the owner said the first full version read as generic AI work.

Decision: check the copy and design against Wikipedia's "Signs of AI writing" and Impeccable's catalogue of AI design tells, and remove what matched. That meant removing uppercase labels above headings, numbered section markers, italic words in headlines, French step names and poetic headlines, arrows on every button, em dashes, semicolons and one-line aphorisms, the cream palette, and the bordered and shadowed card. Headings now say plainly what each screen asks.

The same rules apply to documents and are recorded in [AGENTS.md](../AGENTS.md).

The visual identity was left as a neutral placeholder for the project's designer, Emma, to set.

## 9. The stylist prescribes, the app does not (12 December 2026)

Context: the owner realised that an app which reads the client's hair and picks products does the stylist's job. In a salon that sells Kérastase, the recommendation is the stylist's expertise, her way of showing care and a share of her income.

Decision: the client describes her hair and sends a summary. The stylist builds the routine and sends it back under her own name. The routine logic now only fills in a starting template for the stylist to edit. The client never receives a recommendation from the app itself.

The pattern may suit other services where customers plan before they buy, such as renovations. It is noted, not pursued.

## 10. Agent instructions and documentation in every pull request (12 December 2026)

Context: documentation had drifted behind the code after quick fixes.

Decision: add [AGENTS.md](../AGENTS.md) as the single set of instructions for any coding agent, with small pointer files for Claude (`CLAUDE.md`) and GitHub Copilot (`.github/copilot-instructions.md`). Add a pull request template with a docs checkbox. Replace the weekend `PLAN.md` with this log and [architecture.md](architecture.md). Remove dead code left over from earlier decisions (French step names, unused tokens and styles) and rename internal identifiers that still used the old wording.

## 11. Content-hashed assets (12 December 2026)

Context: shortly after the stylist-led deploy, the Continue button did nothing on Brodie's phone. The deployed code worked. The browser had mixed cached and new files, because GitHub Pages lets browsers cache files for 10 minutes.

Decision: stamp every stylesheet and module with a content hash, using an import map for modules, and fail CI if the hashes are stale. This keeps the site static with no build step. See [architecture.md](architecture.md#caching-and-asset-hashes).

## 12. Next feature: practice steps on a locked-down engine (12 December 2026)

Context: Brodie enjoyed experimenting with oil amounts and wants the same for every product a stylist prescribes. He also wants the hair renderer and the product model to survive large design changes.

Decision (proposed, not started): first separate the hair engine from the app behind a versioned API, make it deterministic and cover it with physics, conservation and golden-image tests. Then add generic substance channels, a visible scalp with partings, and tools for serum, shampoo, conditioner, protectant and cream. See [plans/practice-steps.md](plans/practice-steps.md).

## 13. A canvas that never resizes (12 December 2026)

Context: Brodie saw the hair stutter when moving between screens on his phone. Measured: the hair area's height changed per screen, so the canvas was stretched by CSS for most of a second before its drawing buffer resized and the camera re-framed. The hair squashed, then jumped.

Decision: keep the canvas at full screen height on phones and pass the visible fraction to the renderer, which eases its framing. Verified: the canvas buffer keeps one size across every screen change.

## 14. The hair engine behind a versioned API (12 December 2026)

Context: the plan for practice steps needs the hair to survive redesigns and new products without regressions. The engine mixed hair with app ideas such as the client's goal and drops in the palm.

Decision: move the engine to `js/engine/` with one public file, `index.js`, version 1.0.0. Presets and app ideas moved to `js/data/looks.js` and `js/practice/oil.js`. ESLint stops imports across the boundary. TypeScript checks the JSDoc types, and Node tests cover the physics. All ten golden scenes were byte-identical before and after.

Also decided: replace `Math.hypot` with `Math.sqrt` of the sum of squares in the physics. A step fell from 2.7 ms to 0.85 ms with bit-identical positions and golden images. The plan had assumed the step already took under 1 ms.

## 15. Substance channels, and how they reach the GPU (12 December 2026)

Context: every product beyond oil needs its own substance on the hair. Oil was hard-coded through the physics, the shaders and the brush.

Decision: five named channels (water, oil, film, foam, protect) with generic physical behaviour and generic visual responses. The coefficients live in `js/data/substances.js`, outside the engine. The engine API went to version 2.0 because the oil-only methods were replaced. Oil rendered byte-identical through the generic path. Water and the wet look are the first new substance.

The plan said two half-float material textures. Measurement changed that. A version with two material textures and a per-pixel loop over channels drew 10 to 15 percent slower than engine 1.0. The final version puts oil, water and film in spare components of textures already uploaded every frame, reads foam and protect only while present, computes responses as dot products once per vertex, and skips the work for dry hair. It draws within noise of engine 1.0. Moving the responses to the vertex shader changed at most 22 of 255 levels in 9 percent of pixels in the two-drop oil scene, none past the golden image threshold.

Also decided: `npm run bench` and a rule in AGENTS.md that every engine change reports timings before and after.

## 16. Beauty pass on the hair (12 December 2026)

Context: Brodie set the hair's beauty as the first priority, above new features. Renders at phone size (iPhone screen, tier 1) showed three flaws: a grey haze where every strand faded out at the same length, a pale cap across the crown from the rim light, and white flecks on dark hair from highlight sparkle.

Decision: strands get uneven lengths (`ragged`), the rim light is limited to the outline, and highlight variation is narrowed from 60 to 15 percent either way. A fast swipe now swings the hair. Drawing is the same speed or slightly faster.

Also tried and rejected: compressing highlight peaks to remove the flecks. It cut the visible gain in shine from one drop of oil by about 18 percent, and that gain is what the oil step exists to show.

Not changed: a fine crosshatch texture in the mid-lengths, seen only in software rendering. It may come from SwiftShader's handling of alpha-to-coverage, so it needs checking on a real phone before any change.

## 17. Partings drawn in the shader, one at a time, and no extra guides (12 December 2026)

Context: Phase 2 of the plan called for 160 guides (up from 112) so partings would look clean. Brodie set the rule that nothing in Phase 2 may make the hair less beautiful.

Decision: keep 112 guides and draw partings in the vertex shader, by turning strands around the head away from the line on the side their root is on. A parting can then be any width and position, costs no physics, and the hair is unchanged while none is open. More guides would have changed every head of hair and cost about 40 percent more physics.

The serum step opens one parting at a time and moves it between doses. Four partings at once squeezed the hair into thin ridges, and one at a time is what "section by section" on the label looks like in practice.

The head is drawn only where a parting exposes it, so no other pixel can change. The crown, which had a small hole above the top row of guides, is now filled by strands rooted nearer the top. This also removed a notch at the top of the head in the normal view.

Drawing speed is within noise of the previous version. A first version that looked up guide roots per vertex was about 2 percent slower. Passing each strand's root as an attribute (roots never move) removed that.

## Open questions

- The visual identity: typefaces, palette and the treatment of the hair stage. Owner: Emma.
- Whether the stylist's routine builder fits into a busy day. To test with Jel at Kell & Co. Hair Professionals.
- Saving state between visits, and whether notes should travel in links once real clients use the app.
- Performance on real phones, especially iOS Safari.
- Whether the client should be able to choose a scalp colour for steps that show the scalp, and how to ask without assuming anything from her hair.
- Pricing for salons. Untested.
