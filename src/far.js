// The other end of the room. It is always out of focus, so it only has to shine in the right places: a Christmas tree
// with its lights on, a door left ajar, the clock on the fridge and a small night light by the wall. Without them there
// would be nothing but a dark wall behind the flame as soon as the window is out of the picture.
import * as T from 'three'
import {lit} from './light.js'
import {DOOR, NIGHT, STAR, TANK, TREE} from './lamps.js'

const V = T.Vector3, {lerp} = T.MathUtils, WALL = {left: -1.75, right: 1.75, far: 2.3, floor: -.76}
const FRIDGE = {z: 1.42, wide: .62, deep: .3, high: 1.72}
export const breath = {value: 0}

// Always the same tree: every number is drawn from one row.
let seed = 11; const lot = () => (seed = seed * 16807 % 2147483647) / 2147483647
const KINDS = [[.6, [1, .5, .15]], [.76, [1, .075, .03]], [.88, [.1, .5, 1]], [.95, [.12, .85, .3]], [1.01, [1, .2, .42]]]
const flat = (w, h, color, x, y, z, turn = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(...color), side: T.DoubleSide})); m.position.set(x, y, z); m.rotation.y = turn; return m }

function tree() {
  const root = new T.Group(), n = 210, bulbs = [], round = y => TREE.wide * (1 - (y - TREE.from) / (TREE.to - TREE.from)) ** .92, m = new T.Matrix4(), c = new T.Color()
  for (let i = 0; i < n; i++) {
    const t = ((i + .5) / n) ** 1.35, y = lerp(TREE.from + .05, TREE.to - .05, t), a = i * 2.39996 + lot() * .7, r = round(y) * (.92 + .16 * lot()), k = lot(), [, color] = KINDS.find(([to]) => k < to)
    bulbs.push({at: new V(TREE.x + Math.cos(a) * r, y - .03 * lot(), TREE.z + Math.sin(a) * r), color, power: .55 + .9 * lot()})
  }
  // Branches in rings that hang down a little, each lit by the bulbs around it.
  const at = [], tint = [], p = new V(), light = q => { let r = .0016, g = .0046, b = .0052; for (const o of bulbs) { const k = .00009 * o.power / (q.distanceToSquared(o.at) + .0009); r += o.color[0] * k * .42; g += o.color[1] * k * .95; b += o.color[2] * k * .55 } return [r, g, b] }
  for (let ring = 0; ring < 13; ring++) {
    const y = lerp(TREE.from, TREE.to - .1, ring / 12), r = round(y) * 1.04, high = .2, count = 34, rim = Array.from({length: count}, (_, i) => { const a = (i + lot() * .5) / count * Math.PI * 2, far = r * (i % 2 ? .74 : 1) * (.88 + .2 * lot()); return new V(TREE.x + Math.cos(a) * far, y - .05 * lot(), TREE.z + Math.sin(a) * far) })
    for (let i = 0; i < count; i++) for (const q of [p.set(TREE.x, y + high, TREE.z), rim[(i + 1) % count], rim[i]]) { at.push(q.x, q.y, q.z); tint.push(...light(q)) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); root.add(new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})))
  const glass = new T.MeshBasicMaterial(), balls = new T.InstancedMesh(new T.IcosahedronGeometry(.0078, 1), glass, n), when = new Float32Array(n)
  glass.onBeforeCompile = shader => { shader.uniforms.breath = breath; shader.vertexShader = 'uniform float breath;attribute float when;varying float vGlow;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=.78+.3*sin(breath*(.5+when*.9)+when*40.);'); shader.fragmentShader = 'varying float vGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb*=vGlow;') }
  bulbs.forEach((b, i) => { balls.setMatrixAt(i, m.makeTranslation(b.at)); balls.setColorAt(i, c.setRGB(...b.color).multiplyScalar(26 * b.power)); when[i] = lot() })
  balls.geometry.setAttribute('when', new T.InstancedBufferAttribute(when, 1)); balls.frustumCulled = false; root.add(balls)
  const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .022 : .055; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
  const top = new T.Mesh(new T.ShapeGeometry(star), new T.MeshBasicMaterial({color: new T.Color(9, 4.6, 1.5), side: T.DoubleSide})); top.position.set(TREE.x, TREE.to + .02, TREE.z); top.lookAt(0, .1, 0); root.add(top); return root
}

