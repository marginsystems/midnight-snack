// What is seen, as far as numbers can tell.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createCamera} from '../src/camera.js'
import {createCape} from '../src/cape.js'
import {bump} from '../src/hero.js'
import {LAMPS} from '../src/lamps.js'
import {SHARP, kind} from '../src/light.js'
import {FINE} from '../src/phone.js'
import {CORDS, HIGH, LONG, TITLES} from '../src/spines.js'

const SIZE = .0254 / 1.8, {lerp} = T.MathUtils
// Somebody to hang a cape on, who faces +z. Joints in metres, before they are made small.
function wearer() {
  const root = new T.Group(), joint = (x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); root.add(o); return o }; root.scale.setScalar(SIZE)
  const cape = createCape(new T.Scene(), {left: joint(.18, 1.45, 0), right: joint(-.18, 1.45, 0), neck: joint(0, 1.54, 0), chest: joint(0, 1.25, 0), pelvis: joint(0, .95, 0), legs: [.1, -.1].map(x => [.9, .5, .08].map(y => joint(x, y, 0)))}, SIZE)
  const walk = (seconds, speed, dt = 1 / 60) => { let highest = 0; for (let t = 0; t < seconds; t += dt) { root.position.z += speed * dt; root.updateMatrixWorld(true); cape.update(dt); highest = Math.max(highest, hem().y) } return highest }
  // The middle of the lower edge: how high above the table, and how far in front of whoever wears it.
  const hem = () => { const p = cape.mesh.geometry.attributes.position, n = 13; let y = 0, z = 0; for (let i = p.count - n; i < p.count; i++) { y += p.getY(i) / n; z += p.getZ(i) / n } return {y: y / SIZE, z: (z - root.position.z) / SIZE} }
  // What a roll leaves behind: the cloth wound once round itself, like a rope.
  const wind = () => { const p = cape.mesh.geometry.attributes.position; for (let k = 13; k < p.count; k++) { const row = Math.floor(k / 13), a = row / 16 * Math.PI * 2, x = p.getX(k) - root.position.x, z = p.getZ(k) - root.position.z + .12 * SIZE; p.setX(k, root.position.x + (x * Math.cos(a) - z * Math.sin(a)) * .5); p.setZ(k, root.position.z - .12 * SIZE + (x * Math.sin(a) + z * Math.cos(a)) * .5) } }
  // How wide it lies over the back where it is narrowest. Less than nothing: its left side is on the right.
  const width = () => { const p = cape.mesh.geometry.attributes.position; let least = 9; for (let row = 3; row < 17; row++) least = Math.min(least, (p.getX(row * 13) - p.getX(row * 13 + 12)) / SIZE); return least }
  return {walk, hem, wind, width}
}
test('the cape hangs, and a start does not throw it over the hips', () => {
  const w = wearer(); w.walk(1.5, 0); const still = w.hem(); assert.ok(still.y > .1 && still.y < .55, 'hangs at ' + still.y.toFixed(2))
  const walking = w.walk(1, .1); assert.ok(walking < .68, 'walking it rose to ' + walking.toFixed(2)); const running = w.walk(1, .17); assert.ok(running < .76, 'running it rose to ' + running.toFixed(2))
})
test('it stays behind whoever walks', () => { const w = wearer(); w.walk(.5, 0); w.walk(3, .1); assert.ok(w.hem().z < -.12, 'it is at ' + w.hem().z.toFixed(2)) })

test('a second after a roll it covers the back again', () => { const w = wearer(); w.walk(1, .1); const wide = w.width(); assert.ok(wide > .2, 'it hangs ' + wide.toFixed(2) + ' wide'); w.wind(); assert.ok(w.width() < 0, 'it is wound up'); w.walk(1, .1); assert.ok(w.width() > wide * .7, `it is ${w.width().toFixed(2)} wide, and was ${wide.toFixed(2)}`) })

