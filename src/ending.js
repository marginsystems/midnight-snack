// The night is over. The lens leaves whoever lit the last candle, goes round them and comes to rest low over the table. From there one sees them, the
// flame and the spider side by side: all it ever wanted was to get warm.
import * as T from 'three'
import {wrap} from './guard.js'
import {createWays} from './ways.js'
const V = T.Vector3, {clamp, lerp, smoothstep, smootherstep} = T.MathUtils
// From where all three can be seen, for every candle: the angle round it, how high, and how good it looks from there. Behind them stands the tree,
// a pile of books or a window.
const VIEWS = [
  [[4.65, .06, 1], [4.45, .06, 1], [.3, .055, .9], [1.1, .09, .6], [1.4, .09, .6], [1.8, .09, .6]],
  [[3.9, .07, 1], [4.15, .07, 1], [3.45, .06, .9], [5.24, .06, .8], [5.5, .07, .7], [2.12, .07, .5]],
  [[3.7, .07, 1], [3.3, .07, 1], [4.2, .07, .9], [2.6, .07, .9], [1.96, .07, .8], [1.31, .06, .7], [.9, .1, .5]]
]
const LAST = {wide: {off: .215, fov: 44, aside: [.054, .014], up: .02, lift: 1}, tall: {off: .3, fov: 62, aside: [0, 0], up: -.03, lift: 1.7}} // how far off it stops. On a wide screen the words stand on the left, on a tall one below
const WORDS = [6.8, 9.2] // when it makes room for them, s
const EIGHT = Array.from({length: 8}, (_, i) => i * Math.PI / 4)
const SEAT = .066, LEGS = .036, SEATS = 24 // the spider sits this far from the flame and needs so much room, m
const HOLD = .45, LONG = 3.9 // first it stays with whoever lit the candle, then it takes this long, s
const GLARE = [.008, .02], CLOSE = .055 // past a flame, or this near to it, one sees nothing but the flame, m
const WHIP = 1.7 // how fast it may turn without anybody getting dizzy, radians a second
const ROOM = .06, SKIN = .0085, STEPS = 30 // this far from everything there is nothing to complain about, and nearer than that the lens cuts things open, m
// Ways to try: how far it goes up, back and sideways first, and from which side and how high it comes to its last place.
const WAYS = [], GOOD = .5, ways = (starts, ups) => { for (const [out, aside] of starts) for (const up of ups) for (const side of [0, -.07, .07, -.15, .15]) for (const lift of [0, .05, .12]) WAYS.push({up, out, aside, side, lift}) }
ways([[.02, 0], [.09, 0], [0, .08], [0, -.08], [.07, .07], [.07, -.07], [-.09, .07], [-.09, -.07]], [.015, .06, .13])
ways([[-.2, 0], [-.15, .06], [-.15, -.06], [-.2, .12], [-.2, -.12]], [0, .012]) // out from under a book: flat, and forward
export function createEnding(camera, bvh, cam, flames) {
  const from = new V(), ahead = new V(), last = new V(), aim = new V(), a = new V(), b = new V(), at = new V(), was = new V(), dir = new V(), back = new V(), across = new V(), right = new V(), aside = new V(), who = new V(), fire = new V(), sight = new V(), faced = new V(), shove = new V(), shoved = new V(), ray = new T.Ray(), wall = {}
  let next = 0, best = null, least = 1e9, fov = 47, near = .06, far = .2, open = .85, before = 0, end = LAST.wide, slide = 0
  // Round every flame: where is there room for eight legs, and nothing overhead?
  const bare = (x, z, from = .038) => { ray.origin.set(x, from, z); ray.direction.set(0, -1, 0); const h = bvh.raycastFirst(ray, T.DoubleSide); return !h || h.point.y < .004 }
  const wide = (p, y, need) => EIGHT.every(w => { ray.origin.copy(p).setY(y); ray.direction.set(Math.sin(w), 0, Math.cos(w)); const h = bvh.raycastFirst(ray, T.DoubleSide); return !h || h.distance > need })
  // Low things such as the rim of a plate are found from above, tall ones from the side. What hangs higher than a spider is in nobody's way.
  const roomy = (p, need) => Math.abs(p.x) < .79 && Math.abs(p.z) < .43 && bare(p.x, p.z) && wide(p, .018, need) && wide(p, .03, need) && EIGHT.every(w => bare(p.x + Math.sin(w) * need, p.z + Math.cos(w) * need))
  let seats = null, ways = null
  const seatFor = i => {
    if (!seats) seats = Array(flames.length).fill(null)
    if (!seats[i]) {
      const f = flames[i]
      seats[i] = Array.from({length: SEATS}, (_, k) => { const w = k / SEATS * Math.PI * 2; return {w, at: new V(f.x + Math.sin(w) * SEAT, 0, f.z + Math.cos(w) * SEAT)} }).filter(p => roomy(p.at, LEGS) && bare(p.at.x, p.at.z, .5))
    }
    return seats[i]
  }
  const ensureWays = () => (ways ||= createWays(bvh, flames))
  const views = VIEWS.map(list => list.map(([w, up, good]) => ({w, up, good}))), stand = (f, {w, up}, end, to) => to.set(f.x + Math.sin(w) * end.off, up * end.lift, f.z + Math.cos(w) * end.off)
  // What can be seen of them from where the lens will be? A matchbox is taller than a spider. On a tall screen it stands further off and higher.
  const seen = (f, v, end) => { stand(f, v, end, at); return p => [.012, .024].every(y => !blocked(at, a.copy(p.at).setY(y))) }
  const bend = ({up, out, aside, side, lift}) => { a.copy(from).addScaledVector(back, out).addScaledVector(right, aside); a.y += up; b.copy(last).addScaledVector(across, side).addScaledVector(dir.subVectors(from, last).setY(0), .3); b.y += lift }
  const along = (k, to) => { const u = 1 - k; return to.copy(from).multiplyScalar(u * u * u).addScaledVector(a, 3 * u * u * k).addScaledVector(b, 3 * u * k * k).addScaledVector(last, k * k * k) }
  function blocked(p, q) { ray.origin.copy(p); ray.direction.subVectors(q, p); const l = ray.direction.length(); if (l < 1e-6) return false; ray.direction.divideScalar(l); const h = bvh.raycastFirst(ray, T.DoubleSide); return !!h && h.distance < l }
  // Whoever stands behind the flame is only a hat and a hem in the glare. How much of them does it take, seen from p?
  const glare = p => { sight.subVectors(who, p); dir.subVectors(fire, p); return 1 - smoothstep(sight.multiplyScalar(clamp(dir.dot(sight) / sight.lengthSq(), 0, 1)).distanceTo(dir), ...GLARE) }
  // Where it looks when it has come so far, and how long that takes it.
  const turned = k => smootherstep(k, .02, .94), when = k => (.5 - Math.sin(Math.asin(1 - 2 * k) / 3)) * LONG
  // How bad is this way? Through something is worst, close to something is bad, and so is losing sight of the one with the match, bumping into them or whipping round.
  function judge(way) {
    bend(way); let bad = way.up * .8 + Math.abs(way.side) * .5 + way.lift * .8; was.copy(from); faced.subVectors(ahead, from).normalize(); let ago = 0
    for (let i = 1; i <= STEPS && bad < least; i++) {
      const k = (i / STEPS) ** 1.4, room = lerp(.018, ROOM, smoothstep(k, 0, .3)); along(k, at); if (blocked(was, at)) bad += 8
      const h = bvh.closestPointToPoint(at, wall, 0, room), d = at.distanceTo(who), steep = (at.y - who.y) / Math.max(.02, Math.hypot(at.x - who.x, at.z - who.z)); if (h) bad += 3 * (1 - h.distance / room) ** 2 + (h.distance < SKIN ? 2 : 0); if (d < .06) bad += (1 - d / .06) * .6; if (steep > .7) bad += Math.min(1, steep - .7) * .5; /* from above there is nothing but table */ if (blocked(at, who)) bad += .2; bad += glare(at) * .4 + Math.max(0, 1 - at.distanceTo(fire) / CLOSE) * .5; was.copy(at)
      const now = when(k); dir.lerpVectors(ahead, aim, turned(k)).sub(at).normalize(); bad += Math.max(0, faced.angleTo(dir) / (now - ago) / WHIP - 1) * .5; faced.copy(dir); ago = now
    }
    if (bad < least) { least = bad; best = way }
  }
  // Is something as large as the spider out of the picture altogether?
  function unseen(p) { camera.getWorldDirection(dir).setY(0).normalize(); a.subVectors(p, camera.position).setY(0); const deep = a.dot(dir), off = Math.abs(a.x * dir.z - a.z * dir.x); return off > Math.max(0, deep) * Math.tan(camera.fov * Math.PI / 360) * camera.aspect + .05 || deep < -.06 }
  // How far is somebody from standing beside the flame, seen from there? In front of it they hide it, and behind it they are lost in the glare.
  const amiss = off => 1.1 * Math.max(0, .8 - Math.abs(off), Math.abs(off) - 2.1) + (Math.cos(off) < 0 ? 1 - smoothstep(Math.abs(Math.sin(off)), .25, .5) : 0)
  // A view from which whoever lit the candle stands beside it, and a place for the spider on the other side of the flame, beside it or behind it, where
  // the light falls on its face. The shorter its way there, the better.
  function choose(hero, i, beast) {
    const f = flames[i], hidden = unseen(beast), angle = p => Math.atan2(p.x - f.x, p.z - f.z), h = angle(hero.pos), l = angle(camera.position), short = known.get(end)[i], {long} = ensureWays()(i, beast, hero.pos, camera.position); let view = views[i][0], seat = null, door = null, way = null, most = -99
    for (const [j, v] of views[i].entries()) for (const {p, starts} of short[j]) {
      const off = wrap(h - v.w), other = -wrap(p.w - v.w) * (Math.sign(off) || 1); if (other < .6 || other > 2.3) continue
      way = starts.find(d => past(d, p.at, hero.pos) > .052)
      const good = v.good - amiss(off) - .5 * Math.max(0, .8 - other, other - 2.1) - 1.1 * Math.min(4, hidden && way ? .1 : long(p.at)) - .16 * Math.abs(wrap(v.w - l)); if (good > most) { most = good; view = v; seat = p; door = way }
    }
    return {view, seat: seat ? seat.at : beast.clone().setY(0), door}
  }
  // The way home can be blocked by a cake. So there are others: from beside the lens, where nobody can see it, with a clear run to its seat.
  function doors(w, seat, f, end, aspect) {
    const sx = Math.cos(w), sz = -Math.sin(w), own = Math.sign((seat.x - f.x) * sx + (seat.z - f.z) * sz) || 1, half = Math.tan(end.fov * Math.PI / 360) * aspect, x = f.x + Math.sin(w) * end.off, z = f.z + Math.cos(w) * end.off, found = []
    sides: for (const side of [own, -own]) for (const more of [.055, .08, .11]) for (const deep of [.07, .1, .04, .13]) {
      const p = new V(x - Math.sin(w) * deep + sx * side * (deep * half + more), 0, z - Math.cos(w) * deep + sz * side * (deep * half + more)), l = p.distanceTo(seat), dx = (seat.x - p.x) / l, dz = (seat.z - p.z) / l
      if (!roomy(p, .03) || [0, .024, -.024].some(k => blocked(a.set(p.x + dz * k, .02, p.z - dx * k), b.set(seat.x + dz * k, .02, seat.z - dx * k)))) continue
      let run = .016; while (run < l && [0, .024, -.024].every(k => bare(p.x + dx * run + dz * k, p.z + dz * run - dx * k))) run += .016; if (run >= l) { found.push(p); continue sides }
    }
    return found
  }
  // How close does somebody who runs from p to q come to r?
  const past = (p, q, r) => { const x = q.x - p.x, z = q.z - p.z, t = clamp(((r.x - p.x) * x + (r.z - p.z) * z) / (x * x + z * z || 1), 0, 1); return Math.hypot(p.x + x * t - r.x, p.z + z * t - r.z) }
  const known = new Map(), shape = i => {
    const tall = camera.aspect < .9, end = tall ? LAST.tall : LAST.wide
    let byCandle = known.get(end); if (!byCandle) { byCandle = Array(flames.length).fill(null); known.set(end, byCandle) }
    if (!byCandle[i]) { const f = flames[i], list = seatFor(i); byCandle[i] = views[i].map(v => list.filter(seen(f, v, end)).map(p => ({p, starts: doors(v.w, p.at, f, end, tall ? .56 : 1.78)}))) }
    return end
  } // sixteen to nine, either way up
  return {
    get way() { return {best, least, next} },
    unseen,
    // On which side of candle number i does it look better, for somebody who stands at p? See `past` in camera.js.
    side(p, i) { const f = flames[i], h = Math.atan2(p.x - f.x, p.z - f.z), {w} = views[i].reduce((a, b) => b.good - amiss(wrap(h - b.w)) > a.good - amiss(wrap(h - a.w)) ? b : a); return wrap(h - w) > 0 ? 1 : -1 },
    // hero lit candle number i. Says where the spider, which is at `beast` now, is going to sit, how to get there from anywhere, and where it may come from when nobody is looking.
    begin(hero, i, beast) {
      end = shape(i); const f = flames[i], {view: {w, up}, seat, door} = choose(hero, i, beast); from.copy(camera.position); camera.getWorldDirection(dir); ahead.copy(from).addScaledVector(dir, from.distanceTo(hero.chest)); back.copy(dir).setY(0).normalize().negate(); right.set(back.z, 0, -back.x)
      aside.set(Math.cos(w), 0, -Math.sin(w)); stand(f, {w, up}, end, last); aim.set(f.x, .012 + end.up, f.z); slide = end.aside[(seat.x - f.x) * aside.x + (seat.z - f.z) * aside.z < 0 ? 0 : 1]
      across.subVectors(last, from).setY(0).normalize(); across.set(-across.z, 0, across.x); who.copy(hero.pos); who.y += .016; fire.copy(f).setY(f.y + .002); fov = camera.fov; near = cam.near; far = cam.back; open = cam.open; next = 0; best = null; least = 1e9; before = 0; shove.set(0, 0, 0); shoved.set(0, 0, 0); return {seat, door, path: p => ensureWays()(i, p, hero.pos, camera.position).to(seat)}
    },
    step(t, time, beast) {
      while (next < WAYS.length * Math.min(1, t / HOLD + .04) && (least > GOOD || next < 45)) judge(WAYS[next++]) // a few per picture, and done before it sets off
      const x = clamp((t - HOLD) / LONG, 0, 1), k = smoothstep(x, 0, 1), rest = Math.max(0, t - HOLD - LONG); bend(best); along(k, at).addScaledVector(aside, .009 * (1 - Math.cos(rest * .23))) // it never quite stands still
      // Where the spider comes too close it gives way, on a spring. Higher up there is room for it to run through underneath.
      const dt = clamp(t - before, 0, .05); before = t; a.set(0, 0, 0); if (beast) { dir.subVectors(at, beast); const near = clamp(1 - Math.hypot(dir.x, dir.y * 1.6, dir.z) / .08, 0, 1); a.copy(dir).setY(Math.abs(dir.y) + .02).setLength(near * .05) }
      const w = a.length() > shove.length() ? 18 : 5; shoved.addScaledVector(a.sub(shove).multiplyScalar(w).addScaledVector(shoved, -2), w * dt); at.add(shove.addScaledVector(shoved, dt))
      const g = turned(k); dir.lerpVectors(ahead, aim, g).addScaledVector(aside, -slide * smootherstep(t, ...WORDS)); const d = at.distanceTo(aim); cam.shot(at, dir, lerp(fov, end.fov, g), lerp(near, d * .45, g), lerp(far, d * 5, g), lerp(open, .55, g), 0, time)
    }
  }
}
