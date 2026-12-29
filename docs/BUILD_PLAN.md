# Wilderness Trail: build plan

Last updated: 23 December 2026

The game is built in eight stages, and each one ends with something you can play. The rules and numbers come from the [design draft](GAME_DESIGN.md). This plan covers the order of work and how to know each stage is finished.

## Stages at a glance

| Stage | You can play | Finished when | Size |
| --- | --- | --- | --- |
| 0. Setup | An empty scene, online at a link | A change goes live after merging | Small |
| 1. Stalk test | Sneaking up on one deer in a grey meadow | A tester notices the deer changed its habits, at 60 fps | Medium |
| 2. One full hunt | Track, shoot, follow blood, get a pelt price | A good and a bad shot feel clearly different | Medium |
| 3. First real slice | A finished forest with five animals | A stranger plays 15 minutes without help | Large |
| 4. Living valley | Free hunting across two regions | First public release | Large |
| 5. Making things | Weapon building, home, wagon | Two players build different weapons on purpose | Medium |
| 6. Story | Town, people, four chapters, three endings | The story can be finished from start to end | Very large |
| 7. Strange tiers | Legendary, God, Ghost, other Extinct animals | Every tier can be found and completed | Large |

Stage 4 is the main goal. Stages 5–7 are expansions, and only worth starting if people enjoy stage 4.

## How we work

**Tools:** Three.js with TypeScript and Vite for the game, Blender for models exported as `.glb`, and GitHub Pages for a free playable link.

**Three rules that keep the project manageable**

- **Rules stay separate from graphics.** Senses, memory, wind and prices run without any 3D. They can then be tested in seconds, and models can be swapped without breaking behaviour.
- **Numbers live in one settings file.** Changing how far a deer sees should never mean hunting through code.
- **Grey shapes first, models second.** A model is only made once the thing it represents is fun.

**The same cycle for every step**

1. Make a branch for one small step.
2. Build it, with automatic tests for any new rule.
3. Open a pull request with a short note on what to try.
4. You play it, then merge or ask for changes.

**At the end of each stage:** a fresh agent checks the build against the design, you play-test it, and the design draft is updated with any numbers that changed.

## Stage 0: setup

This stage makes every later one easier to test and share.

- [ ] Add the design draft, this plan and a proper README to the repo
- [ ] Create the project, with separate folders for rules, graphics, sound, settings and models
- [ ] Set up automatic tests that run on every pull request
- [ ] Publish the game to a link after each merge
- [ ] Show an empty scene with a frame-rate counter

**Finished when:** you merge a small change and see it at the link.

## Stage 1: the stalk test

This is the most important stage, because it proves or disproves the main idea. There is no weapon yet: the goal is to get close without being noticed.

| Step | Build | Check |
| --- | --- | --- |
| 1.1 | A 400 m meadow you can walk, crouch and run through | Speeds match the design |
| 1.2 | A full field of moving grass | 60 fps on your laptop. **Do not continue until this passes** |
| 1.3 | Fast day and night cycle, 8 minutes a day | Dawn, day, dusk and night are easy to tell apart |
| 1.4 | Wind that shifts, shown by grass, pollen and a small arrow | You can tell the direction with the arrow hidden |
| 1.5 | A grey deer walking between two creeks, two feeding spots and two beds | It completes its route for several days without getting stuck |
| 1.6 | Sight, hearing and smell, feeding one awareness score | At 30 m in the open it runs after about 6 seconds standing, 15 crouched |
| 1.7 | Calm, curious, alarmed and fleeing behaviour | You can read its mood from its body alone |
| 1.8 | Memory of where it was scared | One, two and three scares each change its route correctly |
| 1.9 | A hidden test panel showing awareness, scent and memories, plus time skip | Every rule can be watched as it happens |

**Models:** none. The deer is grey blocks with a head, ears and tail that move, because those show its mood.

**Play test:** ask three people to get within 10 m of the deer. Do not explain the memory. Afterwards, ask what they noticed about the deer.

**Finished when:** at least two of the three mention, without a hint, that it changed its habits, and it runs at 60 fps.

**If it fails:** make the change easier to see first, such as the deer stopping to stare at the place where it was scared. If that does not work, rethink the main idea before building more.

## Stage 2: one full hunt

This stage adds everything between finding a track and getting a price. The day returns to its normal 48 minutes.

| Step | Build | Check |
| --- | --- | --- |
| 2.1 | Footprints and droppings that fade with time | You can follow the deer without seeing it |
| 2.2 | Tracking Focus | It helps, but walking with it on wastes it |
| 2.3 | The wooden bow, with arrows that drop and drift | An arrow at 30 m drops about 1.5 m |
| 2.4 | Heart, lungs, liver, spine and muscle inside the deer | Each hit gives the result in the design |
| 2.5 | Blood trails that show what you hit | A tester can guess the hit from the blood |
| 2.6 | Harvesting, pelt stars and price | Split-Hoof’s two examples give $16.20 and $4.32 |

