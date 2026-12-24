// The edges of the pages are cut into a thousand small faces per book, and the bake gives each of them a patch of its own, two or three dots wide.
// Up close that is a wall of blocks. This lays the front and the two ends of every book out as one rectangle each, on a free part of the light maps,
// and fills them with the light that was baked, smoothed over a few millimetres. After tools/pack.mjs or tools/bowl.mjs: `node tools/pages.mjs`, then tools/split.mjs and tools/lights.py.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions'
import {prune, reorder, unpartition, weldPrimitive} from '@gltf-transform/functions'
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer'
import {readFileSync, statSync, writeFileSync} from 'node:fs'
import {DataUtils} from 'three'
const N = 3072, LEFT = 1852, LOW = 476, EDGE = 4, HIGH = 16, WIDE = {'+x': 96, '-z': 128, '-x': 96}, SOFT = [.004, .002] // dots, and how far the light is smoothed along and across the pages, in metres
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder}), file = 'assets-src/kitchen.glb', kitchen = await io.read(file)
const maps = ['night', 'candles', 'fairy', 'tall'].map(name => { const path = `assets-src/raw/${name}.npy`, bytes = readFileSync(path), head = 10 + bytes.readUInt16LE(8), n = (bytes.length - head) / 2 / N / N; if (!/<f2/.test(bytes.subarray(0, head).toString('latin1')) || n !== 1 && n !== 3) throw new Error(path + ' is not what the bake writes'); return {path, bytes, n, light: new Uint16Array(bytes.buffer.slice(bytes.byteOffset + head)), head} })
const books = kitchen.getRoot().listNodes().filter(o => o.getMesh()?.listPrimitives().some(p => /book.*paper/.test(p.getMaterial()?.getName() || ''))); if (books.length !== 5) throw new Error('There are five books, not ' + books.length)
let low = LOW
for (const node of books) for (const p of node.getMesh().listPrimitives()) {
  if (!/book.*paper/.test(p.getMaterial().getName())) continue
  const index = p.getIndices().getArray(), P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_1'), m = node.getWorldMatrix()
  const at = i => { const v = P.getElement(i, []); return [0, 1, 2].map(r => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]) }, dot = i => { const [u, v] = U.getElement(i, []); return [u * N, (1 - v) * N] } // rows are counted from below, as Blender does
  const places = Array.from({length: P.getCount()}, (_, i) => at(i)), min = [0, 1, 2].map(k => Math.min(...places.map(q => q[k]))), max = [0, 1, 2].map(k => Math.max(...places.map(q => q[k])))
  const along = {'+x': q => q[2] - min[2], '-x': q => q[2] - min[2], '-z': q => q[0] - min[0]}, long = {'+x': max[2] - min[2], '-x': max[2] - min[2], '-z': max[0] - min[0]}, tall = max[1] - min[1], seen = {'+x': [], '-x': [], '-z': []}, side = []
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => places[index[i + k]]), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), normal = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], flat = Math.hypot(...normal), mid = a.map((v, k) => (v + b[k] + c[k]) / 3)
    const faces = {'+x': normal[0], '-x': -normal[0], '-z': -normal[2]}, near = {'+x': max[0] - mid[0], '-x': mid[0] - min[0], '-z': mid[2] - min[2]}, best = Object.keys(faces).reduce((x, y) => faces[y] > faces[x] ? y : x), open = faces[best] > flat * .6
    side.push(open ? best : Object.keys(near).reduce((x, y) => near[y] < near[x] ? y : x)); if (!open) continue // what lies against the cover, nobody sees it
    // Every dot of the map with its middle in this face: where it is on the side of the book, and what light is there.
    const [qa, qb, qc] = [0, 1, 2].map(k => dot(index[i + k])), area = (qb[0] - qa[0]) * (qc[1] - qa[1]) - (qc[0] - qa[0]) * (qb[1] - qa[1]); if (Math.abs(area) < 1e-6) continue
    for (let y = Math.floor(Math.min(qa[1], qb[1], qc[1])); y <= Math.max(qa[1], qb[1], qc[1]); y++) for (let x = Math.floor(Math.min(qa[0], qb[0], qc[0])); x <= Math.max(qa[0], qb[0], qc[0]); x++) {
      const s = ((x + .5 - qa[0]) * (qc[1] - qa[1]) - (qc[0] - qa[0]) * (y + .5 - qa[1])) / area, t = ((qb[0] - qa[0]) * (y + .5 - qa[1]) - (x + .5 - qa[0]) * (qb[1] - qa[1])) / area; if (s < 0 || t < 0 || s + t > 1) continue
      if (x >= LEFT && x < LEFT + 344 && y >= LOW && y < LOW + 120) throw new Error('The pages have been laid out before. Start from a fresh ' + file)
      const q = a.map((v, k) => v + (b[k] - v) * s + (c[k] - v) * t); seen[best].push([along[best](q), q[1] - min[1], ...maps.flatMap(({n, light}) => Array.from({length: n}, (_, k) => DataUtils.fromHalfFloat(light[(y * N + x) * n + k])))])
    }
  }
  // Every corner belongs to one face now, so it can go with it.
  for (const name of p.listSemantics()) { const old = p.getAttribute(name), from = old.getArray(), n = old.getElementSize(), to = new from.constructor(index.length * n); for (let i = 0; i < index.length; i++) for (let k = 0; k < n; k++) to[i * n + k] = from[index[i] * n + k]; p.setAttribute(name, kitchen.createAccessor(old.getName(), old.getBuffer()).setType(old.getType()).setNormalized(old.getNormalized()).setArray(to)) }
  const lay = p.getAttribute('TEXCOORD_1'), left = {}; let x0 = LEFT; for (const k in WIDE) { left[k] = x0; x0 += WIDE[k] + 2 * EDGE }
  for (let i = 0; i < index.length; i++) { const k = side[Math.floor(i / 3)], q = places[index[i]], s = along[k](q) / long[k], t = (q[1] - min[1]) / tall; lay.setElement(i, [(left[k] + EDGE + .5 + s * (WIDE[k] - 1)) / N, 1 - (low + EDGE + .5 + t * (HIGH - 1)) / N]) }
  p.setIndices(null); weldPrimitive(p)
  for (const k in WIDE) {
    const spots = seen[k], sum = new Float64Array(10); let mean = 0
    for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE[k]; x++) {
      const s = x / (WIDE[k] - 1) * long[k], t = y / (HIGH - 1) * tall; let all = 0; sum.fill(0); for (const v of spots) { const a = (v[0] - s) / SOFT[0], b = (v[1] - t) / SOFT[1], w = Math.exp(-.5 * (a * a + b * b)) + 1e-9; all += w; for (let c = 0; c < 10; c++) sum[c] += v[c + 2] * w }
      let c = 0; for (const {n, light} of maps) for (let j = 0; j < n; j++, c++) { const v = DataUtils.toHalfFloat(sum[c] / all); mean += sum[c] / all; for (let yy = y ? y : -EDGE; yy <= (y < HIGH - 1 ? y : y + EDGE); yy++) for (let xx = x ? x : -EDGE; xx <= (x < WIDE[k] - 1 ? x : x + EDGE); xx++) light[((low + EDGE + yy) * N + left[k] + EDGE + xx) * n + j] = v }
    }
    console.log(node.getName(), k, spots.length, 'dots, mean before', (spots.reduce((a, v) => a + v.slice(2).reduce((x, y) => x + y), 0) / spots.length / 10).toFixed(4), 'after', (mean / HIGH / WIDE[k] / 10).toFixed(4))
  }
  low += HIGH + 2 * EDGE
}
for (const {path, bytes, light, head} of maps) { Buffer.from(light.buffer).copy(bytes, head); writeFileSync(path, bytes) }
await kitchen.transform(reorder({encoder: MeshoptEncoder}), prune({keepAttributes: true}), unpartition())
kitchen.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE})
await io.write(file, kitchen); console.log(file, (statSync(file).size / 1048576).toFixed(2), 'MB, corners', books.map(o => o.getMesh().listPrimitives().reduce((n, p) => n + p.getAttribute('POSITION').getCount(), 0)).join())
