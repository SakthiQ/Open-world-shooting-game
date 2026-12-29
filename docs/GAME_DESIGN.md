# Wilderness Trail: game design draft

Last updated: 23 December 2026

## Vision

You are a tracker in a remote valley in 1908, the last years before rail and logging reach it. You read the land, hunt with care, and decide what the valley becomes.

**The hook: the valley remembers.** The valley holds about 120 large animals. Forty are remembered individuals, each with an age, a temperament, a daily route and a memory of you. Spook a buck at the creek twice and he comes there only at night.

This draft assumes:

- **Camera:** first-person, for aiming and reading tracks.
- **Platform:** desktop browser, single-player, with Three.js and Blender models.
- **Tone:** grounded and slow. The strange animals are rare enough to be doubted.
- **Length:** a 9–11 hour story, with free hunting after it.

## Setting and story

The game runs from autumn 1908 to summer 1909. That date lets old and new share one valley: stone tools in the caves, muzzle-loaders on cabin walls, modern rifles in the store, and the first motor truck on the road.

**Premise.** Wren Halloran returns to Carrow Valley after her brother Tom, a surveyor, disappears. His last notebook describes animals that should not exist. Ashdown Timber & Rail wants the notebook, because Dr. Bell is petitioning Washington to make the valley a wildlife reserve. Tom’s proof would win it and stop the railway.

| Chapter | Season | What happens | What it teaches |
| --- | --- | --- | --- |
| 1. Cold Camp | Autumn | Wren reopens Tom’s camp and hunts to get through the first frost | Tracking, wind, clean shots |
| 2. The Hungry Months | Winter | Food runs short, wolves close in, and the town needs meat | Survival, predators, trade |
| 3. Survey Lines | Spring | Wren first sees the Carrow elk, a herd believed extinct. Silas Crane offers $300 for a body, just as the town runs out of medicine | Consequences, rare animals |
| 4. What Remains | Summer | Wren finds Tom’s last camp and chooses what to do with his proof | Everything together |

**Time.** Each chapter has 4–5 playable days, then the story jumps to the next season. At each jump, hunting pressure resets and animal numbers recover. Sleeping skips up to 8 hours, once a day, and that time counts for everything in the valley. In free hunting, with or without the story, the season changes every four days, with the same effects as a story jump.

In this document, seconds and minutes are real time. Hours and days are game time.

**Endings follow how you hunted, plus one final choice. The game checks them in this order and uses the first that fits:**

1. **Company:** at any point you sold the proof or a body to Crane. The railway arrives, and the epilogue is rich and quiet.
2. **Keeper:** you have a photograph of the Carrow elk, Valley standing of +30 or more, never shot a Carrow elk, and did not burn the notebook. The reserve is granted.
3. **Vanished:** anything else, including burning the notebook or shooting an elk without selling it. Nobody believes the stories, and the valley’s fate is left open.

## World and people

The valley is one seamless map of about 3 × 3 km. It is small enough to know by heart, with five regions that each change how you hunt.

| Region | Feel | Main animals | Hunting challenge |
| --- | --- | --- | --- |
| Timberline Forest | Dark pines, fallen logs, streams | Whitetail deer, rabbit, squirrel, skunk, black bear, wolves | Short sightlines, noisy ground |
| Heartland Meadows | Tall grass, open sky | Elk, whitetail deer, rabbit | Little cover except tall grass, long shots |
| Misty Marsh | Reeds, mud, slow water | Ducks, beaver, moose | Fog, deep footing |
| Carrow Ridge | Snow, cliffs, caves | Bighorn sheep, cougar, grizzly, wolverine, the hidden bison herd | Cold, swirling wind |
| Halloran’s Ford | A town of about 15 people | Dogs, horses, crows | Your reputation |

**The people.** Six have full stories. The rest have a job, a daily routine and an opinion of you.

| Person | Role | Wants | Gives you |
| --- | --- | --- | --- |
| Wren Halloran | You | The truth about Tom | – |
| Odell Pruitt | Old trapper, losing his sight | Someone to pass his craft to | Tracking lessons, old weapons |
| Ines Varga | Gunsmith | To build one perfect rifle | Weapon parts and workbench |
| Dr. Amara Bell | Naturalist | Living proof, not pelts | Camera, pay for sightings |
| Silas Crane | Ashdown’s agent | The notebook | High pay with a cost |
| Junie Marsh | Storekeeper’s daughter, 12 | Stories from the wild | Rumours that start hunts |

**Living details that need no quest marker:**

- Crows circle a carcass, so you can find a kill, or a predator, from far away.
- Townsfolk mention what you did: “Heard you left an elk to rot.”
- Ashdown’s survey stakes creep further into the forest each day. You can pull them out.
- Abandoned camps tell small stories through objects alone.
- Strangers appear on the trail: a lost child, a snared dog, a hunter who wants to bet on a shot.

## Game logic

Every hunt follows one loop: **scout → track → stalk → shoot → recover → use or sell → upgrade.** Each step can fail without ending the hunt.

### How animals sense you

Each animal holds an awareness score from 0 to 100, fed by three senses. It always falls by 2 per second, except while fleeing, so slow gains can be outwaited.

