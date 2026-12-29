# Wilderness Trail

A slow, first-person hunting game for the browser, set in a remote valley in 1908. You read tracks, wind and weather, and the animals remember you.

![A whitetail deer grazing in the meadow, with the player's bow in view](docs/images/deer.jpg)

| Camp at sunrise | The forest |
| --- | --- |
| ![A shelter and a small fire in tall grass](docs/images/camp.jpg) | ![A deer in a glade among tall pines](docs/images/forest.jpg) |

## The story so far

It is October 1908. You are Wren Halloran. Your brother Tom came to Carrow Valley to map it, and in August his letters stopped. You took the train to the end of the line and walked the last two days. His camp is still here, and so are his bow and his notebook.

Part one is in the game: an opening film, three of Tom's pages to find, and a closing film. The rest of the story comes in stage 6.

## What you can do now

- **Track** animals by their prints, droppings and blood, which fade with time and wash away in rain.
- **Stalk** them. They see, hear and smell you, so crouch, use cover and keep the wind in your face.
- **Shoot** a wooden bow, or save up for a scoped rifle. Where you hit decides how far the animal runs and what the pelt is worth.
- **Survive** a skunk's spray and a bear's charge, with 100 health and a few bandages.
- **Eat** what you hunt. Cook meat over your campfire, because hunger shakes your aim and makes your steps louder.
- **Camp** at night, sell your pelts to the trader who comes each morning, and carry on the next day. The hunt saves itself.
- **Explore** an open meadow and a pine forest, through sun, mist, rain and night.

## The animals

| Animal | How many | What to know | Pelt, before stars and size |
| --- | --- | --- | --- |
| Whitetail deer | 2 | Remembers where you scared it, and changes its habits | $5 |
| Black bear | 3, and a cub | Warns, bluffs, then charges. Stand still or back away slowly, and never run. The old one in the west remembers you | $10 |
| Rabbit | 6 | Freezes, then bolts in zigzags to tall grass | $0.50 |
| Squirrel | 9 | Runs up its pine and scolds, which alerts animals nearby | $0.30 |
| Skunk | 4 | Stamps, lifts its tail, then sprays. Animals smell you from much farther away for 4 minutes | $0.60 |

The cub cannot be hunted. Elk and wolves come next, in stage 4.

## Your first hunt

1. Read Tom's notebook beside the fire. The gold words at the top left always say what to do next, and the gold mark on the map shows where.
2. Look near the creek, on patches of short grass or under old bare pines.
3. Hold **F** to light up tracks nearby, and follow the freshest.
4. Crouch with **C** and come from downwind. The arrow at the bottom left shows the wind.
5. Get within 30 m of a deer, or 12 m of anything small. Aim just behind the front leg.
6. Read the blood. Bright with bubbles means the lungs, so it is close. Dark and steady means the liver, so wait before you follow.
7. Hold **E** to take the pelt and the meat, then carry them back to camp.
8. Press **E** beside the fire to cook the meat, and take it down before it burns. Hold **G** to eat.
9. Hold **E** beside the shelter to sleep and sell the pelt.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk |
| C | Crouch or stand |
| Shift | Run |
| Z or right mouse | Look closer, or through the rifle's scope |
| F | Hold for Tracking Focus |
| Left mouse or Space | Hold to draw the bow, let go to shoot |
| Q | Hold your breath while aiming, to steady it for 5 seconds |
| X | Lower the bow without shooting |
| 1 and 2 | Bow or rifle |
| R | Hold to load the rifle |
| M | Open or close the map |
| E | Read a page, pick up an arrow, cook at the fire, or hold to take a pelt, or to sleep beside the shelter |
| B | Stand still and hold to use a bandage |
| G | Stand still and hold to eat a cooked meal |
| Esc | Pause |
| T | Test panel: what an animal senses and remembers, with buttons to pick one and stand near it. **Keep this from play testers, because it gives the secret away** |

**Stalk test** in the menu is a shorter game: get within 10 m of one deer, with no weapon.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Then open the address it prints. `npm test` checks the rules, and `npm run build` makes the version that goes online.

If it feels slow, choose **Low** graphics in the menu. The number at the top right is the frame rate, and 60 is the target.

## Play it offline

`npm run offline` packs the whole game into one file, `offline/Wilderness-Trail.html`. Double-click it to play. It needs no internet, no install and no other files, so you can copy it to a USB stick or send it to a friend.

## Your hunt is saved

The game saves in your browser every 20 seconds, and when you pause, sleep, take a pelt or close the tab. The save stays in that one browser on that one computer. Clearing the browser's data erases it, and the offline file keeps its own. **New game** in the pause menu starts over.

## Stages

| Stage | What you can play | Status |
| --- | --- | --- |
| 0. Setup | The project, its tests and automatic checks | Done |
| 1. Stalk test | Sneaking up on one deer that remembers you | Built, play test still to run |
| 2. One full hunt | Tracking, bow, blood trail and pelt price | Built, play test still to run |
| 3. Finished forest | Five animals, rifle, rain, sound and camp | Built, play test still to run |
| 4. Living valley | Two regions of free hunting. **First public release** | Next |
| 5. Making things | Weapon building, home and wagon | |
| 6. Story | Town, people, four chapters, three endings | |
| 7. Strange tiers | Legendary, God, Ghost and other Extinct animals | |

- [Game design](docs/GAME_DESIGN.md): what the game is, with every rule and number
- [Build plan](docs/BUILD_PLAN.md): the order it is built in, and when each stage is finished

## Where things are

Made with [Three.js](https://threejs.org), TypeScript, Vite and Blender.

| Folder | What is in it |
| --- | --- |
| `src/rules` | How everything behaves. No graphics, so it can be tested quickly |
| `src/graphics` | Everything drawn in 3D |
| `src/settings` | `tuning.ts`, with almost every number to adjust |
| `src/sound` | Sound, all made by the game itself, with no sound files |
| `src/ui` | Menus and on-screen information |
| `src/models` | Models exported from Blender as `.glb` |
| `models` | The same models as `.blend` files, to open in Blender |
| `tools/models` | The script that builds the models |
| `tests` | Automatic checks, run on every pull request |
| `docs` | The game design, the build plan and the pictures on this page |

<details>
<summary>What each file in <code>src/rules</code> does</summary>

| File | What it decides |
| --- | --- |
| `world.ts` | Joins everything together and moves time forward |
| `animal.ts`, `species.ts` | What every animal shares, and the list of kinds |
| `deer.ts`, `bear.ts`, `rabbit.ts`, `squirrel.ts`, `skunk.ts` | What is special to each animal |
| `roamer.ts`, `hopper.ts` | The daily round that deer and bears share, and the hopping that rabbits and squirrels share |
| `senses.ts`, `memory.ts` | What animals notice, and what they remember |
| `residents.ts` | Which animal lives where |
| `meadow.ts`, `forest.ts` | The shape of the land |
| `weather.ts`, `wind.ts`, `clock.ts` | Rain and mist, wind, and the time of day |
| `story.ts` | Tom's pages, and what to do next |
| `quiet.ts` | When the birds stop singing |
| `signs.ts`, `focus.ts` | Tracks and blood, and Tracking Focus |
| `bow.ts`, `rifle.ts`, `body.ts` | The weapons, and where a shot hits |
| `pelt.ts`, `pack.ts` | Pelt stars and prices, and your money and pelts |
| `food.ts` | Meat, hunger, and what is cooking over the fire |
| `hunter.ts`, `health.ts`, `breath.ts` | How you move and how much noise you make, your health and bandages, and holding your breath |
| `save.ts` | Saving and opening a hunt |
| `maths.ts` | Small sums and repeatable random numbers |

</details>

## Change a model

Open a file from `models` in Blender, edit it, and export it over the matching file in `src/models` as glTF Binary. Turn normals off in the export settings, because the game shades every face flat. Keep the bone names, since the game moves the animals by them. `python tools/models/build.py` rebuilds every model from scratch and overwrites hand edits. Add a name, such as `rabbit`, to rebuild only that one.

## Put it online

The game is not online yet. To publish it, turn on GitHub Pages once, in **Settings > Pages > Source > GitHub Actions**. Anyone with the link can then play. After that, every merge to `main` updates the game at `https://sakthiq.github.io/Open-world-shooting-game/`.
