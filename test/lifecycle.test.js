import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createLifecycle, disposeScene, releaseRenderer} from '../src/lifecycle.js'
import {createMirror, mirror} from '../src/mirror.js'
import {createRoom, film} from '../src/room.js'
import {createSky} from '../src/sky.js'
import {createSteady} from '../src/steady.js'

function createEmitter(extra = {}) {
  const map = new Map()
  return Object.assign(extra, {
    addEventListener(type, fn) {
      if (!map.has(type)) map.set(type, new Set())
      map.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      map.get(type)?.delete(fn)
    },
    emit(type, event = {}) {
      for (const fn of [...(map.get(type) || [])]) fn(event)
    },
    listenerCount(type) {
      return map.get(type)?.size || 0
    }
  })
}

function createHarness(options = {}) {
  let clock = options.startTime ?? 100
  let nextId = 1
  const pending = new Map()
  const ticks = []
  const win = createEmitter()
  const doc = createEmitter({hidden: !!options.hidden})
  const canvas = createEmitter()

  const lifecycle = createLifecycle({
    onFrame: (ms, t) => { ticks.push({ms, t}); options.onFrame?.(ms, t) },
    onRestore: options.onRestore,
    onRestoreError: options.onRestoreError,
    onDispose: options.onDispose,
    requestFrame: fn => {
      const id = nextId++
      pending.set(id, fn)
      return id
    },
    cancelFrame: id => {
      pending.delete(id)
    },
    now: () => clock,
    isHidden: () => doc.hidden
  })
  lifecycle.attach({win, doc, canvas})

  function step(dt = 16) {
    clock += dt
    const entries = [...pending.entries()]
    pending.clear()
    for (const [, fn] of entries) fn(clock)
    return entries.length
  }

  return {
    lifecycle, pending, ticks, win, doc, canvas, step,
    advance(ms) { clock += ms },
    setHidden(value) { doc.hidden = value; doc.emit('visibilitychange') }
  }
}

test('single RAF loop pauses when hidden and never spawns duplicate chains across hide/show cycles', () => {
  const h = createHarness({startTime: 1000})
  assert.equal(h.lifecycle.rafId, null)
  assert.equal(h.lifecycle.start(), true)
  assert.equal(h.pending.size, 1)
  assert.notEqual(h.lifecycle.rafId, null)

  // Redundant scheduleFrame calls are no-ops while one frame is queued.
  assert.equal(h.lifecycle.scheduleFrame(), false)
  assert.equal(h.pending.size, 1)

  // Normal stepping keeps exactly one queued frame.
  assert.equal(h.step(16), 1)
  assert.equal(h.pending.size, 1)
  assert.deepEqual(h.ticks.at(-1), {ms: 16, t: 1016})

  // Hiding cancels the queued frame and stops the loop.
  h.setHidden(true)
  assert.equal(h.pending.size, 0)
  assert.equal(h.lifecycle.rafId, null)
  assert.equal(h.lifecycle.scheduleFrame(), false)
  assert.equal(h.step(500), 0)
  assert.equal(h.ticks.length, 1)

  // Time passes while hidden; showing resets `last` so there is no huge dt spike.
  h.advance(30_000)
  h.setHidden(false)
  assert.equal(h.pending.size, 1)
  assert.equal(h.step(16), 1)
  assert.equal(h.ticks.at(-1).ms, 16)
  assert.equal(h.pending.size, 1)

  // Rapid hide/show bursts and redundant visible events never create a second chain.
  for (let i = 0; i < 10; i++) {
    h.setHidden(true)
    assert.equal(h.pending.size, 0)
    h.setHidden(false)
    h.doc.emit('visibilitychange')
    assert.equal(h.pending.size, 1)
  }
  assert.equal(h.step(16), 1)
  assert.equal(h.pending.size, 1)
  assert.equal(h.step(16), 1)
  assert.equal(h.pending.size, 1)
})

test('starting while hidden stays paused until tab becomes visible', () => {
  const h = createHarness({hidden: true, startTime: 500})
  assert.equal(h.lifecycle.start(), false)
  assert.equal(h.pending.size, 0)
  assert.equal(h.lifecycle.rafId, null)

  h.advance(2000)
  h.setHidden(false)
  assert.equal(h.pending.size, 1)
  assert.equal(h.step(16), 1)
  assert.equal(h.ticks[0].ms, 16)
})

