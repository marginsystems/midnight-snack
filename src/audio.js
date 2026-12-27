// All sound is made here, none of it is recorded. It comes on with the first match, and stays off for whoever turned it off.
export function createAudio() {
  let ctx, master, verb, noise, on = false, fade = 0, bed = null, heart = 0, fear = 0, tick = 0, chime = 0, at = null, tape = null
  const now = () => at ?? ctx.currentTime
  function boot(offline) {
    ctx = offline || new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = offline ? .85 : 0
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; master.connect(limit).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    // A large kitchen, heard from the table.
    const room = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate); for (let c = 0; c < 2; c++) { const x = room.getChannelData(c); let low = 0; for (let i = 0; i < x.length; i++) { low += (Math.random() * 2 - 1 - low) * .35; x[i] = low * (1 - i / x.length) ** 3.6 } }
    verb = ctx.createConvolver(); verb.buffer = room; const wet = ctx.createGain(); wet.gain.value = .55; verb.connect(wet).connect(master)
    bed = {hum: steady(98, .012, 'sine'), low: steady(49.3, .03, 'sine'), night: wind(420, .012, .6), fire: wind(1500, 0, .7), dread: steady(55, 0, 'sawtooth', 190), dread2: steady(58.3, 0, 'sawtooth', 210)}
    if (!offline) document.addEventListener('visibilitychange', rest)
  }
  const rest = () => { if (!ctx) return; if (on && !document.hidden) ctx.resume(); else ctx.suspend() }
  function steady(f, v, type, cut = 900) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = cut; g.gain.value = v; o.connect(l).connect(g).connect(master); g.connect(verb); o.start(); return g }
  function wind(f, v, q) { const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; g.gain.value = v; s.connect(l).connect(g).connect(master); s.start(); return g }
  function env(g, a, peak, d, t) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) }
  function hiss({f0, f1 = f0, d, v, q = 1, type = 'bandpass', a = .002, t = now()}) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, a, v, d, t); s.connect(f).connect(g).connect(master); g.connect(verb); s.start(t, Math.random()); s.stop(t + a + d + .1) }
  function tone({f, f1 = f, d, v, type = 'sine', a = .002, t = now()}) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, a, v, d, t); o.connect(g).connect(master); g.connect(verb); o.start(t); o.stop(t + a + d + .1) }
  const hz = n => 440 * 2 ** ((n - 69) / 12)
  const sounds = {
    step: v => { hiss({f0: 700 + Math.random() * 300, d: .035, v: .05 * v, q: 1.2}); tone({f: 150, f1: 90, d: .03, v: .035 * v}) },
    leg: v => hiss({f0: 2300 + Math.random() * 2200, d: .012, v: .055 * v, q: 4}),
    strike: () => { hiss({f0: 5200, f1: 2600, d: .16, v: .28, q: .8, a: .02}); hiss({f0: 900, f1: 380, d: .7, v: .4, q: .5, a: .05, t: now() + .12}) },
    light: n => { hiss({f0: 480, f1: 1500, d: .5, v: .42, q: .5, a: .03}); [0, 4, 7, 12].forEach((k, i) => tone({f: hz(60 + n * 5 + k), d: 1.5, v: .06, type: 'triangle', t: now() + .08 + i * .06})); /* and by the window a tall one answers */ hiss({f0: 700, f1: 1700, d: .5, v: .09, q: .5, a: .04, t: now() + .72}); tone({f: hz(84 + n * 5), d: 2.4, v: .03, type: 'triangle', t: now() + .76}) },
    roll: () => hiss({f0: 380, f1: 1100, d: .26, v: .2, a: .05}),
    crouch: () => { hiss({f0: 1800, f1: 6400, d: .55, v: .13, q: 3, a: .3}); tone({f: 72, f1: 118, d: .7, v: .22, type: 'sawtooth', a: .2}) },
    leap: () => { hiss({f0: 500, f1: 2600, d: .2, v: .5, a: .03}); tone({f: 190, f1: 70, d: .3, v: .2}) },
    land: () => { tone({f: 96, f1: 34, d: .38, v: .8}); hiss({f0: 1300, f1: 260, d: .16, v: .42, q: .5}); for (let i = 0; i < 5; i++) tone({f: 1600 + Math.random() * 2600, d: .15 + Math.random() * .3, v: .016, t: now() + .03 + Math.random() * .12}) },
    dodge: () => { tone({f: hz(79), d: .5, v: .05, type: 'triangle'}); tone({f: hz(84), d: .7, v: .05, type: 'triangle', t: now() + .07}) },
    hurt: () => { hiss({f0: 900, f1: 220, d: .22, v: .5, q: .7}); tone({f: 210, f1: 60, d: .4, v: .3, type: 'sawtooth'}) },
    eaten: () => { for (let i = 0; i < 5; i++) hiss({f0: 1500 - i * 170, d: .05, v: .5, q: 2, t: now() + i * .085}); tone({f: 140, f1: 32, d: 1.1, v: .5, type: 'sawtooth'}) },
    out: () => hiss({f0: 3800, f1: 900, d: .8, v: .16, q: .8, a: .03}),
    pick: () => { tone({f: hz(76), d: .16, v: .09, type: 'triangle'}); hiss({f0: 2600, d: .03, v: .16, q: 2}) },
    hello: () => { for (let i = 0; i < 7; i++) hiss({f0: 1500 + 250 * (i % 2), d: .018, v: .075, q: 3, t: now() + i * .085}); [[0, 88], [.12, 91], [.34, 88], [.46, 95]].forEach(([t, n]) => tone({f: hz(n), f1: hz(n + .7), d: .13, v: .045, type: 'triangle', t: now() + t})) }, // it drums, as they do
    bulb: n => tone({f: hz([72, 76, 79, 83, 84, 88, 91, 95][n % 8]), d: .8, v: .05, type: 'triangle'}),
    won: () => [60, 64, 67, 71, 72, 76, 79, 84].forEach((n, i) => { tone({f: hz(n), d: 2.6, v: .12, type: 'triangle', t: now() + i * .11}); tone({f: hz(n) * 2, d: 1.2, v: .035, t: now() + i * .11}) })
  }
  const go = (g, v, k = .25) => g.gain.setTargetAtTime(v, now(), k)
  return {
    get on() { return on },
    toggle() { on = !on; if (on && !ctx) boot(); if (on) ctx.resume(); if (ctx) master.gain.setTargetAtTime(on ? .85 : 0, now(), .06); clearTimeout(fade); if (!on) fade = setTimeout(rest, 500); return on },
    play(name, ...a) { if (tape) tape.push([at, name, a]); else if (on && ctx.state === 'running') sounds[name](...a)
      else if (on && !document.hidden) { const asked = performance.now(); ctx.resume().then(() => { if (on && performance.now() - asked < 400) sounds[name](...a) }) } }, // the first match is struck while the sound is still waking up
    // The film keeps a list of what was heard when, and has it played afterwards into a file.
    record() { tape = []; at = 0 }, wind(dt) { at += dt },
    async develop(seconds) {
      const list = tape; tape = null; boot(new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000)); on = true; fear = heart = tick = chime = 0
      for (const [t, name, a] of list) { at = t; if (name === 'update') this.update(...a, true); else sounds[name](...a) }
      const out = await ctx.startRendering(); at = null; on = false; ctx = null; return out
    },
    // threat: 0 calm, 1 it is about to jump. fire: how much is burning nearby. won: the lights are on.
    update(dt, now_, force) {
      const {threat = 0, fire = 0, quiet = false} = now_; if (tape) { tape.push([at, 'update', [dt, now_]]); return }
      if (!on || !force && ctx.state !== 'running') return
      fear += (threat - fear) * Math.min(1, dt * 2.4); go(bed.fire, quiet ? 0 : fire * .02 + (Math.random() < dt * 9 * fire ? .09 : 0), .02); go(bed.dread, quiet ? 0 : fear * .075); go(bed.dread2, quiet ? 0 : fear * .06)
      heart -= dt; if (fear > .16 && heart <= 0 && !quiet) { heart = 1.02 - .56 * fear; tone({f: 58, f1: 40, d: .15, v: .3 * fear}); tone({f: 52, f1: 36, d: .13, v: .2 * fear, t: now() + .15}) }
      tick -= dt; if (tick <= 0) { tick = 1; hiss({f0: chime++ % 2 ? 2500 : 3100, d: .018, v: .024, q: 7}) } // the clock on the books
    },
    dispose() {
      clearTimeout(fade); on = false
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', rest)
      if (ctx) { try { ctx.close?.()?.catch?.(() => {}) } catch {} ctx = null }
      master = verb = noise = bed = null
    }
  }
}
