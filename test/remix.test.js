// REMIX.md is a guide that others follow word for word, so it has to keep up with the code.
// This is for the game itself. A remix does not need it: once you have changed what the guide describes, delete this file.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import * as T from 'three'
import {REMIX} from '../src/remix.config.js'

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8'), guide = read('REMIX.md')
const NEW = ['src/cat.js'] // the reader makes this one
const prose = guide.replace(/```[\s\S]*?```/g, ''), quoted = [...prose.matchAll(/`([^`\n]+)`/g)].map(m => m[1])
const blocks = [...guide.matchAll(/```js\n([\s\S]*?)```/g)].map(m => m[1]), lines = f => read(f).split('\n')

test('every file that REMIX.md names is there', () => {
  const files = [...new Set([...quoted.filter(q => /^(src|public|test|tools|blender)\/[\w./-]*$|^[\w-]+\.(js|json|jpg|html|md)$|^LICENSE$/.test(q)), ...[...guide.matchAll(/\b(?:src|public|test|tools|blender)\/[\w/.-]*\w\.\w+/g)].map(m => m[0])])].filter(f => !NEW.includes(f))
  assert.ok(files.length > 30); for (const f of files) assert.ok(existsSync(new URL(f, root)), f)
})
test('every value that REMIX.md names is in the config, and no part of the config is left out', () => {
  const parts = Object.keys(REMIX), named = quoted.filter(q => parts.includes(q.split('.')[0]) && /^\w+\.\w+$/.test(q)); assert.ok(named.length > 40)
  for (const q of named) { const [part, key] = q.split('.'); assert.ok(key in REMIX[part], q) }
  for (const part of parts) if (part !== 'texts') for (const key of Object.keys(REMIX[part])) assert.ok(named.includes(`${part}.${key}`), `${part}.${key} is not in REMIX.md`)
})
test('the config holds plain values', () => {
  const plain = v => ['number', 'string'].includes(typeof v) ? v === v && v !== '' : typeof v === 'object' && v !== null && Object.values(v).every(plain); assert.ok(plain(REMIX))
})
test('the lines that the example replaces are still there', () => {
  assert.ok(lines('src/hunter.js').includes("import {createSpider, RIDE} from './spider.js'")); assert.equal(lines('src/glints.js').filter(l => l.startsWith('  const EYES =')).length, 1)
  assert.equal(lines('src/audio.js').filter(l => l === '  const sounds = {').length, 1); for (const k of ['leg', 'crouch', 'leap', 'hello']) assert.equal(lines('src/audio.js').filter(l => l.startsWith(`    ${k}: `)).length, 1, k)
  assert.equal(lines('src/hero.js').filter(l => l.startsWith('  s.solid.push({on: match.mesh')).length, 1); assert.equal(lines('src/world.js').filter(l => l === '  gltf.scene.updateMatrixWorld(true)').length, 1)
  assert.equal(lines('src/world.js').filter(l => l.startsWith('  return {level, bvh')).length, 1); assert.equal(read('index.html').split('The spider is hungry.').length, 3); assert.ok(read('index.html').includes('Roll when it raises its front legs.')); assert.ok(read('src/spines.js').includes("['Spiders', "))
})
test('the cat has everything the hunter needs, and stands on its feet', async () => {
  const code = blocks.find(b => b.startsWith('// src/cat.js')); assert.ok(code)
  const dir = mkdtempSync(fileURLToPath(new URL('cat-', import.meta.url))), file = join(dir, 'cat.mjs') // beside the tests, where it finds three.js
  try {
    writeFileSync(file, code.replaceAll("from './", `from '${new URL('src/', root).href}`)); const {createCat} = await import(pathToFileURL(file).href), cat = createCat({density: .02})
    const own = Object.fromEntries(['root', 'head', 'legs', 'palps', 'solid', 'update', 'plant', 'whole'].map(k => [k, cat[k]])); for (const k in own) assert.ok(own[k], k)
    const surface = (p, out) => { out.copy(p).setY(0) }, velocity = new T.Vector3(); cat.root.position.y = .0052; cat.whole(); cat.plant(surface)
    for (const how of [{}, {ready: 1, crouch: .85}, {grounded: false, near: 0}, {wave: 1, crouch: .4}]) for (let i = 0; i < 60; i++) { velocity.z = how.ready || how.wave ? 0 : .1; cat.update(1 / 60, {grounded: true, velocity, surface, ...how}) }
    velocity.z = 0; for (let i = 0; i < 90; i++) cat.update(1 / 60, {grounded: true, velocity, surface}); cat.root.updateMatrixWorld(true)
    for (const l of cat.legs) { assert.ok(l.bones.length === l.parts.length); assert.ok(Math.abs(l.foot.clone().applyMatrix4(cat.root.matrixWorld).y) < .0004) }
    for (const {on, a, b, r} of cat.solid) assert.ok([...on.matrixWorld.elements, ...a, ...b, r].every(Number.isFinite))
  } finally { rmSync(dir, {recursive: true}) }
})
