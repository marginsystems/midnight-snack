// Light and dark of the scans that are seen from closest, kept as sharp as they were scanned: `node tools/fine.mjs`.
// The packed pictures are a tenth of the size of any other, and drawing is what they lose: the flowers on a cup, the crackle in
// its glaze, the flakes of a croissant, the dots on an apple. So their colour is used and their drawing is not, see `scanned` in src/light.js.
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {FINE, fine} from '../src/phone.js'
const to = mkdtempSync(join(tmpdir(), 'fine-'))
for (const name of FINE) {
  const b = readFileSync(`assets-src/models/${name}/model.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), m = j.materials.find(m => m.name === name) ?? j.materials[0]
  const v = j.bufferViews[j.images[j.textures[m.pbrMetallicRoughness.baseColorTexture.index].source].bufferView], at = 28 + n + (v.byteOffset || 0), scan = join(to, name); writeFileSync(scan, b.subarray(at, at + v.byteLength))
  const real = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', scan])) // no picture gets sharper than it was scanned
  for (const [from, size] of [['', Math.min(real, 4096)], ['phone/', Math.min(real, 2048)]]) {
    const grey = join(to, `${name}-${size}.png`), out = 'public/data/' + from + fine(name)
    // Light and dark up to 210. Above that is only gold: yellow next to white china.
    const rgb = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', scan, '-vf', `scale=${size}:${size}:flags=lanczos,format=rgb24`, '-f', 'rawvideo', '-'], {maxBuffer: 1 << 28}), all = Buffer.alloc(size * size), gilt = name === 'tea_set_01'
    for (let i = 0; i < all.length; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2]; all[i] = gilt && r > 120 && (r - b) / r > .3 ? 255 : (r * .299 + g * .587 + b * .114) * .82 }
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${size}x${size}`, '-i', '-', grey], {input: all}); execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '72', grey, '-o', out])
    console.log(out, Math.round(statSync(out).size / 1024), 'KB')
  }
}