const nothing = {raycastFirst: () => null, closestPointToPoint: () => null}
function seen(aspect) {
  const lens = new T.PerspectiveCamera(50, aspect, .0035, 14), cam = createCamera(lens, nothing), pos = new T.Vector3(.1, 0, .1), hero = {pos, vel: new T.Vector3(), chest: new T.Vector3(.1, .018, .1), state: 'move'}
  for (let i = 0; i < 90; i++) cam.follow(1 / 60, i / 60, hero); lens.updateMatrixWorld(true); return {chest: hero.chest.clone().project(lens), feet: pos.clone().project(lens), flame: new T.Vector3(.1, .047, .1).project(lens)}
}
test('on a wide screen the hero walks right of the middle', () => { const {chest} = seen(16 / 9); assert.ok(chest.x > .03 && chest.x < .3, chest.x.toFixed(2)) })
test('on a phone they walk in the middle, above the thumbs, with the flame in the picture', () => { const {chest, feet, flame} = seen(390 / 844); assert.ok(Math.abs(chest.x) < .12, chest.x.toFixed(2)); assert.ok(feet.y > -.62, feet.y.toFixed(2)); assert.ok(flame.y < .85, flame.y.toFixed(2)) })
test('beside a wall the camera stays out of it', () => {
  // A wall on the right, one hero's width away. Its x is all that matters.
  for (const gap of [.007, .010, .014]) {
    const wall = .1 + gap, room = {raycastFirst: ray => ray.direction.x > 1e-6 && ray.origin.x < wall ? {distance: (wall - ray.origin.x) / ray.direction.x} : null, closestPointToPoint: (p, out, least, most) => { const distance = Math.abs(wall - p.x); return distance < most ? Object.assign(out, {point: new T.Vector3(wall, p.y, p.z), distance}) : null }}
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, room), hero = {pos: new T.Vector3(.1, 0, .1), vel: new T.Vector3(), chest: new T.Vector3(.1, .018, .1), state: 'move'}
    for (let i = 0; i < 120; i++) { cam.idle = 0; cam.follow(1 / 60, i / 60, hero) }
    assert.ok(lens.position.x < wall - .0062, `${gap}: ${((wall - lens.position.x) * 1000).toFixed(1)} mm`); assert.ok(cam.gap < .01, 'and nothing has to open for it')
  }
})
test('whoever runs behind a corner is seen through it at once', () => {
  // The end of a board between the lens and whoever runs to the right behind it: how many pictures hide half of them before it opens.
  for (const board of [.104, .107, .112]) {
    const edge = .11, room = {closestPointToPoint: () => null, raycastFirst: ({origin: o, direction: d}) => { const far = (board - o.z) / d.z; return far > 0 && o.x + d.x * far > edge ? {distance: far} : null }}
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, room), hero = {pos: new T.Vector3(.09, 0, .1), vel: new T.Vector3(), chest: new T.Vector3(.09, .018, .1), state: 'move'}; let half = 0
    for (let i = 0; i < 90; i++) {
      if (i > 59) { hero.vel.x = .17; hero.pos.x += .17 / 60; hero.chest.x = hero.pos.x } cam.idle = 0; cam.follow(1 / 60, i / 60, hero)
      const {x, z} = lens.position; if (lerp(hero.pos.x + .004, x, (board - hero.pos.z) / (z - hero.pos.z)) > edge && cam.gap < .6) half++
    }
    assert.ok(cam.gap > .9, 'it opens'); assert.ok(half <= 3, `${half} pictures at ${board}`)
  }
})
test('the lens goes round until the face of the spider is not behind the hero any more', () => {
  const look = (off, turn, face) => {
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, nothing), hero = {pos: new T.Vector3(.1, 0, .1), vel: new T.Vector3(), chest: new T.Vector3(.1, .018, .1), state: 'move'}, eyes = new T.Vector3(.1 + Math.sin(turn) * off, .0165, .1 - Math.cos(turn) * off)
    for (let i = 0; i < 90; i++) { cam.idle = 0; cam.follow(1 / 60, i / 60, hero, {face: face ? eyes : null}) } const way = p => Math.atan2(p.x - lens.position.x, lens.position.z - p.z), wide = (half, p) => Math.atan(half / Math.hypot(p.x - lens.position.x, p.z - lens.position.z))
    return {apart: Math.abs(way(hero.pos) - way(eyes)), need: wide(.0072, hero.pos) + wide(.0088, eyes), both: [hero.chest, eyes].every(p => Math.abs(p.clone().project(lens).x) < .8), yaw: cam.yaw}
  }
  for (const off of [.05, .08, .14]) for (const turn of [-.12, 0, .12]) { const {apart, need, both, yaw} = look(off, turn, true); assert.ok(apart > need, `${off} m, ${turn}: ${apart.toFixed(2)} apart, ${need.toFixed(2)} needed`); assert.ok(both, 'both are in the picture'); assert.equal(yaw, 0) } // the steering does not turn with it
  const {apart, need} = look(.08, 0, false); assert.ok(apart < need, 'without it the face would be hidden')
})
test('nobody walks through a spider, and nobody gets stuck on it', () => {
  for (const aim of [-.004, 0, .003]) for (const speed of [.1, .17]) {
    const pos = new T.Vector3(aim, 0, .06), vel = new T.Vector3(0, 0, -speed), body = {at: new T.Vector3(0, .004, 0), r: .0095}; let least = 9
    for (let i = 0; i < 90; i++) { pos.addScaledVector(vel, 1 / 60); bump(pos, vel, body, 1 / 60); least = Math.min(least, Math.hypot(pos.x, pos.z)) } assert.ok(least > .0105, `${aim}, ${speed}: ${(least * 1000).toFixed(1)} mm from its middle`); assert.ok(pos.z < -.02, 'they come out behind it')
  }
  const pos = new T.Vector3(0, .05, 0); assert.equal(bump(pos, new T.Vector3(), {at: new T.Vector3(0, .004, 0), r: .0095}, 1 / 60), false) // on a cake above it
})
test('the far lamps stand in the room and not on the table', () => {
  for (const {at: [x, , z], spread, mist, light = []} of LAMPS) { assert.ok(Math.abs(x) < 1.76 && z > -1.02 && z < 2.3); assert.ok(Math.abs(x) > .86 || Math.abs(z) > .48); assert.ok(spread > 0 && [...mist, ...light].every(v => v >= 0 && v < .3)) }
})
test('five books, each with a title of its own and room for it between the cords', () => {
  assert.equal(TITLES.length, 5); assert.equal(new Set(TITLES.map(t => t[0])).size, 5); assert.deepEqual([...CORDS].sort((a, b) => a - b), CORDS); assert.ok(CORDS[0] > HIGH / 2 && CORDS.at(-1) < LONG - HIGH / 2 && CORDS[2] - CORDS[1] > 90)
})
test('every surface that is drawn from a sharp picture has one', () => {
  const b = readFileSync(new URL('../public/data/kitchen.glb', import.meta.url)), {materials} = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
  assert.deepEqual(materials.map(m => m.name).filter(n => SHARP.test(kind(n))).sort(), [...FINE].sort())
})
