import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createCamera} from '../src/camera.js'
import {createLitter, partitionNear} from '../src/crumbs.js'
import {createEnding} from '../src/ending.js'
import {createFlame, createPuffs, createSparks} from '../src/fire.js'
import {pipelineKey, shadowKey, uniquePipelines} from '../src/lens.js'
import {createSpider} from '../src/spider.js'
import {printSpines} from '../src/spines.js'

test('uniquePipelines deduplicates identical render pipelines across distinct material instances while preserving distinct shadow pipelines', () => {
  const root = new T.Group()
  const geo = new T.BoxGeometry()
  const m1 = new T.MeshStandardMaterial({color: 0xff0000})
  const m2 = new T.MeshStandardMaterial({color: 0x00ff00})
  const m3 = new T.MeshStandardMaterial({color: 0x0000ff, side: T.DoubleSide})
  const a = new T.Mesh(geo, m1); a.castShadow = a.receiveShadow = true
  const b = new T.Mesh(geo, m2); b.castShadow = b.receiveShadow = true
  const c = new T.Mesh(geo, m3); c.castShadow = c.receiveShadow = true
  const skinned = new T.SkinnedMesh(geo, m1); skinned.castShadow = true; skinned.receiveShadow = true
  root.add(a, b, c, skinned)

  assert.equal(pipelineKey(a), pipelineKey(b), 'identical pipeline signatures collapse despite different UUIDs')
  assert.notEqual(pipelineKey(a), pipelineKey(c), 'different material side produces distinct pipeline signature')
  assert.notEqual(shadowKey(a), shadowKey(skinned), 'SkinnedMesh has distinct shadow pipeline from Mesh')
  assert.notEqual(shadowKey(a), shadowKey(c), 'DoubleSide has distinct shadow pipeline from FrontSide')

  const list = uniquePipelines(root)
  assert.equal(list.length, 3, 'a and b collapse to 1 while c and skinned stay')
  assert.ok(list.includes(a) && !list.includes(b))
  assert.ok(list.includes(c) && list.includes(skinned))
})

test('createEnding defers BVH scans until first begin() and keeps side() instant', () => {
  let raycasts = 0, closest = 0
  const realBvh = new MeshBVH(new T.BoxGeometry(1.8, .02, 1.1).translate(0, -.01, 0))
  const countedBvh = {
    raycastFirst(...args) { raycasts++; return realBvh.raycastFirst(...args) },
    closestPointToPoint(...args) { closest++; return realBvh.closestPointToPoint(...args) }
  }
  const camera = new T.PerspectiveCamera(50, 16 / 9, .0035, 14)
  const cam = createCamera(camera, realBvh)
  const flames = [new T.Vector3(-.45, .0245, .03), new T.Vector3(.34, .0245, -.19), new T.Vector3(-.05, .0245, .33)]

  const ending = createEnding(camera, countedBvh, cam, flames)
  assert.equal(raycasts, 0, 'createEnding performs zero raycasts on boot')
  assert.equal(closest, 0, 'createEnding performs zero closestPointToPoint calls on boot')

  const side = ending.side(new T.Vector3(-.42, 0, .06), 0)
  assert.ok(side === 1 || side === -1)
  assert.equal(raycasts, 0, 'ending.side() performs zero raycasts')
  assert.equal(closest, 0, 'ending.side() performs zero closestPointToPoint calls')

  const hero = {pos: new T.Vector3(-.42, 0, .06), vel: new T.Vector3(), chest: new T.Vector3(-.42, .018, .06), state: 'move'}
  for (let i = 0; i < 20; i++) cam.follow(1 / 60, i / 60, hero)
  const res1 = ending.begin(hero, 0, new T.Vector3(.1, .016, .1))
  assert.ok(raycasts > 0 && closest > 0, 'begin() lazily runs the BVH scan')
  assert.ok(res1.seat instanceof T.Vector3)
  assert.ok(typeof res1.path === 'function')

  const callsAfterFirst = raycasts + closest
  const res2 = ending.begin(hero, 0, new T.Vector3(.1, .016, .1))
  assert.ok(res2.seat.equals(res1.seat))
  assert.equal(raycasts + closest, callsAfterFirst, 'subsequent begin() for the same candle reuses cached seats/doors/ways')
})

