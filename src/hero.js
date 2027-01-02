// Someone one inch tall, with a match for a torch.
// The skeleton and the clips are made for a grown person. They are played at that size, where the motion code knows how
// long a step is, and only then shrunk to the table.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {characterMotion, strideContact} from './motion/index.js'
import {fitClip} from './motion/fit.js'
import {lit} from './light.js'
import {createMatch} from './fire.js'
import {createCape} from './cape.js'
import {createNightcap} from './nightcap.js'
import {createGuard} from './guard.js'
import {ACTORS, SHADE} from './lens.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {clamp, damp, lerp} = T.MathUtils, UP = new V(0, 1, 0)
// Nobody walks through a spider. They slide along it, and whoever runs right into it goes round on one side.
export function bump(pos, vel, {at, r}, dt) {
  const x = pos.x - at.x, z = pos.z - at.z, d = Math.hypot(x, z) || 1e-6, deep = r + FAT - d; if (deep <= 0 || Math.abs(pos.y - at.y) > .03) return false
  const push = Math.min(deep, Math.max(.15, Math.hypot(vel.x, vel.z) * 1.3) * dt), aside = (vel.x * z < vel.z * x ? -.7 : .7) * push; pos.x += (x * push + z * aside) / d; pos.z += (z * push - x * aside) / d; return true
}
export const TALL = .0254, SIZE = TALL / 1.8 // metres, and how much smaller than a person
const CLIPS = ['Idle_Loop', 'Crouch_Idle_Loop', 'Idle_Torch_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Interact', 'Hit_Chest', 'Death_Knockback']
export const JOG = REMIX.player.walkSpeed, SPRINT = REMIX.player.runSpeed, DODGE = {time: REMIX.player.rollSeconds, far: REMIX.player.rollDistance}
const FAT = .0042, KNEE = .0052, EDGE = [.846, .466] // the body is a capsule, and what is lower than the knee is stepped on

export async function loadHero() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = ['man', 'ranger', ...CLIPS]
  return Object.fromEntries(await Promise.all(names.map(async n => [n, await loader.loadAsync(new URL(`hero/${n}.glb`, document.baseURI).href)])))
}

// One cloth texture for the whole outfit, dyed piece by piece.
const DYE = {Body: [...REMIX.player.shirtColor, 1], Pauldron: [.4, .028, .02, 1], Arms: [.33, .25, .17, .7], Legs: [.075, .078, .1, .9], Feet: [.2, .11, .055, .75], Bracers: [.24, .13, .06, .75], Belt_1: [.2, .1, .045, .8], Belt_2: [.2, .1, .045, .8]}
function dyed(material, colour) {
  const dye = {value: new T.Vector4(...colour)}
  const m = lit(material.clone(), {bounceScale: 1.25, spill: .55, edge: 2.4}), before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    // The dye is handed over, not written into the shader: so all eight pieces share one.
    shader.uniforms.dye = dye; shader.fragmentShader = 'uniform vec4 dye;\n' + shader.fragmentShader
    // The weave: at this size a thread is as thick as a finger.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float grey = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec2 w = vMapUv * 420.; float weave = .5 + .5 * sin(w.x) * sin(w.y), far = 1. - smoothstep(.3, 1.4, length(fwidth(w)));
        diffuseColor.rgb = mix(diffuseColor.rgb, dye.rgb * (.35 + 2.6 * grey), dye.a) * mix(1., .74 + .5 * weave, far * .8); }`)
  }
  m.customProgramCacheKey = () => 'dyed'; m.metalness = 0; return m
}

// Under the nightcap there is hair, or the forehead would go on up to the crown. Drawn on the head, in locks, down to the ears and the nape.
function haired(m) {
  const before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.vertexShader = 'varying vec3 vRest;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    shader.fragmentShader = 'varying vec3 vRest;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 r = vRest; float lock = .5 + .5 * sin(r.x * 330. + 2. * sin(r.x * 103. + 1.) + r.y * 60.), front = smoothstep(.022, .06, r.z), line = mix(mix(1.625, 1.7, smoothstep(-.012, .012, r.z)), 1.766, front) - .02 * lock * front;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .024, .012) * (.35 + lock), smoothstep(line - .003, line + .004, r.y)); }`)
  }
  m.customProgramCacheKey = () => 'haired'; return m
}

