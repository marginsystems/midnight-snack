// The other end of the room. It is always out of focus, so it only has to shine in the right places: a Christmas tree
// with its lights on, a door left ajar with a wreath on it, fairy lights along the walls, a lamp between the jam jars, the
// light in the hood of the cooker. Without them there would be nothing but a dark wall behind the flame as soon as the window is out
// of the picture.
import * as T from 'three'
import {DOOR, HOOD, NIGHT, PANE, SHELF, TREE} from './lamps.js'

const V = T.Vector3, {lerp} = T.MathUtils, WALL = {left: -1.75, right: 1.75, far: 2.3, floor: -.76}
const FRIDGE = {z: 1.42, wide: .62, deep: .3, high: 1.72}
export const breath = {value: 0}, glow = {value: 1} // the time, and how bright the fairy lights on the walls are

// Always the same tree: every number is drawn from one row.
let seed = 11; const lot = () => (seed = seed * 16807 % 2147483647) / 2147483647
const KINDS = [[.6, [1, .5, .15]], [.76, [1, .075, .03]], [.88, [.1, .5, 1]], [.95, [.12, .85, .3]], [1.01, [1, .2, .42]]]
const SEEN = 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const WREATH = {x: DOOR.x + DOOR.wide / 2 + .39, y: .56, z: WALL.far - .05, r: .15}
const flat = (w, h, color, x, y, z, turn = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(...color), side: T.DoubleSide})); m.position.set(x, y, z); m.rotation.y = turn; return m }

// Many small bulbs, each breathing at its own pace. bulbs: {at, color, power}
function shining(bulbs, bright, size = .0078) {
  const n = bulbs.length, glass = new T.MeshBasicMaterial(), balls = new T.InstancedMesh(new T.IcosahedronGeometry(size, 1), glass, n), when = new Float32Array(n), m = new T.Matrix4(), c = new T.Color()
  glass.onBeforeCompile = shader => { Object.assign(shader.uniforms, {breath, bright}); shader.vertexShader = 'uniform float breath;attribute float when;varying float vGlow;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=.78+.3*sin(breath*(.5+when*.9)+when*40.);'); shader.fragmentShader = 'uniform float bright;varying float vGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb*=vGlow*bright;') }
  bulbs.forEach((b, i) => { balls.setMatrixAt(i, m.makeTranslation(b.at)); balls.setColorAt(i, c.setRGB(...b.color).multiplyScalar(26 * b.power)); when[i] = lot() })
  balls.geometry.setAttribute('when', new T.InstancedBufferAttribute(when, 1)); balls.frustumCulled = false; return balls
}

