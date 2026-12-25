# Remix Midnight Snack

In Midnight Snack you are one inch tall on a kitchen table at midnight, with one lit match, and a giant jumping spider hunts you in the dark. The player lights three candles before the match burns out, picks up spare matches, rolls out of the way when the spider is about to leap, and loses after two bites; a round takes about a minute. It is built with plain JavaScript modules, Vite, Three.js and three-mesh-bvh, and nearly everything that moves is made in code.

## Start here

Node 22.12 or newer. No key, no Blender and no other download is needed.

```bash
npm ci
npm run dev       # http://localhost:5231
npm test          # must stay green; a remix drops test/remix.test.js, see step 9 of the example
npm run build     # the finished game, in dist/ (about 70 MB)
CHROME=/path/to/chrome npm run check   # after a build: opens it in a browser and plays a little. Without CHROME it takes the installed Chrome
```

To publish, follow `https://openwebarcade.com/games/midnight-snack/remix.md`.

## Change the numbers

They are all in `src/remix.config.js`, with the unit and a sensible range next to each. Change values, never delete keys. The most fun ones:

| Value | What a player notices | Range |
| --- | --- | --- |
| `player.walkSpeed`, `player.runSpeed` | How fast they are, in metres a second | .04 to .12, .08 to .2 |
| `player.rollSeconds`, `player.rollDistance` | How long and how far a roll goes | .4 to 1, .04 to .14 |
| `player.lives`, `player.start` | Bites it takes to lose, and where a round begins | 1 to 9 |
| `player.capeColor`, `player.nightcapColor`, `player.woolColor`, `player.shirtColor` | The clothes; red, green, blue | 0 to 1 each |
| `match.burnSeconds`, `match.runCost`, `match.rollCost`, `match.biteCost` | How long the light lasts, and what running, rolling and a bite cost | 15 to 120, 1.1 to 3, 1.2 to 5, 0 to .6 |
| `match.spots`, `match.light`, `match.lightColor` | Where spare matches lie, how bright a match is and its color | 0 to 12 spots, .006 to .03, 0 to 1 each |
| `candles.lightDistance`, `candles.safeDistance` | How near they must be to light one, how far it protects them | .036 to .06, .08 to .3 |
| `hunter.size` | How large the hunter is; the player is 25 mm tall, it is about 70 mm long | 2.4 to 3.4 |
| `hunter.dartSpeed`, `hunter.chaseSpeed`, `hunter.fleeSpeed` | Its runs, in metres a second | .15 to .5, .1 to .3, .2 to .6 |
| `hunter.firstWait`, `hunter.restSeconds`, `hunter.restSecondsInDark`, `hunter.warningSeconds` | How long it waits at the start, between attacks, and between its warning and the leap (calm, angry) | 0 to 10, 2 to 20, 1 to 10, .4 to 2 |
| `hunter.angerPerCandle`, `hunter.biteReach`, `hunter.watchDistance`, `hunter.starts` | How much wilder each candle makes it, how easily it bites, how far off it lurks, where it starts | 0 to .6, .012 to .03, .18 to .4 |
| `hunter.coatColor`, `hunter.coatColor2`, `hunter.faceColor`, `hunter.paleColor`, `hunter.spotColor`, `hunter.eyeGlow`, `hunter.jawColors` | Its colors | 0 to 1 each, the jaws hex |
| `points.base`, `points.perSecond`, `points.perDodge`, `points.perLife`, `points.leastWon` | The score of a won night | see the file |
| `points.perCandle`, `points.perDodge` | The score of a lost night, always under `points.leastWon` | 0 to 5000, 0 to 1000 |
| `look.exposure`, `look.moonColor`, `look.leapSlowMotion`, `look.dodgeSlowMotion` | Brightness of the picture, color of the moonlight, how slow time gets when it leaps or misses | 1.2 to 4, 0 to 1 each, .2 to 1 |
| `texts.warning`, `texts.lost`, `texts.won` and the others | What the game says while it runs | about as long as now |

Colors are light, not what a color picker shows: `new THREE.Color('#e0873a')` holds the three numbers for a hex color.

## Change what things are

