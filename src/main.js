import './style.css'
import * as T from 'three'
import {HAZE, MOOD, createLens, uniquePipelines} from './lens.js'
import {loadLevel, loadWorld, sweep} from './world.js'
import {createHero, loadHero} from './hero.js'
import {createHunter} from './hunter.js'
import {createFires, createFlame, createMatch, createPuffs, createSparks} from './fire.js'
import {createCamera} from './camera.js'
import {createEnding} from './ending.js'
import {createAudio} from './audio.js'
import {createInput} from './input.js'
import {createGlints} from './glints.js'
import {createSun} from './sun.js'
import {createRoom, darkRoom} from './room.js'
import {createMirror, mirror} from './mirror.js'
import {createDust} from './effects.js'
import {createLitter} from './crumbs.js'
import {screen as hairScreen} from './hair.js'
import {field, blockers, spines, turn, cutaway} from './light.js'
import {$, hint, lights, swap} from './hud.js'
import {LOOK, PHONE, files} from './phone.js'
import {printSpines} from './spines.js'
import {MATCHES, REACH, SAFE, START, blank, points, rules} from './rules.js'
import {createFilm} from './film.js'
import {breath, createFar, glow} from './far.js'
import {createLifecycle, disposeScene, releaseRenderer} from './lifecycle.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils, {texts} = REMIX
const query = new URLSearchParams(location.search), coarse = matchMedia('(pointer:coarse)').matches, FREE = query.has('film') || import.meta.env.DEV && query.has('test')
const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, .0035, 14), sky = createSun(), {sun: moon, close} = sky
const game = Object.assign(blank(), {screen: 'loading'}), audio = createAudio()
const store = {get() { try { return Number(localStorage.getItem('midnight-snack')) || this.v || 0 } catch { return this.v || 0 } }, set(v) { this.v = v; try { localStorage.setItem('midnight-snack', v) } catch {} }}
let lens, world, coming, level, litter, hero, hunter, fires, flame, sparks, puffs, dust, cam, ending, eyesight, room, spare = [], glints, film = null, clock = 0, dawn = 0, awake = false, sharpenTimer = null
const input = new T.Vector2(), way = new V(), tmp = new V(), tmp2 = new V(), tip = new V()