| Sense | Adds to awareness | Changed by |
| --- | --- | --- |
| Sight | +15 per second within 40 m, +8 from 40 to 100 m, +5 from 100 to 250 m | See the sight rules below |
| Hearing | +20 per second inside the noise distance | Rain halves the distance; dry brush doubles it |
| Smell | +60 per breath, one breath every 4 seconds | Halved in the farther half of the scent’s reach; birds do not smell you |
| Gunshot | +90 within 300 m, +40 from 300 to 600 m | Nothing |

**Sight rules**

- **Facing:** animals see all around except a 60° blind area directly behind them.
- **Crouching:** halves the gain. Crouch-walking in tall grass cuts it to a quarter.
- **Hidden:** no gain while you are still in tall grass or behind solid cover.
- **Night:** all three distances are halved.
- **Fog:** nothing is seen beyond 40 m.

In the open at 30 m, a standing hunter has about 6 seconds before the animal runs. A crouched hunter has about 15, and one creeping through tall grass has about 48.

Smell is the strongest sense: two close breaths make any ordinary mammal run.

### What animals do

| State | Starts when | Behaviour | Leads to |
| --- | --- | --- | --- |
| Calm | Awareness under 30 | Feeds, drinks, rests on its route | Curious |
| Curious | 30–59 | Head up, ears turning, sniffs | Calm or Alarmed |
| Alarmed | 60–84 | Stamps, calls, warns the herd | Calm, Fleeing or Defending |
| Fleeing | 85 or more | Runs to cover and holds at 85 for 2.5 game hours (5 minutes), then drops to 40 | Curious |
| Defending | Cornered, wounded or with young | Bluffs first, then charges | Fleeing or attack |
| Wounded | Hit but alive | Runs, leaves blood, beds down | Death or recovery |

Each individual adds its own temperament: bold, nervous, clever or aggressive. Clever animals circle back to watch their own trail.

### What animals remember

This is the rule behind “the valley remembers.” Each of the 40 individuals stores up to three places where it was scared, what scared it, and how many times. A scare means its awareness reached 85 or it was hit. A place is a 40 m circle around where it stood. If it was travelling, the scare counts against the place it was heading to. A fourth place replaces the oldest.

| Scares at one place | What the animal does there |
| --- | --- |
| 1 | Stops and checks before entering |
| 2 | Visits only at night, and uses its backup place by day |
| 3 | Stops coming, and uses its backup place day and night |

- **Backup places.** Every individual has two places each for water, food and bed, more than 80 m apart. If both of one kind reach three scares, it moves to another region. Where there is no other region, it uses the less-scared one, at night only. Beds are the exception: an animal always rests by day, in whichever bed has fewer scares.
- **What scared it matters.** After a scent scare it approaches from downwind. After a gunshot it avoids open ground.
- **A wounded survivor** reacts to you from twice the usual distance, up to 300 m.
- **Forgetting:** each place loses one scare after three days in a row without that animal being scared anywhere. Each further scare needs another three days. Season jumps do not count as quiet days.
- **You can see it working.** The journal records each change: “Split-Hoof no longer drinks at the creek by day.”

### Hunting pressure

Each region tracks pressure from 0 to 100.

- **Rises:** gunshot +8, varmint rifle shot +3, bow shot +2, large kill +10, small kill +2, spooked herd +5.
- **Falls:** 10 per day.
- **Above 60:** every animal in the region becomes nocturnal, not just those you scared.
- **Above 85:** herds leave for another region, and return once pressure falls below 50.

At each season jump, a species above 40% of its natural number grows by a quarter, rounded up, to no more than that number. At 40% or below it gains only one animal. If you kill the last one, that species is gone from your valley. When a remembered individual dies, a herd member grows into its place at the next jump. In winter, bears are asleep in dens.

### Predators

A carcass left for more than 10 minutes draws predators, and faster at dusk. Every species warns you first:

- **Wolves** circle and test you from several sides.
- **Cougars** stalk in silence, and the birds stop singing.
- **Grizzlies** huff and bluff-charge.

You can stand your ground, fire a warning shot, give up the meat, or back away.

### Your health

You have 100 health. Bandages restore 30, and a night’s sleep restores all of it.

| Attack | Damage |
| --- | --- |
| Wolf bite | 15 |
| Black bear swipe | 35 |
| Cougar pounce | 40 |
| Grizzly charge | 60 |

At zero you wake in camp the next morning. You lose the day and any meat or pelts you were carrying, but keep your weapons and money. The save continues, so one bad fight never ends the game.

## Game physics

Physics is simplified, but consistent enough that players can learn it and trust it. All numbers are starting values to tune in play.

### Projectiles

Arrows and bullets are real moving objects, not instant hits. Gravity, wind and slowing all act on them. Drop below ignores air drag.

| Weapon | Speed | Practical range | Flight time | Drop at that range |
| --- | --- | --- | --- | --- |
| Thrown spear | 20 m/s | 15 m | 0.75 s | 2.8 m |
| Bow | 55 m/s | 30 m | 0.55 s | 1.5 m |
| Flintlock | 400 m/s | 80 m | 0.20 s | 0.2 m |
| Bolt-action rifle | 800 m/s | 150 m | 0.19 s | 0.2 m |

Sights are pre-set for a middle distance, so players only correct for shots beyond it. Animals can also move during the flight, which is why bows need patience.

### Hits

Each animal has simple shapes inside its body for heart, lungs, liver, spine and muscle. The projectile travels through them in order. Whether it reaches the vital organs depends on its power class, explained under Weapons.

