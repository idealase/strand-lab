# Strand Lab

An independent hair-ritual studio: tell it about your hair, get a salon-style ritual, and see the finish on real-time rendered hair. Not affiliated with Kérastase; product names are used descriptively and link to the official pages.

Live: https://idealase.github.io/strand-lab/ · Plan: [PLAN.md](PLAN.md)

## Develop

Static site, no build step.

```sh
npm ci
npm run serve        # http://localhost:4173
npm run check        # lint + HTML validation + payload budget + Playwright
```

If the Playwright browser download is blocked locally, point tests at an installed Chrome:
`LOCAL_CHROME=/usr/bin/google-chrome npm test`

## Workflow

- Branch from `main` (`feat/…`, `fix/…`, `chore/…`), open a PR.
- CI must pass: ESLint, html-validate, payload budget (250 KB JS+CSS), Playwright e2e on desktop Chromium, mobile Chromium and mobile WebKit, axe (no serious/critical WCAG A/AA issues).
- Playwright reports with screenshots are uploaded as a CI artifact on every run.
- `main` deploys to GitHub Pages.