test('partitionNear partitions O(N) in-place by squared distance and skips unchanged meshes in createLitter', () => {
  const mk = (x, z, id) => [new T.Matrix4().makeTranslation(x, 0, z), id]
  const set = [mk(0, 0, 1), mk(.5, 0, 2), mk(.1, .1, 3), mk(-.6, .2, 4), mk(-.15, -.1, 5), mk(.35, 0, 6)]
  const reachSq = .28 * .28

  const r1 = partitionNear(set, 0, 0, reachSq, 0)
  assert.equal(r1.changed, true)
  assert.equal(r1.near, 3)
  assert.deepEqual(set.map(x => x[1]).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6])
  for (let i = 0; i < r1.near; i++) {
    const e = set[i][0].elements
    assert.ok(e[12] * e[12] + e[14] * e[14] < reachSq)
  }
  for (let i = r1.near; i < set.length; i++) {
    const e = set[i][0].elements
    assert.ok(e[12] * e[12] + e[14] * e[14] >= reachSq)
  }

  // Slight move where membership across REACH does not change reports changed: false.
  const r2 = partitionNear(set, .01, .01, reachSq, r1.near)
  assert.equal(r2.changed, false)
  assert.equal(r2.near, r1.near)

  // End-to-end createLitter skips VBO uploads on meshes whose REACH membership did not change.
  const scene = new T.Scene()
  const floorBvh = new MeshBVH(new T.BoxGeometry(1.8, .02, 1.1).translate(0, -.01, 0))
  const update = createLitter(scene, floorBvh)
  const visualMeshes = scene.children.filter(o => o.isInstancedMesh && o.receiveShadow)
  assert.ok(visualMeshes.length >= 9)
  for (const o of scene.children) {
    assert.equal(o.matrixAutoUpdate, false)
    assert.equal(o.matrixWorldAutoUpdate, false)
  }
  update(new T.Vector3(0, 0, .2))
  const vOnTable = visualMeshes.map(m => m.instanceMatrix.version)
  // Moving far off the table edge clears near items once; subsequent far moves (2.0 -> 2.5 -> 3.0) stay at near=0 with zero VBO uploads.
  update(new T.Vector3(2.0, 0, 2.0))
  const vAtTwo = visualMeshes.map(m => m.instanceMatrix.version)
  assert.ok(vAtTwo.some((v, i) => v > vOnTable[i]), 'crossing REACH triggers VBO upload on affected meshes')
  update(new T.Vector3(2.5, 0, 2.5))
  const vAtTwoFive = visualMeshes.map(m => m.instanceMatrix.version)
  assert.deepEqual(vAtTwoFive, vAtTwo, 'zero VBO uploads on 2.0 -> 2.5 move when REACH membership stays unchanged')
  update(new T.Vector3(3.0, 0, 3.0))
  const vAtThree = visualMeshes.map(m => m.instanceMatrix.version)
  assert.deepEqual(vAtThree, vAtTwoFive, 'zero VBO uploads on 2.5 -> 3.0 move when REACH membership stays unchanged')
})

test('printSpines releases canvas backing store after upload and redraws on context restore', async () => {
  const ops = []
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext() {
      return {
        fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', textAlign: '', textBaseline: '', font: '',
        fillRect() { ops.push('fillRect') },
        strokeRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
        translate() {}, scale() {}, rotate() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
        ellipse() {}, arc() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
        measureText(s) { return {width: s.length * 6} }
      }
    }
  }
  const uploadedSizes = []
  const fakeRenderer = {
    initTexture(tex) {
      uploadedSizes.push([tex.image.width, tex.image.height, tex.version])
    }
  }

  const tex = await printSpines(256, () => fakeCanvas)
  assert.equal(fakeCanvas.width, 256)
  assert.ok(fakeCanvas.height > 0)

  tex.upload(fakeRenderer)
  assert.equal(uploadedSizes.length, 1)
  assert.equal(uploadedSizes[0][0], 256)
  assert.ok(uploadedSizes[0][1] > 0)
  assert.equal(fakeCanvas.width, 0, 'canvas width zeroed after initial GPU upload')
  assert.equal(fakeCanvas.height, 0, 'canvas height zeroed after initial GPU upload')

  // Simulate webglcontextrestored: upload() redraws the zeroed canvas, bumps version, uploads, and re-zeroes.
  tex.upload(fakeRenderer)
  assert.equal(uploadedSizes.length, 2)
  assert.equal(uploadedSizes[1][0], 256)
  assert.equal(uploadedSizes[1][1], uploadedSizes[0][1])
  assert.ok(uploadedSizes[1][2] > uploadedSizes[0][2], 'texture version bumped on context-restore redraw')
  assert.equal(fakeCanvas.width, 0, 'canvas width re-zeroed after context-restore upload')
  assert.equal(fakeCanvas.height, 0, 'canvas height re-zeroed after context-restore upload')
})