// Somebody left a light on in the hall.
function door() {
  const root = new T.Group(), {x, wide, high} = DOOR, y = WALL.floor + high / 2, z = WALL.far - .012, slit = new T.PlaneGeometry(wide, high, 3, 8), p = slit.attributes.position, tint = []
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / wide + .5, v = p.getY(i) / high + .5, k = (.5 + 2.5 * Math.exp(-(((v - .66) / .2) ** 2))) * (.35 + .9 * u); tint.push(k, k * .5, k * .17) }
  slit.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); const gap = new T.Mesh(slit, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})); gap.position.set(x, y, z)
  // The door itself stands in its own shade, and only its edge and the frame catch some of it.
  const leaf = new T.Group(); leaf.add(flat(.78, high, [.034, .044, .066], .39, 0, 0), flat(.035, high, [.3, .15, .05], .016, 0, .002), flat(.5, .62, [.018, .024, .037], .4, .5, .002), flat(.42, .54, [.03, .039, .058], .4, .5, .004), flat(.5, .78, [.018, .024, .037], .4, -.38, .002), flat(.42, .7, [.03, .039, .058], .4, -.38, .004)); leaf.position.set(x + wide / 2, y, z - .02); leaf.rotation.y = -.12
  root.add(gap, leaf, flat(.09, high + .09, [.11, .075, .052], x - wide / 2 - .045, y + .045, z - .004), flat(.09, high + .09, [.04, .052, .078], x + wide / 2 + .82, y + .045, z - .004), flat(1.1, .09, [.05, .055, .072], x + .41, WALL.floor + high + .045, z - .004)); return root
}

// It reads midnight, of course.
function fridge() {
  const root = new T.Group(), {z, wide, deep, high} = FRIDGE, steel = lit(new T.MeshStandardMaterial({color: 0x3a4048, metalness: .6, roughness: .42}), {still: true}), body = new T.Mesh(new T.BoxGeometry(deep, high, wide), steel); body.position.set(WALL.left + deep / 2, WALL.floor + high / 2, z); body.receiveShadow = true; root.add(body)
  const at = [], bar = (u, v, w, h) => { const x = WALL.left + deep + .003, q = [[u - w, v - h], [u + w, v - h], [u + w, v + h], [u - w, v + h]].map(([a, b]) => [x, .34 + b, z - a]); for (const k of [0, 1, 2, 0, 2, 3]) at.push(...q[k]) }
  for (const u of [-.066, -.028, .028, .066]) { for (const s of [-1, 1]) { bar(u, s * .024, .0105, .0027); for (const v of [-1, 1]) bar(u + s * .0125, v * .012, .0027, .0095) } } for (const v of [-.011, .011]) bar(0, v, .003, .003)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); root.add(new T.Mesh(g, new T.MeshBasicMaterial({color: new T.Color(.5, 9, 7.4), side: T.DoubleSide}))); return root
}

// A lamp the size of a thumb, for whoever comes down for a glass of water, and the light it leaves on the wall.
function lamp() {
  const root = new T.Group(), pool = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vQ;void main(){float d=length(vQ*vec2(1.25,1.)-vec2(0.,.05));gl_FragColor=vec4(vec3(1.,.44,.12)*.0042/(d*d+.012)*smoothstep(.5,.1,d),1.);}'}))
  pool.position.set(NIGHT.x, NIGHT.y, NIGHT.z); pool.position.x = WALL.right - .006; pool.rotation.y = -Math.PI / 2; const bulb = new T.Mesh(new T.CapsuleGeometry(.013, .03, 4, 10), new T.MeshBasicMaterial({color: new T.Color(11, 4.6, 1.2)})); bulb.position.set(NIGHT.x, NIGHT.y, NIGHT.z); root.add(pool, bulb); return root
}