| Hit | Result | Blood sign |
| --- | --- | --- |
| Heart | Falls within 50 m | Heavy, dark red |
| Lungs | Falls within 120 m | Bright and frothy |
| Liver | Dies after 4 minutes; follow within 2 and it runs another 150 m | Dark, steady drops |
| Spine | Drops at once, but needs a finishing shot | Little, all in one place |
| Muscle | Survives 4 times in 5, rolled once per animal, not per hit. Survivors are far warier of you; the rest die after 10 minutes | Sparse, then stops |

### Wind and scent

Wind has a direction and strength that shift slowly, then swirl near cliffs and in valleys. Your scent spreads downwind in a cone 45° wide. With no wind, it forms a 40 m circle around you.

- **Scent reach:** 40 m plus 12 m for each 1 m/s of wind. A 5 m/s breeze carries it 100 m.
- **Rain:** cuts the reach to 40%.
- **Reading it:** grass, smoke, drifting pollen and a pinch of dust, with a small optional HUD arrow.

### Movement and noise

| Action | Heard from |
| --- | --- |
| Standing still | 0 m |
| Crouch-walking | 8 m |
| Walking | 25 m |
| Running | 80 m |
| Bow shot | 15 m |
| Gunshot | 600 m |

Dry brush doubles footstep noise, and rain halves it. Walking or running over brush also cracks a branch every 4 metres, heard from 60 metres. Crouching never cracks one. Carried weight slows you, tires you and deepens your own tracks.

### Tracks and weather

Ground type decides how clear a track is, and weather decides how long it lasts.

| Ground | Dry weather | Rain |
| --- | --- | --- |
| Mud | 48 hours | 4 hours |
| Snow | 24 hours | 1 hour |
| Forest floor | 12 hours | 1 hour |
| Rock | Scuffs only | None |

One game day lasts 48 minutes, so one game hour is 2 minutes. Holding the Tracking Focus key highlights signs within 10 m. It drains fastest while you move, so players stop and look.

### Starting values

| Item | Value |
| --- | --- |
| Your speed | Crouch 1.2 m/s, walk 1.8 m/s, run 5 m/s; walking with a load 1.4 m/s |
| Animal speed | Walk 1.3 m/s, flee 14 m/s. Your horse: walk 2.5 m/s, gallop 10 m/s |
| Tracking Focus | Lasts 10 seconds moving or 40 standing still; refills in 20 |
| Wounded animal counts as lost | Not recovered within 15 minutes, or you leave the region or sleep |
| Carcass counts as wasted | Less than half its loads collected within 24 game hours; hung meat counts only once collected |
| Unnoticed | The animal’s awareness stays under 30 |
| Fully used | Every load is collected |

## Animals

There are eight tiers. The first four are hunted for food and trade. From Legendary upward, each tier changes the rules instead of just adding health.

| Tier | What it is | Examples | How you meet it | Reward |
| --- | --- | --- | --- | --- |
| 1. Common | Small, plentiful | Rabbit, squirrel, duck, skunk, beaver | Everywhere | Food, small pelts, feathers |
| 2. Base | The core large game | Whitetail deer, elk, moose, bighorn, bears, wolf, cougar | Tracks and daily routes | Meat, hides, antler |
| 3. Unique | A named individual with its own habits | Split-Hoof, a deer who walks in streams to hide his trail | Journal clues over several days | 2× value, a story |
| 4. Rare | Unusual colouring or a scarce species | White elk, wolverine, a last hidden herd of bison | Certain weather, season or hour | 3× value, special materials |
| 5. Legendary | One per region, old and very clever | Old Granite, a grizzly carrying six bullets | A multi-stage hunt | A one-off weapon part |
| 6. God | A guardian that shapes its region | The Antlered King, whose herd moves the weather | Valley standing +40 or more, and pressure under 30 in its region | A blessing, never a pelt |
| 7. Ghost | Something that leaves no tracks or scent | The Pale Pack, wolves seen only in fog | Fog, midnight, a place where something died | Leads to secrets |
| 8. Extinct | Believed gone from the wild | The Carrow elk, wild passenger pigeons, a mammoth in the high ice | Tom’s notebook, late story | Proof, and the ending |

### How the rabbit behaves

Four rabbits live in the meadow. Each has two lawns, where it nibbles the grass short, and a patch of tall grass where it rests from 9:30 to 15:30. It feeds in short hops, sits up when it notices something, thumps once and presses itself flat when alarmed, then bolts in zigzags to tall grass. It never remembers you.

| Item | Rabbit | Deer |
| --- | --- | --- |
| Sees and smells you from | 40% of the usual distance | The usual distance |
| Hopping or walking speed | 1.5 m/s | 1.3 m/s |
| Fleeing speed | 11 m/s, swerving 48° either way | 14 m/s, straight |
| Stays hidden | 0.7 game hours | 2.5 game hours |
| Runs and lives after a wound | A quarter as far and as long | See Hits |
| Survives a muscle hit | 3 times in 10 | 4 times in 5 |
| Size | × 0.9 to 1.2 | × 0.9 to 1.2 |

### How the squirrel behaves

Five squirrels live in the meadow, each in its own old pine with a bare trunk and brown needles underneath. By day it forages under the tree in short hops, and goes up for a rest now and then. It sleeps in the tree at night, and never remembers you.

Scared, it runs up the trunk, comes round to your side and scolds you. Every other kind of animal within 60 m hears it and looks up, but does not run. If you come within 6 m, or an arrow lands close by, it climbs out of sight. A hit on the trunk drops it to the ground, unless it survives a muscle hit.

