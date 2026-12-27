// A small block of tileable noise, for mist that drifts. Made once, on the processor.
import {Data3DTexture, LinearFilter, RedFormat, RepeatWrapping} from 'three'
const N = 48
let block = null
export function drift() {
  if (block) return block
  const lot = (x, y, z, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177, 1103515245); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
  const ease = t => t * t * (3 - 2 * t), data = new Uint8Array(N ** 3)
  const layer = (x, y, z, cells, s) => {
    const q = [x, y, z].map(v => v / N * cells), i = q.map(Math.floor), [fx, fy, fz] = q.map((v, k) => ease(v - i[k])), at = (a, b, c) => lot((i[0] + a) % cells, (i[1] + b) % cells, (i[2] + c) % cells, s), mix = (a, b, t) => a + (b - a) * t
    return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), fx), mix(at(0, 1, 0), at(1, 1, 0), fx), fy), mix(mix(at(0, 0, 1), at(1, 0, 1), fx), mix(at(0, 1, 1), at(1, 1, 1), fx), fy), fz)
  }
  for (let z = 0, w = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data[w++] = 255 * (layer(x, y, z, 4, 1) * .5 + layer(x, y, z, 8, 2) * .3 + layer(x, y, z, 16, 3) * .2)
  block = Object.assign(new Data3DTexture(data, N, N, N), {format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1})
  block.needsUpdate = true; return block
}
export function disposeDrift() { block?.dispose(); block = null }
