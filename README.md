# MON64

A low-poly, N64-style creature-collecting RPG that runs entirely in your browser. You're a kid on an island crawling with creatures — catch them, build a team, and beat the Gym Leaders.

![Gameplay](docs/screenshots/gameplay.png)

## Play it

No build step, no dependencies:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

(Or serve the folder with any static file server — opening index.html directly may not work because the game uses ES modules.)

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | move |
| Enter / Z | confirm, advance dialogue |
| Esc | back / menu |

## What's in the game

- A 3D island overworld with towns, routes, and wild creatures in grass
- Turn-based creature battles with catching, type matchups, and shiny variants
- Gym Leaders to beat
- Procedural low-poly models and a chunky N64 aesthetic — everything is code, no external assets

## Tech

Vanilla JavaScript ES modules with Three.js (vendored in `vendor/`), no bundler. `node test-data.mjs` validates the game data; CI runs it plus syntax checks on every module.
