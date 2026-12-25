// The fun values of Midnight Snack, for whoever wants to remix it. REMIX.md says what else can be changed, and how.
// Plain values only. Change them, never delete a key: the code reads them from here and nowhere else.
// Lengths are metres on the table (whoever you play is .0254 tall), times are seconds, angles are radians.
// Colors are red, green, blue from 0 to 1, as light and not as a color picker shows it: they look brighter than you expect.
// On the table x goes from -.8 (left) to .8 (right) and z from -.44 (the window) to .44 (towards the room).
export const REMIX = {
  // Whoever you play.
  player: {
    walkSpeed: .074, // m/s. How fast they walk. .04 to .12
    runSpeed: .118, // m/s. How fast they run with Shift. Keep it above walkSpeed. .08 to .2
    rollSeconds: .56, // s. How long a roll takes. Nothing can bite them during most of it. .4 to 1
    rollDistance: .072, // m. How far a roll goes. .04 to .14
    lives: 2, // bites it takes to lose. 1 to 9. With another number change texts.bitten too
    start: {x: -.436, z: .172, yaw: Math.PI}, // where they stand when a round begins, and which way they look: 0 is into the room, Math.PI to the window
    capeColor: [.4, .017, .013], // the cape. 0 to 1 each
    nightcapColor: [.46, .02, .015], // the nightcap. 0 to 1 each
    woolColor: [.25, .235, .215], // collar, hem, brim and bobble. Above .3 it burns out beside the match
    shirtColor: [.5, .032, .022] // the shirt under the cape. 0 to 1 each
  },
  // The match in their hands. It is also the clock of the game.
  match: {
    burnSeconds: 46, // s. How long one match lasts at a walk. 15 to 120
    runCost: 1.55, // times faster it burns while they run. 1.1 to 3
    rollCost: 2.2, // times faster it burns while they roll. More than runCost. 1.2 to 5
    biteCost: .3, // how much of the match a bite puts out, 1 is all of it. 0 to .6
    spots: [[-.205, .155, .7], [.19, .055, 2.2], [.27, .33, .3], [.235, -.255, 1.4], [-.16, -.27, 2.7]], // spare matches: x, z and how they lie. 0 to 12 of them, on free table and .15 or more from the start
    light: .0125, // how much light it gives, in candela. .006 to .03
    lightColor: [1, .5, .155] // the color of its light, and of the candles' on whatever moves. Red 1, the others 0 to 1
  },
  // The three candles. Where they stand is baked into the kitchen, see REMIX.md.
  candles: {
    lightDistance: .036, // m. How near they must be to light one. .036 to .06
    safeDistance: .125 // m. How far its light keeps the hunter away. More than twice lightDistance. .08 to .3
  },
  // Whatever hunts them.
  hunter: {
    size: 3, // times as large as a real jumping spider, which is about 2 cm. 2.4 to 3.4
    firstWait: 2.6, // s before it moves for the first time. 0 to 10
    dartSpeed: .3, // m/s. Its short runs between two halts. .15 to .5
    chaseSpeed: .19, // m/s, at most. How fast it follows somebody who runs away. .1 to .3
    fleeSpeed: .42, // m/s. How fast it gets away from a candle that is lit. .2 to .6
    restSeconds: 7, // s between two attacks while the match burns. 2 to 20
    restSecondsInDark: 2.5, // s between two attacks when it is out. 1 to 10
    watchDistance: .255, // m. How far off it stays until it is hungry again. .18 to .4
    warningSeconds: [.92, .62], // s from the warning to the leap: when it is calm, and when it is angry. .4 to 2
    angerPerCandle: .3, // how much angrier every candle makes it. Anger shortens its rests and warnings. 0 to .6
    biteReach: .021, // m from its mouth to somebody's chest. .012 to .03
    starts: {wide: [-.262, -.172, -.5], tall: [-.415, -.19, 0]}, // where it waits: x, z and which way it looks, on a wide and on a tall screen
    coatColor: [.018, .014, .013], // most of the coat. 0 to 1 each
    coatColor2: [.075, .058, .05], // lighter hairs in it
    faceColor: [.42, .125, .03], // over the eyes and on its sides
    paleColor: [.82, .71, .56], // chin, cheeks, feelers and the bands on its legs
    spotColor: [.92, .88, .82], // the spots on its back
    jawColors: [0x12a06a, 0x0b7f8a], // its two shining jaws, above and below. These two are ordinary hex colors
    eyeGlow: [1, .78, .42] // the two glints in the dark. 0 to 1 each
  },
  // What a night is worth on the arcade. Won: base - perSecond * seconds + perDodge * dodged + perLife * lives left over,
  // and never less than leastWon. Lost: perCandle * candles + perDodge * dodged, and always less than leastWon.
  points: {
    base: 10000, // 1000 to 100000
    perSecond: 60, // taken away every second. 0 to 200
    perDodge: 150, // for a leap that missed. 0 to 1000
    perLife: 500, // for each bite that was still allowed. 0 to 5000
    perCandle: 1000, // for each candle that was lit in a night that was lost. 0 to 5000
    leastWon: 3000 // the slowest win. More than two candles are worth. 100 to 20000
  },
  // How it looks as a whole. Most of the light is baked, see REMIX.md.
  look: {
    exposure: 2.1, // how bright the whole picture is. 1.2 to 4
    moonColor: [.44, .67, 1], // the live light of the moon. 0 to 1 each
    leapSlowMotion: .42, // how fast time goes when it leaps, 1 is no slow motion. .2 to 1
    dodgeSlowMotion: .5 // the same when a leap misses. .2 to 1
  },
  // What the game says while it runs. Keep each about as long as it is, or it leaves the screen of a phone. The words of the first screen are in index.html.
  texts: {
    start: 'WASD to walk, mouse to look',
    startTouch: 'Left thumb walks, right thumb looks',
    chase: 'It is right behind you. Hold C to look',
    warning: 'It is about to jump. Space to roll!',
    warningTouch: 'It is about to jump. Roll!',
    bitten: 'It got a taste. Once more and you are breakfast',
    matchLow: 'Your match is almost gone. Find another',
    matchOut: 'In the dark it is not afraid. Find a match!',
    firstCandle: 'It stays out of candlelight. Two more',
    pause: 'It will not pounce by candlelight.',
    won: 'Every light is on. It only wanted to get warm.',
    lost: 'You were crunchy.', // the next three are said right after it
    lostNoCandle: 'Watch its front legs: when they go up, roll.',
    lostOneCandle: 'Two candles to go.',
    lostTwoCandles: 'One candle to go.'
  }
}
