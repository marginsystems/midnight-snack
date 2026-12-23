import {test} from 'node:test'
import assert from 'node:assert/strict'
import {get} from '../src/fetch.js'
const serve = answers => { let n = 0; globalThis.fetch = async () => new Response(new Uint8Array(answers[Math.min(n++, answers.length - 1)])); return () => n }
test('an empty answer is asked for again', async () => { const asked = serve([0, 0, 40]); assert.equal((await get('light.webp', {whole: 40, rest: 1})).byteLength, 40); assert.equal(asked(), 3) })
test('a server that only ever sends nothing is an error, not a black kitchen', async () => { serve([0]); await assert.rejects(get('light.webp', {whole: 40, rest: 1}), /right size/) })
test('a file the host packed again keeps its new size', async () => { const asked = serve([30, 30]); assert.equal((await get('light.webp', {whole: 40, rest: 1})).byteLength, 30); assert.equal(asked(), 2) })
