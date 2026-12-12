# Strand Lab rebuild — weekend plan

Owner: Claude (taking over from the Dots build) · Requester: Emma (UI/UX) via Brodie
Window: Fri 11 Dec 21:45 → Mon 14 Dec 09:00 AWST
**Production is `main` (GitHub Pages, branch deploy). No other repo is touched — the hub (`idealase.github.io`) is out of scope.**

### Decisions (Sat 12 Dec)
- **Context:** the client holds the phone at home; the flow ends with a ritual card she can show her stylist.
- **Voice:** Parisian salon, light touch. Couture restraint, the odd French word (*rituel*, *soin*), warm and plain.
- **Workflow:** feature branch → PR → CI (lint, HTML validation, payload budget, Playwright e2e on desktop/mobile Chromium and mobile WebKit, axe) → Claude merges on green. Brodie reviews at checkpoints. Merges to `main` only when the live site stays coherent.
- **Not a pitch.** A working proof of concept for a design-and-software workshop; possible later angle is stylists and their clients.
- **Figma:** Emma works in Figma, so design tokens live in one CSS file (`css/tokens.css`) that can map 1:1 to Figma variables later.

---

## 1. Audit of the current build (commit c3b1cf1)

| Area | What's there | Problem |
|---|---|---|
| Process | 3 commits in 13 min. v1 (dark six-week Genesis + Elixir routine sim) replaced 12 min later by v2 "shine studio" | README still describes v1. No brief or design rationale recorded |
| Code | One 50-line `index.html`; all CSS minified onto one line | Can't be maintained or reviewed. No assets, fonts or structure |
| Interaction | Oil {0,1,2} × texture {fine, medium, thick} = 9 states, plus a "Swish" wobble and a "Show bare" toggle | This is a toggle, not a simulator. No diagnosis, routine, technique or payoff |
| Hair render | ~150 SVG cubic-bezier strokes in one S-curve; "shine" = alpha on a gradient overlay | Reads as a ribbon or chocolate swirl, not hair. No light model, so shine can't respond to light or angle |
| Visual identity | Beige paper, Georgia, monospace caps eyebrows, pill buttons | The default "tasteful LLM editorial" template. Nothing of the luxury-salon world; 2 of ~17 ranges |
| Mobile | Arch figure clipped with side bars at 390 px | Looks unfinished on the device this audience uses most |
| Keep | `aria-pressed` buttons, `prefers-reduced-motion`, careful claim wording (Genesis = breakage-related fall, not growth) | Carry all three forward |

## 2. Who it's for and what they want

Affluent women who already know Kérastase, probably own two or three products, and want to get more out of them. They aren't shopping for the brand; they're asking:

1. *Which of these is actually for my hair?*
2. *In what order, how much, where on the head, wet or dry?*
3. *What will it look like if I do it right — and if I overdo it?*

Design consequences:
- **Mobile-first, one-thumb.** Instagram-adjacent browsing; sessions of 1–3 minutes.
- **Few, visual choices.** Swatches and gestures, not forms. Never more than one decision on screen at a time.
- **Payoff before effort.** Beautiful moving hair in the first second, before any question is asked.
- **Slow and tactile motion.** Luxury reads as restraint: long eases (600–900 ms), no bounce, nothing gamified.
- **Expertise without lecturing.** Salon-stylist tone, short sentences, technique over claims.

## 3. Experience — five movements

**I. Arrival.** Full-bleed WebGL hair (long lengths, close crop) moving in slow air. Pointer or finger moves the light source, and the highlight band travels down the hair. One line of type. No buttons above the fold except "Begin".

**II. Your hair (≤4 taps).** Each screen re-renders the hero hair to match:
- Texture: fine / medium / thick (shown as strand-width swatches)
- Pattern: straight / wavy / curly / coily
- State: natural / coloured / blonde-lightened
- Priority (pick one): shine · frizz · dryness · damage · breakage-related hair fall · volume

**III. Your ritual.** A 3–5 step sequence assembled from a content matrix (§5). Per step: product name, range colour accent, *where* (scalp / mid-lengths / ends; shown on a head diagram), *how much* (from the label), *when* (wet / towel-dried / dry), *leave time*. Swipe horizontally through the steps like a salon card.

**IV. Try it (the simulator).** The finishing step as a gesture:
1. Press and hold to dispense drops; a counter and a gold bead grow.
2. Rub (circular drag) to warm the oil between palms.
3. Stroke down through the lengths. The hair responds per stroke: frizz and flyaways settle, the specular highlight tightens and brightens, strands clump softly.
4. Overdo it on fine hair and it goes lank (volume drops, the highlight goes greasy-broad). A gentle note says why, with the label amount.
5. A "wash day → day 3" scrub shows how the finish holds.

**V. Keep it.** A ritual card (image plus a URL with parameters encoded), shareable, with no account. Links to the official product pages.

Editorial extras if time allows: three short technique notes (pre-shampoo oil, scalp serum parting, heat-protect order).

## 4. Visual direction