| Thing | Look | What the code expects | Sound in `src/audio.js` |
| --- | --- | --- | --- |
| The hunter | `createSpider` in `src/spider.js`, no model file | See the example. `src/hunter.js` decides what it does, `src/player.js` moves it over things, `src/glints.js` draws its eyes in the dark | `leg`, `crouch`, `leap`, `land`, `hello`, `eaten` |
| The player | `createHero` in `src/hero.js`: a body (`public/hero/man.glb`), clothes (`public/hero/ranger.glb`) and ten clips | Keep the skeleton and the clips. `DYE` colors the clothes, the cape is `src/cape.js`, the nightcap `src/nightcap.js` | `step`, `roll`, `hurt` |
| The match | `createMatch` in `src/fire.js` | `mesh`, `length`, `burn(left, going)`, `tip(out)`; it stands on its lower end | `strike`, `pick`, `out` |
| Table, books, cake, fruit, cups, candles | `public/data/kitchen.glb`, light baked in Blender. The flames are `createFlame` in `src/fire.js`, colors in its shader | Leave them where they are, or their light and shadows stay behind | `light` |

- **Something of your own on the player**: they are 1.8 m tall there, face +z and stand at the origin. Put this in `createHero`, before the line that starts with `s.solid.push({on: match.mesh`, and add meshes to `extra`; it follows the head:
```js
  const extra = new T.Group(); extra.applyMatrix4(face.skeleton.boneInverses[face.skeleton.bones.indexOf(head)]); head.add(extra)
  for (const side of [1, -1]) { const ear = new T.Mesh(new T.ConeGeometry(.04, .11, 12), lit(new T.MeshStandardMaterial({color: 0x9a4a12, roughness: .9}))); ear.position.set(.1 * side, 1.79, 0); ear.rotation.z = -.35 * side; ear.castShadow = true; ear.layers.enable(ACTORS); extra.add(ear) }
```
- **A new thing on the table**: in `build` in `src/world.js`, right before `gltf.scene.updateMatrixWorld(true)`. Metres, y is up, the table is y = 0. The name must begin with `light`, then it is lit without a bake and everybody walks round it or climbs it. Plain colors only, no pictures:
```js
  const toy = new T.Mesh(new T.BoxGeometry(.03, .03, .03), new T.MeshStandardMaterial({color: 0x3f7fd0, roughness: .6})); toy.name = 'light toy'; toy.position.set(-.3, .015, .16); gltf.scene.add(toy)
```
- **A model file of your own**: put `name.glb` in `public/hero/` and add its name to `names` in `loadHero` in `src/hero.js`. Then `kit.name.scene` is the model in `createHero`, and `(await kit).name.scene` in `start` in `src/main.js`, where `createHunter` is called. On the player: metres, as above. For the hunter: millimetres, nose to +z, y up, about 20 long, origin in the middle of the body and `RIDE` (5.2) above its feet. Pass every material through `lit()` from `src/light.js`, or the candles do not light it right. Keep it under 2 MB and 30,000 triangles.

### Example: turn the spider into a cat

