# Strand Lab

Strand Lab is a mobile web app that connects a salon client with her stylist before an appointment. It is a working prototype for salons that sell professional hair products, built first around a Kérastase salon.

The client describes her hair on real-time rendered hair that she can move and light, adds what she wants to change and how she looks after her hair now, and sends a summary to her stylist. The stylist opens the summary, builds a routine from the salon's products and sends it back under her own name. The client then sees that routine and can practise steps on the rendered hair: working oil through the lengths, or placing a scalp serum along partings, section by section.

The app does not recommend products to the client. The stylist keeps the expertise and the recommendation.

Live site: https://www.sandford.systems/strand-lab/

Strand Lab is an independent project and is not affiliated with Kérastase. Product names are used descriptively and link to kerastase.com.au.

## How it works

The same page serves three views, chosen by the link that opens it.

| View | Opened by | What happens |
| --- | --- | --- |
| Client brief | The site address | The client picks colour, pattern and thickness, one goal, her morning routine, heat styling, current products and a note. She sends the summary by share sheet or link. The last screen explains that her stylist will reply with a routine she can open and try in the app. |
| Stylist | The client's link (`?v=brief&…`) | The stylist sees the hair rendered from the client's answers and her summary. A routine is pre-filled from those answers and she can reorder, remove and add products, then add her name and a note. She sends a link back. |
| Client routine | The stylist's link (`?v=routine&…`) | The client sees "Your routine from [stylist]" with the note and the steps. If the routine includes the oil or the Genesis scalp serum, she can practise applying it on the rendered hair. |

Everything travels in the link. There is no server, database or account.

To see all three views on one device, use the "See what the stylist sees" and "See what the client receives" links at the bottom of the summary and stylist screens.

## Run it locally

Static site with no build step.

```sh
npm ci
npm run serve        # http://localhost:4173
npm run stamp        # after changing CSS or JS, update the content hashes in index.html
npm run check        # lint, HTML validation, hash check, payload budget and Playwright tests
```

If the Playwright browser download is blocked on your machine, point the tests at an installed Chrome:

```sh
LOCAL_CHROME=/usr/bin/google-chrome npm test
```

The hair renderer has its own test page at http://localhost:4173/lab/renderer.html with controls for shade, pattern, thickness and oil.

## Repository layout

| Path | Contents |
| --- | --- |
| `index.html` | Markup for every screen |
| `css/tokens.css` | Colours, type, spacing and motion, named to map onto Figma variables |
| `css/app.css` | Layout and components |
| `js/app.js` | Screen flow, state, links between client and stylist, routine builder |
| `js/content.js` | Products and directions sourced from kerastase.com.au, goals, and the stylist's starting template |
| `js/engine/` | The WebGL2 hair engine and its physics, used only through `js/engine/index.js` |
| `js/data/looks.js` | Shade, pattern and thickness presets for the engine |
| `js/data/substances.js` | How water and oil behave and look on the hair |
| `js/practice/` | Practice steps (oil, scalp serum) and their tools (palm, pipette) in `tools/` |
| `lab/renderer.html` | Test page for the hair engine |
| `tests/` | Playwright tests, and Node unit tests for the physics in `tests/unit/` |
| `scripts/` | Local server, asset hash stamping, payload budget check and the engine benchmark |
| `assets/` | Fonts (OFL licensed), the fallback image and the favicon |
| `docs/` | Architecture and decision log |

## Contributing

1. Branch from `main` with a name like `feat/…`, `fix/…`, `chore/…` or `docs/…`.
2. Open a pull request. The template lists the checks.
3. CI runs ESLint, HTML validation, a check that asset hashes are current, the 250 KB payload budget, and Playwright on desktop Chromium, mobile Chromium and mobile WebKit, including axe accessibility checks. It must pass before merging.
4. `main` deploys to GitHub Pages.

Update the docs in the same pull request as the change they describe. Coding agents should read [AGENTS.md](AGENTS.md) first.

## Further reading

- [docs/architecture.md](docs/architecture.md): how the app and renderer work, the link format and the tests
- [docs/decisions.md](docs/decisions.md): what was decided, when and why, including reversed decisions
- [docs/plans/practice-steps.md](docs/plans/practice-steps.md): the next feature, practice steps for every prescribed product, and the work to lock down the hair engine first
- [AGENTS.md](AGENTS.md): rules for coding agents, including writing and design rules
