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
  },

  clock: {
    /** The stalk test runs fast, so habits change within one session. */
    daySeconds: { hunt: 2880, stalk: 480 },
    startHour: 5.5,
    nightStarts: 20,
    nightEnds: 5.5,
  },

  wind: { slowest: 1, fastest: 7, shiftSeconds: 70 },

  hunter: {
    crouchSpeed: 1.2,
    walkSpeed: 1.8,
    runSpeed: 5,
    standingEye: 1.7,
    crouchedEye: 0.95,
    noise: { still: 0, crouch: 8, walk: 25, run: 80 },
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
    /** How high its eyes are, and how much room its body needs. */
    eye: 1.35,
    girth: 0.5,
    /** Where to look for it: the middle of the body, and the top of the back. */
    middle: 1,
    top: 1.2,
    peltBase: 5,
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

  hurt: {
    /** How far it runs before it falls, in metres. */
    heartRun: [18, 48],
    lungsRun: [60, 115],
    /** Seconds until it dies, and how long it will still run if you push it. */
    liverDies: 240,
    liverRuns: 120,
    muscleDies: 600,
    muscleSurvives: 0.8,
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

  pelt: {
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
