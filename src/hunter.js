// The jumping spider from Spider Simulator, three times as large as life and hungry.
// Its body, coat, legs and the way it clings to things are the same code: it still lives in a kitchen of its own size.
// Only the way back into this one is scaled, and its time runs slower, as it does for large animals.
import * as T from 'three'
import {createSpider, RIDE} from './spider.js'
import {createPlayer, START, TOP_SPEED} from './player.js'
import {ACTORS} from './lens.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils
const {hunter} = REMIX
export const BIG = hunter.size
const REST = hunter.restSeconds, AWAY = hunter.watchDistance // s between two attacks, and how far off it keeps until then, m
const WALK = .2, TOP = {stalk: .085, dart: hunter.dartSpeed, chase: .15, flee: hunter.fleeSpeed} // m/s, in the kitchen
const SHY = 1.15, RUN = .62 // after the last candle: how long it hesitates, and how often it stops on its way, s
const RIDES = RIDE * .001 * BIG, HEEL = [.132, .088] // how far behind someone it runs, m: just far enough to stay out of the lens, and closer when they look back at it

// The kitchen as the spider sees it: a third of the size.
const shrunk = bvh => {
  const p = new V(), ray = new T.Ray()
  return {
    closestPointToPoint(at, out) { bvh.closestPointToPoint(p.copy(at).multiplyScalar(BIG), out); out.point.divideScalar(BIG); out.distance /= BIG; return out },
    raycastFirst(r, side) { ray.origin.copy(r.origin).multiplyScalar(BIG); ray.direction.copy(r.direction); const h = bvh.raycastFirst(ray, side); if (h) { h.point.divideScalar(BIG); h.distance /= BIG } return h }
  }
}