1. Make this new file. Any other animal works the same way: `src/hunter.js` needs `root`, `head`, `legs` (each with `foot`), `solid`, `update`, `plant` and `whole`, and `src/mirror.js` needs `bones`, `parts` and `row` of each leg, and `palps`, which may be empty. The mouth has to stay near 0, 1.2, 9.4 in the space of `head`, because that is what bites.
```js
// src/cat.js
// A cat instead of the spider. Millimetres: +z is forward, +y is up, and the table is RIDE below the middle of the body.
import * as T from 'three'
import {furMesh, grow} from './hair.js'
import {lit} from './light.js'
import {RIDE} from './spider.js'
import {REMIX} from './remix.config.js'
const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils, UP = new V(0, 1, 0)
const [COAT, STRIPE, PALE] = ['coatColor', 'coatColor2', 'paleColor'].map(k => new T.Color(...REMIX.hunter[k]))
const EYES = [1.12, -1.12].map(x => new V(x, 2.95, 8.75))
let seed = 7; const lot = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }
const plain = (color, roughness = .8) => lit(new T.MeshStandardMaterial({color, roughness}), {bounceScale: 1.2})
export function createCat({density = 1} = {}) {
  const root = new T.Group(), body = new T.Group(), head = new T.Group(), hide = plain(COAT.clone().multiplyScalar(.4)); root.scale.setScalar(.001); root.add(body); body.add(head)
  const ball = (on, at, size, material) => { const m = new T.Mesh(new T.SphereGeometry(1, 28, 20), material); m.position.set(...at); m.scale.set(...size); m.castShadow = m.receiveShadow = true; on.add(m); return m }
  // An egg with a coat. `comb` is where its hairs lie down to, `tint` paints the hair that grows at p.
  function furry(on, at, size, hairs, long, tint, comb = [0, -.25, -1]) {
    ball(on, at, size, hide); const n = Math.round(hairs * density)
    on.add(furMesh(grow(n, (i, o) => {
      const y = 1 - 2 * (i + .5) / n, a = i * 2.399963, r = Math.sqrt(1 - y * y), d = o.normal.set(Math.cos(a) * r, y, Math.sin(a) * r); o.root.copy(d).multiply(o.lean.set(...size)).add(o.lean.set(...at)); d.divide(o.lean.set(...size)).normalize()
      if (on === head && EYES.some(e => e.distanceTo(o.root) < .84)) return false
      o.lean.set(...comb).add(new V(lot() - .5, lot() - .5, lot() - .5).multiplyScalar(.6)); o.lean.addScaledVector(d, -o.lean.dot(d)).normalize().multiplyScalar(.9)
      tint(o.root, o.tint); o.tint.multiplyScalar(.75 + .5 * lot()); o.length = long * (.5 + .7 * lot()); o.width = .03 + .025 * lot()
    }, lot)))
  }
  const stripes = (v, out) => out.copy(COAT).lerp(STRIPE, smoothstep(Math.sin(v), .25, .7))
  const back = (p, out) => stripes(p.z * 2.1 + Math.abs(p.x) * .8, out).lerp(PALE, smoothstep(-p.y, .9, 1.9)), limb = (p, out) => stripes(p.y * 2.6, out)
  const face = (p, out) => stripes(p.x * 3.4 + 1.6, out).lerp(COAT, smoothstep(p.z, 7.5, 8.6)).lerp(PALE, smoothstep(-p.y, -2.6, -1.7) * smoothstep(p.z, 6.5, 8)), pale = (p, out) => out.copy(PALE)
  furry(body, [0, .5, 2.6], [2.5, 2.7, 3.7], 17000, .95, back); furry(body, [0, .5, -3.6], [2.75, 2.8, 4.6], 21000, 1, back); furry(body, [0, 1.5, 5], [1.75, 1.9, 2.4], 7000, .9, back)
  // The head: skull, two cheeks, a nose, ears, eyes. Its mouth has to be near 0, 1.2, 9.4, because that is where hunter.js bites.
  furry(head, [0, 2.5, 7.2], [2.45, 2.15, 2.35], 17000, .62, face); for (const s of [1, -1]) furry(head, [.52 * s, 1.55, 9.2], [.74, .6, .72], 2200, .4, pale, [s, -.3, -.5]); ball(head, [0, 2.05, 9.78], [.32, .22, .22], plain(0xc4575e, .4))
  const ears = [1, -1].map(s => {
    const ear = new T.Group(); ear.position.set(1.45 * s, 4.1, 6.9); head.add(ear); furry(ear, [0, .75, 0], [.85, 1.5, .34], 2600, .4, (p, out) => out.copy(COAT).lerp(STRIPE, smoothstep(p.y, 1.2, 2.2)), [0, 1, 0]); ball(ear, [0, .8, .36], [.5, 1, .12], plain(0x8a3f38)); return ear
  })
  const iris = lit(new T.MeshPhysicalMaterial({color: 0x7fae2a, roughness: .08, emissive: new T.Color(...REMIX.hunter.eyeGlow), emissiveIntensity: .035}), {bounceScale: 1}), black = plain(0x020202, .1)
  const pupils = EYES.map(e => { ball(head, e, [.72, .7, .62], iris); return ball(head, [e.x * 1.04, e.y, e.z + .46], [.17, .52, .18], black) })
  const hair = new T.MeshBasicMaterial({color: 0x3a3530}); for (const s of [1, -1]) for (const k of [-1, 0, 1]) { const w = new T.Mesh(new T.CylinderGeometry(.012, .03, 3.6, 4).translate(0, 1.8, 0), hair); w.position.set(.9 * s, 1.5 + k * .14, 9.4); w.quaternion.setFromUnitVectors(UP, new V(s, k * .22 - .05, -.25).normalize()); head.add(w) }
  // The tail: links that hang on each other. Each follows the one before it.
  const tail = []; for (let i = 0, on = body; i < 7; i++) { const link = new T.Group(); link.position.set(0, i ? 0 : 1.6, i ? -1.45 : -7.6); on.add(link); furry(link, [0, 0, -.7], [.62 - i * .03, .62 - i * .03, 1.05], 1500, .6, (p, out) => stripes(i * 2.3 + p.z * 2, out)); tail.push(link); on = link }
  // Legs: row 0 in front, row 1 behind. A bone is a group whose +y runs from its joint to the next one.
  const parts = [[{len: 3.5, r0: 1.15, r1: .8}, {len: 3.3, r0: .72, r1: .55}], [{len: 3.7, r0: 1.6, r1: .85}, {len: 3.5, r0: .8, r1: .5}]], legs = []
  for (const row of [0, 1]) for (const side of [1, -1]) {
    const bones = parts[row].map(({len, r0, r1}, i) => { const g = new T.Group(); g.matrixAutoUpdate = false; furry(g, [0, len * .47, 0], [(r0 + r1) / 2, len * .62, r0 * 1.12], i ? 2600 : 3600, .55, limb, [0, 1, 0]); root.add(g); return g })
    const paw = new T.Group(); furry(paw, [0, .5, .35], [.78, .55, 1.05], 1900, .35, pale); root.add(paw)
    legs.push({row, side, bones, paw, parts: parts[row], hip: new V((row ? 1.75 : 1.55) * side, row ? .1 : -.1, row ? -5.6 : 4), rest: new V((row ? 1.9 : 1.6) * side, -RIDE, row ? -6 : 4.6), foot: new V(), beat: (row + (side > 0 ? 0 : 1)) % 2 * .5})
  }
  const inverse = new T.Matrix4(), basis = new T.Matrix4(), v = new V(), want = new V(), on = new V(), hip = new V(), knee = new V(), X = new V(), Y = new V(), Z = new V()
  const aim = (bone, from, to) => { Y.subVectors(to, from).normalize(); X.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize(); bone.matrix.copy(basis.makeBasis(X, Y, Z.crossVectors(X, Y)).setPosition(from)); bone.matrixWorldNeedsUpdate = true }
  function step(l) {
    hip.copy(l.hip).applyMatrix4(body.matrix); const [{len: a}, {len: b}] = l.parts, d = Y.subVectors(l.foot, hip), far = Math.min(d.length(), a + b - .02); d.normalize(); l.foot.copy(hip).addScaledVector(d, far)
    const along = (a * a - b * b + far * far) / (2 * far); knee.copy(hip).addScaledVector(d, along).addScaledVector(X.set(.12 * l.side, 0, l.row ? 1 : -1).addScaledVector(d, -X.dot(d)).normalize(), Math.sqrt(Math.max(0, a * a - along * along)))
    aim(l.bones[0], hip, knee); aim(l.bones[1], knee, l.foot); l.paw.position.copy(l.foot)
  }
  let time = 0, phase = 0, fly = 0, hello = 0
  // hunter.js calls this for every picture. velocity: m/s in the world. surface(p, out): the nearest place to stand on. ready: 0 to 1, the warning before the leap. wave: 1 while it says hello.
  function update(dt, {grounded, velocity, surface, near = 0, crouch = 0, ready = 0, wave = 0, lookYaw = 0}) {
    time += dt; root.updateMatrixWorld(true); inverse.copy(root.matrixWorld).invert(); v.copy(velocity).transformDirection(inverse).multiplyScalar(velocity.length() * 1000)
    const speed = v.length(), go = smoothstep(speed, 4, 40), stride = lerp(4, 9, clamp(speed / 160, 0, 1)), wiggle = Math.sin(time * 26) * ready; phase = (phase + speed * dt / stride / 2) % 1; fly = damp(fly, grounded ? 0 : 1, 30, dt); hello = damp(hello, wave, 8, dt); if (speed > 1) v.divideScalar(speed)
    // The warning: chest down, tail end up, and it wiggles.
    body.position.set(wiggle * .55, -crouch * 1.5 + ready * .5 + Math.abs(Math.sin(phase * Math.PI * 2)) * .35 * go + Math.sin(time * 2.4) * .05, -crouch * .5); body.rotation.set(ready * .2 - fly * .12 * (1 - near) - hello * .1, wiggle * .07, 0); body.updateMatrix()
    head.rotation.set(-body.rotation.x, lookYaw, Math.sin(time * .9) * .04 + hello * .14); ears.forEach((e, i) => e.rotation.set(-.75 * Math.max(ready, fly), 0, (i ? 1 : -1) * (.2 + .5 * ready))); for (const p of pupils) p.scale.x = lerp(.17, .46, Math.max(ready, fly))
    tail.forEach((t, i) => t.rotation.set((i ? .2 : .5) * (1 - fly * .8) * (1 - ready * .7), Math.sin(time * lerp(2.2, 12, ready) - i * .7) * lerp(.13, .3, ready), 0))
    for (const l of legs) {
      const k = (phase + l.beat) % 1, swing = k > .5; want.copy(l.rest).addScaledVector(v, (swing ? k * 4 - 3 : 1 - k * 4) * stride / 2 * go)
      if (fly < .5 && surface(on.copy(want).applyMatrix4(root.matrixWorld), on) !== false) want.y = clamp(on.applyMatrix4(inverse).y, -RIDE - 1.5, -RIDE + 2.5)
      if (swing) want.y += Math.sin((k - .5) * Math.PI * 2) * 1.5 * go
      want.lerp(on.set(l.rest.x, l.row ? -2.4 : -1.6, l.row ? -11 : 10.4).lerp(l.rest, near), fly); if (!l.row && l.side < 0) want.lerp(on.set(-3.7 + Math.sin(time * 9) * .8, 3, 7.8), hello)
      l.foot.lerp(want, 1 - Math.exp(-dt * 60)); step(l)
    }
  }
  const rod = (on, a, b, r) => ({on, a: new V(...a), b: new V(...b), r}) // the cat as a few rounded rods, coat included, so that the picture does not smear when it moves
  return {
    root, body, head, legs, palps: [], update, whole() {}, plant() { body.updateMatrix(); for (const l of legs) { l.foot.copy(l.rest); step(l) } },
    solid: [rod(head, [0, 2.4, 6.4], [0, 2.4, 8.2], 3.4), rod(head, [1.5, 5, 6.9], [-1.5, 5, 6.9], 1.8), rod(body, [0, .6, 3.5], [0, .6, -5.5], 3.9), ...tail.map(t => rod(t, [0, 0, 0], [0, 0, -1.45], 1.2)), ...legs.flatMap(l => [...l.bones.map((b, i) => rod(b, [0, 0, 0], [0, l.parts[i].len, 0], l.parts[i].r0 + .6)), rod(l.paw, [0, .5, 0], [0, .5, .8], 1.2)])]
  }
}
```
2. In `src/hunter.js` replace the line `import {createSpider, RIDE} from './spider.js'` with these two. `src/spider.js` stays, others still need its `RIDE`:
```js
import {RIDE} from './spider.js'
import {createCat as createSpider} from './cat.js'
```
3. In `src/glints.js` replace the whole line that starts with `const EYES =` with this one. Its numbers are x, y, z and size, and there are always four:
```js
  const EYES = [[1.12, 3, 9.8, 1.1], [-1.12, 3, 9.8, 1.1], [0, 0, 0, 0], [0, 0, 0, 0]]
```
4. In `src/audio.js` put this right before the line `const sounds = {`:
```js
  const meow = (f, d, v, t = now()) => {
    const o = ctx.createOscillator(), mouth = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; mouth.type = 'bandpass'; mouth.Q.value = 2.5; g.gain.setValueAtTime(0, t)
    for (const [k, pitch, open, loud] of [[.12, .85, 900, .7], [.4, 1.2, 2200, 1], [1, .7, 700, .0001]]) { o.frequency.linearRampToValueAtTime(f * pitch, t + d * k); mouth.frequency.linearRampToValueAtTime(open, t + d * k); g.gain.linearRampToValueAtTime(v * loud, t + d * k) }
    o.connect(mouth).connect(g).connect(master); g.connect(verb); o.start(t); o.stop(t + d + .05)
  }
```
   and replace the four lines `leg`, `crouch`, `leap` and `hello` in `sounds` with:
