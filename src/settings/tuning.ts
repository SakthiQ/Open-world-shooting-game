/**
 * Every number a play test might change lives here.
 * The starting values come from docs/GAME_DESIGN.md. Distances are metres,
 * times are real seconds and angles are degrees, unless a name says otherwise.
 */
export const tuning = {
  meadow: {
    size: 400,
    /** Grass at least this tall hides a crouched hunter. */
    tallGrass: 0.7,
    /** Rabbits keep the grass this short where they feed, out to this many metres. */
    lawnGrass: 0.14,
    lawnRadius: 5,
    /** Dropped needles keep the grass down under a squirrel's pine, out to this many metres. */
    needleRadius: 6,
    needleGrass: 0.1,
    /** Where skunks dig for grubs, the ground is torn up out to this many metres. */
    dugRadius: 4.5,
    dugGrass: 0.08,
  },

  clock: {
    /** The stalk test runs fast, so habits change within one session. */
    daySeconds: { hunt: 2880, stalk: 480 },
    startHour: 5.5,
    nightStarts: 20,
    nightEnds: 5.5,
  },

  wind: { slowest: 1, fastest: 7, shiftSeconds: 70 },

  rain: {
    /** How slowly the weather changes. A bigger number makes both showers and dry spells longer. */
    spellHours: 2.8,
    /** How far through a change in the weather clouds gather, and rain falls. */
    gathers: [0.66, 0.78],
    falls: [0.78, 0.86],
    /** It never rains before this hour of the first day. */
    dryUntil: 8.5,
    /** In full rain: how far you are heard and smelled, as a share of usual, and how much faster tracks fade. */
    heard: 0.5,
    smelled: 0.4,
    washes: 12,
  },

  /** When the birds stop singing, and how many seconds they wait before they start again. */
  quiet: { bearWithin: 75, fleeingWithin: 60, rain: 0.3, settles: 7, afterShot: 40 },

  /** Mist lies thickest around this hour, and is gone this many hours either side of it. Some mornings have more than others. */
  mist: { hour: 6.2, lasts: 2.6 },

  hunter: {
    crouchSpeed: 1.2,
    walkSpeed: 1.8,
    runSpeed: 5,
    standingEye: 1.7,
    crouchedEye: 0.95,
    noise: { still: 0, crouch: 8, walk: 25, run: 80 },
  },

  forest: {
    /** A circle north of the meadow. They overlap, so you walk from one into the other. */
    x: 0,
    z: 310,
    radius: 160,
    /** How far north the first trees stand. */
    begins: 184,
    pines: 620,
    firs: 470,
    logs: 26,
    rocks: 12,
    /** Nothing sees through more than this many metres of trees. */
    seeThrough: 55,
    /** Dry brush makes every step this much louder. */
    brushNoise: 2,
    /** Unless you crouch, a branch cracks each time you cover this many metres of brush, and this is how far and how long it is heard. */
    crackEvery: 4,
    crackHeard: 60,
    crackSeconds: 0.4,
  },

  /** Seconds of play between saves. Pausing, sleeping, taking a pelt and closing the tab save too. */
  save: { every: 20 },

  camp: {
    /** How close to the shelter you must be to sleep, and how long you hold the key. */
    sleepWithin: 3.2,
    sleepSeconds: 1.5,
    /** Nobody sleeps with an angry bear this close. */
    safeBeyond: 60,
    /** The trodden ground around the fire. */
    radius: 4.5,
    grass: 0.1,
  },

  /** Your health. A night's sleep restores all of it. */
  health: {
    full: 100,
    /** What one bandage restores, how many you set out with, and how long you must stand still to put one on. */
    bandage: 30,
    bandages: 3,
    bandageSeconds: 3,
  },

  /** Hunger makes hunting harder. It never kills you. */
  food: {
    full: 100,
    /** How full you are on the first morning, and at least how full you wake after being beaten. */
    start: 80,
    wakeWith: 40,
    /** What you use in one game hour, awake and asleep. */
    awakePerHour: 4,
    asleepPerHour: 2,
    /** What one cooked meal gives back, how long you stand still to eat it, and how much room for it you need. */
    meal: 25,
    eatSeconds: 2.5,
    leastAppetite: 10,
    /** Below this you are hungry. By the time you are empty, the aim wanders and steps are heard this much more. */
    hungryBelow: 40,
    shake: 2.2,
    stumble: 1.5,
    /** With nothing left, health lost in one game hour, and the point where that stops. */
    weakens: 10,
    neverBelow: 40,
    /** The share of the meat that is still good after a pelt of one, two or three stars. */
    quality: [0, 0.5, 0.75, 1],
    /** How many meals you can carry, and how many fit over the fire. */
    carries: 12,
    fireHolds: 4,
    cookWithin: 2.6,
    /** Game hours: until meat is cooked, until it burns, and how long raw and cooked meat keep. */
    cookHours: 0.3,
    burnHours: 2,
    rawHours: 24,
    cookedHours: 72,
  },

  senses: {
    fadePerSecond: 2,
    sight: {
      /** Awareness gained per second, by how close the hunter is. */
      bands: [
        { within: 40, gain: 15 },
        { within: 100, gain: 8 },
        { within: 250, gain: 5 },
      ],
      blindAngle: 60,
      crouched: 0.5,
      creepingInTallGrass: 0.25,
      nightDistance: 0.5,
    },
    hearing: { gain: 20 },
    smell: {
      perBreath: 60,
      breathSeconds: 4,
      coneAngle: 45,
      reach: 40,
      reachPerWind: 12,
      fartherHalf: 0.5,
      /** Below this wind speed, scent hangs in a circle instead of a cone. */
      calmWind: 0.3,
    },
  },

  // Each kind of animal has its own block, with the same names inside.
  deer: {
    /** How far each sense reaches, compared with the usual distances. */
    notices: { sight: 1, sound: 1, scent: 1 },
    /** After a wound: how far and how long it lasts compared with a deer, and the chance to survive a muscle hit. */
    frail: { run: 1, time: 1, survives: 0.8 },
    /** You are told what gave you away when it runs from closer than this. */
    tellWithin: 400,
    /** How high its eyes are, and how much room its body needs. */
    eye: 1.35,
    girth: 0.5,
    /** Where to look for it: the middle of the body, and the top of the back. */
    middle: 1,
    top: 1.2,
    peltBase: 5,
    /** Meals on one of the usual size. */
    meals: 9,
    /** How much bigger or smaller than usual one can be in a full hunt. */
    sizes: [0.88, 1.24],
    tracks: {
      /** Metres between prints while walking, feeding and running. */
      stride: 0.75,
      shuffle: 5,
      bound: 2.6,
      /** How long a print is, and how far each side of the middle it lands. */
      length: 0.15,
      apart: 0.11,
      /** Game hours between droppings, and how far behind they fall. */
      droppingHours: 1.6,
      droppingBehind: 0.8,
      droppingSize: 0.24,
    },
    walkSpeed: 1.3,
    grazeSpeed: 0.5,
    fleeSpeed: 14,
    curiousAt: 30,
    alarmedAt: 60,
    fleeAt: 85,
    /** How long it stays hidden after fleeing, in game hours. */
    hideHours: 2.5,
    afterHiding: 40,
    /** How it checks a place that scared it: how far out it stops, and for how long. */
    checkDistance: 42,
    checkSeconds: 9,
  },

  rabbit: {
    notices: { sight: 0.4, sound: 1, scent: 0.4 },
    frail: { run: 0.25, time: 0.25, survives: 0.3 },
    tellWithin: 50,
    eye: 0.27,
    girth: 0.15,
    middle: 0.17,
    top: 0.32,
    peltBase: 0.5,
    meals: 2,
    sizes: [0.88, 1.16],
    tracks: {
      /** One mark is a whole hop: two long back feet ahead of two small front feet. */
      stride: 0.55,
      shuffle: 1.6,
      bound: 1.5,
      length: 0.3,
      apart: 0,
      droppingHours: 0.8,
      droppingBehind: 0.15,
      droppingSize: 0.13,
    },
    walkSpeed: 1.5,
    grazeSpeed: 0.7,
    fleeSpeed: 11,
    curiousAt: 30,
    alarmedAt: 60,
    fleeAt: 85,
    hideHours: 0.7,
    afterHiding: 40,
    /** While feeding: how far one hop goes, and how long it nibbles between hops. */
    hop: 0.35,
    nibbleSeconds: [1.2, 4.5],
    feedsWithin: 4.5,
    /** While bolting: how far it swerves off its line, and how often it changes side. */
    swerveAngle: 48,
    swerveSeconds: [0.3, 0.65],
    /** How far away it looks for tall grass to hide in. */
    coverFrom: [14, 45],
  },

  squirrel: {
    notices: { sight: 0.35, sound: 1, scent: 0.3 },
    frail: { run: 0.2, time: 0.2, survives: 0.25 },
    tellWithin: 45,
    eye: 0.15,
    girth: 0.1,
    middle: 0.1,
    top: 0.2,
    peltBase: 0.3,
    meals: 1,
    sizes: [0.9, 1.14],
    tracks: {
      /** One mark is a whole bound: two big back feet ahead of two small front feet, side by side. */
      stride: 0.5,
      shuffle: 1.3,
      bound: 0.9,
      length: 0.2,
      apart: 0,
      droppingHours: 1.2,
      droppingBehind: 0.1,
      droppingSize: 0.1,
    },
    walkSpeed: 1.6,
    grazeSpeed: 0.75,
    fleeSpeed: 7,
    curiousAt: 30,
    alarmedAt: 60,
    fleeAt: 85,
    hideHours: 0.4,
    afterHiding: 40,
    hop: 0.3,
    nibbleSeconds: [1.5, 5],
    feedsWithin: 5.5,
    /** Seconds spent on the ground, then up in the tree, over and over through the day. */
    forageSeconds: [70, 160],
    restSeconds: [15, 40],
    climbSpeed: 3.4,
    /** How high it scolds from, and what share of the tree's height it hides at. */
    scoldHeight: 2.7,
    nestHeight: 0.55,
    /** How long it scolds, and how often. Animals this close hear it and look up. */
    scoldSeconds: 25,
    scoldEvery: 1.7,
    warnsWithin: 60,
    /** Nearer than this, it stops scolding and climbs out of sight. */
    tooClose: 6,
  },

  skunk: {
    notices: { sight: 0.3, sound: 1, scent: 0.3 },
    frail: { run: 0.25, time: 0.25, survives: 0.35 },
    tellWithin: 45,
    eye: 0.2,
    girth: 0.18,
    middle: 0.2,
    top: 0.32,
    peltBase: 0.6,
    meals: 1,
    sizes: [0.88, 1.18],
    tracks: {
      stride: 0.3,
      shuffle: 0.9,
      bound: 0.7,
      length: 0.1,
      apart: 0.06,
      droppingHours: 1.4,
      droppingBehind: 0.25,
      droppingSize: 0.14,
    },
    walkSpeed: 0.9,
    grazeSpeed: 0.4,
    /** It never hurries, even when wounded. */
    fleeSpeed: 2.6,
    curiousAt: 30,
    alarmedAt: 60,
    /** Out of reach on purpose: noticing you never makes it run. */
    fleeAt: 101,
    hideHours: 0.7,
    afterHiding: 40,
    digSeconds: [4, 11],
    digsWithin: 4,
    coverFrom: [10, 40],
    /** It stamps when you are this close, lifts its tail at the next distance, and sprays at the last. */
    stampWithin: 8,
    tailWithin: 6,
    sprayWithin: 4.5,
    /** The least time each warning lasts, in seconds, and how long it takes to aim. */
    stampSeconds: 2.5,
    tailSeconds: 2.5,
    aimSeconds: 0.9,
    stampEvery: 0.8,
    /** You must be this much further off, for this long, before it settles down again. */
    settlesBeyond: 1,
    settleSeconds: 2,
    /** Seconds before it can spray again. */
    refillSeconds: 90,
    leaveSeconds: 20,
  },

  /** Being sprayed does no harm, but animals smell you from this many times as far, fading back to normal. */
  spray: { scent: 3, seconds: 240 },

  bear: {
    /** A fine nose and good ears, but poor eyes. */
    notices: { sight: 0.7, sound: 1, scent: 1.3 },
    frail: { run: 1, time: 1.3, survives: 0.8 },
    tellWithin: 120,
    eye: 0.85,
    girth: 0.55,
    middle: 0.65,
    top: 0.95,
    peltBase: 10,
    meals: 14,
    sizes: [1, 1.3],
    motherSizes: [0.86, 0.98],
    cubSize: 0.42,
    tracks: {
      stride: 0.62,
      shuffle: 3.2,
      bound: 2.2,
      length: 0.24,
      apart: 0.16,
      droppingHours: 3,
      droppingBehind: 0.7,
      droppingSize: 0.34,
    },
    walkSpeed: 1.2,
    grazeSpeed: 0.45,
    fleeSpeed: 10,
    curiousAt: 30,
    alarmedAt: 60,
    fleeAt: 85,
    hideHours: 1.5,
    afterHiding: 40,
    checkDistance: 42,
    checkSeconds: 9,

    /** It stands and fights if you are this close when it notices you, or while it is hiding. */
    corneredWithin: 11,
    /** The same when it is wounded, and when you are near its cub. */
    woundedWithin: 22,
    youngWithin: 28,
    /** Fresh from a wound it runs first, unless you are this close. */
    hitWithin: 12,

    /** First it stands up and huffs, for at least this long. */
    warnSeconds: 3,
    /** Then it rushes at you and stops this far short. */
    bluffSpeed: 8,
    bluffStops: 4,
    /** It watches what you do next. Its temper starts here, ends the bluff at 0 and becomes a real charge at 100. */
    temper: { cornered: 40, young: 55, wounded: 60 },
    coolsPerSecond: 13,
    /** Running from it, or walking at it, makes its temper rise. */
    runningAngers: 75,
    comingAngers: 45,
    comingFasterThan: 0.4,
    /** A real charge, ending in a lunge straight ahead. A dash to the side can still dodge it. */
    chargeSpeed: 9.5,
    lungeSpeed: 5,
    swipeReach: 2.2,
    swipeSeconds: 0.55,
    swipeEvery: 1.5,
    swipeDamage: 35,
    /** How many swipes before it leaves, and how long it will chase. */
    swipes: { cornered: 1, young: 2, wounded: 2 },
    chaseSeconds: 9,
    givesUpBeyond: 32,
    /** After it leaves, it only fights again this soon if you are right beside it. */
    truceSeconds: 40,
    truceWithin: 5,
    /** Metres of strength a dying bear loses each second it stands and fights. */
    fightingCosts: 4,
  },

  hurt: {
    /** How far it runs before it falls, in metres. */
    heartRun: [18, 48],
    lungsRun: [60, 115],
    /** Seconds until it dies, and how long it will still run if you push it. */
    liverDies: 240,
    liverRuns: 120,
    muscleDies: 600,
    /** How far it goes before it lies down, and again if you follow too soon. */
    firstRun: 150,
    pushedRun: 150,
    pushedWithin: 45,
    /** After a wound it notices you from this much further, up to the limit. */
    wary: 2,
    waryLimit: 300,
    lostAfter: 900,
  },

  signs: {
    /** Game hours before a sign is gone. */
    mudHours: 48,
    groundHours: 12,
    /** Metres between drops of blood, and how far a muscle wound bleeds. */
    bloodEvery: { heart: 0.6, lungs: 0.9, liver: 1.7, spine: 0.3, muscle: 3 },
    muscleBleeds: 70,
    readWithin: 2.6,
  },

  focus: { reach: 10, movingSeconds: 10, stillSeconds: 40, refillSeconds: 20 },

  bow: {
    /** How strong it is, against an animal's size class. */
    power: 2,
    speed: 55,
    drawSeconds: 1.15,
    /** Below this share of a full draw, letting go just lowers the bow. */
    leastDraw: 0.4,
    steadySeconds: 4,
    nockSeconds: 1.1,
    arrows: 10,
    /** The aiming point is right at this distance. Arrows drop below it further out. */
    sightedAt: 20,
    gravity: 9.81,
    /** How strongly air slows the arrow and pushes it sideways. */
    drag: 0.0016,
    pickUpWithin: 2.4,
    /** How close an arrow passes before it is worth checking for a hit. */
    checkWithin: 3,
    startles: 12,
  },

  rifle: {
    /** How strong it is, against an animal's size class. */
    power: 3,
    speed: 800,
    sightedAt: 100,
    drag: 0.0003,
    /** How many cartridges it holds, and how many come with it. */
    holds: 5,
    comesWith: 10,
    boltSeconds: 1.4,
    loadSeconds: 0.7,
    /** How far the aim wanders through the scope, in radians, once you have settled for this many seconds. */
    sway: { standing: 0.0016, crouched: 0.0006, moving: 0.012 },
    steadyAfter: 1.5,
    fromTheHip: 0.018,
    /** Everything this close hears the shot: [metres, how much more aware it becomes]. */
    heard: [[300, 90], [600, 40]],
    /** The kick, in radians. */
    kick: 0.035,
  },

  /** Holding your breath while aiming. */
  breath: {
    /** The share of the usual wander that is left, and how long it takes to settle. */
    steadies: 0.2,
    settleSeconds: 0.35,
    holdSeconds: 5,
    refillSeconds: 7,
    /** Hold it to the very end and the aim wanders this much more, for this long. */
    gasp: 1.8,
    gaspSeconds: 2.5,
  },

  /** What the trader at camp charges, until there is a trading post. */
  prices: { rifle: 35, cartridges: 0.5, cartridgesEach: 10 },

  pelt: {
    /** A weapon this many classes too strong for the animal costs one star, and one more costs two. */
    tooStrongBy: 2,
    quality: [0, 0.4, 1, 1.5],
    freshLossPerHour: 0.1 / 6,
    leastFresh: 0.3,
    harvestSeconds: 1.6,
    harvestWithin: 2.6,
  },

  memory: {
    places: 3,
    placeRadius: 40,
    mostScares: 3,
    quietDaysToForget: 3,
  },
} as const;
