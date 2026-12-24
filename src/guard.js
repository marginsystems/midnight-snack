// How someone stands who is being hunted: they keep an eye on it, turn a shoulder to it and hold the fire between them.
// All of this is added to the clips after they have played, at life size, where the rig stands at the origin and looks along +Z.
import * as T from 'three'

const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils, UP = new V(0, 1, 0)
const LOOK = .42, HOLD = .25 // from how far off they watch it, and from how far off they hold the match out at it, m
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
// Everything here has weight: it starts late, goes a little too far and settles.
const loose = () => ({x: 0, v: 0}), pull = (o, to, stiff, ease, dt) => { o.v += ((to - o.x) * stiff * stiff - 2 * ease * stiff * o.v) * dt; o.x += o.v * dt }

export function createGuard(bone, skeleton, crouch, bvh) {
  const spine = [[bone('spine_01'), .3], [bone('spine_02'), .35], [bone('spine_03'), .35]], neck = bone('neck_01'), head = bone('Head')
  const nose = new V(0, 0, 1).transformDirection(skeleton.boneInverses[skeleton.bones.indexOf(head)]) // where the face points, in the bone's own axes
  const legs = crouch.tracks.map(t => [t, ...t.name.split('.')]).filter(([, name]) => /^(pelvis|thigh_.|calf_.|foot_.|ball_.|spine_0\d|neck_01|Head)$/.test(name)).map(([t, name, what]) => ({o: bone(name), turns: what === 'quaternion', at: t.createInterpolant()}))
  const moved = [...new Set([...spine.map(b => b[0]), neck, head, ...legs.map(l => l.o)])].map(o => ({o, q: o.quaternion.clone(), p: o.position.clone()}))
  const Qp = new T.Quaternion(), Qr = new T.Quaternion(), Qi = new T.Quaternion(), Qa = new T.Quaternion(), axis = new V(), p = new V(), ray = new T.Ray()
  const s = {at: 0, far: 9, seen: 0, sure: 0, hold: 0, ready: 0, look: loose(), nod: loose(), twist: loose(), lean: loose(), bank: loose(), reach: loose(), low: loose()}
  let clock = 0, next = 0, side = 1, about = 0, up = 0, applied = false
  // Turns a bone about the axes of the rig, whatever the bones above it do. `facing` is where the body looks by now.
  function turn(o, yaw, pitch, roll, facing) {
    Qr.setFromAxisAngle(axis.set(Math.cos(facing), 0, -Math.sin(facing)), pitch).multiply(Qi.setFromAxisAngle(axis.set(Math.sin(facing), 0, Math.cos(facing)), roll)).multiply(Qi.setFromAxisAngle(UP, yaw))
    o.parent.getWorldQuaternion(Qp); o.quaternion.premultiply(Qr.multiply(Qp).premultiply(Qp.invert()))
  }
  return Object.assign(s, {
    reset() { for (const o of [s.look, s.nod, s.twist, s.lean, s.bank, s.reach, s.low]) o.x = o.v = 0; s.seen = s.sure = s.hold = s.ready = 0; s.far = 9 },
    // It lifts its front legs, and whoever sees that jumps.
    startle() { if (s.seen < .4) return; s.lean.v -= 2.6; s.reach.v += 3.4; s.low.v += 3; s.nod.v -= 1.2 },
    // The clips get their bones back as they left them.
    undo() { if (applied) for (const m of moved) { m.o.quaternion.copy(m.q); m.o.position.copy(m.p) } applied = false },
    // h: the hero. ahead, aside: how hard they speed up and turn, -1 to 1.
    update(dt, h, ahead, aside) {
      clock += dt; const foe = h.foe, free = h.state === 'move', pace = smoothstep(h.speed, .012, .05), fast = smoothstep(h.speed, .06, .12); let clear = false, high = 0
      if (foe) {
        const dx = foe.eyes.x - h.pos.x, dz = foe.eyes.z - h.pos.z; s.far = Math.hypot(dx, dz); high = Math.atan2(foe.eyes.y - h.head.y, s.far); let at = wrap(Math.atan2(dx, dz) - h.yaw)
        // Straight behind them it stays on the side where they last saw it.
        if (Math.abs(at) > 2.2 && Math.sign(at) !== side) at = side * (Math.PI * 2 - Math.abs(at)); else side = Math.sign(at) || 1
        s.at = at; if (s.far < LOOK) { ray.origin.copy(h.head); ray.direction.subVectors(foe.eyes, h.head); const d = ray.direction.length(); ray.direction.divideScalar(d); const hit = bvh.raycastFirst(ray, T.DoubleSide); clear = !hit || hit.distance > d - .015 }
      }
      s.seen = damp(s.seen, clear ? 1 : 0, clear ? 9 : 2.2, dt); s.ready = damp(s.ready, foe && (foe.state === 'crouch' || foe.state === 'pounce') ? 1 : 0, 12, dt)
      const watch = free ? s.seen * (1 - smoothstep(s.far, LOOK * .7, LOOK)) : 0, hold = s.hold = free && !h.eased ? s.seen * (1 - smoothstep(s.far, HOLD * .6, HOLD)) : 0, behind = smoothstep(Math.abs(s.at), 1.7, 2.3)
      // With nothing to fear they look around. With it at their back they run, and look over their shoulder now and then.
      if (clock > next) { next = clock + 1.1 + Math.random() * 2.2; about = (Math.random() - .5) * 1.3; up = -.02 - Math.random() * .2 }
      const glance = lerp(1, clock % 1.7 < .62 ? 1 : 0, behind * pace)
      pull(s.look, lerp(about * (free ? 1 - .45 * fast : 0), clamp(s.at, -1.8, 1.8) * glance, watch), 13, .8, dt); pull(s.nod, lerp(free ? up : 0, -clamp(high, -.4, .55), watch), 11, .85, dt); s.sure = damp(s.sure, watch * glance, 9, dt)
      // The left foot is in front, so the left shoulder is too, and the wood passes the right leg on the outside.
      pull(s.twist, (clamp(s.at, -.72, .72) * (1 - .5 * fast) * lerp(1, .55 * glance, behind) - .3 * (1 - pace)) * hold, 10, .75, dt)
      pull(s.reach, hold * (1 - behind) * (.72 + .28 * s.ready) * (1 - .4 * fast), 11, .62, dt); pull(s.low, hold * (1 - pace) * lerp(.5, .78, s.ready), 11, .7, dt)
      pull(s.lean, free ? .17 * ahead + .1 * fast + hold * (1 - pace) * lerp(.05, -.17, s.ready) : 0, 10, .6, dt); pull(s.bank, free ? -.17 * aside : 0, 10, .65, dt)
      for (const m of moved) { m.q.copy(m.o.quaternion); m.p.copy(m.o.position) } applied = true
      const k = clamp(s.low.x, 0, 1); if (k > .002) for (const {o, turns, at} of legs) { const v = at.evaluate(clock % crouch.duration); if (turns) o.quaternion.slerp(Qa.fromArray(v), k); else o.position.lerp(p.fromArray(v), k) }
      const t = s.twist.x; let facing = 0
      for (const [o, share] of spine) { facing += t * share; turn(o, t * share, s.lean.x * share, s.bank.x * share, facing) }
      // Whatever the body does by now, the face ends up looking at it. Neck and head share the way there.
      head.getWorldQuaternion(Qa); p.copy(nose).applyQuaternion(Qa); const yaw = clamp(lerp(s.look.x - t, wrap(s.look.x - Math.atan2(p.x, p.z)), s.sure), -1.3, 1.3), nod = clamp(lerp(s.nod.x - s.lean.x * .7, s.nod.x + Math.asin(clamp(p.y, -1, 1)), s.sure), -.95, .7)
      turn(neck, yaw * .4, nod * .4, -s.bank.x * .4, facing + yaw * .4); turn(head, yaw * .6, nod * .6, -s.bank.x * .3, facing + yaw)
    }
  })
}
