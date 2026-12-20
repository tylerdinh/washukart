# WashU Kart

A kart racer around the Washington University in St. Louis campus.

An unofficial student project. Not affiliated with or endorsed by Washington University in St. Louis.

## Run it

It's a static site with no build step. three.js (r187, MIT licensed) is bundled in `src/vendor/` and mapped to `three` through an import map. Type is Fraunces and DM Sans, bundled in `src/fonts/` under the SIL Open Font License.

```sh
npm start   # serves on http://localhost:8000
npm test    # runs test/*.test.js
```

## Publishing

`.github/workflows/pages.yml` runs the tests, stamps local files with the commit so browsers never mix old and new versions (`scripts/stamp.js`), and deploys to GitHub Pages on every push to `main` or on demand from the Actions tab. In the repository settings, set Pages > Source to "GitHub Actions".

## Visitor stats

The page loads [GoatCounter](https://www.goatcounter.com) for cookieless, anonymous visitor counts, using the site code `washukart` (in `index.html`). Visits from localhost aren't counted. `track()` in `src/analytics.js` records anonymous events; none carries an identifier.

`scripts/goatcounter.js` reads the stats through the API (needs a `GOATCOUNTER_TOKEN` with read access to stats).