- **World:** Parisian salon at golden hour. Ivory, ink-black, warm gold, with one accent per range drawn from the hair/oil, not from packaging.
- **Type:** a high-contrast Didone for display (self-hosted, e.g. Bodoni Moda via @fontsource) and a quiet grotesk for UI. Generous tracking on small caps; no monospace.
- **Layout:** large negative space, an editorial grid, full-bleed hair as the main image throughout (the hair is the photography).
- **Motion:** long, damped eases; hair physics carries the "aliveness" so the UI can stay still.
- **Brand line (non-negotiable):** product names are used factually and linked to kerastase.com.au. **No Kérastase logo or wordmark, no copied product photography, no rendered bottle replicas**, and a visible "Independent, not affiliated with Kérastase" note. It should feel like a premium stylist's companion, not pass as the brand's own site.

## 5. Content matrix (accuracy rules)

Ranges in scope v1: Elixir Ultime, Nutritive, Résistance, Discipline, Genesis, Blond Absolu, Chroma Absolu, Gloss Absolu, Densifique, Curl Manifesto.

- Usage directions, amounts and claims come **only** from kerastase.com.au product pages, each cited in `content/sources.json`.
- Genesis is framed as breakage-related hair fall, never "growth".
- All visual effects are labelled illustrative; no numeric "% shinier".
- Matrix keys: concern × texture × state → ordered steps; Emma signs off.

## 6. Technical approach

- Static site, no build step (Pages serves `main` root as today). ES modules, readable CSS, `assets/` for fonts.
- **Hair renderer:** raw WebGL2 (no three.js; keeps payload small). 4–8k guide strands as instanced camera-facing ribbons; Kajiya-Kay shading with two shifted specular lobes (white primary, tinted secondary) for the real hair look; per-strand colour jitter; verlet chain physics on guides (gravity, wind noise, stroke forces); oil parameters drive clumping, flyaway amplitude, specular exponent and weigh-down.
- **Fallbacks:** reduced motion = static frames; no WebGL2 = pre-rendered stills.
- **Budget:** <250 KB JS+CSS (excluding fonts), 60 fps on a mid-range iPhone, LCP <2 s.
- **QA:** Playwright screenshots at 390/768/1440, iOS Safari quirks checklist, axe accessibility pass, Lighthouse.

## 7. Timeline (AWST)

| When | Work | Exit criterion |
|---|---|---|
| Fri 22:00–24:00 | Branch, scaffold, fetch product directions, draft content matrix | Matrix v0 + sources committed |
| Sat 08:00–14:00 | Hair renderer v1: strands, shading, light-follows-pointer, physics | **Go/no-go at 14:00:** does it read as beautiful hair on a phone? If not, switch to a layered 2.5D fallback |
| Sat 14:00–18:00 | Design system, Arrival + Your hair flow | **Checkpoint 1 (18:00):** screenshots + screen recording to Brodie/Emma |
| Sun 08:00–14:00 | Ritual engine + cards, Try-it gestures, weigh-down and day-3 states | End-to-end flow works on mobile |
| Sun 14:00–18:00 | Motion polish, accessibility, fallbacks, ritual card | **Checkpoint 2 (17:00):** Emma review link |
| Sun 19:00 → Mon 08:00 | Emma's fixes, QA matrix, README | All QA green |
| Mon 08:00–09:00 | Merge to `main` (with go-ahead), verify live URL | Live, verified, link sent |

## 8. Risks

- **Hair looks like spaghetti** → time-boxed go/no-go Saturday 14:00 with a fallback.
- **Brand overreach** → §4 brand line; reviewed at each checkpoint.
- **Claim accuracy** → §5 sourcing rule; nothing ships without a source.
- **Scope creep** → editorial extras are cut first; the five movements are the product.

## 9. Open questions (resolved)

1. Push rights → Claude merges PRs on green CI.
2. Pitch? → No. Gift/POC for Emma.
3. References → None yet; Emma uses Figma.

## 10. Removing AI-design tells (Sat 12 Dec, PR "Remove AI-design tells")

Brodie flagged the first build as reading like AI output. Checked against Impeccable's catalogue of AI design tells and Wikipedia's "Signs of AI writing", then removed:

- Uppercase kicker labels above every heading, and roman-numeral section markers
- Italic words inside headlines; italic serif used for body copy (advice, reasons, profile)
- French step names and poetic headlines ("Your hair, in its best light"); headings now say what the screen asks
- Arrows on every button; em dashes and semicolons in copy; aphoristic one-liners in the routine reasons
- Cream/beige surfaces (panel is white, hair stage is a neutral studio grey); hairline border plus wide shadow and inner gold rule on the summary card; 28 px card radii

Left for Emma: the overall visual identity (typefaces, palette, the hair stage treatment). These removals clear the defaults; they don't choose a brand.

## 11. Stylist-led model (Sat 12 Dec)

Brodie's concern: an app that reads the client's hair and picks products does the stylist's job, and in a Kérastase salon that recommendation is the stylist's expertise, her way of showing care, and her retail income. The app is now a bridge to the stylist, not a substitute.

- Client: describes her hair (colour, pattern, thickness), one goal, mornings, heat styling, current products and a note. No product suggestions. Ends with a summary to send to her stylist.
- Stylist: opens the client's link, sees the hair rendered from the answers, and builds the routine. The old routine logic is now a starting template she can reorder, remove from or add to, plus her name and a note.
- Client: opens the stylist's link and sees "Your routine from <stylist>", with the note, the steps and the oil step if the routine includes the oil.
- Demo shortcuts on the summary and stylist screens let one person see both sides.