function tree() {
  const root = new T.Group(), n = 210, bulbs = [], round = y => TREE.wide * (1 - (y - TREE.from) / (TREE.to - TREE.from)) ** .92
  for (let i = 0; i < n; i++) {
    const t = ((i + .5) / n) ** 1.35, y = lerp(TREE.from + .05, TREE.to - .05, t), a = i * 2.39996 + lot() * .7, r = round(y) * (.92 + .16 * lot()), k = lot(), [, color] = KINDS.find(([to]) => k < to)
    bulbs.push({at: new V(TREE.x + Math.cos(a) * r, y - .03 * lot(), TREE.z + Math.sin(a) * r), color, power: .55 + .9 * lot()})
  }
  // The dark inside of it: rings that hang down a little. Hardly any light gets in there.
  const at = [], tint = [], p = new V(), light = q => { let r = .0012, g = .0034, b = .0036; for (const o of bulbs) { const k = .00016 * o.power / (q.distanceToSquared(o.at) + .0009); r += o.color[0] * k * .4; g += o.color[1] * k * 1.05 + o.color[0] * k * .14; b += o.color[2] * k * .5 } return [r, g, b] }
  const spot = (q, k) => { at.push(q.x, q.y, q.z); tint.push(...light(q).map(v => v * k)) }
  for (let ring = 0; ring < 13; ring++) {
    const y = lerp(TREE.from, TREE.to - .1, ring / 12), r = round(y) * .86, high = .2, count = 34, rim = Array.from({length: count}, (_, i) => { const a = (i + lot() * .5) / count * Math.PI * 2, far = r * (i % 2 ? .74 : 1) * (.88 + .2 * lot()); return new V(TREE.x + Math.cos(a) * far, y - .05 * lot(), TREE.z + Math.sin(a) * far) })
    for (let i = 0; i < count; i++) for (const q of [p.set(TREE.x, y + high, TREE.z), rim[(i + 1) % count], rim[i]]) spot(q, .16)
  }
  // Its boughs: each hangs down from the trunk, turns up at the tip and has twigs on both sides. They have a row of numbers of their own.
  let own = 71; const mine = () => (own = own * 16807 % 2147483647) / 2147483647, a0 = new V(), a1 = new V(), a2 = new V(), balls = []
  for (let tier = 0; tier < 18; tier++) {
    const y = lerp(TREE.from + .02, TREE.to - .09, (tier / 17) ** .94), count = Math.round(lerp(17, 6, tier / 17)), begin = mine() * 6.28
    for (let b = 0; b < count; b++) {
      const a = begin + (b + mine() * .55) / count * Math.PI * 2, long = round(y) * (.86 + .3 * mine()) + .035, drop = long * (.26 + .2 * mine()), on = (u, to) => to.set(TREE.x + Math.cos(a) * long * u, y + .06 - drop * u + long * .16 * u ** 4, TREE.z + Math.sin(a) * long * u), many = Math.round(lerp(13, 7, tier / 17))
      for (let i = 0; i < many; i++) for (const side of [-1, 1]) {
        const u = lerp(.3, .97, (i + mine() * .6) / many), out = a + side * (.95 - .45 * u) * (.8 + .4 * mine()), far = long * .42 * (1.2 - .75 * u) * (.75 + .5 * mine()), wide = .011 + .013 * mine(), k = .3 + 1.5 * mine() ** 2
        on(u, a0); on(Math.min(1, u + wide / long), a1); a2.copy(a0).add(p.set(Math.cos(out) * far, -far * (.22 + .3 * mine()), Math.sin(out) * far)); spot(a0, .4 * k); spot(a1, .7 * k); spot(a2, 1.35 * k)
      }
      on(.9, a0); on(.95, a1); a1.y += .012; on(1.12, a2); spot(a0, .8); spot(a1, .9); spot(a2, 1.5); if (mine() < .2 && tier < 16) balls.push(on(.93, new V()).add(p.set(0, -.035, 0)))
    }
  }
  // Glass balls, red and gold: dark, with one bright spot where the lamps are.
  for (const c of balls) {
    const ball = new T.SphereGeometry(.017 + .008 * mine(), 10, 7).toNonIndexed(), q = ball.attributes.position, l = light(c), sum = Math.min(.16, l[0] + l[1] + l[2]), hue = mine() < .6 ? [1, .06, .03] : [1, .55, .14], to = p.set(-TREE.x, .5, -TREE.z).normalize()
    for (let i = 0; i < q.count; i++) { a0.fromBufferAttribute(q, i); const n = a0.dot(to) / a0.length(), k = sum * (.35 + .9 * Math.max(0, n)), hot = 5 * sum * Math.max(0, n) ** 40; at.push(c.x + a0.x, c.y + a0.y, c.z + a0.z); tint.push(...hue.map(v => v * k + hot)) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); root.add(new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})))
  root.add(shining(bulbs, {value: 1}))
  const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .022 : .055; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
  const top = new T.Mesh(new T.ShapeGeometry(star), new T.MeshBasicMaterial({color: new T.Color(9, 4.6, 1.5), side: T.DoubleSide})); top.position.set(TREE.x, TREE.to + .02, TREE.z); top.lookAt(0, .1, 0); root.add(top); return root
}