| Item | Squirrel |
| --- | --- |
| Sees you from, smells you from | 35% and 30% of the usual distance |
| Running and climbing speed | 7 m/s and 3.4 m/s |
| Scolds from | 2.7 m up, every 1.7 seconds for 25 seconds |
| Comes down after | 0.4 game hours, or 12 seconds after it last noticed you if that is later |
| Runs and lives after a wound | A fifth as far and as long as a deer |
| Survives a muscle hit | 1 time in 4 |
| Size | × 0.9 to 1.1 |

### How the skunk behaves

Three skunks live in the meadow. Each digs for grubs in two patches of torn-up earth, from 16:30 to 9:00, and sleeps the rest of the day beside a rock. Noticing you never makes it run, and it never remembers you.

If you come too close it warns you, always in this order and never skipping a step:

| Warning | When you are within | Lasts at least |
| --- | --- | --- |
| Stamps its front feet | 8 m | 2.5 seconds |
| Turns its back and lifts its tail | 6 m | 2.5 seconds |
| Takes aim, then sprays | 4.5 m | 0.9 seconds |

Backing away even at a crouch is always quick enough. It settles down once you have been 1 m beyond the distance for 2 seconds, and cannot spray again for 90 seconds.

Spray does no damage. Animals smell you from three times as far, fading back to normal over 4 real minutes, or 2 game hours. The screen shows the distance and the time left.

| Item | Skunk |
| --- | --- |
| Sees and smells you from | 30% of the usual distance |
| Walking and fleeing speed | 0.9 m/s and 2.6 m/s |
| Runs and lives after a wound | A quarter as far and as long as a deer |
| Survives a muscle hit | 35 times in 100 |
| Size | × 0.9 to 1.2 |


### How the bear behaves

Two bears live around the meadow. An old bear in the west remembers where you scared it, as 3 of the valley's 8 do. A mother with one cub lives in the far east, and she does not. Each walks between berry bushes, water and thickets, and all start more than 100 metres from you.

A bear that notices you from a distance runs. It stands its ground when you are close, when it is wounded, or when you are near its cub. Then it goes through these steps:

1. **Warning.** It stands up and huffs for 3 seconds.
2. **Bluff.** It rushes at you and stops 4 metres short.
3. **Watching.** Stand still or back away slowly and its temper cools until it leaves. Run, or walk at it, and its temper rises.
4. **Charge.** At full temper it roars and charges. A dash to the side at the last moment dodges the swipe.

The shoulder bone stops an arrow, so aim just behind the front leg. Arrows pass by the cub, so it cannot be hunted.

At zero health you wake at 5:30 the next morning with full health. You lose the pelts you were carrying. You keep your weapons, your saved money and everything the animals remember.

| Item | Bear |
| --- | --- |
| Stands its ground within | 11 m, 28 m from a mother with her cub, 22 m when wounded |
| Speed: running, bluffing, charging | 10, 8 and 9.5 m/s |
| Temper at the start, out of 100 | 40 cornered, 55 with a cub, 60 wounded |
| Temper each second | Falls 13 if you are still or backing away, rises 75 if you run, rises 45 if you walk at it |
| Swipes before it leaves | 1 cornered, 2 with a cub or wounded |
| Swipe reach | 2.2 m |
| Leaves you alone afterward for | 40 seconds, unless you come within 5 m |
| Hides after a scare | 1.5 hours |
| Size | Old bear 1.0 to 1.3, mother 0.86 to 0.98 |
| Bandages | 3 to start each day, 3 seconds standing still for each |

### Holding your breath, and where shots land

| Rule | Number |
| --- | --- |
| Aim wander while holding your breath | 20% of usual, after about a third of a second |
| How long you can hold it | 5 seconds, and 7 to fill up again |
| If you hold it to the very end | You gasp, and the aim wanders 1.8 times as far, settling over 2.5 seconds |

It works with a drawn bow or through the scope, but not while running. Shots throw up chips and dust from rock, wood and earth, and splash in water. On rock they also strike sparks. Pale ribbons in the air run the way the wind blows, and so does your scent.

### Rain

Rain falls on most days, but only about a seventh of the time. Most showers last 1 to 5 game hours, which is 2 to 10 real minutes. Clouds gather first, so you can see one coming. The first morning is always dry.

| In full rain | Compared with dry weather |
| --- | --- |
| Heard from | Half as far. A gunshot is still heard as far as ever |
| Smelled from | 40% as far |
| Tracks, blood and droppings | Fade 12 times faster |
| Birds | Silent |

Rain is the time to get close, and the wrong time to follow a wounded animal slowly.

### The forest

The forest is a circle 320 metres across, joined to the north side of the meadow. You walk in without a loading screen.

| What is there | Amount |
| --- | --- |
| Tall pines, young firs | About 490 and 440 |
| Fallen logs, which nobody can step over | 26 |
| Dry brush | About a third of the ground |
| Tall ferns, which hide you like tall grass | About a quarter of the ground |
| Trails, always clear and quiet | 3 |
| Glades for feeding | 3 large, and small ones for the rabbits and the skunk |

Nothing sees through more than 55 metres of trees, so stalks start close. It is home to one deer that remembers you, one bear that does not, two rabbits, four squirrels and a skunk. When frightened, they hide in rings of young firs inside the forest.

### Camp, sleep and saving

