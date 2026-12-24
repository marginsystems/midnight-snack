// The camera stays low, so that a sugar cube is a boulder and a teapot is a cathedral.
import * as T from 'three'
import {wrap} from './guard.js'
const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils, LEAST = .62 // it never comes closer than this part of its distance: what is still in the way then opens, see `cutaway`
const BEAST = .042 // and this far away from the middle of the spider
const BODY = [[-.0042, .017], [-.0036, .009], [0, .0165], [.0036, .009], [.0042, .017]] // how far to the side and how high, m
const PAIR = {hero: .0092, face: .0105} // half as wide as whoever carries the match, and as the face of the spider, m
const REAR = {turn: Math.PI - .55, far: .8, wide: 4, past: .9} // looking back: how far round the hero the lens goes, on the side where no match is in the way, how close it comes, how much wider it gets, and how far it keeps from a candle in front of them
const SKIN = .0064 // nearer than this to anything, and the corners of the picture would cut into it
export function createCamera(camera, bvh) {
  const at = new V(), want = new V(), focus = new V(), dir = new V(), side = new V(), across = new V(), eye = new V(), probe = new V(), nudge = new V(), out_ = new V(), ray = new T.Ray(), noise = (t, s) => Math.sin(t * 13.1 + s) * .5 + Math.sin(t * 29.7 + s * 2.1) * .3 + Math.sin(t * 7.3 + s * 3.3) * .4
  const s = {yaw: 0, pitch: .06, far: .079, fov: 47, near: .06, back: .2, open: .8, shake: 0, idle: 9, drift: 0, calm: 0, kick: 0, gap: 0, aside: 0, pan: 0, hand: -1, rear: 0, spin: 0, close: 0, round: 0, way: 0}
  let room = 1, slide = .0085, first = true, hid = 0, pull = 0, panned = 0, carry = 0, rise = 0, since = 9; const wall = {}, left_ = () => 1 - smoothstep(since, 0, .7)
  // How far back is free? Feel with a few rays, so the lens never ends up inside a book.
  function free(from, to, wide = .0034) {
    dir.subVectors(to, from); const l = dir.length(); dir.divideScalar(l); across.set(-dir.z, 0, dir.x).normalize(); let least = l
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -.7]]) { ray.origin.copy(from).addScaledVector(across, x * wide); ray.origin.y += y * wide; ray.direction.copy(dir); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h) least = Math.min(least, h.distance - .004) }
    return clamp(least / l, 0, 1)
  }
  // Is half of somebody behind something, seen from here? Asked where they really are: the view follows a little late, and whoever runs round a corner is ahead of it.
  function covered(pos, from) {
    let left = 0, right = 0
    for (const [x, y] of BODY) { probe.copy(pos).addScaledVector(side, x); probe.y += y; ray.direction.subVectors(from, probe); const l = ray.direction.length(); ray.direction.divideScalar(l); ray.origin.copy(probe); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < l) { if (x <= 0) left++; if (x >= 0) right++ } }
    return left > 1 || right > 1
  }
  // Whoever walks towards the spider would stand right in front of its face. So the lens goes round to one side until both can be seen, and comes
  // back when it is gone. The steering does not turn with it. Rather to the right, then it stands on the left: the match is in the right hand.
  function pair(real, hero, face, far, tall) {
    let to = 0, pan = 0
    if (face) {
      const x = face.x - hero.pos.x, z = face.z - hero.pos.z, off = Math.hypot(x, z), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), at = Math.atan2(x * cos - z * sin, -x * sin - z * cos) // seen over the hero's shoulder. Less than nothing is left
      const near = smoothstep(off, .012, .024) * (1 - smoothstep(off, .24, .34)) * (1 - smoothstep(face.y, .026, .042)) * (1 - smoothstep(Math.abs(at), 1, 1.35))
      if (near > 0) {
        const wide = (PAIR.hero * (far + off) / far + PAIR.face) / off, need = more => Math.asin(clamp(wide + more, 0, .68)), left = Math.min(0, -need(slide / far) - at), right = Math.max(0, need(-slide / far) - at) // it stands a little to the right already
        if (s.hand < 0 ? -left > right + .35 : right > -left + .2) s.hand = -s.hand
        to = (s.hand < 0 ? left : right) * near; const seen = at + s.aside; pan = -Math.atan2(off * Math.sin(seen), far + off * Math.cos(seen)) * .42 * near * (1 - .4 * tall)
      }
    }
    s.aside = first ? 0 : damp(s.aside, to, Math.abs(to) > Math.abs(s.aside) ? 5.5 : 2.6, real); s.pan = first ? 0 : damp(s.pan, pan, 3.2, real)
  }
  // Whoever looks back while they reach for a candle has it right between themselves and the lens, and its flame would leap up in front of their face.
  // So the lens goes round to one side of it: where it looks better, if there is room.
  function past(real, {pos}, candles, sideOf, view, rear, place) {
    let to = 0, near = 0, i = -1; for (const [k, {at}] of candles.entries()) { const n = 1 - smoothstep(Math.hypot(at.x - pos.x, at.z - pos.z), .07, .17); if (n > near) { near = n; i = k } }
    if (i < 0 || rear < .02) s.way = 0
    else { // it keeps to its side until they are well past the candle on the other one
      const {at} = candles[i], there = Math.atan2(at.x - pos.x, at.z - pos.z), off = wrap(view - there), room = way => free(focus, place(there + way * REAR.past), .013)
      if (!s.way && Math.abs(off) < REAR.past) { const best = Math.abs(off) > .3 ? Math.sign(off) : sideOf(pos, i); s.way = room(best) < .9 && room(-best) > room(best) ? -best : best }
      const stay = 1 - smoothstep(-off * s.way, REAR.past, REAR.past + .6); to = s.way * Math.max(0, REAR.past - off * s.way) * stay * near * rear; if (!stay) s.way = 0
    }
    s.round = first ? 0 : damp(s.round, to, 5, real)
  }
  const beyond = (p, q) => { dir.subVectors(q, p); const l = dir.length(); ray.origin.copy(p); ray.direction.copy(dir).divideScalar(l); const h = bvh.raycastFirst(ray, T.DoubleSide); return !!h && h.distance < l }
  const beside_ = p => { ray.origin.copy(p); ray.direction.copy(side); const h = bvh.raycastFirst(ray, T.DoubleSide); return h ? h.distance : 1 }
  return Object.assign(s, {
    turn(x, y, rate) { s.yaw -= x * rate; s.pitch = clamp(s.pitch + y * rate * .8, -.12, .95); s.idle = 0 },
    cut() { first = true; since = 9 },
    // Whoever looks back can turn round and face it. The lens stays where it is, and from now on this way is ahead. How it looked there, a little aside and from above, fades out.
    about() { if (s.rear < .5) return false; s.yaw += s.aside - s.rear * REAR.turn + s.round; s.pan = 0; carry = panned; rise = s.pitch - .06; since = 0; s.rear = s.spin = s.aside = s.round = 0; s.idle = 0; return true },
    // Follows the hero. `threat` is the spider while it is about to jump: the view opens up to hold both of them.
    follow(real, time, hero, {threat = null, tight = 0, beast = null, face = null, back = false, candles = [], sideOf = () => 1} = {}) {
      // On a tall screen there is no room beside the hero, and the thumbs cover what is at the bottom: they stand in the middle, and the view is wider.
      const tall = 1 - smoothstep(camera.aspect, .5, 1.2), beside = .0085 * (1 - .9 * tall); s.idle += real; if (since < 1) { const was = left_(); since += real; s.pitch -= rise * (was - left_()) } const speed = Math.hypot(hero.vel.x, hero.vel.z)
      // Left alone, the view comes round behind whoever walks.
      if (s.idle > 1.1 && speed > .02 && hero.state !== 'roll') { const to = Math.atan2(-hero.vel.x, -hero.vel.z), off = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw)); s.yaw += off * (1 - Math.exp(-real * 1.15 * smoothstep(s.idle, 1.1, 2.4) * (Math.abs(off) > 2.5 ? .25 : 1))) }
      // Looking back: the lens swings round to the front of the hero, on a spring, and they go on running where they were going.
      s.spin += ((back && !tight ? 1 - s.rear : -s.rear) * 74 - s.spin * 15) * real; s.rear = first ? 0 : clamp(s.rear + s.spin * real, -.05, 1.06); if (first) s.spin = 0; const rear = clamp(s.rear, 0, 1); s.close = first ? 0 : Math.abs(s.rear - s.close) < .02 || s.rear > s.close ? s.rear : damp(s.close, s.rear, 3.2, real)
      s.calm = damp(s.calm, speed > .09 ? 1 : 0, 3, real); const far = lerp(s.far, s.far * 1.14, s.calm) * (1 - .3 * tight) * lerp(1, REAR.far, clamp(s.close, 0, 1))
      // Whoever was eaten lies on the table, so then it looks down.
      want.copy(hero.pos); want.y += .0215; if (tight) want.lerp(dir.copy(hero.chest).setY(hero.pos.y + .0085), tight); focus.lerp(want, first ? 1 : 1 - Math.exp(-real * 13)); const lift = s.pitch + .16 * tight, high = Math.sin(lift), out = Math.cos(lift)
      pair(real, hero, tight || rear > .02 ? null : face, far * (first ? 1 : room), tall); const place = a => eye.set(Math.sin(a) * out, high, Math.cos(a) * out).multiplyScalar(far).add(focus); past(real, hero, candles, sideOf, s.yaw + s.aside - s.rear * REAR.turn, rear, place); const view = s.yaw + s.aside - s.rear * REAR.turn + s.round
      place(view); side.set(Math.cos(view), 0, -Math.sin(view))
      // Along a wall there is no room to stand beside whoever walks there. Right behind them there always is: they have just come through.
      const spare = clamp(Math.min(beside_(focus), beside_(eye)) - .0105, -beside, beside); slide = first ? spare : damp(slide, spare, spare < slide ? 14 : 4, real); eye.addScaledVector(side, slide); eye.y = Math.max(.0065, eye.y)
      // With an apple right beside the lens half of the picture is only a dark shape. So it feels to both sides, and unless the player is just turning it, it drifts to where there is room.
      if (!first && s.idle > .3 && !tight && rear < .02) {
        let best = free(focus, eye, .013), to = 0; if (best < .97) for (const by of [.22, -.22, .45, -.45, .7, -.7]) { const a = view + by, k = free(focus, probe.set(Math.sin(a) * out * far, high * far, Math.cos(a) * out * far).add(focus).setY(Math.max(.0065, focus.y + high * far)), .013) - Math.abs(by) * .12; if (k > best + .04) { best = k; to = by } }
        s.drift = damp(s.drift, to, 5, real)
      } else s.drift = damp(s.drift, 0, 9, real)
      s.yaw += s.drift * (1 - Math.exp(-real * 3.4))
      hid = !first && !tight && covered(hero.pos, camera.position) ? .15 : Math.max(0, hid - real); const found = hid > 0 && !first ? 0 : free(focus, eye), open = Math.max(found, LEAST); s.gap = damp(first ? 0 : s.gap, found < LEAST ? 1 : 0, found < LEAST ? 22 : 7, real); if (open < room && !first) { const w = found < LEAST ? 17 : 26; pull += ((open - room) * w * w - pull * 2 * w) * real; room = Math.max(open, room + pull * real) } else { pull = 0; room = first ? open : damp(room, open, 3.2, real) } at.lerpVectors(focus, eye, room); at.y = Math.max(.006, at.y)
      // It does not end up inside the animal either: it rises over its back.
      if (beast) { dir.subVectors(at, beast); dir.y -= .012; const near = dir.length(); if (near < BEAST) { dir.y = Math.abs(dir.y) + BEAST * .5; at.addScaledVector(dir.normalize(), BEAST - near) } }
      // And it keeps off what is close beside it. Softly: under a book the way out can be up in one picture and down in the next.
      out_.copy(at); if (s.gap < .3) for (let i = 0; i < 2 && bvh.closestPointToPoint(out_, wall, 0, SKIN); i++) { dir.subVectors(out_, wall.point); const d = dir.length(); if (d < 1e-5) break; out_.addScaledVector(dir, (SKIN - d) / d) }
      out_.sub(at); if (!first && out_.lengthSq() > 0 && beyond(focus, probe.copy(at).add(out_))) out_.set(0, 0, 0); nudge.lerp(out_, first ? 1 : 1 - Math.exp(-real * (out_.lengthSq() > nudge.lengthSq() ? 26 : 9))); at.add(nudge)
      // It stands to the right of the hero and looks past them on the left, so they walk a little right of the middle.
      camera.position.copy(at); dir.copy(focus).addScaledVector(side, -slide * room).sub(at).normalize(); focus.y += .002; camera.up.set(0, 1, 0)
      camera.lookAt(want.copy(at).add(dir)); focus.y -= .002; let pan = s.pan + (first || since > 1 ? 0 : carry * left_())
      // Then whoever is behind them belongs in the picture as well.
      if (rear > .02 && face) { const x = focus.x - at.x, z = focus.z - at.z, X = face.x - at.x, Z = face.z - at.z, off = Math.atan2(X * z - Z * x, X * x + Z * z), far_ = Math.hypot(face.x - focus.x, face.z - focus.z); pan += clamp(off, -.7, .7) * .46 * rear * (1 - smoothstep(Math.abs(off), .75, 1.2)) * (1 - smoothstep(far_, .26, .4)) }
      panned = pan; if (pan) camera.rotateOnWorldAxis(camera.up, pan)
      // Seen from its own height the room stands over whoever walks here, and the table is only the floor. From above it is a map.
      camera.rotateX(lerp(.088, -.02, tall) * (1 - smoothstep(s.pitch, .1, .5)) * (1 - tight))
      s.shake *= Math.exp(-real * 4.6); const k = s.shake * .03, hand = .0022; camera.rotateX(noise(time * .5, 1) * hand + noise(time * 2.4, 2) * k); camera.rotateY(noise(time * .43, 5) * hand + noise(time * 2.2, 7) * k); camera.rotateZ(noise(time * .37, 9) * hand * .6 + noise(time * 2, 3) * k * .7)
      s.kick *= Math.exp(-real * 5); const fov = damp(camera.fov, s.fov + 17 * tall + 7 * s.calm - 7 * tight + REAR.wide * clamp(s.close, 0, 1) + s.kick, first ? 1e3 : 5, real); if (Math.abs(fov - camera.fov) > .001) { camera.fov = fov; camera.updateProjectionMatrix() }
      // What hunts them is never a blur. As soon as it comes into the picture, the lens draws both of them sharp, and lets go again when it is gone.
      const d = at.distanceTo(hero.chest); let least = d * .7, most = d * 2.1; if (beast) { dir.subVectors(beast, at); const off = dir.length(), k = smoothstep(dir.dot(camera.getWorldDirection(want)) / off, .55, .8); most = lerp(most, Math.max(most, off * 1.12 + .02), k); least = lerp(least, Math.min(least, Math.max(.022, off - .035)), k) }
      s.near = first ? least : damp(s.near, least, 9, real); s.back = first ? most : damp(s.back, most, 7, real); if (threat) s.back = Math.max(s.back, at.distanceTo(threat) * 1.15); s.open = .85; camera.updateMatrixWorld(); first = false
    },
    // A shot that was set up by hand: where from, at what, how wide, what is sharp.
    shot(from, to, fov, near, back, open = 1, roll = 0, time = 0, hand = 1) { camera.position.copy(from); camera.up.set(0, 1, 0); camera.lookAt(to); camera.rotateX(noise(time * .5, 1) * .0022 * hand); camera.rotateY(noise(time * .43, 5) * .0022 * hand); camera.rotateZ(roll); s.shake *= .925; if (s.shake > .002) { const k = s.shake * .03; camera.rotateX(noise(time * 2.4, 2) * k); camera.rotateY(noise(time * 2.2, 7) * k); camera.rotateZ(noise(time * 2, 3) * k * .7) } if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() } s.near = near; s.back = back; s.open = open; camera.updateMatrixWorld(); first = true }
  })
}