// ---------------------------------------------------------------- screens
let pausedAuto = null
function screen(name) {
  const prev = game.screen
  if (lens?.renderer) {
    if (name === 'pause' && prev !== 'pause') {
      pausedAuto = lens.renderer.shadowMap.autoUpdate
      lens.renderer.shadowMap.autoUpdate = false
    } else if (prev === 'pause' && name !== 'pause' && pausedAuto !== null) {
      lens.renderer.shadowMap.autoUpdate = pausedAuto
      pausedAuto = null
    }
  }
  game.screen = name; document.body.dataset.screen = name; $('#hud').inert = name !== 'play'; $('#menu').inert = $('#maker').inert = name === 'play'
}
function menu(kind, a, b, text, label, results) {
  screen(kind); hands.clear(); hint(''); document.exitPointerLock?.(); swap($('#titleA'), a); swap($('#titleB'), b); swap($('#story'), text); swap($('#label'), label)
  const r = $('#results'); if (results) r.innerHTML = results.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); r.classList.toggle('on', !!results)
}
function set() {
  Object.assign(game, blank()); fires.out(); sweep.value = -2; hero.reset(START.x, START.z, START.yaw); hunter.place(...(camera.aspect < .8 ? REMIX.hunter.starts.tall : REMIX.hunter.starts.wide)); hunter.wake(REMIX.hunter.firstWait); hero.match.burn(1, true); flame.set(0)
  for (const m of spare) m.taken = false; cam.yaw = START.yaw + Math.PI; cam.pitch = .06; cam.cut(); lights(0); lens.forget()
}
// Before the first round: beside the box, with a match that is already burning. A phone that is turned gets the other picture.
let narrow = false
function turned() { if (awake && !film && game.screen === 'menu' && narrow !== camera.aspect < .8) welcome() }
function welcome() { narrow = camera.aspect < .8; set(); hero.reset(...(narrow ? title.narrow : title.stand)); game.burning = 1; flame.set(1); lens.forget(); screen('menu') }
function begin() {
  if (!awake || game.screen === 'play') return
  if (game.screen === 'pause') { screen('play'); hands.lock(); return }
  if (loud && !audio.on) audio.toggle()
  set(); screen('play'); hands.lock(); strike(); hint(coarse ? texts.startTouch : texts.start, 3600)
}
function strike() { game.burning = 1; game.left = 1; flame.kick(24); audio.play('strike'); sparks.burst(hero.match.tip(tip), 26, .8); cam.kick = 3 }
// Next to a lit candle it breaks off before it leaps (hunter.js). A leap already in the air still lands.
function pause() { if (game.screen === 'play' && !game.over) menu('pause', 'Hold', 'on', texts.pause, 'Go on') }
// The button says what will be heard. A browser stays silent until something is pressed, so the sound itself comes on with the first match.
let loud = true; try { loud = localStorage.getItem('midnight-snack-sound') !== 'off' } catch {}
function told() { const b = $('#sound'); b.setAttribute('aria-pressed', loud); b.setAttribute('aria-label', loud ? 'Turn sound off' : 'Turn sound on') }
function sound() { loud = !loud; told(); if (audio.on !== loud) audio.toggle(); try { localStorage.setItem('midnight-snack-sound', loud ? 'on' : 'off') } catch {} }
told()
function roll() { if (game.screen !== 'play' || game.over) return; direct(); if (hero.roll(way)) { audio.play('roll'); for (let i = 0; i < 6; i++) puffs.puff(tmp.copy(hero.pos).setY(.0012), tmp2.set((Math.random() - .5) * .035, .003, (Math.random() - .5) * .035), .002, .008, .7, .2, 1) } }
const hands = createInput({screen: () => game.screen, coarse, free: FREE, on: {begin, pause, sound, roll, look: (x, y, k) => cam?.turn(x, y, k)}})
$('#sound').onclick = sound; $('#pause').onclick = pause; $('#play').onclick = begin
if (window.OWA?.open) $('#maker').onclick = e => { e.preventDefault(); OWA.open($('#maker').href) }; else if (window.OWA) $('#maker').removeAttribute('href')