Your camp is a pine-branch shelter and a fire, south-east in the meadow. You start there, and wake there after sleeping or being beaten. The screen always shows how far away it is, and in which direction.

Hold the use key beside the shelter to sleep until 5:30. Your pelts are sold, your health is full, and you have at least 10 arrows and 3 bandages. You cannot sleep with an angry bear within 60 metres. Pelts and food are lost if you are beaten. Food is not sold, so you keep it when you sleep.

### Meat, hunger and cooking

Meat comes with the pelt. You hang it over the campfire, wait, take it down, and eat it wherever you like. Hunger makes hunting harder, but it never kills you.

| Rule | Number |
| --- | --- |
| Meals from one of the usual size | Bear 14, deer 9, rabbit 2, squirrel 1, skunk 1. Bigger animals give more |
| Meat still good after 3, 2 or 1 stars | 100%, 75%, 50%, and never less than one meal |
| Food at the start | 80 of 100 |
| Used in a game hour | 4 awake, 2 asleep |
| One cooked meal | Gives back 25, after standing still for 2.5 seconds |
| Hungry | Below 40. The effects grow until nothing is left |
| With nothing left | Aim wanders 2.2 times as far, steps are heard from 1.5 times as far, and health falls by 10 an hour, but never below 40 |
| You can carry | 12 meals, counting any on the fire |
| Over the fire | 4 meals at a time. Cooked after 0.3 game hours (36 seconds), burned away after 2 (4 minutes) |
| Keeps for | Raw, 24 game hours from the animal's death. Cooked, 72 from the fire |
| If a bear beats you | All meat is lost, but you wake with at least 40 food |

Meat left behind does nothing yet. Later it will draw crows and bears.

The same meadow carries on overnight. Animals keep their memories, and wounds they were going to survive are mended. Any animal that died, or was dying, is replaced by a new one that has never met you. This stands in for the seasons and herds of the living valley.

Saving keeps the exact moment, including every animal, track and arrow. There is one hunt at a time.

### Species values

Size class decides which weapon suits an animal. Base value feeds the pelt price. Remembered animals are the ones that store memories of you.

| Species | Usual tier | Size class | Base value | Natural number | Of these, remembered | Loads to carry |
| --- | --- | --- | --- | --- | --- | --- |
| Squirrel | Common | 1 | $0.30 | Plentiful | 0 | Pocket |
| Duck | Common | 1 | $0.40 | Plentiful | 0 | Pocket |
| Rabbit | Common | 1 | $0.50 | Plentiful | 0 | Pocket |
| Skunk | Common | 1 | $0.60 | Plentiful | 0 | Pocket |
| Beaver | Common | 2 | $4 | Plentiful | 0 | Pocket |
| Whitetail deer | Base | 2 | $5 | 38 | 14 | 1 |
| Bighorn sheep | Base | 2 | $8 | 16 | 4 | 1 |
| Wolverine | Rare | 2 | $9 | 2 | 0 | 1 |
| Wolf | Base | 3 | $7 | 10 | 3 | 1 |
| Black bear | Base | 3 | $10 | 8 | 3 | 2 |
| Cougar | Base | 3 | $12 | 4 | 2 | 1 |
| Elk | Base | 4 | $9 | 24 | 8 | 4 |
| Moose | Base | 4 | $12 | 8 | 3 | 5 |
| Grizzly | Base | 5 | $16 | 3 | 1 | 5 |
| Bison | Rare | 5 | $18 | 7 | 2 | 6 |

The large animals total 120, of which 40 are remembered. Only 10 of those 40 are Unique: they have names and earn the Unique bonus. The other 30 have memories but count as their usual tier. Legendary, God, Ghost and Extinct animals are extra.

In every rule, “small” means the Common tier and “large” means everything else.

**Large animals are quartered where they fall.** The pelt comes with the first load. Meat hung in a tree is safe from predators for 24 game hours, so you can make several trips. On foot, that is enough to save an elk from waste up to about 1,400 m from camp, or a moose up to about 850 m.

**Rules for the top tiers**

- **God:** weapons do not work on it. You approach unarmed with the wind at your back, because it must smell you and stay calm. For a guardian, your scent lowers awareness instead of raising it. Running or carrying a weapon makes it leave. Its blessing is unique: the Antlered King lets you call fog once a day.
- **Ghost:** Tracking Focus goes blind near it. You follow sound and frightened animals instead. Shooting makes it vanish and adds 20 pressure to the region.
- **Extinct:** you can shoot it, and the game never stops you. Crane pays $300 for a Carrow elk, more than anything else in the game. Shooting one scatters the herd for good and closes the Keeper ending: a body proves the elk lived, but leaves nothing to protect. A photograph proves it and keeps them alive.

That last choice is the heart of the game: the rarest thing in the valley is worth most if you leave it alive.

The guardians are invented for this world, not borrowed from any real people’s beliefs.

## Weapons

Weapons run from the first spear to the rifles of 1908. Newer usually means longer range, not simply better: stone weapons, bows and the crossbow are quiet, cheap and gentle on pelts.

