# Notes on Sharesome

What is specific to this app. The rules that all our forks share are in
[AGENTS.md](AGENTS.md).

- **Upstream:** [raucao/sharesome](https://github.com/raucao/sharesome)
- **Live site:** <https://sharesome.pondersource.com>, published on every push
  to `master` (`.github/workflows/pages.yml`)

## Checks

Use Node.js 22 and `npm ci`.

- `npm test`
- `npm run build`
- `npm --prefix acceptance test` for the browser tests, after
  `npm ci --prefix acceptance` and
  `npx --prefix acceptance playwright install chromium`. Most of them replace
  rs.js with [acceptance/rs-stub](acceptance/rs-stub/README.md);
  `remotestorage.spec.cjs` uses the real one with a local storage server.