// ---------------------------------------------------------------- the round
let peeked = false // has whoever plays found out how to look back?
const events = {
  hello() { audio.play('hello') },
  hunt() { if (!coarse && !peeked) hint(texts.chase, 2600) },
  crouch() { hero.guard.startle(); audio.play('crouch'); if (game.taught < 2) hint(coarse ? texts.warningTouch : texts.warning, 1500); game.alarm = 1 },
  leap() { audio.play('leap'); if (game.won) return; game.alarm = 1; if (game.screen === 'play') game.slow = REMIX.look.leapSlowMotion },
  land(at) {
    audio.play('land'); const d = at.distanceTo(hero.pos); cam.shake = Math.max(cam.shake, clamp(1.1 - d * 3.2, .15, 1)); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28 + Math.random() * .3, r = .7 + Math.random() * .6; puffs.puff(tmp.set(at.x + Math.cos(a) * .018, .002, at.z + Math.sin(a) * .018), tmp2.set(Math.cos(a) * .06 * r, .009 * r, Math.sin(a) * .06 * r), .004, .02 * r, 1.1, .3, 1) }
    if (game.screen === 'play' && !game.over && hero.safe > 0 && d < .06) { game.dodged++; game.taught++; audio.play('dodge'); game.slow = REMIX.look.dodgeSlowMotion }
  }
}
// Where the player wants to go, in the kitchen: forward is away from the lens.
function direct() { hands.way(input); const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); return way.set(input.x * c - input.y * s, 0, -input.x * s - input.y * c) }
function bitten() {
  if (hero.safe > 0 || game.over) return
  game.lives--; cam.shake = 1; sparks.burst(hero.tip, 30, 1.4)
  if (game.lives > 0) { hero.hurt(hunter.pos); game.left = Math.max(.12, game.left - REMIX.match.biteCost); audio.play('hurt'); hint(texts.bitten, 2600); hunter.strike = false }
  else { hero.die(hunter.pos); game.over = 1e-6; game.burning = .4; audio.play('eaten'); hunter.strike = false; hunter.set('feast', 9); hint('') }
}
function finish() {
  const won = game.won, time = game.time, best = store.get(), top = won && (!best || time < best); if (top) store.set(time)
  const worth = points(game); window.OWA?.score?.(worth, {unit: 'pts'})
  const clockText = t => t.toFixed(1) + ' s', ran = [top ? 'Best time' : 'Time', clockText(time)], record = best && !top ? [['Best', clockText(best)]] : []
  // Four numbers are the most that fit on a phone held sideways. After a loss the time to beat says more than the time it took.
  const tally = won ? [ran, ...record, ['Dodged', game.dodged]] : [...(best ? record : [ran]), ['Dodged', game.dodged], ['Candles', game.lit + ' of 3']]
  menu('over', won ? 'Sweet' : 'Midnight', won ? 'dreams' : 'snack', won ? texts.won : texts.lost + ' ' + [texts.lostNoCandle, texts.lostOneCandle, texts.lostTwoCandles][game.lit], won ? 'Once more' : 'Strike another match', [['Points', worth.toLocaleString('en-US')], ...tally])
}
const ruleOpts = {fast: false, rolling: false, near: false}
function teaReach() { for (let i = 0; i < fires.teas.length; i++) fires.teas[i].reach = SAFE; return fires.teas }
function play(dt, real) {
  if (game.over) { game.over += real; if (game.won) return won(dt, real); if (game.over > 2.7) finish(); return }
  let nearTea = false; for (let i = 0; i < fires.teas.length; i++) { const t = fires.teas[i]; if (t.on && t.at.distanceTo(hero.pos) < REACH * 1.5) { nearTea = true; break } }
  ruleOpts.fast = hands.sprint() && hero.speed > .09; ruleOpts.rolling = hero.state === 'roll'; ruleOpts.near = nearTea
  const said = rules(game, dt, ruleOpts)
  if (said === 'low') hint(texts.matchLow, 2600); if (said === 'out') { audio.play('out'); hint(texts.matchOut, 3200); for (let i = 0; i < 6; i++) puffs.puff(hero.tip, tmp2.set((Math.random() - .5) * .004, .014 + i * .002, 0), .0012, .008, 1.8, .4) }
  if (hero.state === 'move') for (const m of spare) if (!m.taken && Math.hypot(m.at.x - hero.pos.x, m.at.z - hero.pos.z) < .016 && game.left < .9) { m.taken = true; audio.play('pick'); strike() }
  fires.teas.forEach((t, i) => {
    if (t.on || !game.burning) return; const d = Math.hypot(t.at.x - hero.pos.x, t.at.z - hero.pos.z)
    if (d < REACH && hero.state === 'move') { hero.reach(t.at); game.target = i } else if (hero.state === 'light' && game.target === i && hero.since > .4) { fires.light(i); game.lit++; lights(game.lit); game.left = 1; audio.play('light', game.lit); sparks.burst(tmp.copy(t.at).setY(t.at.y + .003), 46, 1.5); cam.shake = .22; cam.kick = -4; hunter.flee(t.at); hunter.anger += REMIX.hunter.angerPerCandle; if (game.lit === 1) hint(texts.firstCandle, 3200); if (game.lit === 3) { game.won = true; game.over = 1e-6; hint(''); const {seat, door, path} = ending.begin(hero, i, hunter.pos); hunter.settle(seat, t.at, door, ending.unseen, path) } }
  })
  if (!game.won && hunter.caught(hero)) bitten()
}
// The third candle: the string of lights over the table comes on, bulb by bulb, and the night is over.
function won(dt, real) { const t = game.over - 1.6, was = Math.floor(sweep.value * 11); if (t > 0) { sweep.value = lerp(-1.25, 1.3, smoothstep(t, 0, 2.6)); fires.fairy = smoothstep(t, .1, 2.7); const now = Math.floor(sweep.value * 11); if (now !== was && Math.abs(sweep.value) < 1) audio.play('bulb', now + 20); if (!game.sung && t > 1.7) { game.sung = true; audio.play('won') } } if (game.over > 7.4) finish() }