| Era | Weapon | Power class | Speed | Range | Strength | Weakness |
| --- | --- | --- | --- | --- | --- | --- |
| Stone | Sling | 1 | 30 m/s | 20 m | Endless ammunition | Small game only |
| Stone | Spear | 2 | 20 m/s | 15 m | Free to make; stops a charge | Must ambush |
| Stone | Spear-thrower | 3 | 30 m/s | 25 m | More reach than a spear | Slow, needs open space |
| Ancient | Wooden bow | 2 | 55 m/s | 30 m | Silent, reusable arrows | Needs a close stalk |
| Ancient | Recurve bow | 3 | 65 m/s | 40 m | Faster arrow | Hard to hold drawn |
| Medieval | Crossbow | 3 | 90 m/s | 50 m | Stays drawn, steady | Slow reload |
| 1700s | Flintlock | 4 | 400 m/s | 80 m | Heavy ball | Misfires in rain, smoke |
| 1800s | Percussion rifle | 4 | 450 m/s | 110 m | Reliable, accurate | One shot |
| 1870s | Heavy single-shot | 5 | 420 m/s | 130 m | Stops a grizzly | Loud, ruins small pelts |
| 1890s | Lever-action | 4 | 600 m/s | 100 m | Fast follow-up shots | Heavy ammunition use |
| 1890s | Varmint rifle | 1 | 380 m/s | 75 m | Small, clean hole | Useless on big game |
| 1900s | Scoped bolt-action | 3 | 800 m/s | 150 m | Precision | Costly, poor against grizzly |

**How you find them:** you start with Tom’s wooden bow, 10 arrows and $5, and you already know how to make a spear. The sling and spear-thrower are learned from cave drawings. Odell passes on the recurve bow, the crossbow and the muzzle-loaders. Rifles are sold at the trading post, and later by Ines, who also helps you build your own.

**The spear’s special use.** Planted against a charging animal, it stops any charge from size class 3 or below and halves the damage from anything larger. No other weapon can do this.

**Wrong weapon, ruined pelt.** Compare the weapon’s power class with the animal’s size class.

- **Same class, or one apart:** pelt keeps its full rating, and the shot can reach the vital organs. A weapon one class weaker still reaches them unless it strikes the shoulder bone.
- **Too strong by 2 or more:** pelt loses one star at 2 classes apart, two stars at 3 or more. It never drops below one star.
- **Too weak by 2 or more:** the shot never reaches the vital organs and never kills, however many times it hits. Class 1 weapons are limited to size class 1 in the same way.

**Condition matters.** Mud, rain and use wear a weapon down. Below 50% condition it loses accuracy, and guns can misfire. Cleaning it by the campfire takes a short, calm scene.

### The scoped rifle so far

Until there is a trading post, a trader stops by camp each morning. He sells the scoped bolt-action for $35 with 10 cartridges, and 10 more for $0.50.

| Item | Rifle |
| --- | --- |
| Holds | 5 cartridges |
| Working the bolt, loading one cartridge | 1.4 seconds, 0.7 seconds |
| Sighted at | 100 m |
| Aim wanders at 100 m, once settled for 1.5 seconds | 6 cm crouched, 16 cm standing, over 1 m walking |
| Fired without the scope | Wanders nearly 2 m at 100 m |

A bow leaves the herd where it is. A shot sends everything within 300 metres running, and the ones that remember will count it as a scare. Birds stay silent for 40 seconds. Being two classes too strong, it costs a rabbit, squirrel or skunk pelt one star.

## Crafting and building new weapons

Players build weapons from parts, and the parts decide the stats. That gives many combinations from a small set of models.

### Materials

| Source | Materials | Used for |
| --- | --- | --- |
| Plants | Ash, yew, pine resin, fibre | Bows, handles, glue, cord |
| Animals | Hide, sinew, antler, feathers, fat | Clothing, bowstrings, grips, arrows, scent cover |
| Ground | Flint, clay, iron, copper | Points, pots, fittings |
| Town | Steel, powder, lenses, brass | Barrels, cartridges, scopes |
| Legendary | One unique part each | A single masterwork weapon |

### The five weapon slots

| Slot | Bow example | Rifle example | Mostly affects |
| --- | --- | --- | --- |
| Core | Yew limbs | Steel barrel | Power, range |
| Action | Sinew string | Lever or bolt | Speed, reliability |
| Body | Antler grip | Walnut stock | Steadiness, weight |
| Sight | Notch | Iron sights or scope | Aim, visibility |
| Ammunition | Broadhead arrow | Cartridge type | Damage, pelt care |

### Build logic

1. Choose a core, which sets the weapon family.
2. The game only offers parts that fit that family.
3. Each part adds or removes points from six stats: power, range, steadiness, speed, quietness and reliability.
4. Total weight above 5 kg reduces steadiness.
5. Workmanship multiplies the result, from 0.8 for a first attempt to 1.2 for a master.
6. You test it at the range before it is final, and can swap any part later.

**Every gain costs something.** A longer barrel adds range but slows aiming. A heavier arrow hits harder but drops sooner.

**Discovery.** Unusual pairings unlock named designs in the journal. For example, a crossbow with bear sinew and a scope becomes the *Night Heron*: silent, steady and very slow.

### Other crafting

- **Clothing:** warmth, quietness and camouflage. Wet clothing loses half its warmth.
- **Callers:** antler rattle, deer bleat, duck call. Overuse teaches animals to ignore them.
- **Camp goods:** scent cover, bandages, smoked meat, lanterns.
- **Traps:** small game only, and you must check them within a day or lose 3 Valley standing.

## Houses and vehicles

### Your home

Your home grows in five stages, and each one adds something you can do.