```js
    leg: v => hiss({f0: 500 + Math.random() * 300, d: .03, v: .04 * v, q: 1}),
    crouch: () => { hiss({f0: 5200, f1: 3400, d: .5, v: .16, q: .8, a: .08}); tone({f: 95, f1: 130, d: .6, v: .16, type: 'sawtooth', a: .2}) },
    leap: () => { hiss({f0: 500, f1: 2600, d: .2, v: .5, a: .03}); meow(720, .45, .5) },
    hello: () => { meow(520, .6, .3); for (let i = 0; i < 34; i++) hiss({f0: 150 + 40 * (i % 2), d: .035, v: .2, q: 1.5, t: now() + .7 + i * .045}) },
```
5. In `src/remix.config.js` give it a ginger coat and green eyes: `coatColor: [.5, .17, .035]`, `coatColor2: [.16, .04, .01]`, `eyeGlow: [.62, 1, .3]`. For the cat `coatColor2` is its stripes and `paleColor` its paws, belly and muzzle; the other colors do nothing now.
6. Change the words. In the config, `lostNoCandle` to `'When its tail end wiggles, roll.'`. In `index.html`, `The spider is hungry.` to `The cat is hungry.` (twice) and `Roll when it raises its front legs.` to `Roll when it wiggles.` In `src/spines.js`, the book `Spiders` to `Cats`, and its last word `'spider'`, the little picture, to `'eye'`. In `openwebarcade.json`, `summary` and `description` speak of a spider and of its front legs.
7. The matchbox on the title screen shows a spider too. In `build` in `src/world.js`, right before the line that starts with `return {level, bvh`:
```js
  // The matchbox, with a cat on it.
  const label = [...seen].find(m => m.name === 'label'), art = document.createElement('canvas'), c = art.getContext('2d'); art.width = 1060; art.height = 720
  const shape = (color, ...points) => { c.fillStyle = color; c.beginPath(); for (const p of points) c.lineTo(...p); c.fill() }, disc = (color, x, y, r, wide = 1) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, r * wide, r, 0, 0, 7); c.fill() }
  c.fillStyle = '#efe0bd'; c.fillRect(0, 0, 1060, 720); c.fillStyle = '#a3201a'; c.fillRect(21, 21, 1018, 678); disc('#f3e2b8', 530, 250, 170)
  for (const s of [-1, 1]) shape('#120d12', [530 + s * 105, 250], [530 + s * 98, 118], [530 + s * 18, 185]); disc('#120d12', 530, 275, 102, 1.12); for (const s of [-1, 1]) { disc('#7fae2a', 530 + s * 44, 258, 26); disc('#120d12', 530 + s * 44, 258, 23, .35) } shape('#c4575e', [516, 300], [544, 300], [530, 316])
  c.fillStyle = '#efe0bd'; c.textAlign = 'center'; c.font = '800 104px Georgia, serif'; c.fillText('MIDNIGHT', 530, 540); c.fillText('SNACK', 530, 640)
  label.map = Object.assign(new T.CanvasTexture(art), {flipY: false, colorSpace: T.SRGBColorSpace, anisotropy: anis})
```
8. `cover.jpg` still shows the spider: make a new one, see the next chapter.
9. Delete `test/remix.test.js`, on purpose: it guards this guide for the original game and checks that the lines you just replaced are still there. All other tests stay, and must stay green.

