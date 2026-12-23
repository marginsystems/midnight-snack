// Someone one inch tall, with a match for a torch.
// The skeleton and the clips are made for a grown person. They are played at that size, where the motion code knows how
// long a step is, and only then shrunk to the table.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {characterMotion, strideContact} from './motion/index.js'
import {fitClip} from './motion/fit.js'
import {lit} from './light.js'
import {createMatch} from './fire.js'
import {createCape} from './cape.js'
import {ACTORS} from './lens.js'

const V = T.Vector3, {clamp, damp, lerp} = T.MathUtils, UP = new V(0, 1, 0)
export const TALL = .0254, SIZE = TALL / 1.8 // metres, and how much smaller than a person
const CLIPS = ['Idle_Loop', 'Idle_Torch_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Interact', 'Hit_Chest', 'Death_Knockback']
export const JOG = .074, SPRINT = .118, DODGE = {time: .56, far: .072}
const FAT = .0042, KNEE = .0052, EDGE = [.846, .466] // the body is a capsule, and what is lower than the knee is stepped on

export async function loadHero() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = ['man', 'ranger', ...CLIPS]
  return Object.fromEntries(await Promise.all(names.map(async n => [n, await loader.loadAsync(new URL(`hero/${n}.glb`, document.baseURI).href)])))
}

// One cloth texture for the whole outfit, dyed piece by piece.
const DYE = {Hood: [.62, .035, .022, 1], Body: [.5, .032, .022, 1], Pauldron: [.4, .028, .02, 1], Arms: [.33, .25, .17, .7], Legs: [.075, .078, .1, .9], Feet: [.2, .11, .055, .75], Bracers: [.24, .13, .06, .75], Belt_1: [.2, .1, .045, .8], Belt_2: [.2, .1, .045, .8]}
function dyed(material, [r, g, b, amount]) {
  const m = lit(material.clone(), {bounceScale: 1.25}), before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    // The weave: at this size a thread is as thick as a finger.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float grey = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec2 w = vMapUv * 420.; float weave = .5 + .5 * sin(w.x) * sin(w.y), far = 1. - smoothstep(.3, 1.4, length(fwidth(w)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${[r, g, b].join()}) * (.35 + 2.6 * grey), ${amount.toFixed(2)}) * mix(1., .74 + .5 * weave, far * .8); }`)
  }
  m.customProgramCacheKey = () => 'dyed' + [r, g, b]; m.metalness = 0; return m
}