| Stage | Needs | Adds |
| --- | --- | --- |
| 1. Lean-to | Branches, 1 hide | Sleep, fire |
| 2. Canvas camp | 2 hides, $10 | Storage, cooking |
| 3. Trapper’s cabin | 20 logs, 4 hides, $25 | Workbench, warmth in winter |
| 4. Homestead | 40 logs, stone, $60 | Smokehouse, stable, garden |
| 5. Hunting lodge | 1 Legendary part, $120 | Trophy room, gunsmith room, guests |

You choose where to build from six sites. Location matters: smoke, noise and lamplight push animals away, so a cabin by the best meadow slowly spoils it. Small outposts, up to three, let you rest and store meat elsewhere.

Townsfolk visit, and the trophy wall shows what you chose to do, including photographs of what you left alive.

### Getting around

| Vehicle | Unlocks | Loads | Good for | Drawback |
| --- | --- | --- | --- | --- |
| On foot | Start | 1 | Stalking | Slow when loaded |
| Horse | Chapter 1 | 2 | Speed | Smells predators and panics |
| Canoe | Chapter 1 | 2 | Silent marsh hunting | Tips if overloaded |
| Wagon | Chapter 2 | 8 | Two elk or building logs | Roads only |
| Sled | Chapter 2, winter | 6 | Hauling over snow | Useless after the thaw |
| Rail handcar | Chapter 3 | 4 | Fast travel along the work track | Only on Ashdown’s short work track; each trip costs 2 Ashdown standing |
| Motor truck | Chapter 4 and Ashdown +30 | 12 | Biggest load | Clears animals from 400 m around |

Your horse bonds with you over time. A trusted horse stays calm near gunfire, comes when called, and pricks its ears towards danger you have not seen.

## Rewards

The game pays three ways: **money** for what you bring back, **skill** for how you hunted, and **standing** for what you left behind.

### Money

Pelt price = base value × rarity × quality × size × freshness

| Factor | Values |
| --- | --- |
| Base value | From the species table: rabbit $0.50, deer $5, grizzly $16 |
| Rarity | Ordinary 1, Unique 2, Rare 3 |
| Quality | 3 stars 1.5: one heart or lung hit. 2 stars 1.0: one heart or lung hit plus one other hit, or a single liver or spine hit; a finishing shot is not counted. 1 star 0.4: anything else |
| Size | 0.8 to 1.3 |
| Freshness | 1.0, falling by 0.1 every 6 game hours to a minimum of 0.3; unsold pelts drop to 0.3 at a season jump |

**Example.** Split-Hoof is a Unique deer, large (1.2) and six hours old (0.9).

- **Clean lung shot, 3 stars:** 5 × 2 × 1.5 × 1.2 × 0.9 = **$16.20**
- **Three body shots, 1 star:** 5 × 2 × 0.4 × 1.2 × 0.9 = **$4.32**

The same animal is worth almost four times more to a patient hunter.

**Income without a pelt:**

| Source | Pays |
| --- | --- |
| Meat | $1 per size class for each large animal, split evenly across its loads |
| Photograph for Dr. Bell | $3 Base, $8 Unique, $12 Rare; once per individual |
| Ashdown clearing contract | $20 for three animals of one named large species; one contract per region per season |

All five home stages cost $215 in total, about 18–20 clean large pelts, or 16 animals if you also sell the meat. Photographs help too, so nobody has to empty the valley to build a home. Four logs make one load.

**What things cost**

| Item | Price |
| --- | --- |
| Stone weapons, sled | Made from materials |
| Recurve bow, crossbow, muzzle-loaders | Free, through Odell’s story. Until he is in the game: recurve bow $6, crossbow $12, flintlock $15, percussion rifle $18 |
| Varmint rifle | $8 |
| Lever-action | $22 |
| Heavy single-shot | $30 |
| Scoped bolt-action | $35 |
| 20 varmint cartridges | $0.50 |
| 20 rifle cartridges, or powder and ball | $1 |
| 5 arrows | $0.50, or made from materials |
| Horse | $20 |
| Canoe | $10 |
| Wagon | $35 |
| Motor truck | Lent by Ashdown |
| Medicine for the town, Chapter 3 | $60 |
| Bandage | $0.50, or made from materials |

The medicine can be paid for with honest hunting. Crane’s $300 is the easy way, not the only way.

### Skill points

| Action | Points |
| --- | --- |
| Identify an animal from its signs | +10 |
| Get within 40 m unnoticed | +20 |
| One clean vital shot | +40 |
| Recover it within 10 minutes | +20 |
| Use the meat, hide and bone | +20 |
| Lose a wounded animal | −60 |

A perfect hunt earns 110. Each action pays once per animal per day, and small animals pay a quarter. The recovery bonus needs a clean kill. In each path, skills cost 150, 300, then 500 points:

- **Tracker:** read age and direction sooner.
- **Marksman:** hold steadier and reload faster.
- **Woodsman:** carry more and stay warm longer.

Watching an animal from within 100 m for one minute and leaving unnoticed earns 30, so a day without a kill still counts. Only three watches a day earn points and standing.

### Standing

Standing starts at 0 and runs from −100 to +100, separately for the town, the valley and Ashdown. What pleases one can anger another. Each action counts once per animal per day. Daily limits: clean kills +6 Valley, watching +6 Valley, survey stakes +3 Valley, helping +10 Town.

