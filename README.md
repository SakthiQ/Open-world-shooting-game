# Wilderness Trail

A slow, first-person hunting game for the browser, set in a remote valley in 1908. You read tracks, wind and weather, and the animals remember you.

- [Game design](docs/GAME_DESIGN.md): what the game is, with every rule and number
- [Build plan](docs/BUILD_PLAN.md): the order it is built in, and when each stage is finished

## Stages

| Stage | What you can play | Status |
| --- | --- | --- |
| 0. Setup | An empty scene, online at a link | Done |
| 1. Stalk test | Sneaking up on one deer that remembers you | Ready to play test |
| 2. One full hunt | Tracking, bow, blood trail and pelt price | |
| 3. Finished forest | Five animals, rifle, rain, sound and camp | |
| 4. Living valley | Two regions of free hunting. **First public release** | |
| 5. Making things | Weapon building, home and wagon | |
| 6. Story | Town, people, four chapters, three endings | |
| 7. Strange tiers | Legendary, God, Ghost and other Extinct animals | |

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Then open the address it prints. `npm test` checks the rules, and `npm run build` makes the version that goes online.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk |
| C | Crouch or stand |
| Shift | Run |
| Z or right mouse | Look closer |
| Esc | Pause |
| T | Test panel: what the deer senses and remembers. **Keep this from play testers, because it gives the secret away** |

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/rules` | How animals sense, move and remember. No graphics, so it can be tested quickly |
| `src/graphics` | Everything drawn in 3D |
| `src/settings` | `tuning.ts`, the one file with every number to adjust |
| `src/sound` | Sound |
| `src/ui` | Menus and on-screen information |
| `public/models` | Models exported from Blender as `.glb` |
| `tests` | Automatic checks, run on every pull request |

## Put it online

Turn on GitHub Pages once, in **Settings > Pages > Source > GitHub Actions**. After that, every merge to `main` updates the game at `https://sakthiq.github.io/Open-world-shooting-game/`.
