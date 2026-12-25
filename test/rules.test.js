import test from 'node:test'
import assert from 'node:assert/strict'
import {LIFE, MATCHES, REACH, SAFE, START, blank, points, rules} from '../src/rules.js'

const burn = (g, seconds, how, dt = 1 / 60) => { const said = []; for (let t = 0; t < seconds - 1e-9; t += dt) { const s = rules(g, dt, how); if (s) said.push(s) } return said }
const lit = () => Object.assign(blank(), {burning: 1})

test('a match burns for as long as it says, warns once and goes out once', () => {
  const g = lit(); assert.deepEqual(burn(g, LIFE * .5), []); assert.ok(Math.abs(g.left - .5) < .01)
  assert.deepEqual(burn(g, LIFE), ['low', 'out']); assert.equal(g.left, 0); assert.equal(g.burning, 0)
})
test('running and rolling cost more of it than walking', () => {
  const left = how => { const g = lit(); burn(g, 10, how); return g.left }
  assert.ok(left({}) > left({fast: true})); assert.ok(left({fast: true}) > left({rolling: true, fast: true}))
})
test('a candle gives it back, and never more than a whole match', () => { const g = lit(); g.left = .1; burn(g, 2, {near: true}); assert.equal(g.left, 1) })
test('the picture rate changes nothing', () => {
  const at = dt => { const g = lit(); burn(g, 12, {fast: true}, dt); return g.left }
  assert.ok(Math.abs(at(1 / 30) - at(1 / 144)) < .01)
})
test('a match that is out stays out until another is struck, and the clock goes on', () => { const g = blank(); assert.deepEqual(burn(g, 3), []); assert.equal(g.left, 1); assert.ok(g.time > 2.9) })
test('quicker, bolder and less bitten is worth more', () => {
  const of = o => points(Object.assign(blank(), {time: 40, won: true, lit: 3}, o))
  assert.ok(of({time: 30}) > of({})); assert.ok(of({dodged: 3}) > of({})); assert.ok(of({lives: 1}) < of({lives: 2}))
})
test('a lost night counts its candles and dodges, and never as much as the slowest win', () => {
  const lost = o => points(Object.assign(blank(), {time: 40, lives: 0}, o)), slowest = points(Object.assign(blank(), {time: 9999, won: true, lit: 3, lives: 1}))
  assert.equal(lost({}), 0); assert.ok(lost({lit: 1}) > lost({})); assert.ok(lost({lit: 2}) > lost({lit: 1})); assert.ok(lost({dodged: 1}) > 0); assert.ok(lost({lit: 1, dodged: 2}) > lost({lit: 1}))
  assert.equal(lost({lit: 1, time: 5}), lost({lit: 1, time: 500})); for (const dodged of [0, 5, 50, 500]) assert.ok(lost({lit: 2, dodged}) < slowest)
})
test('what lies on the table is on the table, and the spare matches are not on top of the start', () => {
  for (const [x, z] of [...MATCHES, [START.x, START.z]]) assert.ok(Math.abs(x) < .8 && Math.abs(z) < .44)
  for (const [x, z] of MATCHES) assert.ok(Math.hypot(x - START.x, z - START.z) > .15)
  assert.ok(REACH < SAFE / 2)
})
