import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {MeshBVH} from 'three-mesh-bvh'
import {get, getPieces} from './fetch.js'
import {FINE, LIGHTS, LOOK, PARTS, files, more} from './phone.js'
import {taller, where} from './ktx.js'
import {createSky} from './sky.js'
import {createPictures, later, owner, packed, plain} from './pictures.js'
import {arrives, baked, field, fines, fires, lit, setProbes} from './light.js'

const at = name => new URL(name, document.baseURI).href

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get(at('data/level.json'))))
// Long jobs are cut into pieces, so the page keeps moving while they are done.
const breathe = () => new Promise(r => setTimeout(r))

// The kitchen comes in parts, each as a promise. `shape` is everything but the pictures, so it can be made ready while
// those are still on their way. It is not in the scene yet: the caller decides when. `looks` is the pictures and the light.
// `sky` comes by itself, a little earlier.
export function loadWorld(level, renderer, onProgress, onWait, onPictures = () => {}) {
  let bytes = 0; const late = new Set(), atlases = LIGHTS.map(n => Object.assign(new T.Texture(), {flipY: false, channel: 1, anisotropy: 4}, n === 'tall' ? {format: T.RedFormat} : {colorSpace: T.SRGBColorSpace}))
  fires.candles.value = atlases[1]; fires.fairy.value = atlases[2]; fires.tall.value = atlases[3]
  const sharp = FINE.map(n => fines[n].value = Object.assign(new T.Texture(), {flipY: false, format: T.RedFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy())}))
  // The texture decoder is asked for now, not when it is needed. If that fails, reading the textures says so.
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer); ktx.init().catch(() => {})
  // The shapes have the line to themselves until they are nearly here: they are what the most work is waiting for.
  const [first, ...others] = files(LOOK); let near; const nearly = new Promise(r => { near = r }), limit = .85 * __SIZES__[first]
  const load = n => (PARTS.test(n) ? getPieces : get)(at('data/' + n), {whole: __SIZES__[n], onBytes: b => { onProgress(bytes += b); if (bytes > limit) near() }, onWait: w => { late[w ? 'add' : 'delete'](n); onWait(late.size > 0) }})
  const glb = load(first), rest = others.map(n => nearly.then(() => load(n))), shape = glb.then(file => build(level, renderer, atlases, file)); glb.then(near, near)
  let disposed = false, ktxDisposed = false, skyHandle = null, shapeHandle = null, resets = 0
  const onRestored = () => { resets++ }
  renderer.domElement?.addEventListener?.('webglcontextrestored', onRestored)
  const disposeKtx = () => { if (!ktxDisposed) { ktxDisposed = true; try { ktx.dispose() } catch {} } }
  function dispose() {
    if (disposed) return
    disposed = true
    renderer.domElement?.removeEventListener?.('webglcontextrestored', onRestored)
    disposeKtx()
    try { MeshoptDecoder.useWorkers?.(0) } catch {}
    for (const t of [...atlases, ...sharp]) t.dispose()
    skyHandle?.dispose?.()
    if (shapeHandle) {
      for (const t of shapeHandle.pictures.keys()) t.dispose()
      shapeHandle.bvh?.geometry?.dispose?.()
    }
    field.probeA.value?.dispose?.()
    field.probeB.value?.dispose?.()
  }
  const allPlain = [...atlases, ...sharp], nPacked = LOOK.first.length, nPlain = allPlain.length
  const packedP = rest.slice(0, nPacked), plainP = rest.slice(nPacked, nPacked + nPlain), skyP = rest[nPacked + nPlain], probesP = rest[nPacked + nPlain + 1]
  const sky = skyP.then(b => { const blob = new Blob([b], {type: 'image/webp'}); b.transfer?.(0); return createSky(renderer, blob) })
  sky.then(s => { skyHandle = s; if (disposed) s.dispose?.() }).catch(() => {})
  shape.then(s => { shapeHandle = s; if (disposed) { for (const t of s.pictures.keys()) t.dispose(); s.bvh?.geometry?.dispose?.() } }).catch(() => {})

  const looks = dress(level, renderer, allPlain, ktx, {dispose, isDisposed: () => disposed, getResets: () => resets, onPictures}, shape, sky, packedP, plainP, probesP)
  looks.catch(disposeKtx)
  return {shape, sky, looks, dispose}
}