test('sparks, puffs, and flames gate visibility and VBO uploads when idle', () => {
  const scene = new T.Scene()
  const sparks = createSparks(scene)
  const puffs = createPuffs(scene)
  const flame = createFlame(scene, .01)
  const [sparkObj, puffObj, flameGroup] = scene.children
  const flameMesh = flameGroup.children[0]

  assert.equal(sparkObj.visible, false)
  assert.equal(puffObj.visible, false)
  assert.equal(flameMesh.visible, false)

  const sv0 = sparkObj.geometry.attributes.position.version
  const pv0 = puffObj.geometry.attributes.at.version
  sparks.update(1 / 60, 720)
  puffs.update(1 / 60)
  flame.update(1 / 60, 0, 0, new T.PerspectiveCamera())
  assert.equal(sparkObj.geometry.attributes.position.version, sv0, 'idle sparks skip VBO upload')
  assert.equal(puffObj.geometry.attributes.at.version, pv0, 'idle puffs skip VBO upload')
  assert.equal(flameMesh.visible, false)

  sparks.burst(new T.Vector3(), 5)
  puffs.puff(new T.Vector3(), new T.Vector3(), .002, .01, .1, .3, 0)
  assert.equal(sparkObj.visible, true)
  assert.equal(puffObj.visible, true)

  for (let i = 0; i < 120; i++) { sparks.update(1 / 60, 720); puffs.update(1 / 60) }
  assert.equal(sparkObj.visible, false, 'sparks hide after expiring')
  assert.equal(puffObj.visible, false, 'puffs hide after expiring')
  const sv1 = sparkObj.geometry.attributes.position.version
  const pv1 = puffObj.geometry.attributes.at.version
  sparks.update(1 / 60, 720)
  puffs.update(1 / 60)
  assert.equal(sparkObj.geometry.attributes.position.version, sv1, 'expired sparks stop VBO uploads')
  assert.equal(puffObj.geometry.attributes.at.version, pv1, 'expired puffs stop VBO uploads')
})

test('createSpider merges eye rims and palp fur and shares leg LatheGeometries across pairs', () => {
  const spider = createSpider({density: .05})
  // 8 eye groups should each have only 1 child (the lens), plus 1 merged rim mesh on head (alongside 2 jaws).
  const eyeGroups = spider.head.children.filter(o => o.isGroup && o.children.length === 1 && o.children[0].material === spider.eyes)
  assert.equal(eyeGroups.length, 8, '8 eye groups each hold only their lens mesh')
  const rimMeshes = spider.head.children.filter(o => o.isMesh && !spider.jaws.includes(o) && o.geometry?.type === 'BufferGeometry' && !o.geometry.isInstancedBufferGeometry)
  assert.equal(rimMeshes.length, 1, '8 eye rims merged into 1 mesh on head')

  // Each palp bone should have exactly 2 children: 1 limb mesh + 1 merged fur mesh.
  for (const p of spider.palps) {
    assert.equal(p.bones.length, 2)
    for (const b of p.bones) assert.equal(b.children.length, 2, 'each palp bone has 1 skin mesh + 1 merged fur mesh')
  }

  // 24 leg segment meshes should share exactly 12 unique LatheGeometry instances across left/right pairs.
  const legGeos = new Set()
  for (const l of spider.legs) for (const b of l.bones) {
    const skinMesh = b.children.find(c => !c.geometry.isInstancedBufferGeometry)
    legGeos.add(skinMesh.geometry)
  }
  assert.equal(legGeos.size, 12, '24 leg segments share 12 LatheGeometries across left/right pairs')
})
