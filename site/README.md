# Storefront Microservices — interactive docs site

A standalone React + TypeScript + Vite site that documents the real repository:
architecture, technologies, engineering challenges, observability, test and load
evidence, and clearly separated future work. English UI with an Arabic RTL toggle.

All numbers and events come from the repository's code, tests, CI runs and k6
runs. Do not add claims that the project does not demonstrate.

## Develop

```bash
cd site
npm install
npm run dev
```

## Build

```bash
npm run build      # static output in site/dist
npm run preview    # serve the production build locally
```

The Vite `base` is relative (`./`), so the static output works from any path,
including a GitHub Pages project site.

## Deploy to GitHub Pages

1. Push the repository with the `site/` folder and
   `.github/workflows/site-pages.yml`.
2. In GitHub: Settings → Pages → Source → **GitHub Actions**.
3. The workflow builds `site/` and publishes `site/dist` on pushes that touch
   `site/**`, or manually via *Run workflow*.

The published URL is `https://<owner>.github.io/<repository>/`.

## Editing content

- All copy (English + Arabic) lives in `src/content.ts`. Keep both languages
  updated together.
- Section components are in `src/components/`; shared motion helpers and the
  animated counter are in `components/common.tsx`.
- The dark visual system, responsive breakpoints and RTL adjustments are in
  `src/styles.css`.
- Reduced-motion preferences are respected for reveals, diagrams and counters
  where applicable.

## Accuracy rules

- Update numbers only from real test/CI/k6 output.
- Never include secrets, tokens, private keys or environment values.
- The site does not call the backend; it is fully static.
