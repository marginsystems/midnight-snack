// The film: `?film` plays the night shot by shot, with the same hero, spider, light and rules of motion as the game.
// tools/film.mjs steps it at exactly 60 pictures a second and writes them down, so a busy computer changes nothing.
const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }, mix = (a, b, k) => a + (b - a) * k
export function createFilm({T, game, hero, hunter, fires, flame, cam, camera, sparks, puffs, audio, sweep, set, strike, screen, lens}) {
  const V = T.Vector3, dir = new V(), from = new V(), to = new V(), a = new V(), b = new V(); let shot = -1, t = 0, lead = 0, clock = 0
  const film = {drives: true, holds: true, fast: false, fade: 0, title: 0, threat: 0, live: false, done: false, shot: '', time: 0, way: out => out.copy(dir)}
  const look = (x, y, z, X, Y, Z, fov, near, back, open = 1, hand = 1) => cam.shot(from.set(x, y, z), to.set(X, Y, Z), fov, near, back, open, 0, clock, hand)
  const burn = (left = 1) => { game.burning = 1; game.left = left; flame.set(1) }, once = {}, at = (when, job) => { if (t >= when && !once[when]) { once[when] = true; job() } }
  const candle = i => { fires.light(i); game.lit++; audio.play('light', game.lit); sparks.burst(a.copy(fires.teas[i].at).setY(fires.teas[i].at.y + .003), 60, 1.5); cam.shake = .3 }
  // A curve through four points, for the last flight of the camera.
  const curve = (p, k, out) => { const j = 1 - k, w = [j * j * j, 3 * j * j * k, 3 * j * k * k, k * k * k]; return out.map((_, i) => w.reduce((sum, v, n) => sum + v * p[n][i], 0)) }
  const SHOTS = [
    {name: 'strike', time: 2.9, lead: .5, on() { hero.reset(-.4105, .108, .08); hunter.reset(.6, -.3, 0); game.burning = 0; game.left = 1; flame.set(0) },
      act() { at(.16, strike); film.threat = 0; film.fade = 0 },
      eye() { const k = ease(t, 0, 3.4); look(mix(-.4015, -.3965, k), mix(.0092, .0112, k), mix(.187, .18, k), mix(-.4035, -.4015, k), mix(.0262, .0248, k), .07, 54, .055, .18, .8) }},
    // It does not know yet. What is on top of the cake does.
    {name: 'stroll', time: 4.1, lead: .8, blind: true, on() { burn(.96); hero.reset(-.225, .083, Math.PI / 2); hunter.place(-.172, -.03, Math.PI / 2); hunter.set('still', 99) },
      act() { film.fade = 0; dir.set(.62, 0, 0); if (t > -.1 && !once.top) { hunter.goal.set(-.092, 0, -.06); hunter.rush = .1; hunter.set('chase', 9); if (Math.hypot(hunter.pos.x - hunter.goal.x, hunter.pos.z - hunter.goal.z) < .02 || t > 2.6) { once.top = true; hunter.set('pose', 9) } } film.threat = .2 + .3 * ease(t, 1.6, 3) },
      eye() { const k = ease(t, -.5, 4.1), x = hero.pos.x; look(x + mix(-.003, .022, k), mix(.0125, .0182, k), mix(.176, .187, k), x + mix(.012, -.006, k), mix(.0315, .038, ease(t, 0, 1.5)), 0, 57, .06, .42, .7) }},
    {name: 'behind', time: 3.1, lead: .9, on() { burn(.9); hero.reset(-.075, .1055, Math.PI / 2); hunter.reset(-.262, .046, Math.PI / 2); hunter.set('still', 99) },
      act(dt) { dir.set(0, 0, 0); if (t > -.1 && t < 1.35) { hunter.goal.set(-.128, 0, .05); hunter.rush = .1; hunter.set('chase', 9) } else if (t >= 1.35) hunter.set('pose', 9); film.threat = ease(t, .2, 1.4) * .8; hero.yaw = T.MathUtils.damp(hero.yaw, t > 1.25 ? Math.PI * 1.3 : Math.PI / 2, 7, dt); at(1.4, () => { audio.play('crouch'); cam.shake = .12 }) },
      eye() { const k = ease(t, 0, 3); look(mix(-.0105, -.0175, k), mix(.0115, .0135, k), mix(.1125, .1145, k), -.157, mix(.0235, .0275, k), mix(.077, .069, k), mix(47, 44, k), .055, mix(.13, .24, ease(t, .8, 1.5)), 1) }},
    {name: 'run', time: 3.35, lead: .7, on() { burn(.82); fires.light(0); game.lit = 1; hero.reset(-.394, .091, Math.PI / 2); hunter.reset(-.492, .036, Math.PI / 2) },
      act() { dir.set(1, 0, .02); film.fast = true; hunter.goal.copy(hero.pos).x += .2; hunter.goal.z -= mix(.05, .036, ease(t, .6, 2)); hunter.rush = mix(.125, .15, ease(t, 0, 3)); hunter.set('chase', 9); film.threat = .85 },
      eye() { const x = hero.pos.x, k = ease(t, 0, 3.2); look(x + mix(.066, .066, k), mix(.0105, .0135, k), mix(.1065, .1005, k), x - .05, .0225, mix(.0555, .063, k), 58, .04, .26, .9, 2.4) }},
    {name: 'leap', time: 3.1, lead: .55, on() { burn(.66); hero.reset(-.19, .1, Math.PI / 2); hunter.reset(-.312, .102, Math.PI / 2); hunter.anger = 1.2; hunter.set('crouch', .5) },
      act() { film.fast = true; dir.set(1, 0, 0); game.slow = hunter.state === 'pounce' || hunter.state === 'rest' && hunter.since < .3 ? .3 : .9; if (hunter.state === 'pounce' && hunter.since > .15 && !once.roll) { once.roll = true; hero.roll(a.set(1, 0, .4)); audio.play('roll') } film.threat = 1 },
      eye() { const x = -.165 + (hero.pos.x + .19) * .72; look(x + .012, .0125, .2125, x - .006, .0285, .06, 51, .1, .3, .8, 1.6) }},
    // The light shows how close it was.
    {name: 'flare', time: 2.3, lead: .5, on() { burn(.13); hero.reset(.244, .229, Math.PI / 2); hunter.reset(.146, .216, Math.PI / 2); hunter.rush = .12 },
      act() { film.fast = true; const tea = fires.teas[1].at, d = Math.hypot(tea.x - hero.pos.x, tea.z - hero.pos.z); if (!once.lit) game.left = .13; if (d > .031 && hero.state === 'move' && !once.lit && !once.go) dir.set(tea.x - hero.pos.x, 0, tea.z + .012 - hero.pos.z).normalize(); else { dir.set(0, 0, 0); if (!once.go) { once.go = Math.max(t, .01); hero.reach(tea) } }
        if (once.go && t > once.go + .5 && !once.lit) { once.lit = t; game.left = 1; candle(1) } if (once.lit && !once.ran && t > once.lit + .38) { once.ran = true; hunter.flee(tea) } if (!once.lit) { hunter.goal.copy(hero.pos); if (hunter.pos.distanceTo(hero.pos) > .064) hunter.set('chase', 9); else hunter.set('pose', 9) } film.threat = once.lit ? 1 - ease(t, once.lit, once.lit + .8) : 1 },
      eye() { const k = ease(t, 0, 3.2); look(mix(.3705, .3665, k), mix(.0158, .0186, k), mix(.2485, .2465, k), mix(.284, .287, k), mix(.0205, .0212, k), mix(.192, .189, k), mix(55, 52, k), .026, .22, .8, 1.4) }},
    {name: 'last', time: 2.1, lead: 1, on() { burn(.9); fires.light(0); fires.light(1); game.lit = 2; hero.reset(-.03, -.302, Math.PI * 1.3); hunter.reset(.5, .36, 0); hunter.set('still', 99) },
      act() { dir.set(0, 0, 0); film.threat = 0; at(.05, () => hero.reach(fires.teas[2].at)); at(.5, () => { candle(2); game.left = 1 }) },
      eye() { const k = ease(t, -.3, 2.6); look(mix(-.0125, -.003, k), mix(.0225, .0145, k), mix(-.238, -.245, k), mix(-.047, -.045, k), mix(.0215, .0275, k), -.33, mix(46, 50, k), .05, .18, .9, 1) }},
    // With the lights on nobody is afraid of anybody.
    {name: 'dawn', time: 5.7, lead: 1.3, eased: true, on() { burn(.8); for (const i of [0, 1, 2]) fires.light(i); game.lit = 3; hero.reset(.207, .284, Math.PI); hunter.reset(.15, .262, Math.PI); hunter.set('still', 99) },
      act() { dir.set(0, 0, 0); film.threat = 0; const s = t - .35, was = Math.floor(sweep.value * 11); if (s > 0) { sweep.value = mix(-1.25, 1.3, ease(s, 0, 1.9)); fires.fairy = ease(s, .1, 2); const now = Math.floor(sweep.value * 11); if (now !== was && Math.abs(sweep.value) < 1) audio.play('bulb', now + 20) } at(.45, () => audio.play('won')); hunter.wave = t > 1.7 ? 1 : 0; film.title = ease(t, 3, 3.9); film.fade = ease(t, 5.35, 5.7) },
      eye() { const k = ease(t, .5, 4.4), p = curve([[.196, .0195, .372], [.196, .03, .5], [.17, .2, .68], [.15, .27, .82]], k, [0, 0, 0]), g = ease(k, .1, .95); look(p[0], p[1], p[2], mix(.176, .055, g), mix(.042, .135, g), mix(.05, -.1, g), mix(56, 54, g), mix(.06, .5, g), mix(.3, 2.2, g), mix(.8, .4, g), 1) }}
  ]
  function cut(n) {
    shot = n; for (const k of Object.keys(once)) delete once[k]; const s = SHOTS[n]; if (!s) { film.done = true; film.live = false; return }
    set(); screen('film'); film.fast = false; film.fade = film.title = 0; dir.set(0, 0, 0); game.lit = 0; game.slow = 1; hunter.wave = 0; film.shot = s.name; film.blind = !!s.blind; film.eased = !!s.eased; t = -s.lead; s.on(); lens.forget(); film.live = false
  }
  return Object.assign(film, {
    SHOTS, seconds: SHOTS.reduce((s, x) => s + x.time, 0),
    start(n = 0, only = false) { document.body.classList.add('film'); film.done = false; film.time = 0; film.only = only; if (!only) audio.record(); cut(n) },
    step(real) {
      if (film.done || shot < 0) return; t += real; clock += real; if (t >= SHOTS[shot].time) { if (film.only) { film.done = true; film.live = false; return } cut(shot + 1); if (film.done) return }
      film.live = t >= 0; if (film.live) { film.time += real; if (!film.only) audio.wind(real) } SHOTS[shot].act(real)
    },
    camera() { if (shot < 0 || !SHOTS[shot]) return false; SHOTS[shot].eye(); return true }
  })
}