// ---------------------------------------------------------------- pictures
// The title: from where, to where and how wide. On a tall screen the box stands in the upper half, over the words.
const title = {to: new V(-.41, .02, .07), wide: [-.352, .0255, .23, -.425, .0125, .066, 56], tall: [-.352, .0255, .23, -.3835, .0005, .066, 66], stand: [-.4262, .1175, .5], narrow: [-.396, .1175, .35]}
const lookOpts = {threat: null, tight: 0, beast: null, face: null, back: false, candles: null, sideOf: null}
function look(real) {
  cutaway.value.w = 0
  if (film?.camera(real)) return
  if (game.screen === 'menu') {
    const t = clock * .22, wide = smoothstep(camera.aspect, .55, 1.2), w = title.wide, tl = title.tall
    const x = lerp(tl[0], w[0], wide), y = lerp(tl[1], w[1], wide), z = lerp(tl[2], w[2], wide)
    const X = lerp(tl[3], w[3], wide), Y = lerp(tl[4], w[4], wide), Z = lerp(tl[5], w[5], wide), fov = lerp(tl[6], w[6], wide)
    cam.shot(tmp.set(x + Math.sin(t) * .006, y + Math.sin(t * .7) * .0015, z + Math.cos(t * .8) * .004), tmp2.set(X, Y, Z), fov, .07, .2, 1, 0, clock); return
  }
  if (game.won) { if (game.screen === 'over') game.over += real; ending.step(game.over, clock, hunter.state === 'away' ? null : hunter.pos); opened(1 - smoothstep(game.over, .5, 1.5)); return }
  const back = game.screen === 'play' && !game.over && hands.back(cam.about); if (back && !peeked) { peeked = true; if (hunter.state === 'hunt') hint('') }
  lookOpts.threat = hunter.state === 'crouch' || hunter.state === 'pounce' ? hunter.pos : null
  lookOpts.tight = game.over && !game.won ? smoothstep(game.over, 0, .6) : 0
  lookOpts.beast = hunter.state === 'away' ? null : hunter.pos
  lookOpts.face = hunter.state === 'away' ? null : hunter.face
  lookOpts.back = back; lookOpts.candles = fires.teas; lookOpts.sideOf = ending.side
  cam.follow(real, clock, hero, lookOpts)
  opened(1)
}
// Whatever stands between the lens and the hero opens, as far as the camera could not get out of its way.
function opened(k) { if (cam.gap * k > .02) { tmp.copy(hero.chest).setY(hero.chest.y + .007).applyMatrix4(camera.matrixWorldInverse); cutaway.value.set(tmp.x, tmp.y, tmp.z, .13 * cam.gap * k) } }
// The edge of the picture glows on the side it will come from.
const dangerStyle = $('#danger').style
let lastDangerO = '', lastDangerX = '', lastDangerY = ''
function danger(real) {
  game.alarm = Math.max(0, game.alarm - real * 1.4); const near = hunter.state === 'crouch' || hunter.state === 'pounce' ? 1 : 0; game.edge = damp(game.edge, near, near ? 9 : 5, real)
  if (game.edge > .01) {
    tmp.copy(hunter.eyes).applyMatrix4(camera.matrixWorldInverse)
    const ahead = tmp.z < 0, x = tmp.x / Math.abs(tmp.z) / Math.tan(camera.fov * Math.PI / 360) / camera.aspect, out = !ahead || Math.abs(x) > .8 ? 1 : .25, a = ahead ? clamp(x, -1, 1) : Math.sign(tmp.x || 1)
    const nx = (a * 58 + 50).toFixed(2) + '%', ny = ahead ? '55%' : '96%', no = (game.edge * out * .9).toFixed(3)
    if (nx !== lastDangerX) { lastDangerX = nx; dangerStyle.setProperty('--x', nx) }
    if (ny !== lastDangerY) { lastDangerY = ny; dangerStyle.setProperty('--y', ny) }
    if (no !== lastDangerO) { lastDangerO = no; dangerStyle.setProperty('--o', no) }
  } else if (lastDangerO !== '0') { lastDangerO = '0'; dangerStyle.setProperty('--o', '0') }
}
function shade() { const b = blockers.value; let i = 0; const set = (p, r) => { if (i < b.length) b[i++].set(p.x, p.y, p.z, r) }; hero.shade(set); hunter.shade(set); while (i < b.length) b[i++].set(0, -9, 0, 0) }