// Somebody left a light on in the hall.
function door() {
  const root = new T.Group(), {x, wide, high} = DOOR, y = WALL.floor + high / 2, z = WALL.far - .012, slit = new T.PlaneGeometry(wide, high, 3, 8), p = slit.attributes.position, tint = []
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / wide + .5, v = p.getY(i) / high + .5, k = (.5 + 2.5 * Math.exp(-(((v - .66) / .2) ** 2))) * (.35 + .9 * u); tint.push(k, k * .5, k * .17) }
  slit.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); const gap = new T.Mesh(slit, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})); gap.position.set(x, y, z)
  // Dark wood with two panels. The bulbs round the frame light its edges, and the wreath what is round the wreath.
  const leaf = new T.Mesh(new T.PlaneGeometry(.78, high), new T.ShaderMaterial({side: T.DoubleSide, uniforms: {bright: glow}, vertexShader: SEEN, fragmentShader: `uniform float bright;varying vec2 vQ;
    float box(vec2 c,vec2 h){vec2 d=abs(vQ-c)-h;return max(d.x,d.y);}
    void main(){float a=box(vec2(0.,.5),vec2(.25,.32)),b=box(vec2(0.,-.38),vec2(.25,.39)),d=min(abs(a),abs(b)),in_=step(min(a,b),0.);vec3 wood=vec3(.2,.085,.04)*(1.-.62*smoothstep(.024,.004,d))*(1.-.22*in_);
      float side=exp(-(.42-abs(vQ.x))*8.)+exp(-(1.02-vQ.y)*8.),ring=length(vQ-vec2(0.,${(WREATH.y - y).toFixed(3)}));
      gl_FragColor=vec4(wood*(vec3(1.,.5,.18)*(side*.62+1.5*exp(-abs(ring-${WREATH.r})*13.))*bright+vec3(.045,.075,.13))+vec3(.3,.15,.05)*smoothstep(.033,.02,vQ.x+.39),1.);}`}))
  leaf.position.set(x + wide / 2 + .39, y, z - .03); leaf.rotation.y = -.05
  const paint = [.21, .115, .05]; root.add(gap, leaf, flat(.09, high + .09, paint, x - wide / 2 - .045, y + .045, z - .004), flat(.09, high + .09, paint, x + wide / 2 + .82, y + .045, z - .004), flat(1.1, .09, paint, x + .41, WALL.floor + high + .045, z - .004)); return root
}

// Twigs tied to a ring, with a red bow.
function wreath() {
  const root = new T.Group(), {x, y, z, r} = WREATH, at = [], tint = [], put = (a, far, d, c) => { at.push(Math.cos(a) * far, Math.sin(a) * far, d); tint.push(...c) }
  for (let i = 0; i < 130; i++) { const a = i / 130 * Math.PI * 2, far = r + (lot() - .5) * .05, long = (.045 + .035 * lot()) * (i % 2 ? 1 : -1), k = .5 + lot(), c = [.052 * k, .06 * k, .018 * k]; put(a - .05, far, -.02, c); put(a + .05, far, -.02, c); put(a + .16, far + long, -.03, [.012 * k, .02 * k, .01 * k]) }
  for (const s of [-1, 1]) for (const [u, v] of [[.075, .035], [.05, -.085]]) { const p = [[0, 0], [s * u, v + .024], [s * (u - .012), v - .03]]; for (const [px, py] of p) { at.push(px, py - r, -.045); tint.push(.62, .03, .018) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); const twigs = new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})); twigs.position.set(x, y, z); root.add(twigs); return root
}

