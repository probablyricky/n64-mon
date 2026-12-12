# MON64

*Made by Ricky and Devin*

A low-poly, N64-style creature-collecting RPG that runs entirely in the browser. Explore a dense little island, catch and evolve a team from 150 procedural species, beat three Gym Leaders, survive the Elite Four, and uncover the post-game legendaries.

![MON64 title screen](docs/screenshots/title.png)

## Screenshots

| Overworld | Turn-based battle |
| --- | --- |
| ![Exploring Mosstown with a follower creature](docs/screenshots/overworld.png) | ![A wild creature battle with the command menu open](docs/screenshots/battle.png) |

## Play it

No build step, no package install, no external game assets:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works. Opening `index.html` directly may not work because the game uses browser ES modules.

## How to play

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Enter / Z | Confirm, talk, advance dialogue |
| Esc / Enter in the overworld | Open the pause menu |
| X / Esc | Back out of menus |
| M | Mute or unmute audio |

Catch wild creatures in grass and around the island, manage your party from the pause menu, and fill the MONDEX. Your lead creature follows behind you in the overworld. Progress is saved locally in the browser.

## What's in the game

- A 3D island with towns, routes, forests, caves, graveyards, and a stadium endgame
- 150 procedurally generated creatures with type matchups, evolution stages, shiny variants, and a MONDEX
- Turn-based battles with catching, potions, switching, XP, and type-colored move feedback
- Three Gym Leaders, rival fights, Team Blight encounters, the Elite Four, and a champion battle
- Four post-game legendary encounters hidden around the island
- Procedural low-poly models, chunky pixelated rendering, synthesized chiptune music, and retro sound effects

## Tech

Vanilla JavaScript ES modules with Three.js vendored in `vendor/`. There is no bundler and there are no npm runtime dependencies; `package.json` only carries metadata and test scripts.

## Development

Run the data validation suite:

```bash
npm test
```

Additional module-level checks are available:

```bash
node test-game.mjs
node test-catch.mjs
node test-audio.mjs
```

CI runs the data validation test plus syntax checks on every JavaScript module.

## Support

This is a free project. If it made your day a little better, you can leave an optional tip on [Ko-fi](https://ko-fi.com/probablyricky).