export function createHunter(scene, bvh, fur, events) {
  const rig = new T.Group(), spider = createSpider({density: fur}); rig.add(spider.root); scene.add(rig)
  spider.root.traverse(o => o.layers.enable(ACTORS))
  let onto = null; const body = createPlayer(shrunk(bvh), {jump() { events.leap() }, land() { onto?.() }, rescue() { s.lost = true }, back() {},
    hot: p => s.state === 'come' && Math.hypot(p.x * BIG - s.fire.x, p.z * BIG - s.fire.z) < .045}) // a candle that burns is nothing to climb on
  const pos = new V(), goal = new V(), way = new V(), a = new V(), b = new V(), c = new V(), prey = new V(), input = new T.Vector2(), aim = new V(), eyes = new V(), ray = new T.Ray(), spiderOpts = {grounded: true, push: false, flight: 0, velocity: body.vel, surface: body.foothold, open: body.open, wave: 0, near: 0, climb: 0, ready: 0, crouch: 0, lookYaw: 0, lookPitch: 0}
  const s = {spider, rig, pos, goal, body, state: 'away', since: 0, next: 0, anger: 0, pace: 1, lost: false, rested: 0, eye: null, ahead: new V(), ready: 0, crouch: 0, daze: 0, strike: false, eyes, face: new V(), forward: new V(), look: 0, side: 1, hops: 0, speed: 0, rush: .13, wave: 0, hush: false, fire: new V(), left: 9, stuck: 0, over: new V(), night: 0, came: 0, door: null, unseen: null, path: null, way: null}
  // The two halves of its body, for whoever walks into it.
  s.bulk = [[3.6, .0043], [-7.4, .0046]].map(([z, r]) => ({at: new V(0, 0, -9), z, r: r * BIG}))
  s.solid = spider.solid.map(({on, a, b, r}) => ({on, a, b, r: r * BIG}))
  const state = (name, time) => { s.state = name; s.since = 0; s.next = time }
  // How fast its own clock runs. Small animals live fast, so a large one would look like a toy at full speed.
  const slow = () => body.mode === 'air' || body.mode === 'push' ? .2 : .62
  function walk(to, speed, dt) {
    way.subVectors(to, pos).setY(0); const far = way.length(), t = slow(); if (far < .006 && speed > 0) { input.set(0, 0); return far }
    input.set(0, clamp(speed / BIG / WALK / t, 0, 1.6) * smoothstep(far, .002, .02)); s.yaw = Math.atan2(-way.x, -way.z); return far
  }
  const sees = (from, to) => { ray.origin.copy(from); ray.direction.subVectors(to, from); const d = ray.direction.length(); ray.direction.divideScalar(d); const h = bvh.raycastFirst(ray, T.DoubleSide); return !h || h.distance > d - .012 }
  const inside = p => { p.x = clamp(p.x, -.79, .79); p.z = clamp(p.z, -.42, .42); p.y = 0; return p }
  // Fear needs a face. Of all the places it could stand, it likes the ones the player is looking at (`eye`, `ahead`).
  const shown = p => { if (!s.eye) return 0; way.subVectors(p, s.eye).setY(0); const d = way.length(); if (d < .06) return 0; const k = smoothstep(way.dot(s.ahead) / d, .75, .88); return k && k * (sees(s.eye, c.copy(p).setY(.018)) ? 1 : .3) }
  // But not right behind whoever it hunts, where their back covers its face. 1 is all of it.
  const masked = (p, hero) => {
    if (!s.eye) return 0; const hx = hero.pos.x - s.eye.x, hz = hero.pos.z - s.eye.z, d = Math.hypot(hx, hz) || 1, x = p.x - hero.vel.x * .4 - s.eye.x, z = p.z - hero.vel.z * .4 - s.eye.z, deep = (x * hx + z * hz) / d
    return deep < d ? 0 : 1 - smoothstep(Math.abs(x * hz - z * hx) / d / deep, .11, .17)
  }
  // How close to q does it come on its way to p?
  const past = (p, q) => { way.subVectors(p, pos).setY(0); const l = way.lengthSq() || 1, t = clamp(((q.x - pos.x) * way.x + (q.z - pos.z) * way.z) / l, 0, 1); return Math.hypot(pos.x + way.x * t - q.x, pos.z + way.z * t - q.z) }
  // Where would a leap at p really take it? Off a slope it pushes itself away first and goes another way than it looks. Never across a flame, or over anybody's head.
  const clear = (p, hero) => { body.plan(input, 0, prey.copy(p).divideScalar(BIG).setY(RIDE * .001)); b.copy(body.aim).multiplyScalar(BIG); return past(b, s.fire) > .03 && past(b, hero.pos) > .035 }
  // A place at `far` from the hero, off to one side, in the dark. Never inside the light of a tea light.
  function round(hero, far, turn, fires) {
    let best = null, most = -9; const from = Math.atan2(pos.x - hero.pos.x, pos.z - hero.pos.z)
    for (let i = -6; i <= 6; i++) { const w = from + turn * s.side + i * .5, p = inside(a.set(hero.pos.x + hero.vel.x * .4 + Math.sin(w) * far, 0, hero.pos.z + hero.vel.z * .4 + Math.cos(w) * far)); let good = -Math.abs(i) * .12 - Math.abs(p.distanceTo(hero.pos) - far) * 5 + 1.1 * shown(p) - .8 * masked(p, hero) - 1.6 * (1 - smoothstep(past(p, hero.pos), .035, .075)); for (const f of fires) if (f.on && p.distanceTo(f.at) < f.reach + .03) good -= 5; if (good > most) { most = good; best = b.copy(p).clone() } }
    return best
  }
  // Whoever turns their back on it and runs has it on their heels: over boxes and books, always the same few steps behind.
  const fleeing = hero => { const v = Math.hypot(hero.vel.x, hero.vel.z), far = Math.hypot(hero.pos.x - pos.x, hero.pos.z - pos.z) || 1; return v > .05 && (hero.vel.x * (hero.pos.x - pos.x) + hero.vel.z * (hero.pos.z - pos.z)) / v / far > .55 }
  // On all eight feet at x, z.
  function put(x, z, facing) {
    START.at.set(x / BIG, RIDE * .001, z / BIG); START.facing.set(Math.sin(facing), 0, Math.cos(facing)); body.reset(); spider.whole(); pos.copy(body.pos).multiplyScalar(BIG); onto = null
    spider.root.position.copy(body.pos); spider.root.quaternion.copy(body.orientation); rig.scale.setScalar(1); rig.updateMatrixWorld(true); spider.plant(body.surface)
  }
  return Object.assign(s, {
    reset(x, z, facing) {
      put(x, z, facing); goal.copy(pos); s.lost = false; s.strike = false; s.hops = 0; s.anger = 0; s.rested = 2; s.tired = 0; s.short = false; s.wave = 0; state('away', 1e9)
    },
    // Puts it on whatever is highest at x, z: a cake, a book. For the film.
    place(x, z, facing, high = .5) {
      ray.origin.set(x, high, z); ray.direction.set(0, -1, 0); const h = bvh.raycastFirst(ray, T.DoubleSide), y = h ? h.point.y : 0; s.reset(x, z, facing); body.pos.y = y / BIG + RIDE * .001; pos.copy(body.pos).multiplyScalar(BIG); for (let i = 0; i < 3; i++) body.update(1 / 240, input.set(0, 0), 0)
      spider.root.position.copy(body.pos); spider.root.quaternion.copy(body.orientation); rig.scale.setScalar(1); rig.updateMatrixWorld(true); spider.plant(body.surface); state('pose', 1e9); return y
    },
    wake(in_ = .6) { state('lurk', in_) }, set(name, time) { state(name, time) },
    flee(from) { if (s.state === 'pounce') return; goal.subVectors(pos, from).setY(0).normalize().multiplyScalar(.42).add(pos); inside(goal); body.calm(); state('flee', 1.5) },
    // Every candle burns, and nobody has to be afraid any more. It only wanted to get warm: it comes back in little runs, sits down at the flame and says hello.
    // In the middle of a leap it brakes on its thread and comes down on its own side, never on whoever lit the last candle.
    settle(seat, flame, door = null, unseen = null, path = null) {
      s.strike = s.short = false; s.daze = SHY; body.calm(); goal.copy(seat); s.fire.copy(flame).setY(0); s.left = 9; s.stuck = s.night = s.came = 0; s.door = door; s.unseen = unseen; s.path = path; s.way = null
      if (s.state === 'pounce') onto = () => { onto = null; pos.copy(body.pos).multiplyScalar(BIG); events.land(pos); s.daze = s.since + .5 }; state('come', 9)
    },
    // hero: whom it hunts. fires: tea lights with `on`, `at` and `reach`. bright: how well the match burns, 0 to 1.
    update(dt, hero, fires, bright, hunting = true) {
      s.since += dt; s.night += dt; const far = Math.hypot(hero.pos.x - pos.x, hero.pos.z - pos.z), kept = fires.find(f => f.on && hero.pos.distanceTo(f.at) < f.reach); input.set(0, 0); let aware = 1
      s.pace = 1 + s.anger * .32 + (bright < .05 ? .5 : 0)
      // It takes its time. Between two attacks it only watches, from a distance, and backs off in front of whoever comes closer. In the dark it does not wait.
      s.rested += dt; s.tired -= dt; const hungry = s.rested > (bright < .05 ? hunter.restSecondsInDark : REST - s.anger * 2)
      const turn = (to, fast = 9) => { c.subVectors(to, pos).addScaledVector(body.up, -a.subVectors(to, pos).dot(body.up)).normalize(); const off = body.forward.angleTo(c); if (off > .03) { if (off > 3) c.addScaledVector(b.crossVectors(body.up, body.forward), .3); body.forward.lerp(c, 1 - Math.exp(-dt * fast)).normalize() } return off }
      if (s.state === 'lurk') { // sits in the dark and watches
        turn(hero.pos); if (hunting && s.since > s.next && !kept) { s.side = Math.random() < .5 ? -1 : 1; const p = round(hero, hungry ? lerp(.2, .15, Math.min(1, s.anger)) : AWAY, .5, fires); if (p) goal.copy(p); state('dart', .32 + Math.random() * .22) } else if (hunting && s.since > s.next + 1.1 && kept) { s.side = -s.side; const p = round(hero, .24, .7, fires); if (p) goal.copy(p); state('dart', .3) }
      } else if (s.state === 'dart') { // a short, very fast run. Then it stands still again
        const left = walk(goal, TOP.dart * s.pace, dt); if (s.since > s.next || left < .02) state('freeze', (.28 + Math.random() * .5) / s.pace)
      } else if (s.state === 'freeze') {
        turn(hero.pos); const hidden = s.eye && s.since > s.next * .45 && shown(pos) < .2; if (s.since > s.next || hidden || !hungry && far < .17) { if (kept) state('lurk', .7); else if (far < .32 && s.tired < 0 && fleeing(hero)) { state('hunt', 2.6 + Math.random() * 1.4); events.hunt() } else if (hungry && far < .21 + .04 * s.anger && far > .05 && sees(eyes, hero.chest)) { s.rested = 0; state('crouch', lerp(...hunter.warningSeconds, Math.min(1, s.anger)) / (bright < .05 ? 1.3 : 1)); events.crouch() } else { s.hops++; const p = round(hero, !hungry ? AWAY : far > .3 ? .2 : .14, s.hops % 3 ? .25 : .8, fires); if (p) goal.copy(p); state('dart', .3 + Math.random() * .25) } }
      } else if (s.state === 'hunt') {
        const watched = s.eye && (s.eye.x - hero.pos.x) * hero.vel.x + (s.eye.z - hero.pos.z) * hero.vel.z > 0; goal.copy(hero.pos).addScaledVector(way.copy(hero.vel).setY(0).normalize(), .03); inside(goal); walk(goal, clamp(Math.hypot(hero.vel.x, hero.vel.z) * 1.02 + (far - HEEL[watched ? 1 : 0]) * 1.6, .03, hunter.chaseSpeed), dt)
        if (kept || s.since > s.next || s.since > .5 && !fleeing(hero)) { s.tired = 5; state('freeze', .3) }
      } else if (s.state === 'crouch') { // front legs up: this is the moment to roll
        const off = turn(hero.pos); aim.copy(hero.pos).addScaledVector(hero.vel, clamp(.12 + far * .55, 0, .3)); inside(aim)
        if (s.since > s.next * .55 && body.mode === 'ground' && !body.charging) body.press(); if (body.charging) body.plan(input, 0, prey.copy(aim).divideScalar(BIG).setY(RIDE * .001))
        if (kept && s.since > .3) { body.calm(); state('freeze', .6) } else if (s.since > s.next && body.charging && off < 1.2) {
          s.strike = true; state('pounce', 1.4); onto = () => { onto = null; s.strike = false; s.short = true; pos.copy(body.pos).multiplyScalar(BIG); events.land(pos); state('rest', lerp(1.35, .8, Math.min(1, s.anger))) }; body.release() } else if (s.since > s.next + 1) { body.calm(); state('freeze', .3) }
      } else if (s.state === 'pounce') { if (s.since > s.next) { body.calm(); s.strike = false; state('freeze', .4) }
      } else if (s.state === 'rest' && s.short) { // came down right in front of somebody, because a box was in the way? If they stay, it only has to reach out
        if (far < .055 && !(hero.safe > 0) && !kept && sees(eyes, hero.chest)) state('snap', .6); s.short = false
      } else if (s.state === 'snap') { turn(hero.pos); walk(hero.pos, .12, dt); s.strike = s.since > .14 && s.since < s.next; if (s.since > s.next || far > .075) { s.strike = false; state('rest', .7) }
      } else if (s.state === 'rest') { aware = .3; if (s.since > .35) turn(hero.pos); if (s.since > s.next) { s.side = -s.side; s.anger = Math.min(1.4, s.anger + .12); const p = round(hero, .23, .9, fires); if (p) goal.copy(p); state('dart', .55) }
      } else if (s.state === 'flee') { const left = walk(goal, TOP.flee, dt); if (s.since > s.next || left < .02) state('lurk', 1.6)
      } else if (s.state === 'feast') { turn(hero.pos); if (far > .02) walk(hero.pos, .1, dt)
      } else if (s.state === 'come') {
        if (body.mode === 'air') { body.braked = true; const close = 1 - smoothstep(far, .05, .1), k = 1 - Math.exp(-dt * lerp(14, 160, close)); a.subVectors(pos, hero.pos).setY(0).setLength(lerp(.3, .9, close)) // the closer, the harder
          body.vel.x += (a.x - body.vel.x) * k; body.vel.z += (a.z - body.vel.z) * k
        } else if (s.since < s.daze) turn(hero.pos); else if (body.mode === 'ground') {
          // It knows the way, see ways.js. The last bit it goes very slowly.
          const flat = p => Math.hypot(p.x - pos.x, p.z - pos.z), left = flat(goal); if (!s.way) s.way = !s.came && s.path?.(pos) || [goal]
          while (s.way.length > 1 && (flat(s.way[0]) < .045 || flat(s.way[1]) < flat(s.way[0]))) s.way.shift()
          a.copy(s.way[0]); const rest = flat(a) + s.way.length * .02 + pos.y * .6
          if (rest < s.left - .006) { s.left = rest; s.stuck = 0 } else s.stuck += dt
          // Nobody is looking? Then it comes from beside the lens, as soon as that is on its way.
          if (s.door && left > .12 && s.unseen(pos) && s.unseen(s.door)) { const w = Math.atan2(goal.x - s.door.x, goal.z - s.door.z); put(s.door.x, s.door.z, w); s.yaw = w + Math.PI; s.door = s.way = null; s.came = s.night; s.left = 9; s.stuck = 0; return }
          const wait = s.came && s.night < 2.2 && s.unseen(pos); if (wait) { s.daze = s.since; s.stuck = 0 }
          if (far < .075 && left > .05) { const k = (.075 - far) * 4 / far; a.x += (pos.x - hero.pos.x) * k; a.z += (pos.z - hero.pos.z) * k } // and not over anybody's feet
          if (wait) turn(goal, 5); else if (left < .018 && pos.y < .03 && body.up.y > .85) state('warm', 1e9); else if (s.stuck > .5 && left > .045 && [goal, a].some(p => p.distanceTo(pos) < .5 && clear(p, hero) && s.over.copy(p))) state('hop', .36); else if (left < .05 && body.up.y < .6 && (left < .02 || body.up.x * (goal.x - pos.x) + body.up.z * (goal.z - pos.z) > 0)) walk(a.set(body.up.x, 0, body.up.z).setLength(.1).add(pos), .3, dt); /* down a wall is away from it, when the seat is below or on this side */ else if (body.up.y < .85 || pos.y > .02) walk(a, .3, dt); else if (left < .05) walk(a, .06, dt); else if ((s.since - s.daze) % RUN < RUN * .74) walk(a, .36, dt); else turn(hero.pos, 5)
        }
      } else if (s.state === 'hop') { // is something in its way? It is a jumping spider
        const off = turn(s.over); if (body.mode === 'ground' && !body.charging) body.press(); const good = body.charging && clear(s.over, hero)
        if (s.since > s.next && good && off < .7) { onto = () => { onto = null; pos.copy(body.pos).multiplyScalar(BIG); events.land(pos); s.left = 9; s.stuck = 0; s.way = null; s.daze = .4; state('come', 9) }; body.release(); state('over', 1.5) } else if (s.since > (good ? 1.6 : .5)) { body.calm(); s.left = 9; s.stuck = 0; s.way = null; s.daze = 0; state('come', 9) }
      } else if (s.state === 'over') { if (s.since > s.next) { onto = null; body.calm(); s.left = 9; s.stuck = 0; s.way = null; s.daze = 0; state('come', 9) }
      } else if (s.state === 'warm') { // first it looks into the flame, then at whoever is watching
        aware = .4; if (s.since < 1 || !s.eye) turn(s.fire, 6); else turn(prey.subVectors(s.eye, pos).setY(0).normalize().multiplyScalar(.8).add(way.subVectors(s.fire, pos).setY(0).normalize().multiplyScalar(.45)).add(pos), 3.2)
        const hello = s.since > 1.5 && (s.since - 1.5) % 7.5 < 1.7; if (hello && !s.wave) events.hello?.(); s.wave = hello ? 1 : 0
      }
      else if (s.state === 'chase') walk(goal, s.rush, dt)
      else if (s.state === 'pose' || s.state === 'still') { if (s.state === 'pose') turn(hero.pos) }
      const t = slow(), own = dt * t; if (s.lost || pos.y < -.004 && body.mode === 'ground') { const p = round(hero, .3, 2, fires) || a.set(0, 0, 0); body.reset(); body.pos.set(p.x / BIG, RIDE * .001, p.z / BIG); s.lost = false; onto = null; state('lurk', 1) }
      body.update(own, input, s.yaw || 0); pos.copy(body.pos).multiplyScalar(BIG); s.speed = body.vel.length() * BIG * t
      const threat = s.state === 'crouch' || s.state === 'pose' ? 1 : 0, cosy = s.state === 'warm' ? .75 * smoothstep(s.since, .1, 1.3) * (1 - .5 * s.wave) : 0; s.ready = damp(s.ready, threat * (body.charging || s.state === 'pose' || s.since < s.next * .6 ? 1 : .6), threat ? 8 : 6, dt); s.crouch = damp(s.crouch, Math.max(threat * .85, body.landing, cosy), cosy ? 4 : 9, dt)
      // It turns its head to where the hero is before it turns its body.
      a.copy(hero.chest).divideScalar(BIG); rig.scale.setScalar(1); spider.root.position.copy(body.pos); spider.root.quaternion.copy(body.orientation); spider.root.updateWorldMatrix(true, false); spider.root.worldToLocal(a); const side = clamp(Math.atan2(a.x, Math.abs(a.z)) * .6, -.24, .24) * aware
      s.look = damp(s.look, side, 12, dt)
      spiderOpts.grounded = body.mode === 'ground' || body.mode === 'push'; spiderOpts.push = body.mode === 'push'; spiderOpts.flight = body.airTime / Math.max(.02, body.flight); spiderOpts.velocity = body.vel; spiderOpts.surface = body.foothold; spiderOpts.open = body.open; spiderOpts.wave = s.wave; spiderOpts.near = body.near; spiderOpts.climb = body.haul; spiderOpts.ready = s.ready; spiderOpts.crouch = clamp(s.crouch, 0, 1); spiderOpts.lookYaw = s.look; spiderOpts.lookPitch = 0
      spider.update(own, spiderOpts)
      rig.scale.setScalar(BIG); rig.updateMatrixWorld(true); eyes.set(0, 1.2, 9.4).applyMatrix4(spider.head.matrixWorld); s.forward.copy(body.forward); for (const o of s.bulk) if (body.mode === 'air' || s.state === 'feast') o.at.y = -9; else o.at.set(0, .2, o.z).applyMatrix4(spider.root.matrixWorld)
      if (s.state === 'dart') s.face.subVectors(hero.pos, goal).setY(0).setLength(.02).add(goal).setY(eyes.y); else s.face.copy(eyes) // where its face is, or is about to be
    },
    // Is the hero under its fangs?
    caught(hero) { return s.strike && (body.mode === 'air' || s.state === 'snap') && eyes.distanceTo(hero.chest) < hunter.biteReach || s.strike && pos.distanceTo(hero.chest) < .02 },
    shade(set) {
      set(a.set(0, .2, 3.6).applyMatrix4(spider.root.matrixWorld), .0043 * BIG); set(a.set(0, .2, -7.4).applyMatrix4(spider.root.matrixWorld), .0046 * BIG)
      for (const l of spider.legs) set(a.copy(l.foot).setY(l.foot.y + .9).applyMatrix4(spider.root.matrixWorld), .00095 * BIG)
    }
  })
}