// Fairy lights: round the frame of the door, on the wreath, and in long bows along the walls.
function garland() {
  const bulbs = [], warm = () => [1, .5 + .1 * lot(), .16 + .06 * lot()], hang = (from, to, sag, gap, power) => {
    const a = new V(...from), b = new V(...to), n = Math.round(a.distanceTo(b) / gap)
    for (let i = 0; i <= n; i++) { if (lot() < .05) continue; const t = i / n, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t) + .02 * lot(); p.x += (lot() - .5) * .012; p.z += (lot() - .5) * .012; bulbs.push({at: p, color: warm(), power: power * (.6 + .7 * lot())}) }
  }
  const l = DOOR.x - DOOR.wide / 2 - .045, r = DOOR.x + DOOR.wide / 2 + .82, top = WALL.floor + DOOR.high + .045, z = WALL.far - .035
  hang([l, -.3, z], [l, top, z], 0, .098, .42); hang([l + .09, top, z], [r - .09, top, z], .03, .098, .42); hang([r, top, z], [r, -.3, z], 0, .098, .42)
  for (let i = 0; i < 24; i++) { const a = (i + .3 * lot()) / 24 * Math.PI * 2, far = WREATH.r + (lot() - .5) * .03; bulbs.push({at: new V(WREATH.x + Math.cos(a) * far, WREATH.y + Math.sin(a) * far, WREATH.z - .05), color: warm(), power: .3 + .25 * lot()}) }
  const left = WALL.left + .03, right = WALL.right - .03
  hang([left, 1.02, .08], [left, .96, -.98], .24, .1, .4); hang([right, .98, -.98], [right, 1.0, -.1], .2, .1, .34); hang([right, 1.0, -.1], [right, .97, .84], .22, .1, .4)
  const fx = WALL.left + FRIDGE.deep + .02, fy = WALL.floor + FRIDGE.high; hang([fx, fy - .02, FRIDGE.z - .29], [fx, fy + .01, FRIDGE.z + .29], .13, .07, .3)
  hang([SHELF.x + .13, SHELF.board + .012, .2], [SHELF.x + .13, SHELF.board + .012, .6], .045, .05, .2)
  return shining(bulbs, glow)
}