const WALLS = [.13, .235, .25] // painted dark, so that whatever glows in front of them does
// The bulbs of the fairy lights come on one after another, from one end of the kitchen to the other.
export const sweep = {value: -2}
function glass(m) {
  m.color.setRGB(.3, .2, .1); m.emissive.setRGB(1, .5, .17); m.emissiveIntensity = 1; const before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms.sweep = sweep
    shader.fragmentShader = 'uniform float sweep;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix); float n = floor(at.x * 11.), on = smoothstep(0., .02, sweep - n / 11. - .03 * fract(n * 7.31 + floor(at.z * 5.) * .37)); totalEmissiveRadiance *= .012 + 11. * on; }`)
  }
  m.customProgramCacheKey = () => 'glass'
}

// Bake a mesh's transform relative to root into a clean Float32 BufferGeometry so quantized/interleaved attributes merge safely.
function normalizeForMerge(mesh, invRoot, mat, normMat, v3) {
  const src = mesh.geometry, g = new T.BufferGeometry()
  mat.multiplyMatrices(invRoot, mesh.matrixWorld)
  normMat.getNormalMatrix(mat)
  for (const [name, attr] of Object.entries(src.attributes)) {
    const itemSize = attr.itemSize, count = attr.count, out = new Float32Array(count * itemSize)
    if (name === 'position' && itemSize === 3) {
      for (let i = 0; i < count; i++) { v3.fromBufferAttribute(attr, i).applyMatrix4(mat); out[i * 3] = v3.x; out[i * 3 + 1] = v3.y; out[i * 3 + 2] = v3.z }
    } else if (name === 'normal' && itemSize === 3) {
      for (let i = 0; i < count; i++) { v3.fromBufferAttribute(attr, i).applyMatrix3(normMat).normalize(); out[i * 3] = v3.x; out[i * 3 + 1] = v3.y; out[i * 3 + 2] = v3.z }
    } else if (itemSize === 2) {
      for (let i = 0; i < count; i++) { out[i * 2] = attr.getX(i); out[i * 2 + 1] = attr.getY(i) }
    } else if (itemSize === 3) {
      for (let i = 0; i < count; i++) { out[i * 3] = attr.getX(i); out[i * 3 + 1] = attr.getY(i); out[i * 3 + 2] = attr.getZ(i) }
    } else if (itemSize === 4) {
      for (let i = 0; i < count; i++) { out[i * 4] = attr.getX(i); out[i * 4 + 1] = attr.getY(i); out[i * 4 + 2] = attr.getZ(i); out[i * 4 + 3] = attr.getW(i) }
    } else {
      for (let i = 0; i < count; i++) out[i] = attr.getX(i)
    }
    g.setAttribute(name, new T.BufferAttribute(out, itemSize))
  }
  if (src.index) {
    const idx = src.index, count = idx.count
    const arr = count > 65535 || src.attributes.position.count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    for (let i = 0; i < count; i++) arr[i] = idx.getX(i)
    g.setIndex(new T.BufferAttribute(arr, 1))
  }
  return g
}

