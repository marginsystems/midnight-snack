// The camera stays low, so that a sugar cube is a boulder and a teapot is a cathedral.
import * as T from 'three'
const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils, LEAST = .62 // it never comes closer than this part of its distance: what is still in the way then opens, see `cutaway`
const BEAST = .042 // and this far away from the middle of the spider
export function createCamera(camera, bvh) {
  const at = new V(), want = new V(), focus = new V(), dir = new V(), side = new V(), across = new V(), eye = new V(), ray = new T.Ray(), noise = (t, s) => Math.sin(t * 13.1 + s) * .5 + Math.sin(t * 29.7 + s * 2.1) * .3 + Math.sin(t * 7.3 + s * 3.3) * .4
  const s = {yaw: 0, pitch: .17, far: .088, fov: 50, near: .06, back: .2, open: .8, shake: 0, idle: 9, calm: 0, kick: 0, gap: 0}
  let room = 1, first = true
  // How far back is free? Feel with a few rays, so the lens never ends up inside a book.
  function free(from, to, wide = .0034) {
    dir.subVectors(to, from); const l = dir.length(); dir.divideScalar(l); across.set(-dir.z, 0, dir.x).normalize(); let least = l
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -.7]]) { ray.origin.copy(from).addScaledVector(across, x * wide); ray.origin.y += y * wide; ray.direction.copy(dir); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h) least = Math.min(least, h.distance - .004) }
    return clamp(least / l, 0, 1)
  }
  return Object.assign(s, {
    turn(x, y, rate) { s.yaw -= x * rate; s.pitch = clamp(s.pitch + y * rate * .8, -.12, .95); s.idle = 0 },
    cut() { first = true },
    // Follows the hero. `threat` is the spider while it is about to jump: the view opens up to hold both of them.
    follow(real, time, hero, {threat = null, tight = 0, beast = null} = {}) {
      s.idle += real; const speed = Math.hypot(hero.vel.x, hero.vel.z)
      // Left alone, the view comes round behind whoever walks.
      if (s.idle > 1.1 && speed > .02 && hero.state !== 'roll') { const to = Math.atan2(-hero.vel.x, -hero.vel.z), off = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw)); s.yaw += off * (1 - Math.exp(-real * 1.15 * smoothstep(s.idle, 1.1, 2.4) * (Math.abs(off) > 2.5 ? .25 : 1))) }
      s.calm = damp(s.calm, speed > .09 ? 1 : 0, 3, real); const far = lerp(s.far, s.far * 1.14, s.calm) * (1 - .3 * tight)
      // Whoever was eaten lies on the table, so then it looks down.
      want.copy(hero.pos); want.y += .0235; if (tight) want.lerp(dir.copy(hero.chest).setY(hero.pos.y + .0085), tight); focus.lerp(want, first ? 1 : 1 - Math.exp(-real * 13)); const lift = s.pitch + .16 * tight, high = Math.sin(lift), out = Math.cos(lift)
      eye.set(Math.sin(s.yaw) * out, high, Math.cos(s.yaw) * out).multiplyScalar(far).add(focus); side.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); eye.addScaledVector(side, .0085); eye.y = Math.max(.0065, eye.y)
      const found = free(focus, eye), open = Math.max(found, LEAST); s.gap = damp(first ? 0 : s.gap, found < LEAST ? 1 : 0, found < LEAST ? 22 : 7, real); room = first ? open : open < room ? damp(room, open, 26, real) : damp(room, open, 3.2, real); at.lerpVectors(focus, eye, room); at.y = Math.max(.006, at.y)
      // It does not end up inside the animal either: it rises over its back.
      if (beast) { dir.subVectors(at, beast); dir.y -= .012; const near = dir.length(); if (near < BEAST) { dir.y = Math.abs(dir.y) + BEAST * .5; at.addScaledVector(dir.normalize(), BEAST - near) } }
      // It stands to the right of the hero and looks past them on the left, so they walk a little right of the middle.
      camera.position.copy(at); dir.copy(focus).addScaledVector(side, -.0085 * room).sub(at).normalize(); focus.y += .002; camera.up.set(0, 1, 0)
      camera.lookAt(want.copy(at).add(dir)); focus.y -= .002
      s.shake *= Math.exp(-real * 4.6); const k = s.shake * .03, hand = .0022; camera.rotateX(noise(time * .5, 1) * hand + noise(time * 2.4, 2) * k); camera.rotateY(noise(time * .43, 5) * hand + noise(time * 2.2, 7) * k); camera.rotateZ(noise(time * .37, 9) * hand * .6 + noise(time * 2, 3) * k * .7)
      s.kick *= Math.exp(-real * 5); const fov = damp(camera.fov, s.fov + 7 * s.calm - 7 * tight + s.kick, first ? 1e3 : 5, real); if (Math.abs(fov - camera.fov) > .001) { camera.fov = fov; camera.updateProjectionMatrix() }
      const d = at.distanceTo(hero.chest); s.near = d * .7; s.back = d * 2.1; if (threat) s.back = Math.max(s.back, at.distanceTo(threat) * 1.15); s.open = .85; camera.updateMatrixWorld(); first = false
    },
    // A shot that was set up by hand: where from, at what, how wide, what is sharp.
    shot(from, to, fov, near, back, open = 1, roll = 0, time = 0, hand = 1) { camera.position.copy(from); camera.up.set(0, 1, 0); camera.lookAt(to); camera.rotateX(noise(time * .5, 1) * .0022 * hand); camera.rotateY(noise(time * .43, 5) * .0022 * hand); camera.rotateZ(roll); s.shake *= .925; if (s.shake > .002) { const k = s.shake * .03; camera.rotateX(noise(time * 2.4, 2) * k); camera.rotateY(noise(time * 2.2, 7) * k); camera.rotateZ(noise(time * 2, 3) * k * .7) } if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() } s.near = near; s.back = back; s.open = open; camera.updateMatrixWorld(); first = true }
  })
}