// Somebody keeps fish, and leaves their lamp on at night.
function tank() {
  const root = new T.Group(), {x, y, z, wide, high, deep, turn} = TANK, dark = new T.MeshBasicMaterial({color: new T.Color(.004, .007, .009)}), box = (w, h, d, at, u = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), dark); m.position.set(u, at, 0); root.add(m) }
  const water = new T.ShaderMaterial({uniforms: {breath}, vertexShader: 'varying vec2 vQ;void main(){vQ=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float breath;varying vec2 vQ;
    float leaf(float at,float tall,float w){float sway=sin(breath*.7+at*9.+vQ.y*3.)*.02*vQ.y;return smoothstep(w,w*.4,abs(vQ.x-at-sway-.03*sin(vQ.y*7.+at*20.))/(1.-.75*vQ.y/tall))*smoothstep(tall,tall-.06,vQ.y);}
    float fish(vec2 at,float dir){vec2 d=(vQ-at)*vec2(1.73*dir,1.);float body=smoothstep(1.,.7,length(d/vec2(.062,.034))),tail=smoothstep(.05,.03,abs(d.x+.075))*smoothstep(0.,.012,.012+(-d.x-.045)*.7-abs(d.y));return max(body,tail);}
    void main(){float rays=.6+.4*sin(vQ.x*23.+sin(breath*.5+vQ.x*7.)*2.+vQ.y*2.)*sin(vQ.x*9.-breath*.35),up=vQ.y;
      vec3 c=mix(vec3(.004,.1,.13),vec3(.03,.62,.6),up*up)*(.7+.5*rays*up)+vec3(.5,1.6,1.5)*smoothstep(.93,.985,up);c+=vec3(.1,.12,.07)*smoothstep(.1,.02,up);
      float weed=max(max(leaf(.12,.78,.04),leaf(.2,.55,.045)),max(max(leaf(.79,.86,.045),leaf(.88,.62,.05)),leaf(.69,.4,.04)));c=mix(c,vec3(.006,.07,.03)*(1.+2.*up),weed*.9);c*=1.-.85*smoothstep(.075,.05,length((vQ-vec2(.44,.03))*vec2(1.1,1.)));
      float t=breath*.11,d1=cos(t)>0.?1.:-1.,d2=cos(t*.8+2.)>0.?1.:-1.;c=mix(c,vec3(1.7,.42,.06),fish(vec2(.5+.27*sin(t),.56+.05*sin(breath*.4)),d1));c=mix(c,vec3(1.5,.62,.16),fish(vec2(.48+.25*sin(t*.8+2.),.33+.04*sin(breath*.5+1.)),d2));
      gl_FragColor=vec4(c*.62,1.);}`})
  const front = new T.Mesh(new T.PlaneGeometry(wide, high), water), side = new T.Mesh(new T.PlaneGeometry(deep, high), water); front.position.set(0, y, deep / 2); side.position.set(wide / 2, y, 0); side.rotation.y = Math.PI / 2; root.add(front, side)
  box(wide + .02, .028, deep + .02, y + high / 2 + .012); box(wide + .02, .02, deep + .02, y - high / 2 - .008); box(wide + .5, .74, .4, y - high / 2 - .39); box(wide - .01, high, .01, y); for (const s of [-1, 1]) for (const f of [-1, 1]) { const m = new T.Mesh(new T.BoxGeometry(.008, high, .008), dark); m.position.set(s * wide / 2, y, f * deep / 2); root.add(m) }
  root.position.set(x, 0, z); root.rotation.y = turn
  return root
}

// A star of folded paper with a bulb in it: every other fold turns away from the light.
function star() {
  const {x, y, z, size} = STAR, at = [], tint = [], n = 9, put = (r, a, d, k) => { at.push(Math.cos(a) * r, Math.sin(a) * r, d); tint.push(4.6 * k, (.62 + .5 * k) * k * 1.5, .16 * k * k) }
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = Math.PI / 2 + i / n * Math.PI * 2, k = s > 0 ? 1 : .5; put(0, 0, size * .3, 1.15 * k); put(size * (i % 2 ? .82 : 1), a, 0, .3 * k); put(size * .42, a + s * Math.PI / n, size * .08, .8 * k) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  const m = new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide})), root = new T.Group(); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 - .15; root.add(m, Object.assign(flat(.004, 1.2, [.02, .012, .01], x, y + size + .6, z, Math.PI / 2))); return root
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

export function createFar(scene) { const root = new T.Group(); root.name = 'far'; root.add(tree(), door(), fridge(), lamp(), tank(), star(), outside()); scene.add(root); return root }
