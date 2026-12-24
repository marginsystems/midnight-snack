// What shines at the edges of the room. far.js draws it, the mist glows round it, and what stands still catches some of its light.
// at: where. spread and mist: how far the glow in the air reaches, and its colour. light: what falls on things a metre away.
export const TREE = {x: 1.14, z: 1.42, from: -.62, to: .98, wide: .54}, TANK = {x: -1.4, y: .165, z: -.84, wide: .52, high: .3, deep: .2, turn: .5}
export const DOOR = {x: -.7, wide: .1, high: 1.98}, NIGHT = {x: 1.72, y: .2, z: .02}, SHELF = {x: -1.53, y: .455, z: .4, board: .582}, HOOD = {x: -1.27, y: .74, z: 2.08}
export const LAMPS = [
  {at: [TREE.x, .3, TREE.z], spread: .34, mist: [.0098, .0052, .0034], light: [.12, .055, .021]},
  {at: [DOOR.x, .1, 2.2], spread: .16, mist: [.0082, .0044, .0019]},
  {at: [HOOD.x, HOOD.y - .16, HOOD.z], spread: .2, mist: [.0068, .0036, .0014]},
  {at: [NIGHT.x, NIGHT.y, NIGHT.z], spread: .07, mist: [.0042, .0019, .0006]},
  {at: [TANK.x + .1, TANK.y, TANK.z + .1], spread: .17, mist: [.0002, .0058, .0062], light: [.003, .155, .165]},
  {at: [SHELF.x + .08, SHELF.y, SHELF.z], spread: .15, mist: [.0066, .0031, .0011], light: [.082, .036, .012]}
]