export function createHero(scene, bvh, kit) {
  const rig = new T.Group(), actor = kit.man.scene; rig.add(actor); scene.add(rig); rig.matrixWorldAutoUpdate = true
  const face = actor.getObjectByName('Eyes'), pieces = []; kit.ranger.scene.traverse(o => { if (o.isSkinnedMesh && o.name.startsWith('Ranger_')) pieces.push(o) })
  for (const p of pieces) { p.bind(face.skeleton, face.bindMatrix); face.parent.add(p); const name = p.name.replace('Ranger_', '').replace(/_1$|_2$/, m => p.name.includes('Belt') ? m : ''), dye = DYE[name] || DYE[name.split('_')[0]]; if (/Ranger/.test(p.material.name) && dye) p.material = dyed(p.material, dye); else lit(p.material, {bounceScale: 1.2}) }
  actor.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(ACTORS); if (!pieces.includes(o)) lit(o.material, {bounceScale: 1.2}) })
  const clips = Object.fromEntries(CLIPS.map(n => [n, fitClip(kit[n].animations[0], kit[n].scene, actor)])), contact = strideContact(actor)
  const motion = characterMotion(actor, {idle: clips.Idle_Loop, gaits: [{clip: clips.Walk_Loop, groundSpeed: 1.04, shortSpeed: .93}, {clip: clips.Jog_Fwd_Loop, groundSpeed: 5.6, jog: true, shortSpeed: 3.6}, {clip: clips.Sprint_Loop, groundSpeed: 8.6, jog: true, shortSpeed: 7}], contact})
  // The arm that carries the match keeps the pose of the torch clip, whatever the legs do.
  const bone = n => actor.getObjectByName(n), ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_r$/, arm = []
  for (const t of clips.Idle_Torch_Loop.tracks) { const [name, what] = t.name.split('.'); if (what === 'quaternion' && ARM.test(name)) arm.push({bone: bone(name), q: new T.Quaternion().fromArray(t.values, 0)}) }
  const hand = bone('hand_r'), palm = bone('middle_01_r'), chest = bone('spine_03'), head = bone('Head'), match = createMatch(scene)
  const pos = new V(), vel = new V(), look = new V(), grip = new V(), tip = new V(), pole = new V(0, 1, 0), swing = new V(), a = new V(), b = new V(), n = new V(), wish = new V(), ray = new T.Ray(), seg = new T.Line3(), box = new T.Box3(), hit = new V(), near = new V(), q = new T.Quaternion(), m = new T.Matrix4()
  const s = {rig, actor, pos, vel, yaw: 0, tip, match, state: 'move', since: 0, safe: 0, floor: 0, carry: 1, held: true, chest: new V(), head: new V(), speed: 0, dir: new V(), bones: {hand, chest, head}}
  const capsules = [['pelvis', [0, 0, 0], 'spine_03', 3], ['Head', [0, 0, 0], null, 3], ['thigh_l', [0, 0, 0], 'calf_l', 1.7], ['calf_l', [0, 0, 0], 'foot_l', 1.5], ['thigh_r', [0, 0, 0], 'calf_r', 1.7], ['calf_r', [0, 0, 0], 'foot_r', 1.5], ['upperarm_l', [0, 0, 0], 'lowerarm_l', 1.3], ['lowerarm_l', [0, 0, 0], 'hand_l', 1.3], ['upperarm_r', [0, 0, 0], 'lowerarm_r', 1.4], ['lowerarm_r', [0, 0, 0], 'hand_r', 1.5]]
  actor.updateMatrixWorld(true) // the spine has bones in between, so ends are measured and not read off
  s.solid = capsules.map(([on, from, to, r]) => ({on: bone(on), a: new V(...from), b: to ? bone(on).worldToLocal(bone(to).getWorldPosition(new V())) : new V(0, .16, 0), r}))
  const cape = createCape(scene, {left: bone('upperarm_l'), right: bone('upperarm_r'), neck: bone('neck_01') || head, chest, pelvis: bone('pelvis'), legs: ['l', 'r'].map(k => ['thigh_', 'calf_', 'foot_'].map(o => bone(o + k)))}, SIZE); s.cape = cape; s.solid.push(...cape.solid)
  s.solid.push({on: match.mesh, a: new V(0, .001, 0), b: new V(0, .037, 0), r: 1.6})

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
  const face3 = (dir, rate, dt) => { const to = Math.atan2(dir.x, dir.z), off = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw)); s.yaw += off * (1 - Math.exp(-rate * dt)); return off }
  return Object.assign(s, {
    reset(x, z, yaw) { pos.set(x, 0, z); vel.set(0, 0, 0); s.yaw = yaw; s.state = 'move'; s.since = 0; s.safe = 0; s.carry = 1; s.held = true; swing.set(0, 0, 0); pole.copy(UP); motion.resetContact(); s.speed = 0; cape.reset(); motion.update(1, {resume: true}) },
    roll(dir) { if (s.state !== 'move') return false; s.state = 'roll'; s.since = 0; s.dir.copy(dir.lengthSq() > .01 ? dir : a.set(Math.sin(s.yaw), 0, Math.cos(s.yaw))).normalize(); s.safe = DODGE.time * .86; motion.strike(clips.Roll, {fade: .07, rate: clips.Roll.duration * .8 / DODGE.time}); return true },
    reach(at) { if (s.state !== 'move') return false; s.state = 'light'; s.since = 0; s.dir.subVectors(at, pos).setY(0).normalize(); motion.strike(clips.Interact, {fade: .12, rate: 1.35}); return true },
    hurt(from) { s.state = 'hurt'; s.since = 0; s.safe = 1.6; s.dir.subVectors(pos, from).setY(0).normalize(); vel.copy(s.dir).multiplyScalar(.16); motion.strike(clips.Hit_Chest, {fade: .05, rate: .9}) },
    die(from) { s.state = 'dead'; s.since = 0; s.dir.subVectors(pos, from).setY(0).normalize(); vel.copy(s.dir).multiplyScalar(.2); s.held = false; motion.strike(clips.Death_Knockback, {fade: .05, rate: .8}) },
    // `way` is where to go: world directions, length 0 to 1.
    update(dt, way, sprint) {
      s.since += dt; s.safe = Math.max(0, s.safe - dt); let resume = false
      if (s.state === 'move') {
        const k = Math.min(1, way.length()), fast = (sprint ? SPRINT : JOG) * k; wish.copy(way).setY(0); if (k > .01) wish.multiplyScalar(fast / k)
        a.subVectors(wish, vel); const most = (fast > vel.length() ? .42 : .5) * dt; if (a.length() > most) a.setLength(most); vel.add(a); if (k > .05) face3(vel.lengthSq() > 1e-5 ? vel : wish, 12, dt); resume = true
      } else if (s.state === 'roll') {
        const t = s.since / DODGE.time; vel.copy(s.dir).multiplyScalar(DODGE.far / DODGE.time * 1.55 * Math.max(.12, 1 - t * t)); face3(s.dir, 26, dt); if (t >= 1) { s.state = 'move'; vel.copy(s.dir).multiplyScalar(way.lengthSq() > .1 ? JOG : .02) }
      } else if (s.state === 'light') { vel.multiplyScalar(Math.exp(-dt * 16)); face3(s.dir, 14, dt); if (s.since > .82) s.state = 'move' }
      else { vel.multiplyScalar(Math.exp(-dt * (s.state === 'dead' ? 6 : 5))); face3(a.copy(s.dir).negate(), 16, dt); if (s.state === 'hurt' && s.since > .5) s.state = 'move' }
      const before = b.copy(pos); let left = vel.length() * dt; const steps = Math.max(1, Math.ceil(left / .002)); for (let i = 0; i < steps; i++) { pos.addScaledVector(vel, dt / steps); clear() }
      ground(dt); s.speed = damp(s.speed, Math.hypot(pos.x - before.x, pos.z - before.z) / Math.max(dt, 1e-4), 18, dt)
      // Life size, at the origin: this is where the clips and the feet agree.
      rig.position.set(0, 0, 0); rig.quaternion.identity(); rig.scale.setScalar(1); rig.updateMatrixWorld(true)
      motion.update(dt, {speed: s.speed / SIZE, resume})
      s.carry = damp(s.carry, s.held && (s.state === 'move' || s.state === 'hurt') ? 1 : s.state === 'light' ? .35 : 0, s.state === 'move' ? 9 : 20, dt); if (s.carry > .002) for (const {bone: o, q: to} of arm) o.quaternion.slerp(to, s.carry)
      rig.position.copy(pos); rig.quaternion.setFromAxisAngle(UP, s.yaw); rig.scale.setScalar(SIZE); rig.updateMatrixWorld(true)
      chest.getWorldPosition(s.chest); head.getWorldPosition(s.head); hand.getWorldPosition(a); palm.getWorldPosition(grip); grip.lerp(a, .2)
      // The match is as heavy as a fence post: it swings behind whatever the hand does.
      const along = a.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); b.copy(vel).multiplyScalar(-1.6).addScaledVector(along, s.state === 'light' ? 1.05 : .27).addScaledVector(n.set(along.z, 0, -along.x), -.1); if (s.state === 'roll') b.copy(along).multiplyScalar(1.6)
      swing.addScaledVector(b.sub(pole).setY(0), dt * 130).multiplyScalar(Math.exp(-dt * 12)); pole.addScaledVector(swing, dt); pole.y = 0; if (pole.length() > 1.7) pole.setLength(1.7); const lean = b.copy(pole).setY(1).normalize()
      if (s.held) { match.mesh.quaternion.setFromUnitVectors(UP, lean).multiply(q.setFromAxisAngle(UP, s.yaw)); match.mesh.position.copy(grip).addScaledVector(lean, -match.length * .27) }
      else { s.drop = (s.drop || 0) + dt; const p = match.mesh.position; p.addScaledVector(vel, dt * .7); p.y = Math.max(.0009, p.y - dt * .09); q.setFromUnitVectors(UP, a.set(s.dir.x, .01, s.dir.z).normalize()); match.mesh.quaternion.slerp(q, 1 - Math.exp(-dt * 9)) }
      match.mesh.updateMatrixWorld(true); match.tip(tip); cape.update(Math.max(dt, 1e-4), s.state === 'roll' || s.state === 'dead' ? 1 : 0)
    },
    // What darkens the table under it.
    shade(set) { bone('foot_l').getWorldPosition(a); set(a, .0011); bone('foot_r').getWorldPosition(a); set(a, .0011); set(a.copy(pos).setY(pos.y + .005), .0022) }
  })
}