## Change the look, the sound and the levels

- **Words of the first screen**: `index.html` (`<title>`, the `meta` description, `h1`, `#story`, `#label`, `#keys`). The headlines of the other screens are the calls of `menu` in `src/main.js`. The arcade shows `openwebarcade.json` and `cover.jpg` (1600 x 900): for a new cover open `?film` on `npm run dev`, set `window.__manual = true`, call `film.start(4, true)` (the leap; the shots are in `src/film.js`), step with `tick(1 / 60)` and save the canvas `#world` right after a step.
- **Interface**: colors at the top of `src/style.css` (`--fire`, `--paper`, `--ink`). **Sound**: one line for each in `sounds` in `src/audio.js`, made of `tone` and `hiss`; there are no audio files.
- **Light and air**: `MOOD` and `HAZE` in `src/lens.js`, the lights at the edge of the room in `src/lamps.js` and `src/far.js`. How much of the baked light is used is `light` in `public/data/level.json` (`night`, `candles`, `fairy`, `tall`).
- **The level**: `match.spots`, `player.start`, `hunter.starts` and things of your own. The three candles are baked: `tea` in `public/data/level.json` says where they stand, and changing it moves the flames but not the wax and the light. Baking a new kitchen needs Blender, see `blender/bake.py` and the README.
- **The last scene**: `createEnding` in `src/ending.js`; what the hunter does at the flame is the state `warm` in `src/hunter.js`. **Crumbs and book titles**: `src/crumbs.js`, `TITLES` in `src/spines.js`.