test('webglcontextlost calls preventDefault, pauses RAF, and webglcontextrestored resumes cleanly', async () => {
  let restoreCalls = 0
  let releaseRestore
  const h = createHarness({
    startTime: 200,
    onRestore: () => new Promise(resolve => {
      restoreCalls++
      releaseRestore = resolve
    })
  })
  h.lifecycle.start()
  assert.equal(h.step(16), 1)
  assert.equal(h.pending.size, 1)

  let prevented = false
  h.canvas.emit('webglcontextlost', {preventDefault() { prevented = true }})
  assert.equal(prevented, true)
  assert.equal(h.lifecycle.lost, true)
  assert.equal(h.pending.size, 0)
  assert.equal(h.lifecycle.rafId, null)

  // Visibility toggle while lost must not schedule frames.
  h.setHidden(true)
  h.setHidden(false)
  assert.equal(h.pending.size, 0)

  // Restore starts async work; loop remains paused until restore resolves.
  h.advance(5000)
  const restoring = h.lifecycle.onContextRestored()
  assert.equal(restoreCalls, 1)
  assert.equal(h.pending.size, 0)
  assert.equal(h.lifecycle.lost, true)

  h.advance(100)
  releaseRestore()
  await restoring
  assert.equal(h.lifecycle.lost, false)
  assert.equal(h.pending.size, 1)
  assert.equal(h.step(16), 1)
  assert.equal(h.ticks.at(-1).ms, 16)
})

test('webglcontextrestored while hidden stays paused until tab becomes visible', async () => {
  const h = createHarness({onRestore: async () => {}})
  h.lifecycle.start()
  h.canvas.emit('webglcontextlost', {preventDefault() {}})
  h.setHidden(true)

  await h.lifecycle.onContextRestored()
  assert.equal(h.lifecycle.lost, false)
  assert.equal(h.pending.size, 0)

  h.setHidden(false)
  assert.equal(h.pending.size, 1)
})

test('a second webglcontextlost during async restore supersedes the stale restore', async () => {
  const resolvers = []
  let committed = 0
  const h = createHarness({
    onRestore: async active => {
      await new Promise(resolve => resolvers.push(resolve))
      if (active()) committed++
    }
  })
  h.lifecycle.start()
  h.canvas.emit('webglcontextlost', {preventDefault() {}})
  const first = h.lifecycle.onContextRestored()

  // Context drops again before first restore finishes.
  h.canvas.emit('webglcontextlost', {preventDefault() {}})
  resolvers[0]()
  await first
  assert.equal(committed, 0)
  assert.equal(h.lifecycle.lost, true)
  assert.equal(h.pending.size, 0)

  // Second restore succeeds and resumes the loop.
  const second = h.lifecycle.onContextRestored()
  resolvers[1]()
  await second
  assert.equal(committed, 1)
  assert.equal(h.lifecycle.lost, false)
  assert.equal(h.pending.size, 1)
})

test('failed webglcontextrestored reports error and leaves loop paused', async () => {
  const errors = []
  const h = createHarness({
    onRestore: async () => { throw new Error('restore boom') },
    onRestoreError: e => errors.push(e.message)
  })
  h.lifecycle.start()
  h.canvas.emit('webglcontextlost', {preventDefault() {}})
  await h.lifecycle.onContextRestored()

  assert.deepEqual(errors, ['restore boom'])
  assert.equal(h.lifecycle.lost, true)
  assert.equal(h.pending.size, 0)
})

test('pagehide respects persisted BFCache and disposes idempotently on non-persisted unload', async () => {
  let disposedCount = 0
  const h = createHarness({onDispose: () => { disposedCount++ }})
  h.lifecycle.start()
  assert.equal(h.pending.size, 1)

  // BFCache pagehide must NOT dispose resources.
  h.win.emit('pagehide', {persisted: true})
  assert.equal(h.lifecycle.disposed, false)
  assert.equal(disposedCount, 0)
  assert.equal(h.pending.size, 1)

  // Non-persisted pagehide tears down once, cancels RAF, and detaches listeners.
  h.win.emit('pagehide', {persisted: false})
  assert.equal(h.lifecycle.disposed, true)
  assert.equal(disposedCount, 1)
  assert.equal(h.pending.size, 0)
  assert.equal(h.lifecycle.rafId, null)
  assert.equal(h.win.listenerCount('pagehide'), 0)
  assert.equal(h.win.listenerCount('beforeunload'), 0)
  assert.equal(h.doc.listenerCount('visibilitychange'), 0)
  assert.equal(h.canvas.listenerCount('webglcontextlost'), 0)
  assert.equal(h.canvas.listenerCount('webglcontextrestored'), 0)

  // Repeated beforeunload / pagehide / resume calls are strict no-ops.
  h.win.emit('beforeunload')
  h.win.emit('pagehide', {persisted: false})
  assert.equal(h.lifecycle.dispose(), false)
  assert.equal(h.lifecycle.scheduleFrame(), false)
  h.lifecycle.onVisibilityChange(false)
  await h.lifecycle.onContextRestored()
  assert.equal(disposedCount, 1)
  assert.equal(h.pending.size, 0)
})

