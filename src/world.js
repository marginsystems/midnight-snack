import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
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
export function loadWorld(level, renderer, onProgress, onWait) {
  let bytes = 0; const late = new Set(), atlases = LIGHTS.map(n => Object.assign(new T.Texture(), {flipY: false, channel: 1, anisotropy: 4}, n === 'tall' ? {format: T.RedFormat} : {colorSpace: T.SRGBColorSpace}))
  fires.candles.value = atlases[1]; fires.fairy.value = atlases[2]; fires.tall.value = atlases[3]
  const sharp = FINE.map(n => fines[n].value = Object.assign(new T.Texture(), {flipY: false, format: T.RedFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy())}))
  // The texture decoder is asked for now, not when it is needed. If that fails, reading the textures says so.
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer); ktx.init().catch(() => {})
  // The shapes have the line to themselves until they are nearly here: they are what the most work is waiting for.
  const [first, ...others] = files(LOOK); let near; const nearly = new Promise(r => { near = r }), limit = .85 * __SIZES__[first]
  const load = n => (PARTS.test(n) ? getPieces : get)(at('data/' + n), {whole: __SIZES__[n], onBytes: b => { onProgress(bytes += b); if (bytes > limit) near() }, onWait: w => { late[w ? 'add' : 'delete'](n); onWait(late.size > 0) }})
  const glb = load(first), rest = others.map(n => nearly.then(() => load(n))), shape = glb.then(file => build(level, renderer, atlases, file)); glb.then(near, near)
  let disposed = false, ktxDisposed = false, skyHandle = null, shapeHandle = null
  const disposeKtx = () => { if (!ktxDisposed) { ktxDisposed = true; try { ktx.dispose() } catch {} } }
  function dispose() {
    if (disposed) return
    disposed = true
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
  const sky = rest.at(-2).then(b => createSky(renderer, new Blob([b], {type: 'image/webp'})))
  sky.then(s => { skyHandle = s; if (disposed) s.dispose?.() }).catch(() => {})
  shape.then(s => { shapeHandle = s; if (disposed) { for (const t of s.pictures.keys()) t.dispose(); s.bvh?.geometry?.dispose?.() } }).catch(() => {})
  const looks = Promise.all([shape, sky, ...rest]).then(parts => dress(level, renderer, [...atlases, ...sharp], ktx, {dispose, isDisposed: () => disposed}, ...parts)); looks.catch(disposeKtx)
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

async function build(level, renderer, [atlas], glb) {
  MeshoptDecoder.useWorkers?.(2)
  const loader = new GLTFLoader().setKTX2Loader(later).setMeshoptDecoder(MeshoptDecoder), gltf = await loader.parseAsync(glb, '')
  await breathe()

  const anis = Math.min(16, renderer.capabilities.getMaxAnisotropy()), seen = new Set(), solids = []
  const bulbs = []
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o => {
    if (!o.isMesh) return
    const name = (o.name + ' ' + (o.parent?.name || ''))
    const light = /^light/.test(name.split(' ').find(s => /^(light|table|prop|back|room)/.test(s)) || '')
    solids.push(o); o.castShadow = o.receiveShadow = true
    const m = o.material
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
    if (/flame/.test(m.name)) o.visible = o.castShadow = false // the scan of the candles brings its own. The game has real ones, see fire.js.
  })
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
  // Nothing here may hold on to `gltf`: it carries the whole file with it.
  const kitchen = gltf.scene, number = owner(gltf.parser), pictures = new Map()
  for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && m[k] !== atlas) pictures.set(m[k], number(m[k]))
  return {level, bvh, scene: kitchen, pictures, bulbs}
}

async function dress(level, renderer, atlases, ktx, {dispose, isDisposed}, {scene: kitchen, pictures}, sky, ...parts) {
  if (isDisposed()) return {sky, dispose, async send() {}, async sharpen() {}, show() {}}
  const last = parts.splice(-atlases.length - 2), lights = last.slice(0, atlases.length).map(b => new Blob([b], {type: 'image/webp'})); setProbes(last.at(-1), level.probes)
  // What there is of each picture: the small one, and the larger sizes that have arrived since.
  const steps = [], add = file => { const blob = new Blob([file]), places = where(file); steps.push(n => blob.slice(...places[n]).arrayBuffer()); return places.map(([from, to]) => to - from) }
  parts.forEach(add); const file = n => { const have = steps.slice(); return {async arrayBuffer() { let whole = await have[0](n); for (const step of have.slice(1)) whole = taller(whole, await step(n)); return whole.buffer ?? whole } } }
  const decode = async buffer => new Promise((done, fail) => ktx.parse(buffer, done, fail))
  const list = [...pictures].map(([t, n]) => Object.assign(packed(t, file(n), decode), {number: n})), send = createPictures([...atlases.map((t, i) => plain(t, lights[i])), ...list], t => renderer.initTexture(t))
  // The decoder starts new workers when it is needed again.
  const all = async (...how) => { if (isDisposed()) return false; let over = true; try { over = await send(...how) } finally { if (over || isDisposed()) ktx.workerPool.dispose() } return over && !isDisposed() }
  return {sky, dispose,
    // Sends every picture to the graphics card, the first time and after a reset.
    async send(pause, tell) { if (!isDisposed() && await all(pause, tell)) await sky.fill() },
    // Then the larger sizes come, while the game already runs. If they do not, it stays as it is.
    async sharpen(pause) {
      for (const f of more(LOOK)) {
        if (isDisposed()) return
        const size = add(await getPieces(at('data/' + f), {whole: __SIZES__[f]})), larger = list.filter(p => size[p.number]).sort((a, b) => size[b.number] - size[a.number])
        if (isDisposed()) return
        for (const p of larger) p.file = file(p.number)
        await all(pause, undefined, larger)
      }
    },
    show(scene) { if (isDisposed()) return; scene.background = sky.texture; scene.userData.sky = scene.backgroundIntensity = 1.5 * .55; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(kitchen) }}
}