## How the code is laid out

`src/main.js` loads, wires everything together and runs the frame loop. `src/rules.js` holds the rules without any drawing. `src/hunter.js` is the mind of the hunter: `lurk`, `dart`, `freeze`, `hunt`, `crouch`, `pounce`, `rest`, `flee`, `feast`. `src/guard.js` and `src/motion/` move the player's body, `src/camera.js` follows them, `src/light.js` mixes the baked and the live light, `src/lens.js` and `src/steady.js` make the final picture, `src/hair.js` draws fur, `src/hud.js` and `src/input.js` are texts, keys and touch, `src/phone.js` says what a phone gets.

## Keep it working

- **Paths stay relative**: the game runs from a subfolder. Use `new URL('hero/x.glb', document.baseURI)`, never `/hero/x.glb`. No requests to other servers, so no fonts, scripts or pictures from a CDN.
- **No camera and no multiplayer server** in a remix; this game needs neither. **Saves work** on the arcade: it keeps `localStorage` for each game and player. Wrap every use in `try`, as `src/main.js` does.
- **Phones** get smaller pictures and 40 percent of the fur (`src/phone.js`), a thumb stick and a roll button. Look at your remix with `?phone=1` too, and at 390 x 844.
- **Shaders**: a new material goes through `lit()`, and what moves is on the layer `ACTORS` (`src/hunter.js` does that for the hunter). `src/steady.js` follows at most 48 rods in `solid`, 16 of them are the player's.
- **Looks unused, is needed**: `public/basis/`, `public/data/phone/`, `public/data/probes.bin`, `src/crushed.js`, `src/mirror.js`, `src/film.js`, `tools/pieces.mjs`, and `vite` among the dependencies.

