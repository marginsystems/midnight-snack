// The night is over. The lens goes up and back, over whatever stands on the table, until all of it is in the picture.
import * as T from 'three'
const V = T.Vector3, {clamp, lerp, smoothstep, smootherstep} = T.MathUtils
const LAST = {wide: {at: new V(.15, .27, .82), to: new V(.055, .135, -.1), fov: 54}, tall: {at: new V(.06, .4, .95), to: new V(-.02, .1, -.1), fov: 74}} // where it ends, on a wide and on a tall screen
const HOLD = .55, LONG = 4.6 // first it stays with whoever lit the candle, then it takes this long, s
const ROOM = .075, SKIN = .0085, STEPS = 30 // this far from everything there is nothing to complain about, and nearer than that the lens cuts things open, m
// Ways to try: how far it goes up, back and sideways first, and from which side and how high it comes to its last place.
const WAYS = [], GOOD = .5, ways = (starts, ups) => { for (const [out, aside] of starts) for (const up of ups) for (const side of [0, -.18, .18]) for (const lift of [.02, .14, .28]) WAYS.push({up, out, aside, side, lift}) }
ways([[.02, 0], [.14, 0], [-.12, 0], [0, .13], [0, -.13], [-.09, .09], [-.09, -.09], [.1, .1], [.1, -.1]], [.03, .07, .14, .24])
ways([[-.2, 0], [-.15, .06], [-.15, -.06], [-.2, .12], [-.2, -.12]], [0, .012]) // out from under a book: flat, and forward
export function createEnding(camera, bvh, cam) {
  const from = new V(), ahead = new V(), last = new V(), aim = new V(), a = new V(), b = new V(), at = new V(), was = new V(), dir = new V(), back = new V(), across = new V(), right = new V(), who = new V(), ray = new T.Ray(), wall = {}
  let next = 0, best = null, least = 1e9, fov = 47, near = .06, far = .2, open = .85, push = 0
  const bend = ({up, out, aside, side, lift}) => { a.copy(from).addScaledVector(back, out).addScaledVector(right, aside); a.y += up; b.copy(last).addScaledVector(across, side).addScaledVector(dir.subVectors(from, last).setY(0), .3); b.y += lift }
  const along = (k, to) => { const u = 1 - k; return to.copy(from).multiplyScalar(u * u * u).addScaledVector(a, 3 * u * u * k).addScaledVector(b, 3 * u * k * k).addScaledVector(last, k * k * k) }
  const blocked = (p, q) => { ray.origin.copy(p); ray.direction.subVectors(q, p); const l = ray.direction.length(); if (l < 1e-6) return false; ray.direction.divideScalar(l); const h = bvh.raycastFirst(ray, T.DoubleSide); return !!h && h.distance < l }
  // How bad is this way? Through something is worst, close to something is bad, and so is losing sight of the one with the match.
  function judge(way) {
    bend(way); let bad = way.up * .8 + Math.abs(way.side) * 1.2 + way.lift * .6; was.copy(from)
    for (let i = 1; i <= STEPS && bad < least; i++) {
      const k = (i / STEPS) ** 1.4, room = lerp(.018, ROOM, smoothstep(k, 0, .3)); along(k, at); if (blocked(was, at)) bad += 8
      const h = bvh.closestPointToPoint(at, wall, 0, room); if (h) bad += 3 * (1 - h.distance / room) ** 2 + (h.distance < SKIN ? 2 : 0); if (k < .62 && blocked(at, who)) bad += .3; was.copy(at)
    }
    if (bad < least) { least = bad; best = way }
  }
  return {
    get way() { return {best, least, next} },
    begin(hero) {
      const tall = camera.aspect < .9 ? LAST.tall : LAST.wide; from.copy(camera.position); camera.getWorldDirection(dir); ahead.copy(from).addScaledVector(dir, from.distanceTo(hero.chest)); back.copy(dir).setY(0).normalize().negate(); right.set(back.z, 0, -back.x); last.copy(tall.at); aim.copy(tall.to); this.fov = tall.fov
      across.subVectors(last, from).setY(0).normalize(); across.set(-across.z, 0, across.x); who.copy(hero.pos); who.y += .016; fov = camera.fov; near = cam.near; far = cam.back; open = cam.open; next = 0; best = null; least = 1e9; push = 0
    },
    step(t, time, beast) {
      while (next < WAYS.length * Math.min(1, t / HOLD + .04) && (least > GOOD || next < 36)) judge(WAYS[next++]) // a few per picture, and done before it sets off
      const x = clamp((t - HOLD) / LONG, 0, 1), k = smoothstep(x, 0, 1); bend(best); along(k, at)
      if (beast) { dir.subVectors(at, beast); const d = dir.length(); push = Math.max(push * .94, clamp(1 - d / .075, 0, 1)); if (d > 1e-5) at.addScaledVector(dir.setY(Math.abs(dir.y) + .02).normalize(), push * .05) }
      const g = smootherstep(k, .06, .96); dir.lerpVectors(ahead, aim, g); cam.shot(at, dir, lerp(fov, this.fov, g), lerp(near, at.distanceTo(aim) * .45, g), lerp(far, 2.4, g), lerp(open, .4, g), 0, time)
    }
  }
}
