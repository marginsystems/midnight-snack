import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {LIGHTS, LOOKS, files, isPhone, more} from '../src/phone.js'

const at = f => new URL('../public/data/' + f, import.meta.url), size = f => statSync(at(f)).size, sum = list => list.reduce((s, f) => s + size(f), 0)
test('every file the game asks for is there', () => { for (const look of Object.values(LOOKS)) for (const f of [...files(look), ...more(look), 'level.json']) assert.ok(existsSync(at(f)), f) })
test('it opens before the large pictures are here, and a phone never asks for them', () => {
  assert.ok(sum(files(LOOKS.full)) < 26e6); assert.ok(sum([...files(LOOKS.phone), ...more(LOOKS.phone)]) < 22e6)
  assert.ok(![...files(LOOKS.phone), ...more(LOOKS.phone)].some(f => f.includes('pictures-3')))
})
test('the light and its description belong together', () => {
  const level = JSON.parse(readFileSync(at('level.json'))), {counts} = level.probes
  assert.equal(size('probes.bin'), counts[0] * counts[1] * counts[2] * 6 * 10 * 2); for (const n of LIGHTS) assert.ok(level.light[n] > 0, n); assert.equal(level.tea.length, 3)
})
test('a finger gets the phone version, unless the address says otherwise', () => { assert.equal(isPhone('', true), true); assert.equal(isPhone('', false), false); assert.equal(isPhone('?phone=0', true), false); assert.equal(isPhone('?phone=1', false), true) })
test('nothing is fetched from anywhere else', () => {
  const src = new URL('../src/', import.meta.url); for (const f of readdirSync(src, {recursive: true}).filter(f => f.endsWith('.js'))) assert.ok(!/fetch\(\s*['"`]https?:/.test(readFileSync(new URL(f, src), 'utf8')), f)
})
test('the start screen says who built the game, with a link', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), maker = page.match(/<a id="maker"[^>]*>[\s\S]*?<\/a>/)?.[0]; assert.ok(maker)
  assert.match(maker, /href="https:\/\/mergestorm\.ai\//); assert.equal(maker.replace(/<[^>]*>/g, ''), 'Built by Mergestorm')
})
