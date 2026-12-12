# Instructions for coding agents

This file is for any AI agent working in this repository (Claude, GitHub Copilot, OpenAI Dots or others). Read it before making changes. Humans should start with [README.md](README.md).

## What this project is

Strand Lab is a mobile web app that connects a salon client with her stylist before an appointment. The client describes her hair on real-time rendered hair and sends a summary. The stylist builds a routine from the salon's products and sends it back. The client then sees that routine, including steps where she practises applying hair oil or a scalp serum.

The app must never recommend products to the client by itself. The stylist's recommendation is her expertise and part of what the client pays for. The routine logic in `js/content.js` only fills in a starting template for the stylist to edit.

## Scope and safety

- Work only in this repository. Do not push to, deploy or edit any other repository, including the owner's site hub (`idealase/idealase.github.io`).
- Never push directly to `main`. `main` is the live site.
- Create a branch named `feat/…`, `fix/…`, `chore/…` or `docs/…`, open a pull request, and wait for CI to pass before merging. Use squash merges.
- If a request is ambiguous about which repository, branch or deployment it affects, ask before acting.

## Commands

```sh
npm ci
npm run serve      # http://localhost:4173
npm run stamp      # after changing any CSS or JS: update the content hashes in index.html
npm run check      # lint, types, HTML validation, hash check, budget, unit tests, Playwright tests
npm run test:unit  # physics and look tests in Node, a few seconds
npm run bench      # engine timings: run before and after any engine change
LOCAL_CHROME=/usr/bin/google-chrome npm test   # if the Playwright browser download is blocked
```

CI fails if `npm run stamp` was not run after a CSS or JS change.

## Keep the documentation current

Every pull request that changes behaviour, copy, structure or a decision must update the affected docs in the same pull request:

- [README.md](README.md) for what the app does and how to run it
- [docs/architecture.md](docs/architecture.md) for modules, data flow, the URL format and tests
- [docs/decisions.md](docs/decisions.md) for any decision made or reversed. Mark reversed decisions as superseded rather than deleting them.

Stale docs count as a defect. Check the docs before marking a pull request ready.

## Content rules

- Product names, directions, amounts and claims come only from kerastase.com.au. Record the source URL in `js/content.js`. If the official page gives no directions, say "follow the label". Never invent an amount or a time.
- Genesis is described as reducing hair fall from breakage. Never describe any product as growing hair.
- The project is independent. Name products descriptively and link to the official pages. Do not use the Kérastase logo, wordmark, product photography or replicas of its packaging.

## Engineering rules

- Static site with no build step. ES modules, readable CSS, no frameworks. Keep shipped HTML, JS and CSS under the 250 KB budget (`npm run budget`).
- Accessibility: every screen must pass axe with no serious or critical WCAG A or AA issues. Use real form controls under custom styling. Respect `prefers-reduced-motion`. Text colours come from `css/tokens.css`, which meet AA contrast.
- Tests that load the page should use `?tier=0&frames=N` so software WebGL on CI does not starve the page. Run axe with reduced motion so it never measures text mid-fade.
- The hair engine lives in `js/engine/`. It must not import anything from outside that folder, and other code imports it only through `js/engine/index.js`. ESLint enforces this. Bump `ENGINE_VERSION` and add a `js/engine/CHANGELOG.md` entry for any change to its API or look.
- Performance is a requirement. Run `npm run bench` before and after any engine change, on the same machine, and put both sets of numbers in the pull request. A physics step must stay under 2 ms (a unit test enforces it). Drawing must not get slower without a reason recorded in `docs/decisions.md`.
- The engine has no products in it. Substance behaviour and look come from `js/data/substances.js` through `setSubstance()`.
- The hair renderer has a lab page at `/lab/renderer.html` for visual work. Check rendering changes there with screenshots before and after.
- Golden images in `tests/golden.spec.js` guard the renderer's look. Never update them locally. If a change alters the hair on purpose, push a commit whose message contains `[update-goldens]` so CI regenerates them, then put the before and after images in the pull request.

## Writing and design rules

The owner rejects output that reads as generic AI work. Apply these to all copy, docs and visual design.

Writing:

- Open with plain, complete context: what it is, who it is for and why it matters. Assume the reader knows nothing.
- Use headings that say plainly what the section contains.
- No "Prepared by [name], [month year]" bylines or date lines under titles unless asked.
- Avoid semicolons joining clauses, em dashes, italic words for emphasis, metaphorical or mid-story subheadings, pronouns with no antecedent, sections ending on a one-line aphorism or staged contrast, groups of three used for rhythm, bold labels at the start of bullets, marketing language, foreign words used for flavour and poetic taglines.

Design:

- Avoid small uppercase letter-spaced labels above headings, headlines with some words in italics, italic serif display headlines, numbered section markers on content that is not a sequence, cream or beige backgrounds by default, decorative pull quotes, arrows on every button, cards with a thin border plus a wide soft shadow, heavily rounded cards and grids of identical cards.
- The visual identity (typefaces, palette, treatment of the hair stage) belongs to Emma, the project's designer. Do not redesign it without being asked.

References: Wikipedia's "Signs of AI writing" and Impeccable's catalogue of AI design tells (https://924b8765.impeccable-2rv.pages.dev/slop).