// What stands round the cooker is lit by the lamp in its hood, and by the tree across the room.
function lamped(paint, gloss = .2, extra = '') {
  return Object.assign(new T.ShaderMaterial({side: T.DoubleSide, uniforms: {bright: glow}, vertexShader: 'attribute vec4 paint;varying vec4 vC;varying vec3 vP,vN;void main(){vC=paint;vP=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float bright;varying vec4 vC;varying vec3 vP,vN;
    void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP),c=vC.rgb,sum=vec3(0.);if(dot(n,v)<0.)n=-n;
      vec3 l=vec3(${HOOD.x},${HOOD.y},${HOOD.z})-vP;float d2=dot(l,l);l/=sqrt(d2);float lamp=max(dot(n,l),0.)*.16/(d2+.02);
      vec3 t=vec3(${TREE.x},.25,${TREE.z})-vP;t=normalize(t);float tree=max(dot(n,t)*.6+.4,0.);
      ${extra}
      sum+=c*(vec3(1.,.56,.24)*lamp*1.5+vec3(1.,.52,.3)*tree*.05*bright+vec3(.02,.028,.045));
      sum+=vC.a*(mix(vec3(1.),c*1.6,.5)*vec3(1.,.6,.28)*pow(max(dot(reflect(-l,n),v),0.),24.)*.5/(d2+.05)+vec3(1.,.55,.3)*pow(max(dot(reflect(-t,n),v),0.),30.)*.5*bright);gl_FragColor=vec4(sum,1.);}`}), {paint: [...paint, gloss], extra})
}
const turned = (points, n = 22) => new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), n)

// Paint like cream, with somebody's drawings on it.
function fridge() {
  const root = new T.Group(), {z, wide, deep, high} = FRIDGE, front = WALL.left + deep, body = new T.Mesh(new T.BoxGeometry(deep, high, wide), lamped([.62, .55, .43], .35)); body.position.set(WALL.left + deep / 2, WALL.floor + high / 2, z)
  const line = new T.Mesh(new T.BoxGeometry(.004, .012, wide), lamped([.1, .08, .06])); line.position.set(front + .002, .42, z); const grip = (y, h) => { const m = new T.Mesh(new T.CylinderGeometry(.011, .011, h, 8), lamped([.75, .7, .62], 1.6)); m.position.set(front + .035, y, z - wide / 2 + .07); return m }
  root.add(body, line, grip(.6, .22), grip(.16, .34))
  for (const [u, y, w, h, c, turn] of [[-.02, .2, .13, .17, [.8, .74, .62], .05], [.13, .14, .1, .13, [.78, .3, .12], -.09], [.11, .3, .09, .08, [.16, .4, .5], .04], [-.1, .02, .1, .12, [.72, .56, .16], .1], [.03, .62, .12, .09, [.7, .12, .1], -.05]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), lamped(c, 0)); m.position.set(front + .006, y, z - u); m.rotation.set(0, Math.PI / 2, 0); m.rotateZ(turn); root.add(m) }
  return root
}

// The cooker in the corner. Somebody left the light on in the hood, so the tiles behind the kettle are the warmest place in the room.
function cooker() {
  const root = new T.Group(), {x, y, z} = HOOD, wall = WALL.far - .012, top = WALL.floor + .9, put = (geometry, material, X, Y, Z, turn) => { const m = new T.Mesh(geometry, material); m.position.set(X, Y, Z); if (turn) m.rotation.set(...turn); root.add(m); return m }
  const right = DOOR.x - DOOR.wide / 2 - .1, left = WALL.left + .01, tiles = lamped([.66, .6, .5], .5, `
      // Every tile a little different, and dark between them.
      vec2 q=vec2(vP.x,vP.y-${top.toFixed(3)})/.1,cell=floor(q),f=abs(fract(q)-.5);float own=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);c*=mix(.72,1.12,own)*(1.-.6*smoothstep(.44,.48,max(f.x,f.y)));if(own>.86)c=mix(c,vec3(.12,.24,.34),.7);n=normalize(n+vec3(own-.5,fract(own*7.)-.5,0.)*.09);`)
  put(new T.PlaneGeometry(right - left, y + .06 - top), tiles, (left + right) / 2, (top + y + .06) / 2, wall)
  // The hood: a slope of steel, a flue, and two lamps under it.
  const steel = lamped([.2, .2, .21], .5), slope = new T.CylinderGeometry(.13, .43, .19, 4, 1); slope.rotateY(Math.PI / 4); const cap = put(slope, steel, x, y + .15, wall - .17); cap.scale.z = .56; put(new T.BoxGeometry(.2, .8, .18), steel, x, y + .64, wall - .1); put(new T.BoxGeometry(.61, .035, .345), steel, x, y + .04, wall - .17)
  for (const u of [-.14, .14]) put(new T.SphereGeometry(.026, 10, 6), new T.MeshBasicMaterial({color: new T.Color(12, 6.2, 2.3)}), x + u, y + .018, wall - .2)
  // Black enamel, a warm window, and a cloth over the rail.
  const front = wall - .31; put(new T.BoxGeometry(.6, .9, .3), lamped([.05, .045, .045], .8), x, top - .45, wall - .15); put(new T.PlaneGeometry(.42, .27), new T.MeshBasicMaterial({color: new T.Color(.95, .34, .075), side: T.DoubleSide}), x, top - .37, front - .003); put(new T.CylinderGeometry(.009, .009, .5, 8), lamped([.8, .74, .66], 1.6), x, top - .17, front - .04, [0, 0, Math.PI / 2])
  for (let i = 0; i < 5; i++) put(new T.CylinderGeometry(.02, .022, .03, 10), lamped([.75, .7, .62], 1.4), x - .2 + i * .1, top - .07, front - .015, [Math.PI / 2, 0, 0])
  put(new T.PlaneGeometry(.13, .24), lamped([.62, .09, .06], 0), x + .13, top - .29, front - .055)
  // A kettle, a pot, and pans on a rail.
  const red = lamped([.5, .035, .025], 1.4), copper = lamped([.82, .33, .14], 2.2), iron = lamped([.05, .05, .055], 1), stand = wall - .17
  put(turned([[0, 0], [.092, 0], [.102, .03], [.09, .09], [.05, .125], [.02, .132], [.018, .15], [0, .155]]), red, x - .15, top + .012, stand); put(new T.TorusGeometry(.075, .009, 6, 18, Math.PI), iron, x - .15, top + .105, stand); put(new T.CylinderGeometry(.012, .022, .12, 8), red, x - .27, top + .085, stand, [0, 0, .75])
  put(turned([[0, 0], [.098, 0], [.102, .01], [.102, .12], [.108, .125], [.06, .145], [.014, .15], [.018, .17], [0, .175]]), copper, x + .14, top + .012, stand); put(new T.CylinderGeometry(.008, .008, .06, 6), copper, x + .27, top + .115, stand, [0, 0, Math.PI / 2])
  put(new T.CylinderGeometry(.007, .007, right - left - .02, 6), iron, (left + right) / 2, y - .1, wall - .035, [0, 0, Math.PI / 2])
  for (const [u, r, how] of [[-.4, .075, copper], [.27, .062, copper], [.39, .048, iron]]) { put(new T.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, 1.25), how, x + u, y - .28 - r * .3, wall - .03, [-Math.PI / 2, 0, 0]); put(new T.BoxGeometry(.016, .17, .01), iron, x + u, y - .19 + r * .1, wall - .04) }
  return root
}

// A lamp the size of a thumb, for whoever comes down for a glass of water, and the light it leaves on the wall.
function lamp() {
  const root = new T.Group(), pool = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vQ;void main(){float d=length(vQ*vec2(1.25,1.)-vec2(0.,.05));gl_FragColor=vec4(vec3(1.,.44,.12)*.0042/(d*d+.012)*smoothstep(.5,.1,d),1.);}'}))
  pool.position.set(NIGHT.x, NIGHT.y, NIGHT.z); pool.position.x = WALL.right - .006; pool.rotation.y = -Math.PI / 2; const bulb = new T.Mesh(new T.CapsuleGeometry(.013, .03, 4, 10), new T.MeshBasicMaterial({color: new T.Color(11, 4.6, 1.2)})); bulb.position.set(NIGHT.x, NIGHT.y, NIGHT.z); root.add(pool, bulb); return root
}

// The other window: six small panes with snow in their corners, the roofs across the street, and on the sill an arch of seven candles, the electric kind.
function pane() {
  const root = new T.Group(), {x, y, z, wide, high} = PANE, night = new T.Mesh(new T.PlaneGeometry(wide, high), new T.ShaderMaterial({uniforms: {breath}, vertexShader: SEEN, fragmentShader: `uniform float breath;varying vec2 vQ;
    float hash1(float n){return fract(sin(n*91.7)*43758.55);}
    void main(){vec2 half_=vec2(${wide / 2},${high / 2}),n=vec2(2.,3.),q=(vQ+half_)/(half_*2.)*n,cell=floor(q),f=fract(q),size=half_*2./n,at=(f-.5)*size,edge=size*.5-abs(at);
      float up=vQ.y/half_.y*.5+.5,roof=-.07-.09*abs(fract(vQ.x*3.1+.3)*2.-1.)+.05*step(.5,fract(vQ.x*1.55+.4));
      vec3 c=mix(vec3(.055,.13,.27),vec3(.012,.035,.095),smoothstep(.2,1.,up));c+=vec3(.05,.1,.17)*exp(-dot(vQ-vec2(.09,.2),vQ-vec2(.09,.2))*26.);
      float house=smoothstep(.004,-.004,vQ.y-roof);c=mix(c,vec3(.006,.012,.026),house);c+=vec3(.12,.21,.34)*smoothstep(.016,.006,abs(vQ.y-roof+.004));
      vec2 lit=abs(vec2(fract(vQ.x*7.3+.2)-.5,vQ.y+.225))-vec2(.17,.024);c+=vec3(1.1,.42,.1)*step(max(lit.x*.137,lit.y),0.)*step(.55,hash1(floor(vQ.x*7.3+.2)+3.));
      for(int k=0;k<14;k++){float r=hash1(float(k)+1.);vec2 s=vec2((hash1(float(k)+31.)-.5)*${wide},mod(r*${high}-breath*(.05+.04*r),${high})-half_.y);c+=vec3(.22,.32,.44)*smoothstep(.0085,.003,length(vQ-s-vec2(.012*sin(breath*.7+r*30.),0.)));}
      // Snow that the wind has left: in the lower corners of every pane, more on one side.
      float heap=max(.062-length(vec2(at.x+size.x*.5,(at.y+size.y*.5)*1.25)),.036-length(vec2(at.x-size.x*.5,(at.y+size.y*.5)*1.1)));c=mix(c,vec3(.24,.37,.56),smoothstep(-.012,.008,max(heap,.012-(at.y+size.y*.5))));
      float bar=min(edge.x,edge.y),rim=min(half_.x-abs(vQ.x),half_.y-abs(vQ.y));c=mix(vec3(.07,.066,.066),c,smoothstep(.009,.012,bar)*smoothstep(.024,.028,rim));gl_FragColor=vec4(c,1.);}`}))
  root.add(night); const paint = [.05, .046, .046], bar = (w, h, d, u, v, out, color = paint) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({color: new T.Color(...color)})); m.position.set(u, v, out); root.add(m) }
  for (const s of [-1, 1]) bar(.05, high + .1, .03, s * (wide / 2 + .02), 0, .01); bar(wide + .09, .05, .03, 0, high / 2 + .02, .01); bar(wide + .16, .025, .13, 0, -high / 2 - .012, .05, [.075, .068, .064])
  // Wood, a bow with a stem for every light. All of it is black in front of the snow.
  const n = 7, bulbs = Array.from({length: n}, (_, i) => { const u = (i - 3) / 3, v = -high / 2 + .075 + .115 * Math.sqrt(1 - (u * .86) ** 2); bar(.007, v + high / 2 - .012, .007, u * .165, (v - high / 2) / 2 - .003, .06, [.02, .012, .007]); return {at: new V(u * .165, v + .006, .06), color: [1, .5, .17], power: .5} })
  bar(.4, .016, .035, 0, -high / 2 + .008, .06, [.03, .017, .01]); const keep = seed; root.add(shining(bulbs, glow, .0085)); seed = keep
  root.position.set(x, y, z); root.rotation.y = Math.PI / 2; return root
}

// A small lamp with a paper shade on the shelf, and this summer's jam on the board above it.
function shelf() {
  const root = new T.Group(), {x, y, z, board} = SHELF
  const shade = new T.Mesh(new T.CylinderGeometry(.058, .092, .135, 28, 1, true), new T.ShaderMaterial({side: T.DoubleSide, vertexShader: 'varying vec3 vP;varying vec3 vN;void main(){vP=position;vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vP;varying vec3 vN;void main(){float up=vP.y/.135+.5,face=abs(normalize(vN).z),k=(.45+.75*exp(-pow((up-.42)/.3,2.)))*(.5+.5*face)*(1.-.35*smoothstep(.06,.02,min(up,1.-up)));gl_FragColor=vec4(vec3(3.1,1.36,.42)*k,1.);}'}))
  shade.position.set(x, y, z); const pool = new T.Mesh(new T.PlaneGeometry(1.1, .8), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: SEEN, fragmentShader: 'varying vec2 vQ;void main(){float d=length(vQ*vec2(.9,1.1));gl_FragColor=vec4(vec3(1.,.46,.15)*.0036/(d*d+.012)*smoothstep(.42,.08,d),1.);}'}))
  pool.position.set(WALL.left + .055, y, z); pool.rotation.y = Math.PI / 2; root.add(pool, shade, Object.assign(flat(.018, .13, [.05, .025, .01], x, y - .12, z, Math.PI / 2)))
  // Glass in front of a light: brightest where it is thin, and the lid is dark.
  const jam = [[.05, .046, .12, [1.5, .5, .06]], [.17, .04, .1, [1.15, .07, .05]], [.268, .05, .135, [.95, .62, .1]], [.375, .042, .105, [.5, .05, .16]]]
  for (const [u, r, h, [cr, cg, cb]] of jam) { const m = new T.Mesh(new T.PlaneGeometry(r * 2, h), new T.ShaderMaterial({uniforms: {tint: {value: new V(cr, cg, cb)}, half_: {value: new T.Vector2(r, h / 2)}}, transparent: true, vertexShader: SEEN, fragmentShader: 'uniform vec3 tint;uniform vec2 half_;varying vec2 vQ;void main(){vec2 q=vQ/half_;float lid=step(.74,q.y),body=smoothstep(1.,.93,abs(q.x)*(1.+.1*smoothstep(.5,.75,q.y))),k=.13+.3*pow(abs(q.x),3.)+.38*exp(-pow((q.y+.2)/.42,2.));gl_FragColor=vec4(mix(tint*k,vec3(.05,.025,.01),lid),body);}'})); m.position.set(x + .03, board + .008 + h / 2, z + .2 - u); m.rotation.y = Math.PI / 2; root.add(m) }
  return root
}

// It snows, and the street is asleep.
function outside() {
  const root = new T.Group(), pole = new T.MeshBasicMaterial({color: new T.Color(.006, .009, .014)}), post = (x, y, z, k = 1) => { const ball = new T.Mesh(new T.SphereGeometry(.075, 12, 8), new T.MeshBasicMaterial({color: new T.Color(9 * k, 4.3 * k, 1.25 * k)})), m = new T.Mesh(new T.CylinderGeometry(.018, .024, 4, 6), pole); ball.position.set(x, y, z); m.position.set(x, y - 2.06, z); root.add(ball, m) }
  post(-1.5, 1.5, -6.5); post(.62, 1.62, -9, .9); post(1.9, 1.75, -12, .8); post(-4.6, 1.8, -11, .8); post(3.4, 1.4, -7.4)
  for (const [x, y, z, w, h, k] of [[-2.6, 2.1, -13, .42, .5, .9], [-1.95, 2.1, -13, .42, .5, .55], [3.6, 2.7, -15, .5, .55, .8], [6.2, 2.5, -14, .5, .6, .7], [-7, 2.6, -14, .5, .6, .8]]) root.add(flat(w, h, [1.6 * k, .72 * k, .2 * k], x, y, z))
  const n = 420, at = new Float32Array(n * 3), when = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const z = -1.35 - 5.5 * lot() ** 1.4; at.set([(lot() - .5) * (2.6 - z * 1.5), lot() * 4, z], i * 3); when.set([lot(), lot()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('when', new T.BufferAttribute(when, 2))
  const snow = new T.Points(g, new T.ShaderMaterial({uniforms: {breath}, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'uniform float breath;attribute vec2 when;varying float vK;void main(){vec3 p=position;p.y=mod(p.y-breath*(.11+.09*when.x),4.)-.6;p.x+=.09*sin(breath*(.35+.4*when.y)+when.x*40.);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(1.5,projectionMatrix[1][1]*(.0075+.006*when.y)/-v.z*1000.);vK=.5+.7*when.x;}', fragmentShader: 'varying float vK;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.17,.27,.4)*vK*smoothstep(.5,.2,d),1.);}'})); snow.frustumCulled = false
  root.add(snow); return root
}

// A hundred small things that never move cost more to hand over than to draw. So everything of one kind becomes a single mesh.
function joined(root) {
  const kinds = new Map(), turn = new T.Matrix3(), n = new V(), c = new T.Color(); root.updateMatrixWorld(true)
  root.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const m = o.material, kind = m.isMeshBasicMaterial ? 'plain' : m.paint ? 'lamped' + m.extra : null; if (kind) kinds.has(kind) ? kinds.get(kind).push(o) : kinds.set(kind, [o]) })
  for (const [kind, list] of kinds) {
    const plain = kind === 'plain', at = [], out = [], tint = []
    for (const o of list) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, m = o.material; turn.setFromMatrix4(o.matrixWorld)
      for (let i = 0; i < p.count; i++) {
        n.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); at.push(n.x, n.y, n.z)
        if (plain) { c.copy(m.color); if (m.vertexColors) { n.fromBufferAttribute(g.attributes.color, i); c.r *= n.x; c.g *= n.y; c.b *= n.z } tint.push(c.r, c.g, c.b) }
        else { n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(turn); out.push(n.x, n.y, n.z); tint.push(...m.paint) }
      }
      o.removeFromParent()
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute(plain ? 'color' : 'paint', new T.Float32BufferAttribute(tint, plain ? 3 : 4)); if (!plain) g.setAttribute('normal', new T.Float32BufferAttribute(out, 3))
    root.add(new T.Mesh(g, plain ? new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide}) : list[0].material))
  }
  return root
}

export function createFar(scene) {
  const root = new T.Group(); root.name = 'far'; root.add(tree(), door(), wreath(), garland(), fridge(), cooker(), lamp(), pane(), shelf(), outside())
  scene.add(joined(root)); root.updateMatrixWorld(true); root.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false }); return root
}
