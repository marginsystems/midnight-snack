// Opens the built game in a real browser, plays a little and fails on any error. Run `npm run build` first.
// Drawing is swapped for a counter: without a graphics card it would take minutes. Shaders are still built.
// CHROME=/path/to/chrome picks the browser, otherwise it is the installed Chrome.
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server = await preview({preview: {port: 5233}, logLevel: 'warn'}), url = server.resolvedUrls.local[0]
const box = process.env.MERGESTORM_BOX === '1' // there the driver of the system draws faster than the one inside the browser
const browser = await chromium.launch({...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}), args: ['--mute-audio', '--ignore-gpu-blocklist', ...(box ? ['--use-gl=angle', '--use-angle=gl-egl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])]})
const bad = []
async function open(phone) {
  const page = await (await browser.newContext({viewport: {width: 844, height: 390}, isMobile: phone, hasTouch: phone})).newPage()
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.addInitScript(() => { window.draws = 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => { window.draws++ } })
  return page
}
const at = (page, screen) => page.waitForFunction(s => document.body.dataset.screen === s, screen, {timeout: 180000, polling: 100})
const drawn = async page => { const n = await page.evaluate(() => window.draws); await page.waitForFunction(n => window.draws > n + 600, n, {timeout: 60000, polling: 100}) }
const ready = async page => { await at(page, 'menu'); await page.waitForFunction(() => document.querySelector('#go').classList.contains('ready'), null, {timeout: 180000, polling: 100}) }
const step = name => console.log('ok  ' + name)
try {
  const page = await open(); await page.goto(url, {waitUntil: 'commit'}); await ready(page); await drawn(page); step('loads and draws the menu')
  await page.keyboard.press('Enter'); await at(page, 'play'); await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await drawn(page); await page.keyboard.press('Space'); await drawn(page); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft'); step('strikes a match, runs and rolls')
  await page.waitForFunction(() => document.pointerLockElement, null, {timeout: 10000}); await page.evaluate(() => document.exitPointerLock()); await at(page, 'pause'); await page.keyboard.press('Enter'); await at(page, 'play'); step('catches the mouse, and holds still when it gets away')
  const loud = () => page.getAttribute('#sound', 'aria-pressed'); assert.equal(await loud(), 'true'); await page.keyboard.press('KeyM'); assert.equal(await loud(), 'false'); await page.keyboard.press('KeyM'); assert.equal(await loud(), 'true'); step('the sound comes on with the first match, and M turns it off')
  await page.evaluate(async () => {
    const canvas = document.querySelector('#world'), x = canvas.getContext('webgl2').getExtension('WEBGL_lose_context'), on = name => new Promise(r => canvas.addEventListener(name, r, {once: true}))
    const gone = on('webglcontextlost'), back = on('webglcontextrestored'); x.loseContext(); await gone; setTimeout(() => x.restoreContext(), 100); await back
  })
  await drawn(page); step('draws again after a graphics reset'); await page.close()

  const pocket = await open(true), asked = []; pocket.on('request', r => asked.push(new URL(r.url()).pathname))
  await pocket.goto(url, {waitUntil: 'commit'}); await ready(pocket); await pocket.tap('#play'); await at(pocket, 'play'); assert.ok(await pocket.evaluate(() => document.querySelector('#maker').inert), 'the credit cannot be reached during play'); await drawn(pocket)
  assert.ok(asked.some(p => p.includes('/data/phone/night.webp')) && !asked.some(p => /pictures-3|\/data\/(night|sky)\.webp/.test(p))); step('a phone plays, with the phone files alone')
  // The longest texts of every screen, on phones held both ways: nothing may leave the screen or lie on something else.
  await pocket.addStyleTag({content: '*{transition:none!important;animation:none!important}'})
  for (const [width, height] of [[390, 800], [375, 553], [320, 568], [844, 390], [734, 283], [667, 331], [568, 320]]) {
    await pocket.setViewportSize({width, height})
    assert.deepEqual(await pocket.evaluate(() => {
      const $ = s => document.querySelector(s), hits = new Set(), put = o => { for (const k in o) $(k).textContent = o[k] }
      const box = e => { const r = e.getBoundingClientRect(), words = document.createRange(); words.selectNodeContents(e); const w = e.matches('button,a,#corner,#stick,#lights') ? r : words.getBoundingClientRect(); return {left: w.left, right: w.right, top: r.top, bottom: r.bottom} }
      const look = (name, parts) => {
        const seen = parts.map(k => [k, $(k)]).filter(([, e]) => e.getBoundingClientRect().height > 1 && getComputedStyle(e).opacity !== '0' && getComputedStyle(e).display !== 'none').map(([k, e]) => [k, box(e)])
        seen.forEach(([k, a], i) => { if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1) hits.add(name + ': ' + k + ' leaves the screen'); for (const [l, b] of seen.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) hits.add(name + ': ' + k + ' on ' + l) })
      }
      const menu = (screen, a, b, story, label, results) => { document.body.dataset.screen = screen; put({'#titleA': a, '#titleB': b, '#story': story, '#label': label}); $('#results').classList.toggle('on', !!results); $('#results').innerHTML = (results || []).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); look(screen, ['#menu h1', '#story', '#results', '#play', '#keys', '#maker', '#corner']); if (innerHeight > 340 && !$('#maker').checkVisibility({opacityProperty: true})) hits.add(screen + ': #maker is not there') }
      menu('menu', 'Midnight', 'Snack', 'You are one inch tall. The spider is hungry.\nLight three candles before your match burns out.', 'Strike a match')
      menu('pause', 'Hold', 'on', 'It will not pounce by candlelight.', 'Go on')
      menu('over', 'Midnight', 'snack', 'You were crunchy. Watch its front legs: when they go up, roll.', 'Strike another match', [['Points', '2,999'], ['Time', '104.2 s'], ['Dodged', 12], ['Candles', '2 of 3']])
      menu('over', 'Sweet', 'dreams', 'Every light is on. It only wanted to get warm.', 'Once more', [['Points', '10,450'], ['Time', '104.2 s'], ['Best', '26.1 s'], ['Dodged', 12]])
      document.body.dataset.screen = 'play'; for (const text of ['It got a taste. Once more and you are breakfast', 'In the dark it is not afraid. Find a match!']) { put({'#hint': text}); $('#hint').classList.add('on'); look('play', ['#lights', '#hint', '#stick', '#roll', '#corner']) }
      return [...hits]
    }), [], width + ' by ' + height)
  }
  await pocket.setViewportSize({width: 300, height: 330})
  assert.deepEqual(await pocket.evaluate(() => { document.body.dataset.screen = 'menu'; return [Math.round(innerHeight - document.querySelector('#menu').getBoundingClientRect().bottom), getComputedStyle(document.querySelector('#maker')).display] }), [34, 'none'], 'a picture too low for the credit leaves no room for it')
  step('nothing covers anything on a phone, upright or on its side')
  assert.deepEqual(bad, []); step('no errors')
} catch (e) { console.error(e, '\nErrors on the page:', bad); process.exitCode = 1 } finally { await browser.close(); await new Promise(r => server.httpServer.close(r)) }