test('beforeunload disposes idempotently when pagehide has not fired yet', () => {
  let disposedCount = 0
  const h = createHarness({onDispose: () => { disposedCount++ }})
  h.lifecycle.start()

  h.win.emit('beforeunload')
  h.win.emit('pagehide', {persisted: false})
  assert.equal(h.lifecycle.disposed, true)
  assert.equal(disposedCount, 1)
  assert.equal(h.pending.size, 0)
})

test('disposeScene deduplicates shared geometries, materials, textures, uniforms, environment, and light shadows', () => {
  const scene = new T.Scene()
  const counts = new Map()
  const track = (obj, label) => {
    const orig = obj.dispose.bind(obj)
    obj.dispose = () => { counts.set(label, (counts.get(label) || 0) + 1); orig() }
    return obj
  }

  const sharedGeo = track(new T.BoxGeometry(), 'sharedGeo')
  const sharedTex = track(new T.Texture(), 'sharedTex')
  const uniformTex = track(new T.Texture(), 'uniformTex')
  const envTex = track(new T.Texture(), 'envTex')
  const sharedMat = track(new T.MeshStandardMaterial({map: sharedTex}), 'sharedMat')
  const shaderMat = track(new T.ShaderMaterial({uniforms: {uTex: {value: uniformTex}, uList: {value: [sharedTex]}}}), 'shaderMat')

  scene.add(new T.Mesh(sharedGeo, sharedMat))
  scene.add(new T.Mesh(sharedGeo, [sharedMat, shaderMat]))
  scene.environment = envTex

  const light = new T.DirectionalLight()
  light.shadow.map = track(new T.WebGLRenderTarget(16, 16), 'shadowMap')
  scene.add(light)

  const summary = disposeScene(scene)
  assert.deepEqual(summary, {geometries: 1, materials: 2, textures: 3, lights: 1})
  assert.equal(scene.environment, null)
  for (const label of ['sharedGeo', 'sharedTex', 'uniformTex', 'envTex', 'sharedMat', 'shaderMat', 'shadowMap']) {
    assert.equal(counts.get(label), 1, `${label} should be disposed exactly once`)
  }
})

test('disposeScene deduplicates and disposes shared skeletons while keeping the 4-key return shape', () => {
  const scene = new T.Scene()
  let skeletonDisposed = 0
  const bone = new T.Bone()
  const skeleton = new T.Skeleton([bone])
  const origDispose = skeleton.dispose.bind(skeleton)
  skeleton.dispose = () => { skeletonDisposed++; origDispose() }

  const geo = new T.BoxGeometry()
  const mat = new T.MeshStandardMaterial()
  const a = new T.SkinnedMesh(geo, mat); a.bind(skeleton)
  const b = new T.SkinnedMesh(geo, mat); b.bind(skeleton)
  scene.add(a, b)

  const summary = disposeScene(scene)
  assert.deepEqual(Object.keys(summary).sort(), ['geometries', 'lights', 'materials', 'textures'])
  assert.deepEqual(summary, {geometries: 1, materials: 1, textures: 0, lights: 0})
  assert.equal(skeletonDisposed, 1)
})