**Models:** the first real deer, with walk, graze, alert, run and fall animations, plus the bow and hands.

**Finished when:** a tester completes a hunt alone and can say why their pelt got its stars.

## Stage 3: the finished forest

This is the first stage that should look and sound like the real game.

1. **Forest:** ground, pines, fallen logs, a stream, rocks and dry brush that makes noise.
2. **Light and air:** golden mornings, fog, dark nights.
3. **Sound:** birds, wind, footsteps, and silence as a warning.
4. **Animals:** rabbit, squirrel, skunk and black bear join the deer.
5. **Danger:** the bear bluffs, then charges. Adds health, bandages and waking in camp.
6. **Rifle:** the scoped bolt-action, with a loud shot that empties the area.
7. **Rain:** quieter steps, shorter scent and tracks that wash away.
8. **Camp and saving:** a lean-to, a fire, sleep, and a save that survives closing the tab.

**Models:** four animals, about six tree and log shapes, rocks, plants, the rifle and the camp.

**Finished when:** someone who has never seen the game plays for 15 minutes without help and wants another hunt. It must still run at 60 fps and load in under 40 MB.

## Stage 4: living valley and first release

This stage turns one good hunt into a place worth returning to.

**4A. The valley**

1. The finished meadow, joined to the forest without a loading screen.
2. Elk and wolves, and herds that move together.
3. The remembered deer, elk, bears and wolves of both regions, with distant ones running as simple data.
4. Hunting pressure, population and four-day seasons.

**4B. Reasons to keep playing**

5. A trading post with prices, a camera and three rifles for sale.
6. The horse, and carrying heavy animals in several loads.
7. The journal, which records what you learn about each animal.
8. Unique and Rare animals.
9. Skills, Valley standing, photographs, callers and the spear.

**4C. Release**

- [ ] Short opening that teaches wind, tracks and the first shot
- [ ] Settings for graphics, sound, controls and text size
- [ ] A simulated full year, run automatically, to confirm no species dies out by itself
- [ ] Test in Chrome, Edge and Firefox, and on a weaker laptop
- [ ] A page with a trailer clip, screenshots and a feedback form

**Finished when:** the game is public and people outside your friends have played it. Then stop building for a while and read the feedback before choosing stage 5.

## Stages 5–7: expansions

These are planned lightly on purpose. Player feedback from stage 4 should shape the detail.

### Stage 5: making things

1. Materials and simple crafting: arrows, bandages, scent cover, clothing and traps.
2. Weapon wear and cleaning.
3. The weapon workbench: five part slots, six stats and a test range.
4. The remaining weapons.
5. Home stages 1–4, and the wagon to carry logs.

**Finished when:** two players build different weapons for different reasons, and no single build is best at everything.

### Stage 6: story

Part one was built early, after the first play test: the opening film, three of Tom’s pages and a closing film.

Build one chapter at a time and release each one. Do not wait for all four.

1. The town, its people and their daily routines.
2. Town and Ashdown standing, and clearing contracts.
3. Chapter 1, then Chapter 2 with the sled.
4. The marsh and canoe, then Carrow Ridge with the remaining animals.
5. Chapter 3 with the Carrow elk, Crane’s offer and the handcar.
6. Chapter 4 with the truck and the three endings.

**Finished when:** all three endings can be reached, and no choice leaves a player stuck.

### Stage 7: the strange tiers

1. One Legendary animal first, then the others and the hunting lodge.
2. Ghosts, which need sound and stillness more than new models.
3. The God tier, starting with the Antlered King.
4. The other Extinct animals. The mammoth comes last, because it is first to be cut.

**Finished when:** every tier can be found through clues in the world, without a guide.

## Risks and decisions

| Risk | When we find out | What we do |
| --- | --- | --- |
| Grass is too slow | Step 1.2 | Draw it to 40 m instead of 60, with fewer blades |
| Nobody notices the deer’s memory | End of stage 1 | Make reactions more visible, or rethink the idea |
| Four-legged animation looks wrong | Stage 2 | Start from a free rigged animal with a suitable licence |
| Stalking feels too hard or too slow | Stages 1–2 | Change the settings file, not the rules |
| The project grows too big | Any stage | Follow the cut list in the design draft |
| A lost save | Stage 3 | Backup file export, tested before release |

**Decisions needed from you**

- [x] **Before stage 3:** how harsh is survival? Cold and hunger slow you down, but do not kill you. Hunger is built.
- [ ] **Before stage 4:** can players shoot people? Suggested: no, weapons lower near people.
- [ ] **Before stage 6:** is Wren a fixed character? Suggested: yes, because the story depends on her brother.

There are no dates here, because nobody knows the working speed yet. After stage 1, use how long it really took to estimate stages 2–4.
