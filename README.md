# Wilderness Trail

A slow, first-person hunting game for the browser, set in a remote valley in 1908. You read tracks, wind and weather, and the animals remember you.

- [Game design](docs/GAME_DESIGN.md): what the game is, with every rule and number
- [Build plan](docs/BUILD_PLAN.md): the order it is built in, and when each stage is finished

## Stages

| Stage | What you can play | Status |
| --- | --- | --- |
| 0. Setup | An empty scene, online at a link | Done |
| 1. Stalk test | Sneaking up on one deer that remembers you | Built, play test still to run |
| 2. One full hunt | Tracking, bow, blood trail and pelt price | Ready to play test |
| 3. Finished forest | Five animals, rifle, rain, sound and camp | Built, play test still to run |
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

## Play it offline

`npm run offline` packs the whole game into one file, `offline/Wilderness-Trail.html`. Double-click it to play. It needs no internet, no install and no other files, so you can copy it to a USB stick or send it to a friend.

## Your hunt is saved

The game saves in your browser every 20 seconds, and when you pause, sleep, take a pelt or close the tab. The save stays in that one browser on that one computer. Clearing the browser's data erases it, and the offline file keeps its own. **New game** in the pause menu starts over.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk |
| C | Crouch or stand |
| Shift | Run |
| Z or right mouse | Look closer, or through the rifle's scope |
| F | Hold for Tracking Focus |
| Left mouse or Space | Hold to draw the bow, let go to shoot |
| X | Lower the bow without shooting |
| 1 and 2 | Bow or rifle |
| R | Hold to load the rifle |
| E | Pick up an arrow, or hold to take a pelt, or to sleep beside the shelter |
| B | Stand still and hold to use a bandage |
| Esc | Pause |
| T | Test panel: what an animal senses and remembers, with buttons to pick one and stand near it. **Keep this from play testers, because it gives the secret away** |

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/rules` | How animals sense, move and remember. No graphics, so it can be tested quickly. `animal.ts` holds what every animal shares, `species.ts` lists the kinds, and `deer.ts`, `rabbit.ts`, `squirrel.ts`, `skunk.ts` and `bear.ts` hold what is special to each. `roamer.ts` is the daily round that the deer and bears share, `weather.ts` decides the rain and mist, `quiet.ts` decides when the birds stop singing, `health.ts` is your health, `pack.ts` is your money and pelts, `forest.ts` lays out the forest, `residents.ts` decides which animal lives where, and `save.ts` turns a hunt into text and back |
| `src/graphics` | Everything drawn in 3D |
| `src/settings` | `tuning.ts`, the one file with every number to adjust |
| `src/sound` | Sound, all made by the game itself, with no sound files. `voices.ts` holds the birds, owl, frogs, crickets and thunder |
| `src/ui` | Menus and on-screen information |
| `src/models` | Models exported from Blender as `.glb` |
| `models` | The same models as `.blend` files, to open in Blender |
| `tools/models` | The script that builds the models |
| `tests` | Automatic checks, run on every pull request |

## Change a model

Open a file from `models` in Blender, edit it, and export it over the matching file in `src/models` as glTF Binary. Turn normals off in the export settings, because the game shades every face flat. Keep the bone names, since the game moves the animals by them. `python tools/models/build.py` rebuilds every model from scratch and overwrites hand edits. Add a name, such as `rabbit`, to rebuild only that one.

## Put it online

Turn on GitHub Pages once, in **Settings > Pages > Source > GitHub Actions**. After that, every merge to `main` updates the game at `https://sakthiq.github.io/Open-world-shooting-game/`.