test('room.film disables shadowMap.autoUpdate after face 0 and always restores prior value', () => {
  const scene = new T.Scene()
  const fakeShot = {texture: new T.Texture(), dispose() {}}
  const origFromCubemap = T.PMREMGenerator.prototype.fromCubemap
  const origPmDispose = T.PMREMGenerator.prototype.dispose
  T.PMREMGenerator.prototype.fromCubemap = () => fakeShot
  T.PMREMGenerator.prototype.dispose = () => {}
  try {
    const seenAuto = []
    const renderer = {
      coordinateSystem: T.WebGLCoordinateSystem,
      shadowMap: {autoUpdate: true, needsUpdate: false},
      compile() {},
      getRenderTarget() { return null },
      setRenderTarget() {}
    }
    const shot = film(renderer, scene, () => ({
      draw(r, sc, eye, probe, side) {
        seenAuto.push([side, r.shadowMap.autoUpdate, probe.depthBuffer])
      },
      dispose() {}
    }))
    assert.equal(shot, fakeShot)
    assert.deepEqual(seenAuto, [
      [0, true, false],
      [1, false, false],
      [2, false, false],
      [3, false, false],
      [4, false, false],
      [5, false, false]
    ])
    assert.equal(renderer.shadowMap.autoUpdate, true, 'shadowMap.autoUpdate restored after film()')

    let sidesDisposed = 0
    assert.throws(() => film(renderer, scene, () => ({
      draw(r, sc, eye, probe, side) { if (side === 2) throw new Error('face boom') },
      dispose() { sidesDisposed++ }
    })), /face boom/)
    assert.equal(renderer.shadowMap.autoUpdate, true, 'shadowMap.autoUpdate restored in finally after error')
    assert.equal(sidesDisposed, 1)
    assert.equal(scene.children.length, 0, 'CubeCamera removed from scene in finally')
  } finally {
    T.PMREMGenerator.prototype.fromCubemap = origFromCubemap
    T.PMREMGenerator.prototype.dispose = origPmDispose
  }
})

test('releaseRenderer disposes renderer and invokes WEBGL_lose_context safely', () => {
  const calls = []
  releaseRenderer({
    dispose() { calls.push('dispose') },
    getContext() {
      return {
        getExtension(name) {
          calls.push('ext:' + name)
          return {loseContext() { calls.push('loseContext') }}
        }
      }
    }
  })
  assert.deepEqual(calls, ['dispose', 'ext:WEBGL_lose_context', 'loseContext'])

  // Swallows errors cleanly if renderer or GL extension throws.
  assert.doesNotThrow(() => releaseRenderer({
    dispose() { throw new Error('already gone') },
    getContext() { throw new Error('no context') }
  }))
})

test('createMirror, createSteady, createRoom, and createSky dispose their GPU targets idempotently', () => {
  // createMirror
  const scene = new T.Scene()
  const eyesight = createMirror({coordinateSystem: T.WebGLCoordinateSystem}, scene, {root: new T.Group()}, new T.DirectionalLight())
  assert.equal(scene.children.length, 1)
  assert.ok(mirror.scenery.value)
  eyesight.dispose()
  eyesight.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(mirror.scenery.value, null)

  // createSteady
  const createdMaterials = []
  const pass = (uniforms, frag) => {
    const m = new T.ShaderMaterial({uniforms, fragmentShader: frag})
    createdMaterials.push(m)
    return m
  }
  const frame = new T.WebGLRenderTarget(4, 4)
  const common = {frame: {value: frame.texture}, depth: {value: null}, pixel: {value: new T.Vector2()}, sharp: {value: new T.Vector2()}, aperture: {value: 1}, time: {value: 0}}
  const steady = createSteady(pass, frame, common, new T.PerspectiveCamera(), '', '')
  let matDisposed = 0
  const origMatDispose = createdMaterials[0].dispose.bind(createdMaterials[0])
  createdMaterials[0].dispose = () => { matDisposed++; origMatDispose() }
  steady.dispose()
  steady.dispose()
  assert.equal(matDisposed, 1)
  frame.dispose()

  // createRoom
  const roomScene = new T.Scene()
  let shotDisposed = 0
  const fakeTex = new T.Texture()
  const fakeShot = {texture: fakeTex, dispose() { shotDisposed++ }}
  const room = createRoom({}, roomScene, new T.DirectionalLight(), () => fakeShot, [])
  assert.equal(roomScene.environment, fakeTex)
  room.dispose()
  room.dispose()
  assert.equal(shotDisposed, 1)
  assert.equal(roomScene.environment, null)

  // createSky
  const domElement = createEmitter()
  const sky = createSky({domElement}, new Blob([]))
  assert.equal(domElement.listenerCount('webglcontextrestored'), 1)
  sky.dispose()
  sky.dispose()
  assert.equal(domElement.listenerCount('webglcontextrestored'), 0)
})
