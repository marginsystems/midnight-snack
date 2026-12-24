// What is seen, as far as numbers can tell.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createCamera} from '../src/camera.js'
import {createCape} from '../src/cape.js'
import {createEnding} from '../src/ending.js'
import {createPuffs, createSparks} from '../src/fire.js'
import {furMesh, grow} from '../src/hair.js'
import {bump} from '../src/hero.js'
import {createHunter} from '../src/hunter.js'
import {LAMPS} from '../src/lamps.js'
import {SHARP, kind} from '../src/light.js'
import {FINE} from '../src/phone.js'
import {CORDS, HIGH, LONG, TITLES} from '../src/spines.js'
import {createWays} from '../src/ways.js'

const SIZE = .0254 / 1.8, {lerp} = T.MathUtils
// Somebody to hang a cape on, who faces +z. Joints in metres, before they are made small.
function wearer() {
  const root = new T.Group(), joint = (x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); root.add(o); return o }; root.scale.setScalar(SIZE)
  const cape = createCape(new T.Scene(), {left: joint(.18, 1.45, 0), right: joint(-.18, 1.45, 0), neck: joint(0, 1.54, 0), chest: joint(0, 1.25, 0), pelvis: joint(0, .95, 0), legs: [.1, -.1].map(x => [.9, .5, .08].map(y => joint(x, y, 0))), arms: [.18, -.18].map(x => [[1.45, 0], [1.2, .12]].map(([y, z]) => joint(x, y, z)))}, SIZE)
  const walk = (seconds, speed, dt = 1 / 60) => { let highest = 0; for (let t = 0; t < seconds; t += dt) { root.position.z += speed * dt; root.updateMatrixWorld(true); cape.update(dt); highest = Math.max(highest, hem().y) } return highest }
  // The middle of the lower edge: how high above the table, and how far in front of whoever wears it.
  const hem = () => { const p = cape.mesh.geometry.attributes.position, n = 13; let y = 0, z = 0; for (let i = p.count - n; i < p.count; i++) { y += p.getY(i) / n; z += p.getZ(i) / n } return {y: y / SIZE, z: (z - root.position.z) / SIZE} }
  // What a roll leaves behind: the cloth wound once round itself, like a rope.
  const wind = () => { const p = cape.mesh.geometry.attributes.position; for (let k = 13; k < p.count; k++) { const row = Math.floor(k / 13), a = row / 16 * Math.PI * 2, x = p.getX(k) - root.position.x, z = p.getZ(k) - root.position.z + .12 * SIZE; p.setX(k, root.position.x + (x * Math.cos(a) - z * Math.sin(a)) * .5); p.setZ(k, root.position.z - .12 * SIZE + (x * Math.sin(a) + z * Math.cos(a)) * .5) } }
  // How wide it lies over the back where it is narrowest. Less than nothing: its left side is on the right.
  const width = () => { const p = cape.mesh.geometry.attributes.position; let least = 9; for (let row = 3; row < 17; row++) least = Math.min(least, (p.getX(row * 13) - p.getX(row * 13 + 12)) / SIZE); return least }
  return {walk, hem, wind, width}
}
// A broken number in a cloud of dust is a white flash over half of the picture.
test('dust and sparks end without a broken number', () => {
  const scene = new T.Scene(), at = new T.Vector3(), puffs = createPuffs(scene), sparks = createSparks(scene)
  for (const life of [.2, .7, 1.1, 1.8]) puffs.puff(at, at, .002, .02, life, .3, 1)
  sparks.burst(at, 40)
  for (let t = 0, i = 0; t < 2.6; i++) {
    const dt = [1 / 60, 1 / 144, .05][i % 3]; t += dt; puffs.update(dt); sparks.update(dt, 720)
    scene.traverse(o => { for (const [name, a] of Object.entries(o.geometry?.attributes || {})) assert.ok(a.array.every(Number.isFinite), name + ' is broken after ' + t.toFixed(2) + ' s') })
  }
})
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
// A table with boxes on it: [x, y, z of the middle, width, height, depth], m.
const table = boxes => new MeshBVH(mergeGeometries([[0, -.01, 0, 1.8, .02, 1.1], ...boxes].map(([x, y, z, w, h, d]) => new T.BoxGeometry(w, h, d).translate(x, y, z))))
const someone = (x, z) => ({pos: new T.Vector3(x, 0, z), vel: new T.Vector3(), chest: new T.Vector3(x, .018, z), state: 'move'})
test('under a board the lens does not jump from one side of it to the other', () => {
  for (const high of [.026, .03, .034]) {
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, table([[0, high, .16, .3, .004, .1]])), hero = someone(0, .1), was = new T.Vector3(), step = new T.Vector3(), last = new T.Vector3(); let worst = 0
    for (let i = 0; i < 150; i++) { cam.idle = 0; hero.vel.z = -.1; hero.pos.z -= .1 / 60; hero.chest.z = hero.pos.z; was.copy(lens.position); cam.follow(1 / 60, i / 60, hero); step.subVectors(lens.position, was); if (i > 2) worst = Math.max(worst, step.distanceTo(last)); last.copy(step) }
    assert.ok(worst < .007, `${high}: ${(worst * 1000).toFixed(1)} mm from one picture to the next`)
  }
})
test('looking back shows the face, and turning round from there does not move the lens', () => {
  const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, nothing), hero = someone(0, .1), run = (n, back) => { for (let i = 0; i < n; i++) { cam.idle = 0; cam.follow(1 / 60, i / 60, hero, {back}) } }
  run(60, false); assert.ok(lens.position.z > .13, 'it is behind them'); assert.equal(cam.about(), false); run(60, true); assert.ok(lens.position.z < .06, 'it is in front of them'); assert.equal(cam.yaw, 0)
  const was = lens.position.clone(); assert.equal(cam.about(), true); run(1, false); assert.ok(lens.position.distanceTo(was) < .004, (lens.position.distanceTo(was) * 1000).toFixed(1) + ' mm')
})
// How far is this flame from the line between the lens and somebody? Under a centimetre they are lost in its glare.
const beside = (lens, who, {x, y, z}) => { const flame = new T.Vector3(x, y + .002, z); /* the middle of the flame, as in ending.js */ return new T.Line3(lens.position, who).closestPointToPoint(flame, true, new T.Vector3()).distanceTo(flame) }
test('whoever looks back while they light a candle stands beside its flame, not behind it', () => {
  const at = new T.Vector3(.1, .0245, -.05); let hidden = 0
  for (const candles of [[], [{at}]]) for (const turn of [0, .9, 2, -1.4]) for (const off of [-.5, 0, .5, 1]) for (const side of [1, -1]) {
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, nothing), hero = someone(at.x + Math.sin(turn) * .2, at.z + Math.cos(turn) * .2), foe = new T.Vector3(at.x + Math.sin(turn) * .4, .016, at.z + Math.cos(turn) * .4), was = new T.Vector3(), name = `${turn}, ${off}, ${side}`; let t = 0, burns = 0; cam.yaw = turn + off
    while (burns < 30) { // half a second of its light
      const walks = Math.hypot(hero.pos.x - at.x, hero.pos.z - at.z) > .034; hero.vel.set(-Math.sin(turn), 0, -Math.cos(turn)).multiplyScalar(walks ? .13 : 0); hero.pos.addScaledVector(hero.vel, 1 / 60); hero.chest.copy(hero.pos).setY(.018); if (!walks) burns++; cam.idle = 0; was.copy(lens.position)
      cam.follow(1 / 60, t, hero, {back: t > .2, beast: foe, face: foe, candles, sideOf: () => side}); t += 1 / 60; if (cam.rear > .97 && candles.length) assert.ok(lens.position.distanceTo(was) < .0045, `${name}: ${(lens.position.distanceTo(was) * 1000).toFixed(1)} mm from one picture to the next`)
    }
    const gap = beside(lens, hero.chest, at); if (!candles.length) hidden += gap < .012; else assert.ok(gap > .015, `${name}: ${(gap * 1000).toFixed(0)} mm`)
    was.copy(lens.position); assert.equal(cam.about(), true); cam.follow(1 / 60, t, hero, {candles}); assert.ok(lens.position.distanceTo(was) < .004, `${name}: turning round from there moves it by ${(lens.position.distanceTo(was) * 1000).toFixed(1)} mm`)
  }
  assert.ok(hidden > 4, 'without that they would be')
})
test('whoever walks round a candle while they look back does not throw the lens about', () => {
  const at = new T.Vector3(.1, .0245, -.05)
  for (const way of [1, -1]) for (const side of [1, -1]) for (const far of [.06, .09]) {
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, nothing), hero = someone(at.x, at.z + far), old = [new T.Vector3(), new T.Vector3()]; let most = 0
    for (let k = 0; k < 420; k++) {
      const w = way * Math.max(0, k - 60) / 60 * 1.1; hero.vel.set(Math.cos(w), 0, -Math.sin(w)).multiplyScalar(k > 60 ? way * 1.1 * far : 0); hero.pos.set(at.x + Math.sin(w) * far, 0, at.z + Math.cos(w) * far); hero.chest.copy(hero.pos).setY(.018); cam.idle = 0
      cam.follow(1 / 60, k / 60, hero, {back: true, candles: [{at}], sideOf: () => side}); if (k > 64) most = Math.max(most, lens.position.clone().add(old[1]).addScaledVector(old[0], -2).length()); old[1].copy(old[0]); old[0].copy(lens.position)
    }
    assert.ok(most < .0012, `${way}, ${side}, ${far}: ${(most * 1000).toFixed(1)} mm from one picture to the next`)
  }
})
test('turning round does not make the picture jump, with a spider in it and from any height', () => {
  for (const [x, up] of [[.05, 0], [-.05, 0], [.03, 160], [.06, -60]]) {
    const lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), cam = createCamera(lens, nothing), hero = someone(0, .1), face = new T.Vector3(x, .02, .21), at = new T.Vector3(), was = new T.Vector3(), now = new T.Vector3(), step = () => { cam.idle = 0; at.copy(lens.position); lens.getWorldDirection(was); cam.follow(1 / 60, 0, hero, {back, face, beast: face}); return [lens.position.distanceTo(at) * 1000, was.angleTo(lens.getWorldDirection(now)) * 57.3] }; let back = false
    for (let i = 0; i < 60; i++) step(); back = true; for (let i = 0; i < 90; i++) step(); cam.turn(0, up, .0021); step()
    assert.equal(cam.about(), true); back = false; for (let i = 0; i < 40; i++) { const [mm, degrees] = step(); assert.ok(mm < 2.5 && degrees < 1.2, `${x} ${up}: ${mm.toFixed(1)} mm and ${degrees.toFixed(1)} degrees in picture ${i}`) }
  }
})
test('at the end the lens comes to rest low over the table, goes through nothing, and sees all three', () => {
  const things = [[-.1, .09, .1, .3, .18, .3], [-.42, .08, -.24, .2, .16, .12], [.15, .2, -.1, .06, .4, .06]], places = [[-.4, .05], [.33, .2], [.05, -.3]], flames = places.map(([x, z]) => new T.Vector3(x, .0245, z)), ray = new T.Ray(), was = new T.Vector3(); let tried = 0
  const bvh = table(things), hits = (from, to) => { ray.origin.copy(from); ray.direction.subVectors(to, from); const l = ray.direction.length(); if (l < 1e-6) return false; ray.direction.divideScalar(l); const h = bvh.raycastFirst(ray, T.DoubleSide); return !!h && h.distance < l }
  for (const [i, [x, z]] of places.entries()) for (let turn = 0; turn < 6; turn++) for (const wide of [16 / 9, 9 / 16]) {
    const w = turn * Math.PI / 3, hero = someone(x + Math.sin(w) * .056, z + Math.cos(w) * .056), lens = new T.PerspectiveCamera(50, wide, .0035, 14), cam = createCamera(lens, bvh), at = `candle ${i}, ${turn}, ${wide.toFixed(1)}`; cam.yaw = w; for (let k = 0; k < 40; k++) cam.follow(1 / 60, 0, hero)
    if (cam.gap > .05) continue; tried++; const end = createEnding(lens, bvh, cam, flames), {seat, door} = end.begin(hero, i, new T.Vector3(x + .2, .016, z + .1)); was.copy(lens.position); let fastest = 0
    for (let k = 0; k < 400; k++) { end.step(k / 60, 0, null); fastest = Math.max(fastest, lens.position.distanceTo(was)); assert.ok(!hits(was, lens.position), `${at}: through something after ${(k / 60).toFixed(1)} s`); was.copy(lens.position) }
    lens.updateMatrixWorld(); assert.ok(was.y < .16, at + ': it is low'); assert.ok(fastest < .014, `${at}: ${(fastest * 60).toFixed(2)} m/s`); assert.ok(seat.distanceTo(hero.pos) > .07, at + ': the spider does not sit on anybody')
    for (const [who, p] of [['hero', hero.chest], ['flame', flames[i]], ['spider', seat.clone().setY(.018)]]) { const {x, y} = p.clone().project(lens); assert.ok(Math.abs(x) < .92 && Math.abs(y) < .92, `${at}: ${who} at ${x.toFixed(2)}, ${y.toFixed(2)}`); assert.ok(!hits(lens.position, p), `${at}: something hides the ${who}`) }
    assert.ok(beside(lens, hero.chest, flames[i]) > .011, `${at}: the hero stands behind the flame`)
    if (door) { assert.ok(end.unseen(door), at + ': nobody sees where it comes from'); assert.ok(!hits(door.clone().setY(.016), seat.clone().setY(.016)), at + ': and its way is free') }
  }
  assert.ok(tried > 22, `only ${tried} of 36 places had room for a lens`)
})
test('the lens leaves the glare of a flame and does not go through it again', () => {
  const flame = new T.Vector3(.05, .0245, .05)
  for (let turn = 0; turn < 8; turn++) {
    const w = turn * Math.PI / 4, hero = someone(flame.x + Math.sin(w) * .032, flame.z + Math.cos(w) * .032), lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), bvh = table([]), cam = createCamera(lens, bvh), end = createEnding(lens, bvh, cam, [flame]); let lost = 0, times = 0, was = false
    lens.position.set(flame.x - Math.sin(w) * .034, .0253, flame.z - Math.cos(w) * .034); lens.lookAt(hero.chest); lens.updateMatrixWorld(); end.begin(hero, 0, new T.Vector3(.3, .016, .1))
    for (let k = 0; k < 330; k++) { end.step(k / 60, 0, null); const is = beside(lens, hero.chest, flame) < .009; lost += is; times += is && !was; was = is }
    assert.equal(times, 1, `${turn}: ${times} times behind the flame`); assert.ok(lost < 75, `${turn}: behind it for ${(lost / 60).toFixed(1)} s`)
  }
})
test('where there is no room at the flame the spider stays where it is', () => {
  const flame = new T.Vector3(0, .0245, 0), hero = someone(0, .032), lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), bvh = table([[.06, .05, 0, .02, .1, .2], [-.06, .05, 0, .02, .1, .2], [0, .05, -.06, .1, .1, .02], [0, .05, .07, .1, .1, .02]]), cam = createCamera(lens, bvh), spider = new T.Vector3(.2, .016, .1)
  for (let k = 0; k < 40; k++) cam.follow(1 / 60, 0, hero); const {seat, path} = createEnding(lens, bvh, cam, [flame]).begin(hero, 0, spider), was = seat.clone(); spider.set(-.3, .016, .3); assert.ok(seat.equals(was), 'it does not move with it'); assert.ok(path(spider).at(-1).distanceTo(was) < 1e-6)
})
test('a spider that runs through under the lens does not kick it', () => {
  const flame = new T.Vector3(.05, .0245, .05), film = (turn, spider) => {
    const hero = someone(flame.x + Math.sin(turn) * .032, flame.z + Math.cos(turn) * .032), lens = new T.PerspectiveCamera(50, 16 / 9, .0035, 14), bvh = table([]), cam = createCamera(lens, bvh), end = createEnding(lens, bvh, cam, [flame]), places = []; cam.yaw = turn; for (let k = 0; k < 40; k++) cam.follow(1 / 60, 0, hero)
    end.begin(hero, 0, new T.Vector3(.3, .016, .1)); for (let k = 0; k < 330; k++) { end.step(k / 60, 0, spider?.(k)); places.push(lens.position.clone()) } return places
  }
  for (let turn = 0; turn < 6; turn++) for (const when of [70, 130, 200]) {
    const free = film(turn, null), under = free[when].clone().setY(.016), spider = k => under.clone().add(new T.Vector3(Math.sin(turn * 2), 0, Math.cos(turn * 2)).multiplyScalar(.3 * (k - when) / 60)), kicked = film(turn, spider); let most = 0, least = 1
    for (let k = 2; k < 330; k++) { most = Math.max(most, kicked[k].clone().add(kicked[k - 2]).addScaledVector(kicked[k - 1], -2).length()); least = Math.min(least, kicked[k].distanceTo(spider(k))) }
    assert.ok(most < .0009, `${turn}, ${when}: ${(most * 1000).toFixed(1)} mm from one picture to the next`); assert.ok(least > .035, `${turn}, ${when}: ${(least * 1000).toFixed(0)} mm from the spider`)
  }
})
test('the spider goes round things to its place at the flame, and not over anybody', () => {
  const flame = new T.Vector3(0, .0245, 0), seat = new T.Vector3(.047, 0, -.047), lens = new T.Vector3(-.055, .025, .011), bvh = table([[0, .012, 0, .038, .024, .038], [.11, .011, -.03, .04, .022, .04], [-.02, .04, -.15, .26, .08, .1], [.42, .02, .05, .04, .04, .16]]), ways = createWays(bvh, [flame])
  for (const [x, z] of [[.15, .2], [-.2, .1], [.28, -.1], [.02, .28], [.56, .05]]) {
    const hero = {...someone(.007, .032), safe: 0}, spider = createHunter(new T.Scene(), bvh, .02, {leap() {}, land() {}, crouch() {}, hunt() {}}), at = `from ${x}, ${z}`; let high = 0, near = 1, hot = 1
    spider.place(x, z, 0); spider.set('freeze', 9); spider.settle(seat, flame, null, null, p => ways(0, p, hero.pos, lens).to(seat))
    for (let i = 0; i < 420 && spider.state !== 'warm'; i++) { spider.update(1 / 60, hero, [], 1); high = Math.max(high, spider.pos.y); near = Math.min(near, Math.hypot(spider.pos.x - hero.pos.x, spider.pos.z - hero.pos.z)); hot = Math.min(hot, Math.hypot(spider.pos.x, spider.pos.z)) }
    assert.equal(spider.state, 'warm', at); assert.ok(high < .024, `${at}: it climbs ${(high * 1000).toFixed(0)} mm high`); assert.ok(near > .045, `${at}: ${(near * 1000).toFixed(0)} mm from the hero`); assert.ok(hot > .04, `${at}: ${(hot * 1000).toFixed(0)} mm from the flame`)
    const {long, to} = ways(0, {x, z}, hero.pos, lens); assert.ok(long(seat) < 2.2 * Math.hypot(x - seat.x, z - seat.z), at + ': no long way round'); assert.ok(to(seat).at(-1).distanceTo(seat) < 1e-6)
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
test('the further away, the fewer strands are drawn, and the shader leaves out the same ones', () => {
  const ALL = 3000; let n = 1; const random = () => (n = n * 16807 % 2147483647) / 2147483647, coat = grow(ALL, (i, o) => { o.root.set(random(), random(), random()); o.normal.set(0, 1, 0); o.lean.set(0, 0, 1); o.width = .03 + random() * .02 }, random)
  const mesh = furMesh(coat), camera = new T.PerspectiveCamera(50, 16 / 9, .01, 10); mesh.scale.setScalar(.003); mesh.updateMatrixWorld()
  const drawn = far => { camera.position.set(0, 0, far); camera.updateMatrixWorld(); mesh.onBeforeRender(null, null, camera); const count = coat.instanceCount; mesh.onAfterRender(); assert.equal(coat.instanceCount, ALL); return count }
  assert.equal(drawn(.05), ALL); assert.equal(drawn(.15), ALL); const few = drawn(3), some = drawn(.5); assert.ok(some < ALL * .7 && some > few, some + ' of them'); assert.ok(few > ALL * .37 && few < ALL * .43, few + ' of them')
  // Whatever the shader keeps has to be among them.
  const [, enough, least] = mesh.material.vertexShader.match(/clamp\(([\d.]+) \* shape\.y.*, ([\d.]+), 1\.\)/), {shape} = coat.attributes
  for (let i = some; i < ALL; i++) { const x = shape.getZ(i) * 57.31, kept = Math.min(1, Math.max(least, enough * shape.getY(i) * .003 * camera.projectionMatrix.elements[5] * 1080 / 2 / .5)); assert.ok(x - Math.floor(x) > kept, 'strand ' + i) }
})
test('what lies side by side on the pages of a book does so in the light maps too', async () => {
  await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder}), isPaper = p => /book.*paper/.test(p.getMaterial()?.getName())
  const books = (await io.read(fileURLToPath(new URL('../public/data/kitchen.glb', import.meta.url)))).getRoot().listNodes().filter(o => o.getMesh()?.listPrimitives().some(isPaper)); assert.equal(books.length, 5)
  const DOT = 2 // a dot of the maps is so wide on the pages, mm
  for (const node of books) {
    const p = node.getMesh().listPrimitives().find(isPaper), [size] = node.getWorldScale(), [P, L] = ['POSITION', 'TEXCOORD_1'].map(n => p.getAttribute(n)), index = p.getIndices().getArray(), sides = [[], [], []], [a, b, c, n] = [0, 0, 0, 0].map(() => new T.Vector3()); let thin = 0, open = 0
    for (let i = 0; i < index.length; i += 3) {
      [a, b, c].forEach((v, k) => v.fromArray(P.getElement(index[i + k], [])).multiplyScalar(size * 1000)); n.crossVectors(b.clone().sub(a), c.clone().sub(a)); const area = n.length() / 2; n.normalize()
      const side = [n.x > .8, n.x < -.8, n.z < -.8].indexOf(true); if (side < 0) continue; open++
      const [q, r, s] = [0, 1, 2].map(k => L.getElement(index[i + k], []).map(v => v * 3072)), dots = Math.abs((r[0] - q[0]) * (s[1] - q[1]) - (s[0] - q[0]) * (r[1] - q[1])) / 2; if (dots * DOT * DOT < area / 2) thin++ // it has less than half of the dots it should have
      for (const [v, l] of [[a, q], [b, r], [c, s]]) sides[side].push([side === 2 ? v.x : v.z, v.y, ...l])
    }
    assert.ok(open > 900 && thin < open * .03, `${node.getName()}: ${thin} of ${open} faces are squeezed together`)
    // Corners less than half a dot apart on the book are never two dots apart in the maps.
    for (const side of sides) { side.sort((x, y) => x[0] - y[0]); for (let i = 0; i < side.length; i++) for (let k = i + 1; k < side.length && side[k][0] - side[i][0] < DOT / 2; k++) if (Math.abs(side[k][1] - side[i][1]) < DOT / 2) assert.ok(Math.hypot(side[k][2] - side[i][2], side[k][3] - side[i][3]) < 2, node.getName() + ' falls apart') }
  }
})
test('whoever lights the last candle under a leaping spider is not landed on, and it sits down at the flame', () => {
  const flame = new T.Vector3(0, .0245, -.056), seat = new T.Vector3(.02, 0, -.119), ways = createWays(table([]), [flame])
  const leaping = from => {
    const hero = {...someone(0, 0), safe: 0}, spider = createHunter(new T.Scene(), table([]), .02, {leap() {}, land() {}, crouch() {}, hunt() {}}), step = () => { spider.update(1 / 60, hero, [], 1); return Math.hypot(spider.pos.x, spider.pos.z) }
    spider.reset(Math.sin(from) * .15, Math.cos(from) * .15, from + Math.PI); spider.set('crouch', .4); for (let i = 0; i < 120 && spider.state !== 'pounce'; i++) step(); assert.equal(spider.state, 'pounce', 'it leaps'); return {hero, spider, step}
  }
  for (const from of [0, 2.2, 4.4]) {
    let bite = 0; const {hero, spider, step} = leaping(from); while (!spider.caught(hero) && bite < 60) { step(); bite++ } assert.ok(bite > 10 && bite < 60, 'it would have bitten')
    for (const early of [1, 3, 6, 10, 15, bite]) {
      const {hero, spider, step} = leaping(from), at = `from ${from}, ${early} pictures before the bite`, look = new T.Vector3(); let near = 1, turned = 0, was = 1; for (let i = 0; i < bite - early; i++) was = step()
      look.copy(spider.forward).setY(0); spider.settle(seat, flame, null, null, p => ways(0, p, hero.pos, new T.Vector3(0, .025, .1)).to(seat)); for (let i = 0; i < 480 && spider.state !== 'warm'; i++) { near = Math.min(near, step()); if (spider.body.mode === 'air') turned = Math.max(turned, look.angleTo(spider.forward.clone().setY(0))) }
      assert.ok(near > Math.min(.04, was - .003), `${at}: ${(near * 1000).toFixed(0)} mm, it was at ${(was * 1000).toFixed(0)}`); assert.ok(turned < .5, `${at}: it turns round in the air`); assert.equal(spider.state, 'warm', at); for (let i = 0; i < 300; i++) step(); assert.ok(Math.hypot(spider.pos.x - seat.x, spider.pos.z - seat.z) < .025, at + ': it stays there')
    }
  }
})