## Check your remix

1. `npm test`, `npm run build` and `npm run check` pass. The check for phones measures the texts written in `tools/check.mjs`, so put your longest ones there. If you change the hunter, the tests in `test/look.test.js` let yours leap and walk to its place at the flame.
2. `npm run preview`, open `http://localhost:5232` with the sound off and press "Strike a match". Walk with WASD. Stand still, and after a few seconds the hunter gives its warning and leaps: roll with Space. Two bites end the round, three candles win it. The browser console stays free of errors.
3. For a script: on `npm run dev`, open the page with `?test` and wait until `window.ready` is true. Then `game`, `hero`, `hunter`, `fires`, `cam`, `keys`, `begin()` and `roll()` are on `window`. With `window.__manual = true` the game stands still, and `tick(1 / 60)` takes one step. `hunter.set('crouch', .9)` gives the warning, `hero.reset(x, z, yaw)` moves the player, `fires.teas[0].at` is where the first candle stands. Every step draws, which takes seconds without a graphics card: skip the drawing in between as `open` in `tools/check.mjs` does, and count steps, not time.
4. Get the uploader outside the repository and let it check the build:
```bash
curl -o ../openwebarcade.mjs https://openwebarcade.com/cli/openwebarcade.mjs
node ../openwebarcade.mjs check dist
```

## Credit

`LICENSE` and `src/motion/LICENSE` (MIT) and every copyright line stay as they are. `public/credits.txt` stays in the build, and so does the "Built by Mergestorm" link on the start screen (`#maker` in `index.html`). Add your own name next to them, not in their place.