| Action | Valley | Town | Ashdown |
| --- | --- | --- | --- |
| Clean kill of a large animal, fully used | +3 | – | – |
| Watched and left alone | +2 | – | – |
| Lost a wounded animal | −8 | – | – |
| Left a carcass to waste | −10 | −3 | – |
| Shared meat or helped someone | – | +5 | – |
| Finished a clearing contract | −10 | – | +10 |
| Pulled out a survey stake | +1 | – | −5 |
| Left a trap unchecked for a day | −3 | – | – |
| Rode the rail handcar | – | – | −2 |

- **Valley +15** raises photograph pay by half.
- **Valley +30** is needed for the Keeper ending, and **+40** for the God tier.
- **Town +30** lowers prices by a fifth and opens personal stories.
- **Ashdown +30** raises contract pay to $30 and, from Chapter 4, opens the motor truck.

## Graphics and sound

Aim for a painted wilderness, not photo-realism. Simple shapes with excellent light, fog and movement will look better in a browser than detailed models that run slowly.

**Art direction**

- **Shapes:** low-poly models with soft shading and hand-painted colour.
- **Light:** long golden mornings, blue dusk, real darkness at night.
- **Air:** layered fog, pollen, breath in the cold, wet surfaces after rain.
- **Seasons:** one map, four colour sets, plus snow cover and bare trees.
- **Animals:** spend the most effort here. Ears, breathing and weight shifts sell the illusion.
- **Strange tiers:** no glowing effects. Ghosts are slightly too still, and guardians make the wind stop.

**Screen.** The HUD fades out when you stop moving. Compass, wind and awareness appear only when needed. A small map of Tom’s sits in the corner and can be switched off. It never shows animals, only the land, your camp, the next page and signs you have read. The journal is a real notebook that Wren holds.

**Sound does half the tracking.** Each region has its own birds, and silence is a warning. Music is sparse: a single guitar or fiddle at key moments, and nothing during a stalk.

**When the birds stop.** Birds sing by day and crickets by night, and each region has its own. They go silent when a bear is within 75 metres, when an animal runs past, when you run, in the rain, and for 40 seconds after a shot. They start again 7 seconds after the trouble has gone.

**Performance targets**

| Item | Target |
| --- | --- |
| Frame rate | 60 fps at 1080p on a mid-range laptop |
| Triangles on screen | Under 1.5 million |
| Draw calls | Under 200 |
| Large animal model | 4,000–6,000 triangles, 3 detail levels |
| Animals fully simulated | Within 300 m; the rest follow simple routes |
| First load | Under 40 MB, with regions streamed after |

**How it stays fast**

- **Grass** is the biggest risk. It is instanced, drawn to 60 m, and replaced by ground colour beyond that.
- **Distant animals** are data only, but gunshots, pressure and memories still reach them.
- **Tracks** are stored as paths. Individual prints are drawn only within 40 m.
- **Saving** happens at once after every shot, kill, scare, injury, purchase, standing change and story choice, and when you sleep. Closing the tab undoes nothing. There is one save per valley and no reload button. An exported backup file protects against lost browser data; a player could misuse it to undo a choice, and the game does not try to stop them.

## Build order and open decisions

The full design is too large to build at once. Each stage below is playable, so you can stop or change direction after any of them.

1. **Stalk test:** one meadow about 400 m across, one deer with a memory, wind, sight and noise, in plain grey shapes plus a full field of test grass. The deer has two creek crossings, two feeding spots and two beds. Each pair is more than 80 m apart, and the next stop is always within 150 m. A day and night cycle runs fast, at 8 minutes a day, and the fleeing time shrinks to match, to 50 seconds. It passes if a tester notices, without being told, that the deer changed its habits, and if it holds 60 fps.
2. **One full hunt:** the wooden bow, tracks, vital hits, blood trail, pelt price. The day returns to its normal 48 minutes.
3. **First real slice:** the finished forest with deer, black bear, rabbit, squirrel and skunk. Adds the scoped bolt-action rifle, player health, bandages, rain and a camp.
4. **Living valley:** the finished meadow, a small trading post and the horse. Adds elk, wolves, the remembered individuals of both regions, pressure, seasons, the journal, the Unique and Rare tiers, skills, Valley standing, photographs, callers, and the spear, varmint rifle and lever-action. The trading post supplies the camera and buys photographs for Dr. Bell.
5. **Making things:** weapon building, home stages 1–4, the wagon, clothing, traps, other camp goods, and weapon wear and cleaning. Adds the remaining weapons. Until Odell and the caves arrive, the trading post sells his weapons and the stone ones are known recipes.
6. **Story:** the full town, its people, four chapters, Town and Ashdown standing, contracts, the remaining regions and animals, the canoe, sled, handcar and truck, the Carrow elk and the three endings.
7. **The strange tiers:** Legendary, God, Ghost, the other Extinct animals and the hunting lodge.

**First public release:** stages 1–4, with the forest, the meadow and the trading post. Five weapons (spear, wooden bow, varmint rifle, lever-action, bolt-action), on foot and by horse. It is free hunting only. The story and everything else are expansions.

**If time runs short, cut in this order:** motor truck, handcar, sled, home stage 5, crossbow, the mammoth. Keep wind, tracks, animal memory and the Carrow elk choice.

**Decisions to make**

- [ ] Is Wren a fixed character, or can players create their own?
- [ ] Can players shoot people, or does the game stay about animals only? This draft assumes animals only.
- [x] How harsh is survival? Hunger makes hunting harder, but never kills you. Cold will follow the same rule.