export function createHero(scene, bvh, kit) {
  const rig = new T.Group(), actor = kit.man.scene; rig.add(actor); scene.add(rig); rig.matrixWorldAutoUpdate = true
  const face = actor.getObjectByName('Eyes'), pieces = [], oldSkeletons = new Set(), replacedMats = new Set()
  kit.ranger.scene.traverse(o => { if (o.isSkinnedMesh && o.name.startsWith('Ranger_') && !/Hood/.test(o.name)) pieces.push(o) }) // a nightcap instead of the hood
  for (const p of pieces) {
    if (p.skeleton) oldSkeletons.add(p.skeleton)
    p.bind(face.skeleton, face.bindMatrix); face.parent.add(p)
    const name = p.name.replace('Ranger_', '').replace(/_1$|_2$/, m => p.name.includes('Belt') ? m : ''), dye = DYE[name] || DYE[name.split('_')[0]]
    if (/Ranger/.test(p.material.name) && dye) { replacedMats.add(p.material); p.material = dyed(p.material, dye) }
    else lit(p.material, {bounceScale: 1.2, spill: .6, edge: 2.4})
  }
  actor.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(ACTORS); if (!pieces.includes(o)) lit(o.material, {bounceScale: 1.2, spill: .6, edge: 2.4}); if (o.name === 'Head_1') haired(o.material) })
  // Dispose unused kit.ranger resources (hood, unused skeletons) and overwritten MI_Ranger without touching textures still referenced by actor.
  const usedGeo = new Set(), usedMat = new Set(), usedTex = new Set(), usedSkel = new Set()
  const recordTextures = m => { for (const v of Object.values(m)) if (v?.isTexture) usedTex.add(v) }
  actor.traverse(o => {
    if (o.geometry) usedGeo.add(o.geometry)
    if (o.skeleton) usedSkel.add(o.skeleton)
    if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) { usedMat.add(m); recordTextures(m) }
  })
  const dropGeo = new Set(), dropMat = new Set(), dropTex = new Set(), dropSkel = new Set()
  for (const sk of oldSkeletons) if (!usedSkel.has(sk)) dropSkel.add(sk)
  for (const m of replacedMats) if (!usedMat.has(m)) { dropMat.add(m); for (const v of Object.values(m)) if (v?.isTexture && !usedTex.has(v)) dropTex.add(v) }
  kit.ranger.scene.traverse(o => {
    if (o.geometry && !usedGeo.has(o.geometry)) dropGeo.add(o.geometry)
    if (o.skeleton && !usedSkel.has(o.skeleton)) dropSkel.add(o.skeleton)
    if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !usedMat.has(m)) { dropMat.add(m); for (const v of Object.values(m)) if (v?.isTexture && !usedTex.has(v)) dropTex.add(v) }
  })
  for (const sk of dropSkel) sk.dispose?.()
  for (const g of dropGeo) g.dispose?.()
  for (const t of dropTex) t.dispose?.()
  for (const m of dropMat) m.dispose?.()
  // For a shadow it does not matter who wears what. All of it together is one thing to draw instead of twelve, and every flame draws it six times.
  const worn = []; actor.traverse(o => { if (!o.isSkinnedMesh) return; o.castShadow = false; const g = new T.BufferGeometry(); for (const k of ['position', 'skinIndex', 'skinWeight']) g.setAttribute(k, o.geometry.attributes[k]); worn.push(g.setIndex(o.geometry.index)) })
  const shade = new T.SkinnedMesh(mergeGeometries(worn), face.material); for (const g of worn) g.dispose()
  shade.bind(face.skeleton, face.bindMatrix); shade.castShadow = true; shade.frustumCulled = false; shade.layers.set(ACTORS); shade.layers.enable(SHADE); face.parent.add(shade)
  const clips = Object.fromEntries(CLIPS.map(n => [n, fitClip(kit[n].animations[0], kit[n].scene, actor)])), contact = strideContact(actor)
  const motion = characterMotion(actor, {idle: clips.Idle_Loop, gaits: [{clip: clips.Walk_Loop, groundSpeed: 1.04, shortSpeed: .93}, {clip: clips.Jog_Fwd_Loop, groundSpeed: 5.6, jog: true, shortSpeed: 3.6}, {clip: clips.Sprint_Loop, groundSpeed: 8.6, jog: true, shortSpeed: 7}], contact})
  // For someone this small the match is as thick as a fence post, so it takes both hands. The arms are solved from where it is.
  // In both hands Y runs along the fingers and Z to the thumb; the right palm faces -X, the left one +X.
  const bone = n => actor.getObjectByName(n), FINGER = /^(index|middle|ring|pinky|thumb)_(0\d)_r$/, turned = (q, by) => q.multiply(new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), by))
  const arms = ['r', 'l'].map(k => ({k, upper: bone('upperarm_' + k), lower: bone('lowerarm_' + k), hand: bone('hand_' + k), fingers: []}))
  for (const t of clips.Idle_Torch_Loop.tracks) {
    // The torch clip makes a tight fist. Around a post the knuckles stay open and the fingers bend at its corner.
    const [name, what] = t.name.split('.'), f = what === 'quaternion' && FINGER.exec(name); if (!f) continue
    const shut = new T.Quaternion().fromArray(t.values, 0); if (f[1] !== 'thumb') turned(shut, {'01': -1.1, '02': .05, '03': -.75}[f[2]] || 0)
    arms[0].fingers.push([bone(name), shut]); arms[1].fingers.push([bone(name.slice(0, -1) + 'l'), new T.Quaternion(shut.x, -shut.y, -shut.z, shut.w)])
  }
  const hand = bone('hand_r'), palm = bone('middle_01_r'), chest = bone('spine_03'), head = bone('Head'), footL = bone('foot_l'), footR = bone('foot_r'), match = createMatch(scene), guard = createGuard(bone, face.skeleton, clips.Crouch_Idle_Loop, bvh)
  const pos = new V(), vel = new V(), look = new V(), grip = new V(), tip = new V(), pole = new V(0, 1, 0), swing = new V(), aside = new V(), was = new V(), a = new V(), b = new V(), n = new V(), wish = new V(), ray = new T.Ray(), seg = new T.Line3(), box = new T.Box3(), hit = new V(), near = new V(), q = new T.Quaternion(), m = new T.Matrix4()
  const s = {rig, actor, pos, vel, yaw: 0, tip, match, state: 'move', since: 0, safe: 0, floor: 0, carry: 1, aim: 0, low: .315, wick: new V(), held: true, chest: new V(), head: new V(), speed: 0, dir: new V(), others: [], bones: {hand, chest, head}, guard, glow: new V(), foe: null, eased: false, spin: 0, turning: false, dispose() { motion.dispose() }}
  const capsules = [['pelvis', [0, 0, 0], 'spine_03', 3], ['Head', [0, 0, 0], null, 3], ['thigh_l', [0, 0, 0], 'calf_l', 1.7], ['calf_l', [0, 0, 0], 'foot_l', 1.5], ['thigh_r', [0, 0, 0], 'calf_r', 1.7], ['calf_r', [0, 0, 0], 'foot_r', 1.5], ['upperarm_l', [0, 0, 0], 'lowerarm_l', 1.3], ['lowerarm_l', [0, 0, 0], 'hand_l', 1.3], ['upperarm_r', [0, 0, 0], 'lowerarm_r', 1.4], ['lowerarm_r', [0, 0, 0], 'hand_r', 1.5]]
  actor.updateMatrixWorld(true) // the spine has bones in between, so ends are measured and not read off
  s.solid = capsules.map(([on, from, to, r]) => ({on: bone(on), a: new V(...from), b: to ? bone(on).worldToLocal(bone(to).getWorldPosition(new V())) : new V(0, .16, 0), r}))
  const cape = createCape(scene, {left: bone('upperarm_l'), right: bone('upperarm_r'), neck: bone('neck_01') || head, chest, pelvis: bone('pelvis'), legs: ['l', 'r'].map(k => ['thigh_', 'calf_', 'foot_'].map(o => bone(o + k))), arms: ['l', 'r'].map(k => ['upperarm_', 'lowerarm_'].map(o => bone(o + k)))}, SIZE); s.cape = cape; s.solid.push(...cape.solid)
  const nightcap = createNightcap(scene, {head, chest, skeleton: face.skeleton}, SIZE); s.nightcap = nightcap; s.solid.push(nightcap.solid)
  s.solid.push({on: match.mesh, a: new V(0, .001, 0), b: new V(0, .037, 0), r: 1.6})

  // Shoulder, elbow, wrist: `at` is the middle of the wood, `up` its direction, `fingers` where they should point.
  const S = new V(), W = new V(), E = new V(), X = new V(), Y = new V(), Z = new V(), P = new V(), F = new V(), Qa = new T.Quaternion(), Qb = new T.Quaternion(), Qc = new T.Quaternion()
  const basis = (out, y, x) => out.setFromRotationMatrix(m.makeBasis(x, y, Z.crossVectors(x, y)))
  function hold({k, upper, lower, hand: palm, fingers}, at, up, point, elbow, wide, weight) {
    upper.getWorldPosition(S); lower.getWorldPosition(E); palm.getWorldPosition(W); const l1 = S.distanceTo(E), l2 = E.distanceTo(W)
    F.copy(point).addScaledVector(up, -point.dot(up)).normalize(); P.crossVectors(F, up); if (k === 'r') P.negate()
    W.copy(at).addScaledVector(P, -wide).addScaledVector(F, -.078).sub(S); const far = Math.min(W.length(), (l1 + l2) * .992); W.normalize()
    const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far); Y.copy(elbow).addScaledVector(W, -elbow.dot(W)).normalize()
    E.copy(W).multiplyScalar(along).addScaledVector(Y, Math.sqrt(Math.max(0, l1 * l1 - along * along))); W.multiplyScalar(far).sub(E).normalize(); E.normalize(); X.crossVectors(E, W).normalize()
    basis(Qa, E, X); basis(Qb, W, X); Qc.setFromRotationMatrix(m.makeBasis(X.crossVectors(F, up), F, up))
    // Half of the turn of the hand happens in the forearm.
    q.copy(Qb).invert().multiply(Qc); const roll = 2 * Math.atan2(q.y, q.w); Qb.multiply(q.setFromAxisAngle(UP, Math.atan2(Math.sin(roll), Math.cos(roll)) * .5))
    q.copy(Qb).invert().multiply(Qc); palm.quaternion.slerp(q, weight); q.copy(Qa).invert().multiply(Qb); lower.quaternion.slerp(q, weight)
    upper.parent.getWorldQuaternion(q).invert().multiply(Qa); upper.quaternion.slerp(q, weight); for (const [o, to] of fingers) o.quaternion.slerp(to, weight)
  }

  // Push the capsule out of whatever it is in, sideways only.
  function clear() {
    for (let turn = 0; turn < 3; turn++) {
      seg.start.copy(pos); seg.start.y += KNEE + FAT; seg.end.copy(pos); seg.end.y += TALL - FAT; box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.expandByScalar(FAT); let moved = false
      bvh.shapecast({intersectsBounds: v => v.intersectsBox(box), intersectsTriangle: t => { const d = t.closestPointToSegment(seg, hit, near); if (d < FAT) { n.subVectors(near, hit); n.y = 0; const l = n.length(); if (l < 1e-7) return; n.multiplyScalar((FAT - d) / l); seg.start.add(n); seg.end.add(n); box.translate(n); pos.add(n); moved = true } }})
      if (!moved) break
    }
    pos.x = clamp(pos.x, -EDGE[0], EDGE[0]); pos.z = clamp(pos.z, -EDGE[1], EDGE[1])
  }
  function ground(dt) {
    let high = 0; ray.direction.set(0, -1, 0)
    for (const [x, z] of [[0, 0], [.0016, 0], [-.0016, 0], [0, .0016], [0, -.0016]]) { ray.origin.set(pos.x + x, pos.y + KNEE + .0012, pos.z + z); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h) high = Math.max(high, h.point.y) }
    s.floor = high; pos.y = high > pos.y ? damp(pos.y, high, 26, dt) : damp(pos.y, high, 18, dt)
  }
  // An apple hangs over the way, and the flame is higher up than whoever carries it. So the match leans aside before it ends up in there.
  function duck(dt) {
    let least = 1; if (s.held && s.state !== 'light' && grip.y > -1) {
      a.copy(tip).setY(tip.y + .0035).sub(grip); const far = a.length() + .0042; ray.direction.copy(a.normalize()); b.set(-a.z, 0, a.x).normalize()
      for (const k of [0, -.0028, .0028]) { ray.origin.copy(grip).addScaledVector(b, k); const h = bvh.raycastFirst(ray, T.DoubleSide, 0, far); if (h && h.distance / far < least) { least = h.distance / far; n.copy(h.face.normal).setY(0); if (n.dot(ray.direction) > 0 && h.face.normal.dot(ray.direction) > 0) n.negate() } }
    }
    if (least < 1 && n.lengthSq() > .01) { aside.addScaledVector(n.normalize(), dt * (4 + 14 * (1 - least))); if (aside.length() > 1.5) aside.setLength(1.5) } else aside.multiplyScalar(Math.exp(-dt * 2.2))
  }
  // Out of its way: to the side with more room, never towards it.
  function out() {
    b.subVectors(s.foe.eyes, pos).setY(0).normalize(); n.set(b.z, 0, -b.x); const room = [1, -1].map(k => Math.min(...[KNEE + .004, .034].map(y => { ray.origin.copy(pos).setY(pos.y + y); ray.direction.copy(n).multiplyScalar(k); return Math.min(bvh.raycastFirst(ray, T.DoubleSide)?.distance ?? 1, .12) })))
    return a.copy(n).multiplyScalar(room[0] >= room[1] ? 1 : -1)
  }
  const face3 = (dir, rate, dt) => { const to = Math.atan2(dir.x, dir.z), off = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw)); s.yaw += off * (1 - Math.exp(-rate * dt)); return off }
  return Object.assign(s, {
    reset(x, z, yaw) { pos.set(x, 0, z); vel.set(0, 0, 0); s.yaw = yaw; s.state = 'move'; s.since = 0; s.safe = 0; s.carry = 1; s.aim = 0; s.low = .315; s.drop = 0; s.held = true; swing.set(0, 0, 0); aside.set(0, 0, 0); pole.copy(UP); grip.copy(pos).setY(-9); motion.resetContact(); s.speed = s.spin = 0; s.turning = false; guard.undo(); guard.reset(); cape.reset(); nightcap.reset(); motion.update(1, {resume: true}) },
    roll(dir) { if (s.state !== 'move') return false; s.state = 'roll'; s.since = 0; s.dir.copy(dir.lengthSq() > .01 ? dir : s.foe && guard.far < .22 ? out() : a.set(Math.sin(s.yaw), 0, Math.cos(s.yaw))).normalize(); s.safe = DODGE.time * .86; motion.strike(clips.Roll, {fade: .07, rate: clips.Roll.duration * .8 / DODGE.time}); return true },
    reach(at) { if (s.state !== 'move') return false; s.state = 'light'; s.since = 0; s.wick.copy(at); s.dir.subVectors(at, pos).setY(0).normalize(); motion.strike(clips.Interact, {fade: .12, rate: 1.35}); return true },
    hurt(from) { s.state = 'hurt'; s.since = 0; s.safe = 1.6; s.dir.subVectors(pos, from).setY(0).normalize(); vel.copy(s.dir).multiplyScalar(.16); motion.strike(clips.Hit_Chest, {fade: .05, rate: .9}) },
    die(from) { s.state = 'dead'; s.since = 0; s.dir.subVectors(pos, from).setY(0).normalize(); vel.copy(s.dir).multiplyScalar(.2); s.held = false; motion.strike(clips.Death_Knockback, {fade: .05, rate: .8}) },
    // `way` is where to go: world directions, length 0 to 1.
    update(dt, way, sprint) {
      s.since += dt; s.safe = Math.max(0, s.safe - dt); let resume = false; was.copy(vel); if (s.state !== 'move') { s.spin = 0; s.turning = false }
      if (s.state === 'move') {
        const k = Math.min(1, way.length()), fast = (sprint ? SPRINT : JOG) * k; wish.copy(way).setY(0); if (k > .01) wish.multiplyScalar(fast / k)
        a.subVectors(wish, vel); const most = (fast > vel.length() ? .42 : .5) * dt; if (a.length() > most) a.setLength(most); vel.add(a); if (k > .05) face3(vel.lengthSq() > 1e-5 ? vel : wish, 12, dt); resume = true
        // Standing still they turn to face it: first the head, then the shoulders, and when that is not enough the feet.
        const off = Math.abs(guard.at); s.turning = !!s.foe && k <= .05 && guard.hold > .3 && (s.turning ? off > .14 : off > .8); s.spin = damp(s.spin, s.turning ? clamp(guard.at * 6, -5, 5) : 0, 11, dt); s.yaw += s.spin * dt
      } else if (s.state === 'roll') {
        const t = s.since / DODGE.time; vel.copy(s.dir).multiplyScalar(DODGE.far / DODGE.time * 1.55 * Math.max(.12, 1 - t * t)); face3(s.dir, 26, dt); if (t >= 1) { s.state = 'move'; vel.copy(s.dir).multiplyScalar(way.lengthSq() > .1 ? JOG : .02) }
      } else if (s.state === 'light') { vel.multiplyScalar(Math.exp(-dt * 16)); face3(s.dir, 14, dt); if (s.since > .82) s.state = 'move' }
      else { vel.multiplyScalar(Math.exp(-dt * (s.state === 'dead' ? 6 : 5))); face3(a.copy(s.dir).negate(), 16, dt); if (s.state === 'hurt' && s.since > .5) s.state = 'move' }
      const before = b.copy(pos); let left = vel.length() * dt; const steps = Math.max(1, Math.ceil(left / .002)); for (let i = 0; i < steps; i++) { pos.addScaledVector(vel, dt / steps); clear() }
      if (s.state !== 'dead') for (const o of s.others) if (bump(pos, vel, o, dt)) clear()
      ground(dt); s.speed = damp(s.speed, Math.hypot(pos.x - before.x, pos.z - before.z) / Math.max(dt, 1e-4), 18, dt)
      // Life size, at the origin: this is where the clips and the feet agree.
      rig.position.set(0, 0, 0); rig.quaternion.identity(); rig.scale.setScalar(1); rig.updateMatrixWorld(true)
      guard.undo(); motion.update(dt, {speed: Math.max(s.speed / SIZE, Math.abs(s.spin) * .22), resume})
      was.subVectors(vel, was).divideScalar(Math.max(dt, 1e-4) * .5); guard.update(dt, s, clamp(was.x * Math.sin(s.yaw) + was.z * Math.cos(s.yaw), -1, 1), clamp(was.x * Math.cos(s.yaw) - was.z * Math.sin(s.yaw), -1, 1))
      // The match is as heavy as a fence post: it swings behind whatever the hands do. To light a candle it goes down to the wick.
      const along = a.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); const out_ = clamp(guard.reach.x, 0, 1.25), to = s.yaw + clamp(guard.at, -1.35, 1.35); b.copy(vel).multiplyScalar(-1.2).addScaledVector(along, .34 * (1 - Math.min(1, out_))).addScaledVector(n.set(along.z, 0, -along.x), -.1 * (1 - Math.min(1, out_))).addScaledVector(n.set(Math.sin(to), 0, Math.cos(to)), .82 * out_); if (s.state === 'roll') b.copy(along).multiplyScalar(1.6)
      if (s.state === 'light' && s.since < .62) { b.subVectors(s.wick, match.mesh.position).setY(0).normalize().multiplyScalar(2.5) }
      wish.copy(b); duck(dt); b.copy(wish).add(aside); swing.addScaledVector(b.sub(pole).setY(0), dt * 130).multiplyScalar(Math.exp(-dt * 12)); pole.addScaledVector(swing, dt); pole.y = 0; if (pole.length() > 2.7) pole.setLength(2.7); const lean = b.copy(pole).setY(1).normalize()
      s.carry = damp(s.carry, s.held && s.state !== 'roll' ? 1 : 0, s.state === 'roll' || !s.held ? 20 : 9, dt); s.aim = damp(s.aim, s.state === 'light' && s.since < .62 ? 1 : 0, 10, dt)
      // As it burns down the hands move down, away from the flame.
      s.low = damp(s.low, Math.min(.315, lerp(.36, .955, match.left) - .17), 7, dt); rig.updateMatrixWorld(true)
      if (s.carry > .002) {
        const far = Math.min(1, out_), turned = guard.twist.x; chest.getWorldPosition(grip); grip.add(hit.set(lerp(lerp(-.27, -.2, far), -.235, s.aim), -lerp(lerp(.19, .15, far), .2, s.aim), lerp(lerp(.3, .34, far), .2, s.aim)).applyAxisAngle(UP, turned)); const up = n.copy(lean).applyAxisAngle(UP, -s.yaw)
        hold(arms[0], grip, up, hit.set(.12, -.1, 1).applyAxisAngle(UP, turned), near.set(-.55, -.8, -.35).applyAxisAngle(UP, turned), .087, s.carry); hold(arms[1], wish.copy(grip).addScaledVector(up, lerp(lerp(.25, .18, far), .13, s.aim)), up, hit.set(-.55, -.1, .83).applyAxisAngle(UP, turned), near.set(.75, -.75, .1).applyAxisAngle(UP, turned), .096, s.carry)
      }
      rig.position.copy(pos); rig.quaternion.setFromAxisAngle(UP, s.yaw); rig.scale.setScalar(SIZE); rig.updateMatrixWorld(true)
      chest.getWorldPosition(s.chest); head.getWorldPosition(s.head); hand.getWorldPosition(a); palm.getWorldPosition(hit); hit.lerp(a, .2); if (s.carry > .002) grip.applyMatrix4(rig.matrixWorld).lerp(hit, 1 - s.carry); else grip.copy(hit)
      if (s.held) { match.mesh.quaternion.setFromUnitVectors(UP, lean).multiply(q.setFromAxisAngle(UP, s.yaw)); match.mesh.position.copy(grip).addScaledVector(lean, -match.length * s.low) }
      else { s.drop = (s.drop || 0) + dt; const p = match.mesh.position; p.addScaledVector(vel, dt * .7).addScaledVector(a.set(s.dir.z, 0, -s.dir.x), dt * .085 * Math.exp(-s.drop * 7)); /* beside them, not on them */ p.y = Math.max(.0009, p.y - dt * .09); q.setFromUnitVectors(UP, a.set(s.dir.x, .01, s.dir.z).normalize()); match.mesh.quaternion.slerp(q, 1 - Math.exp(-dt * 9)) }
      match.mesh.updateMatrixWorld(true); match.tip(tip)
      // In a roll the match may poke into an apple. Its light stays outside, or the night would go out for a moment.
      s.glow.copy(tip).setY(Math.max(tip.y, .004) + .0036); ray.origin.copy(s.chest); const reach = ray.direction.subVectors(s.glow, s.chest).length(); ray.direction.divideScalar(reach); const wall = bvh.raycastFirst(ray, T.DoubleSide, 0, reach + .003); if (wall) s.glow.copy(s.chest).addScaledVector(ray.direction, Math.max(.002, wall.distance - .003))
      cape.update(Math.max(dt, 1e-4), s.state === 'roll' || s.state === 'dead' ? 1 : 0); nightcap.update(Math.max(dt, 1e-4))
    },
    // What darkens the table under it.
    shade(set) { footL.getWorldPosition(a); set(a, .0011); footR.getWorldPosition(a); set(a, .0011); set(a.copy(pos).setY(pos.y + .005), .0022) }
  })
}