// ---------------------------------------------------------------- loop
let steps = 0, legs = 0, iris = 1, castList = null
const quietAudio = {quiet: true}, audioState = {threat: 0, fire: 0, won: false}
const renderOpts = {time: 0, near: 0, far: 0, aperture: 1, fade: 0, exposure: 1, grey: 0, cold: 1, mist: 1, cast: null}
function tick(real) {
  if (game.screen === 'pause') { audio.update(real, quietAudio); draw(real); return }
  film?.step(real); game.slow = damp(game.slow, 1, 2.6, real); const dt = real * game.slow * (game.over && !game.won ? .45 : 1); clock += dt; const playing = game.screen === 'play'
  if (playing && !game.over) direct(); else if (!film?.drives) way.set(0, 0, 0); if (film?.drives) film.way(way)
  hero.foe = hunter.state === 'away' || film?.blind || game.screen === 'menu' ? null : hunter; hero.eased = game.won || !!film?.eased
  hero.update(dt, way, film?.drives ? film.fast : playing && hands.sprint())
  hunter.eye = film ? null : camera.position; camera.getWorldDirection(hunter.ahead).setY(0).normalize()
  hunter.update(dt, hero, teaReach(), game.burning ? game.left : 0, playing && !game.over && !film?.holds)
  if (playing) play(dt, real)
  hero.match.burn(game.left, game.burning > 0); flame.at.copy(hero.match.tip(tip)); flame.update(dt, clock, game.burning * lerp(.62, 1, smoothstep(game.left, 0, .3)) * (hero.state === 'roll' ? .72 : 1) * (hands.sprint() && playing ? .8 : 1), camera)
  fires.match.position.copy(hero.glow); look(real); fires.update(dt, clock, hero.pos, camera, flame.power)
  // An eye opens up in the dark and closes in the light.
  let light = .28 * flame.power + fires.fairy * .2, teaAudio = 0
  for (let i = 0; i < fires.teas.length; i++) { const t = fires.teas[i], d = t.at.distanceTo(hero.pos); light += t.level * .4 / (1 + (d / .12) ** 2); teaAudio += t.level / (1 + d * 14) }
  iris = damp(iris, lerp(1.32, .8, smoothstep(light, .05, 1.1)), 1.8, real)
  if (hero.state === 'move' && hero.speed > .012 && (steps += hero.speed * dt) > .024) { steps = 0; audio.play('step', clamp(hero.speed / .1, .4, 1)) }
  if (hunter.speed > .02 && (legs += dt) > .045) { legs = 0; audio.play('leg', clamp(.09 / hunter.pos.distanceTo(hero.pos), .1, 1)) }
  const sz = lens.size()
  for (const m of spare) m.update(dt, clock, camera); glints.update(clock, hunter, camera, fires, flame.power); sparks.update(dt, sz[1]); if (Math.random() < dt * 5 * flame.power) sparks.burst(tip, 1, .5)
  puffs.uniforms.match.value.copy(fires.match.position); puffs.uniforms.glow.value = fires.match.intensity; puffs.update(dt); shade(); danger(real)
  audioState.threat = film ? film.threat : playing && !game.over ? clamp((.34 - hunter.pos.distanceTo(hero.pos)) * 3 + game.alarm * .6 + (game.burning ? 0 : .3), 0, 1) : 0
  audioState.fire = flame.power * .6 + teaAudio * .4; audioState.won = game.won
  audio.update(real, audioState)
  tmp.copy(playing || film ? hero.pos : title.to).setY(.01); if (hunter.pos.distanceTo(hero.pos) < .2) tmp.lerp(tmp2.copy(hunter.pos).setY(.01), .3); sky.follow(tmp, .14)
  dust.time.value = breath.value = clock; litter(fires.match.position); glow.value = 1 + 1.2 * fires.fairy; dust.map.value = moon.shadow.map?.texture; dust.matrix.value.copy(moon.shadow.matrix); hairScreen.value.set(sz[0], sz[1]); mirror.gaze.value.set(Math.sin(clock * 3.3) * .05, 0)
  tmp.subVectors(camera.position, hunter.eyes); eyesight.update(tmp.length() < .3 && tmp.normalize().dot(hunter.forward) > 0); draw(real)
}
const EXPOSURE = Number(query.get('ev')) || REMIX.look.exposure
function draw(real) {
  dawn = Math.min(1, dawn + real / 1.6); close.shadow.radius = (turn.value + 1) % 32; const lost = game.over && !game.won ? smoothstep(game.over, .4, 2.6) : 0, clear = Math.max(fires.fairy, game.won ? smoothstep(game.over, .7, 3) : 0) // up there it is a long way through the mist, so it lifts
  renderOpts.time = clock; renderOpts.near = cam.near; renderOpts.far = cam.back; renderOpts.aperture = cam.open; renderOpts.fade = Math.max(1 - smoothstep(dawn, 0, 1), film?.fade || 0); renderOpts.exposure = EXPOSURE * iris * (1 - .45 * lost); renderOpts.grey = lost * .55; renderOpts.cold = 1 - .8 * fires.fairy; renderOpts.mist = 1 - .86 * clear; renderOpts.cast = castList
  lens.render(renderOpts)
}
let faults = 0
function disposeAll() {
  clearTimeout(sharpenTimer); sharpenTimer = null
  removeEventListener('resize', turned)
  awake = false
  try { room?.dispose?.() } catch {}
  try { eyesight?.dispose?.() } catch {}
  try { lens?.dispose?.() } catch {}
  try { (world?.dispose || coming?.dispose)?.() } catch {}
  try { hero?.dispose?.() } catch {}
  try { audio?.dispose?.() } catch {}
  try { spines.value?.release?.(); spines.value?.dispose?.(); spines.value = null } catch {}
  try { disposeScene(scene) } catch {}
  releaseRenderer(lens?.renderer)
}
const lifecycle = createLifecycle({
  onFrame(ms) {
    if (!awake || window.__manual || faults > 30) return
    try { tick(Math.min(.05, ms / 1000)); faults = 0; if (ms < 200) lens.adapt(ms) } catch (e) { console.error(e); if (++faults > 30) stuck('Something went wrong in the kitchen.') }
  },
  async onRestore(active) {
    await world?.send?.()
    if (!active()) return
    spines.value?.upload?.(lens?.renderer)
    lens?.forget?.(); eyesight?.forget?.(); room?.picture?.()
  },
  onRestoreError(e) {
    console.error(e); stuck('The graphics card stopped.')
  },
  onDispose: disposeAll
})
lifecycle.attach({win: window, doc: document})
function stuck(why) { awake = false; menu('over', 'Lights', 'out', why, 'Load again'); $('#go').classList.add('ready'); $('#play').disabled = false; $('#play').onclick = () => location.reload() }

