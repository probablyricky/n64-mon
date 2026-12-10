# MON64 (n64-mon)

Low-poly N64-style creature-collecting RPG for the browser. Vanilla ES modules, no build step; Three.js vendored in `vendor/`.

## Commands
- `node test-data.mjs` — data validation test (`npm test`)
- `node test-game.mjs`, `node test-catch.mjs`, `node test-audio.mjs` — other test suites
- Serve statically (e.g. `python3 -m http.server`) and open index.html — no bundler

## Conventions
- No npm dependencies: `package.json` exists only for scripts/metadata. Do not add dependencies; vendor anything unavoidable
- Do not edit `vendor/three.module.js`