// Merge spatially colocated or tiny room-wide static same-material meshes while leaving scattered high-poly props individually frustum-culled.
function mergeStaticMeshes(root) {
  const groups = new Map(), invRoot = new T.Matrix4().copy(root.matrixWorld).invert()
  const mat = new T.Matrix4(), normMat = new T.Matrix3(), v3 = new T.Vector3(), box = new T.Box3(), cBox = new T.Box3()
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || !o.geometry || Array.isArray(o.material)) return
    if (o.matrixWorld.determinant() < 0) return
    const attrs = Object.keys(o.geometry.attributes).sort().join(',')
    const key = `${o.material.uuid}|${+o.castShadow}|${+o.receiveShadow}|${attrs}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(o)
  })
  for (const list of groups.values()) {
    if (list.length < 2) continue
    let tris = 0
    cBox.makeEmpty()
    for (const o of list) {
      const g = o.geometry
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3
      if (!g.boundingBox) g.computeBoundingBox()
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld)
      cBox.expandByPoint(box.getCenter(v3))
    }
    const spread = cBox.getSize(v3).length(), matName = list[0].material.name || ''
    if (!(tris <= 3000 || spread <= .18 || matName === 'cable')) continue
    let geoms = list.map(o => normalizeForMerge(o, invRoot, mat, normMat, v3))
    const hasIdx = geoms.some(g => g.index), noIdx = geoms.some(g => !g.index)
    if (hasIdx && noIdx) geoms = geoms.map(g => { if (!g.index) return g; const flat = g.toNonIndexed(); g.dispose(); return flat })
    const merged = mergeGeometries(geoms, false)
    for (const g of geoms) g.dispose()
    if (!merged) continue
    merged.computeBoundingBox(); merged.computeBoundingSphere()
    const combined = new T.Mesh(merged, list[0].material)
    combined.name = 'merged:' + (matName || list[0].name)
    combined.castShadow = list[0].castShadow; combined.receiveShadow = list[0].receiveShadow
    root.add(combined); combined.updateMatrix(); combined.matrixWorld.copy(root.matrixWorld)
    for (const old of list) { old.removeFromParent(); old.geometry.dispose() }
  }
}

async function build(level, renderer, [atlas], glb) {
  MeshoptDecoder.useWorkers?.(2)
  const loader = new GLTFLoader().setKTX2Loader(later).setMeshoptDecoder(MeshoptDecoder), gltf = await loader.parseAsync(glb, '')
  await breathe()

  const anis = Math.min(16, renderer.capabilities.getMaxAnisotropy()), seen = new Set(), solids = [], skipped = [], skippedMats = new Set()
  const bulbs = []
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o => {
    if (!o.isMesh) return
    const m = o.material
    if (/flame/.test(o.name) || /flame/.test(m?.name || '')) {
      o.visible = o.castShadow = false; skipped.push(o); if (m) skippedMats.add(m); return // the scan of the candles brings its own. The game has real ones, see fire.js.
    }
    const name = (o.name + ' ' + (o.parent?.name || ''))
    const light = /^light/.test(name.split(' ').find(s => /^(light|table|prop|back|room)/.test(s)) || '')
    solids.push(o); o.castShadow = o.receiveShadow = true
    if (!seen.has(m)) {
      seen.add(m)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) m[k].anisotropy = anis
      if (light) {
        lit(m, {still: true}); if (m.name === 'bulb') { bulbs.push(m); glass(m) }
      } else baked(m, atlas, level.light.night)
      if (/curtain|linen/.test(m.name)) m.side = T.DoubleSide
      if (m.name === 'plaster') m.color.setRGB(...WALLS)
      arrives(m)
    }
    if (m.name === 'bulb') o.castShadow = false
  })
  for (const o of skipped) { o.removeFromParent(); o.geometry?.dispose?.() }
  for (const m of skippedMats) if (!seen.has(m)) m.dispose?.()
  // One collision mesh for everything they can touch.
  let total = 0
  for (const o of solids) total += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count
  const flat = new Float32Array(total * 3), v = new T.Vector3(); let w = 0, start = performance.now()
  for (const o of solids) {
    if (performance.now() - start > 8) { await breathe(); start = performance.now() }
    const {index, attributes: {position}} = o.geometry, n = index ? index.count : position.count
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld); flat[w++] = v.x; flat[w++] = v.y; flat[w++] = v.z }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(flat, 3))
  await breathe()
  const bvh = new MeshBVH(g, {maxLeafTris: 8})
  mergeStaticMeshes(gltf.scene)
  gltf.scene.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false })
  // Nothing here may hold on to `gltf`: it carries the whole file with it.
  const kitchen = gltf.scene, number = owner(gltf.parser), pictures = new Map()
  for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && m[k] !== atlas) pictures.set(m[k], number(m[k]))
  return {level, bvh, scene: kitchen, pictures, bulbs}
}

async function dress(level, renderer, atlases, ktx, {dispose, isDisposed, getResets, onPictures}, shapeP, skyP, packedP, plainP, probesP) {
  const startReset = getResets()
  let plainDone = 0, packedDone = 0, packedTotal = 0
  const report = () => {
    const denom = atlases.length + (packedTotal || 40)
    onPictures(Math.min(1, (plainDone + packedDone) / denom))
  }
  const steps = []
  const add = file => {
    const places = where(file), blob = new Blob([file])
    file.transfer?.(0)
    steps.push(n => blob.slice(...places[n]).arrayBuffer())
    return places.map(([from, to]) => to - from)
  }
  const fileOf = n => { const have = steps.slice(); return {async arrayBuffer() { let whole = await have[0](n); for (const step of have.slice(1)) whole = taller(whole, await step(n)); return whole.buffer ?? whole } } }
  const decode = async buffer => new Promise((done, fail) => ktx.parse(buffer, done, fail))

  // Decode and upload each WebP lightmap / fine map as soon as its download finishes.
  const plainList = Array(atlases.length)
  const plainUploads = plainP.map((p, i) => p.then(async buf => {
    const blob = new Blob([buf], {type: 'image/webp'}); buf.transfer?.(0)
    const entry = plain(atlases[i], blob)
    plainList[i] = entry
    if (isDisposed()) return
    const fresh = await entry.read()
    if (isDisposed()) { entry.waste(fresh); return }
    entry.place(fresh); renderer.initTexture(entry.texture); entry.drop()
    plainDone++; report()
  }))

  // Fill sky cube as soon as sky.webp arrives.
  const skyReady = skyP.then(async s => { if (!isDisposed()) await s.fill(); return s })

  // Upload light probes as soon as probes.bin arrives and detach its raw buffer.
  const probesReady = probesP.then(buf => { if (!isDisposed()) setProbes(buf, level.probes); buf.transfer?.(0) })

  // Start KTX2 Basis transcoding as soon as [shape, ...packedP] resolve (without waiting on sky, probes, or WebPs).
  const packedReady = Promise.all([shapeP, ...packedP]).then(async ([built, ...packedFiles]) => {
    if (isDisposed()) return {built, list: []}
    packedFiles.forEach(add)
    const list = [...built.pictures].map(([t, n]) => Object.assign(packed(t, fileOf(n), decode), {number: n}))
    packedTotal = list.length; report()
    const sendPacked = createPictures(list, t => renderer.initTexture(t))
    let over = true
    try { over = await sendPacked(undefined, n => { packedDone = Math.round(n * list.length); report() }) }
    finally { if (over || isDisposed()) ktx.workerPool.dispose() }
    return {built, list}
  })

  const [{built: {scene: kitchen}, list}, sky] = await Promise.all([packedReady, skyReady, probesReady, ...plainUploads])
  if (isDisposed()) return {sky, dispose, async send() {}, async sharpen() {}, show() {}}

  const sendAll = createPictures([...plainList, ...list], t => renderer.initTexture(t))
  // The decoder starts new workers when it is needed again.
  const all = async (...how) => { if (isDisposed()) return false; let over = true; try { over = await sendAll(...how) } finally { if (over || isDisposed()) ktx.workerPool.dispose() } return over && !isDisposed() }
  if (getResets() !== startReset && await all()) await sky.fill()

  return {sky, dispose,
    // Sends every picture to the graphics card after a reset.
    async send(pause, tell) { if (!isDisposed() && await all(pause, tell)) await sky.fill() },
    // Then the larger sizes come, while the game already runs. If they do not, it stays as it is.
    async sharpen(pause) {
      for (const f of more(LOOK)) {
        if (isDisposed()) return
        const size = add(await getPieces(at('data/' + f), {whole: __SIZES__[f]})), larger = list.filter(p => size[p.number]).sort((a, b) => size[b.number] - size[a.number])
        if (isDisposed()) return
        for (const p of larger) p.file = fileOf(p.number)
        await all(pause, undefined, larger)
      }
    },
    show(scene) { if (isDisposed()) return; scene.background = sky.texture; scene.userData.sky = scene.backgroundIntensity = 1.5 * .55; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(kitchen) }}
}