// ---------------------------------------------------------------- start
// One thing of every render pipeline and shadow make: those are what a graphics card has to get ready.
const kinds = root => uniquePipelines(root)
async function start() {
  const canvas = $('#world'), jobs = {bytes: 0, hero: 0, pictures: 0, shaders: 0, ready: 0}, told = {value: 0}, tell = () => { const k = Math.round((jobs.bytes * .4 + jobs.hero * .05 + jobs.pictures * .15 + jobs.shaders * .1 + jobs.ready * .3) * 100); if (k > told.value) { told.value = k; $('#percent').textContent = k + '%'; $('#thread').style.transform = `scaleX(${k / 100})`; $('#wait').setAttribute('aria-valuenow', k) } }
  const frame = () => new Promise(r => requestAnimationFrame(r))
  // Start device-independent hero GLBs and book-spine canvas in parallel with level.json.
  const kit = loadHero(); kit.then(k => { if (lifecycle.disposed) { for (const g of Object.values(k)) disposeScene(g.scene); return } jobs.hero = 1; tell() }, () => {})
  const print = printSpines(PHONE ? 2048 : 4096); print.then(t => { if (lifecycle.disposed) { t?.release?.(); t?.dispose?.() } }).catch(() => {})
  level = await loadLevel(); if (lifecycle.disposed) return; fires = createFires(scene, level)
  lens = createLens(canvas, scene, camera, moon, fires.match, fires.taper); const {renderer} = lens, total = files(LOOK).reduce((s, f) => s + __SIZES__[f], 0)
  addEventListener('resize', turned); lifecycle.attach({canvas})
  sky.rise(tmp.set(...level.moon).normalize(), level.moonEnergy, LOOK); scene.add(...sky.lights)
  coming = loadWorld(level, renderer, n => { jobs.bytes = Math.min(1, n / total); tell() }, () => {}, n => { jobs.pictures = n; tell() })
  world = await coming.shape; if (lifecycle.disposed) return; const looks = coming.looks.then(l => { Object.assign(world, l); jobs.pictures = 1; tell() }); looks.catch(() => {})
  const loadedKit = await kit; if (lifecycle.disposed) return; hero = createHero(scene, world.bvh, loadedKit); hunter = createHunter(scene, world.bvh, Number(query.get('fur')) || LOOK.fur, events); hero.others = hunter.bulk
  castList = [{root: hero.rig, solid: hero.solid, wide: .036, up: .02}, {root: hunter.spider.root, solid: hunter.solid, wide: .075}]
  await frame(); if (lifecycle.disposed) return
  flame = createFlame(scene, .0092, .0054); sparks = createSparks(scene); puffs = createPuffs(scene); dust = createDust(scene); glints = createGlints(scene, level); cam = createCamera(camera, world.bvh); ending = createEnding(camera, world.bvh, cam, fires.teas.map(t => t.at)); eyesight = createMirror(renderer, scene, hunter.spider, moon)
  spare = MATCHES.map(([x, z, a], i) => { const m = createMatch(scene), at = new V(x, .0009, z); m.burn(1, false); m.mesh.castShadow = true; m.at = at.clone(); let gone = 0; return Object.assign(m, {taken: false, update(dt) { gone = damp(gone, m.taken ? 1 : 0, 14, dt); m.mesh.visible = gone < .98; m.mesh.position.copy(at); m.mesh.position.y += gone * .02; m.mesh.scale.setScalar(1 - gone); m.mesh.rotation.set(Math.PI / 2, 0, a) }}) })
  scene.add(world.scene); litter = createLitter(scene, world.bvh); const far = createFar(scene); spines.value = await print; if (lifecycle.disposed) { spines.value?.release?.(); spines.value?.dispose?.(); spines.value = null; return }
  spines.value.upload(renderer)
  await looks; if (lifecycle.disposed) return; world.show(scene)
  const dark = darkRoom(renderer), lamps = [...sky.lights, fires.match, fires.taper, ...scene.children.filter(o => o.isPointLight)]; scene.environment = dark.texture
  await lens.warm(scene, n => { jobs.shaders = n; tell() }, frame); if (lifecycle.disposed) { dark.dispose(); return }
  await lens.rehearse(kinds(scene), lamps, scene.background, frame, {shadows: true, tell: n => { jobs.ready = n; tell() }}); if (lifecycle.disposed) { dark.dispose(); return } welcome()
  const still = new Set([world.scene, far, ...lamps]); room = createRoom(renderer, scene, moon, undefined, still); dark.dispose(); scene.environmentIntensity = 1; eyesight.forget()
  if (query.has('film')) film = createFilm({T, game, hero, hunter, fires, flame, cam, camera, sparks, puffs, audio, sweep, set, strike, screen, lens})
  else game.burning = 1; flame.set(1); jobs.shaders = 1; tell(); $('#play').disabled = false; $('#go').classList.add('ready'); awake = true
  if (FREE) Object.assign(window, {T, HAZE, MOOD, field, scene, camera, game, hero, hunter, fires, flame, cam, ending, lens, world, sky, moon, close, film, tick, draw, begin, set, welcome, strike, roll, keys: hands.keys, sweep, spare, sparks, puffs, audio, title, renderer, lifecycle, clockAt: v => { clock = v }, ready: true})
  const rest = ms => new Promise(r => { sharpenTimer = setTimeout(r, ms) }); rest(1200).then(() => { if (!lifecycle.disposed) return world.sharpen(async () => { if (lifecycle.disposed) return; await rest(FREE ? 0 : 60); if (!lifecycle.disposed) await frame() }) }).then(() => { if (!lifecycle.disposed) window.sharp = true }).catch(e => console.info('It stays a little softer:', e.message))
}
lifecycle.start()
start().catch(e => { if (lifecycle.disposed) return; console.error(e); stuck('The kitchen did not arrive. This game needs WebGL 2 and a working connection.') })
