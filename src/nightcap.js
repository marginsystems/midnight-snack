// It is the middle of the night, so whoever is up wears a nightcap: knitted, with a brim and a bobble of real strands.
// Its tip hangs on a few links that swing behind whatever the head does. All sizes are those of a grown person.
import * as T from 'three'
import {lit} from './light.js'
import {ACTORS} from './lens.js'
import {furMesh, grow} from './hair.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {lerp} = T.MathUtils
export const FLEECE = REMIX.player.woolColor // white wool. Any paler and it burns out beside the match
// From the brim up to where the tip starts to hang: height, how far to the side and back, how wide and how deep, how much lower at the back.
const RINGS = [[1.742, 0, -.008, .087, .107, .3], [1.776, .001, -.01, .087, .105, .2], [1.806, .004, -.014, .077, .092, .1], [1.834, .011, -.022, .062, .072, 0]]
const TOP = [.03, 1.874, -.044], LINK = .066, LINKS = 5, WIDE = [.053, .047, .04, .031, .022], ROUND = 22, BETWEEN = 3, BOBBLE = .037
// What the tip must not hang into: the head, and the shoulders. from, to, how thick. The first moves with the head, the second with the chest.
const HEAD = [[0, 1.7, .01], [0, 1.735, -.02], .108], SHOULDERS = [[-.16, 1.49, -.045], [.16, 1.49, -.045], .125]

const KEPT = .115 // of the wool that is laid anew for every picture, so many strands throw a shadow in the light of a flame
// Most of what a flame lights is on one or two of its six sides, so everything says where it is: round this point, no further than that.
const within = (mesh, at, r) => { mesh.boundingSphere = new T.Sphere(at, r); mesh.frustumCulled = true }

let seed = 5; const lot = () => (seed = seed * 16807 % 2147483647) / 2147483647
const ball = v => { const y = lot() * 2 - 1, a = lot() * Math.PI * 2, r = Math.sqrt(1 - y * y); return v.set(Math.cos(a) * r, y, Math.sin(a) * r) }
const tint = (o, pale = 1) => { const k = (.86 + .22 * lot()) * pale; o.tint.setRGB(FLEECE[0] * k, FLEECE[1] * k, FLEECE[2] * k) }

// The same wool along the edge of a cloth that never stands still: every strand knows between which threads it grows.
// edges: {a, b, c, d, long}: two points on the edge, the two beside them further in, and how far apart those on the edge are.
export function createHem(scene, edges, size) {
  const strands = edges.flatMap(e => Array.from({length: Math.round(e.long * 1500)}, () => ({e, along: lot(), deep: lot() * .62, side: lot() < .5 ? -1 : 1, x: lot() - .5, y: lot() - .5, z: lot() - .5})))
  const wool = grow(strands.length, (i, o) => { o.root.set(i, 0, 0); tint(o, 1.6); o.length = (.02 + .018 * lot()) * size; o.width = (.0042 + .002 * lot()) * size }, lot), {root, normalDir, lean} = wool.attributes
  const order = Array.from(strands, (_, k) => strands[root.getX(k)]), mesh = furMesh(wool), A = new V(), B = new V(), C = new V(), D = new V(), E = new V(), O = new V(), N = new V(), F = new Float32Array(edges.length * 21)
  // Nine thousand strands are laid for every picture, so what never changes is worked out once, and everything lies in plain rows of numbers.
  const own = new Float32Array(order.flatMap(({e, along, deep, side, x, y, z}) => { const out = .85 - deep, k = 1 / Math.hypot(1, out); return [edges.indexOf(e) * 21, along, deep, side * .003 * size, side * k, out * k, .35 + x, y * 1.3, side * .2 + z] }))
  for (const o of [root, normalDir, lean]) o.setUsage(T.DynamicDrawUsage); mesh.layers.enable(ACTORS); mesh.userData.kept = KEPT
  const mid_ = new V(); within(mesh, mid_, .7 * size); scene.add(mesh)
  return {mesh, update(at) {
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9
    edges.forEach((e, i) => {
      A.fromArray(at, e.a * 3); B.fromArray(at, e.b * 3); C.fromArray(at, e.c * 3); D.fromArray(at, e.d * 3)
      if (A.x < minX) minX = A.x; if (A.y < minY) minY = A.y; if (A.z < minZ) minZ = A.z
      if (A.x > maxX) maxX = A.x; if (A.y > maxY) maxY = A.y; if (A.z > maxZ) maxZ = A.z
      if (B.x < minX) minX = B.x; if (B.y < minY) minY = B.y; if (B.z < minZ) minZ = B.z
      if (B.x > maxX) maxX = B.x; if (B.y > maxY) maxY = B.y; if (B.z > maxZ) maxZ = B.z
      E.subVectors(B, A).normalize(); O.addVectors(A, B).sub(C).sub(D).normalize(); N.crossVectors(E, O).normalize(); [A, B, C, D, E, O, N].forEach((v, k) => v.toArray(F, i * 21 + k * 3))
    })
    mid_.set((minX + maxX) * .5, (minY + maxY) * .5, (minZ + maxZ) * .5)
    mesh.boundingSphere.radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * .5 + .045 * size
    const r = root.array, n = normalDir.array, l = lean.array
    for (let q = 0, k = 0; q < r.length; q += 3, k += 9) for (let i = 0, f = own[k], u = own[k + 1], deep = own[k + 2]; i < 3; i++, f++) {
      const on = F[f] + (F[f + 3] - F[f]) * u, further = F[f + 6] + (F[f + 9] - F[f + 6]) * u, E = F[f + 12], O = F[f + 15], N = F[f + 18]
      r[q + i] = on + (further - on) * deep + N * own[k + 3]; n[q + i] = N * own[k + 4] + O * own[k + 5]; l[q + i] = O * own[k + 6] + E * own[k + 7] + N * own[k + 8]
    }
    root.needsUpdate = normalDir.needsUpdate = lean.needsUpdate = true
  }}
}

// And a collar of it, a thick soft roll round the shoulders, on the seam where the cape hangs. It goes where the shoulders go, so it is laid anew for every picture.
export function createCollar(scene, size) {
  const M = 30, SIDES = 9, ring = Array.from({length: M}, (_, m) => ({c: Math.cos(m / M * Math.PI * 2), s: Math.sin(m / M * Math.PI * 2), P: new V(), T: new V(), N: new V(), B: new V()})), round = Array.from({length: SIDES}, (_, i) => [Math.cos(i / SIDES * Math.PI * 2), Math.sin(i / SIDES * Math.PI * 2)])
  for (const o of ring) o.thick = lerp(.034, .05, .5 + .5 * o.s) * size // `s` is 1 at the nape and -1 under the chin
  const strands = Array.from({length: 4200}, () => { const at = lot() * M, a = lot() * Math.PI * 2; return {m: Math.floor(at), along: at % 1, c: Math.cos(a), s: Math.sin(a), x: lot() - .5, y: lot() - .5, z: lot() - .5} })
  const wool = grow(strands.length, (i, o) => { o.root.set(i, 0, 0); tint(o, 1.15); o.length = (.03 + .024 * lot()) * size; o.width = (.0044 + .002 * lot()) * size }, lot), {root, normalDir, lean} = wool.attributes, F = new Float32Array((M + 1) * 13), high = [0, 0, 0], own = new Float32Array(Array.from(strands, (_, k) => strands[root.getX(k)]).flatMap(({m, along, c, s, x, y, z}) => [m * 13, along, c, s, .3 + x, y * 1.3, z]))
  const core = new T.BufferGeometry(), at = new T.BufferAttribute(new Float32Array(M * SIDES * 3), 3), out = new T.BufferAttribute(new Float32Array(M * SIDES * 3), 3), index = []; for (let m = 0; m < M; m++) for (let i = 0; i < SIDES; i++) { const a = m * SIDES + i, b = m * SIDES + (i + 1) % SIDES, c = (m + 1) % M * SIDES + i, d = (m + 1) % M * SIDES + (i + 1) % SIDES; index.push(a, b, c, c, b, d) }
  core.setAttribute('position', at.setUsage(T.DynamicDrawUsage)); core.setAttribute('normal', out.setUsage(T.DynamicDrawUsage)); core.setIndex(index); for (const o of [root, normalDir, lean]) o.setUsage(T.DynamicDrawUsage)
  const fur = furMesh(wool), body = new T.Mesh(core, lit(new T.MeshStandardMaterial({color: new T.Color(...FLEECE).multiplyScalar(.55), roughness: 1}), {bounceScale: 1.3, spill: .5, edge: 1.4})), mid_ = new V(), n = new V(); body.castShadow = body.receiveShadow = true
  fur.userData.kept = KEPT; for (const o of [fur, body]) { within(o, mid_, .34 * size); o.layers.enable(ACTORS); scene.add(o) }
  return {meshes: [fur, body], update(mid, across, up, back) {
    for (const o of ring) o.P.copy(mid).addScaledVector(across, o.c * .47).addScaledVector(up, (.06 + (o.s > 0 ? .012 : -.07) * (1 - o.c * o.c)) * size).addScaledVector(back, (.03 + (o.s > 0 ? .115 : .165) * o.s) * size)
    mid_.set(0, 0, 0); for (const o of ring) mid_.addScaledVector(o.P, 1 / M)
    ring.forEach((o, m) => { o.T.subVectors(ring[(m + 1) % M].P, ring[(m + M - 1) % M].P).normalize(); o.N.subVectors(o.P, mid_); o.N.addScaledVector(o.T, -o.N.dot(o.T)).normalize(); o.B.crossVectors(o.T, o.N); round.forEach(([c, s], i) => { const k = m * SIDES + i; n.copy(o.N).multiplyScalar(c).addScaledVector(o.B, s); out.setXYZ(k, n.x, n.y, n.z); at.setXYZ(k, o.P.x + n.x * o.thick, o.P.y + n.y * o.thick, o.P.z + n.z * o.thick) }) })
    const r = root.array, d = normalDir.array, l = lean.array; up.toArray(high); ring.forEach((o, m) => { o.P.toArray(F, m * 13); o.T.toArray(F, m * 13 + 3); o.N.toArray(F, m * 13 + 6); o.B.toArray(F, m * 13 + 9); F[m * 13 + 12] = o.thick * .86 }); F.copyWithin(M * 13, 0, 13)
    for (let q = 0, k = 0; q < r.length; q += 3, k += 7) {
      const m = own[k], u = own[k + 1], c = own[k + 2], s = own[k + 3], thick = F[m + 12] + (F[m + 25] - F[m + 12]) * u
      for (let i = 0, f = m; i < 3; i++, f++) { const P = F[f] + (F[f + 13] - F[f]) * u, N = F[f + 6] + (F[f + 19] - F[f + 6]) * u, B = F[f + 9] + (F[f + 22] - F[f + 9]) * u, w = N * c + B * s; r[q + i] = P + w * thick; d[q + i] = w; l[q + i] = F[f + 3] * own[k + 5] + N * own[k + 4] + B * own[k + 6] - high[i] * .22 }
    }
    at.needsUpdate = out.needsUpdate = root.needsUpdate = normalDir.needsUpdate = lean.needsUpdate = true
  }}
}

function knitted() {
  const m = lit(new T.MeshStandardMaterial({color: new T.Color(...REMIX.player.nightcapColor), roughness: .85}), {bounceScale: 1.35, spill: .5, edge: 2.4}), before = m.onBeforeCompile
  m.defines = {...m.defines, USE_UV: ''}
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.fragmentShader = 'float relief = 0.;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { // Row upon row of stitches, each a small V.
        vec2 w = vUv * vec2(30., 1.); float half1 = abs(fract(w.x) - .5) * 2., row = fract(w.y + half1 * .62), far = 1. - smoothstep(.35, 1.2, length(fwidth(w)));
        float yarn = sqrt(max(0., 1. - pow(row * 2. - 1., 2.))) * (1. - pow(abs(half1 * 2. - 1.), 3.) * .8);
        relief = yarn * .055 * far; diffuseColor.rgb *= mix(.8, .3 + .95 * yarn, far * .85); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        normal = normalize(abs(det) * normal + sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * .001); }`)
  }
  m.customProgramCacheKey = () => 'knitted'; return m
}

export function createNightcap(scene, {head, chest, skeleton}, size) {
  const rest = b => skeleton.boneInverses[skeleton.bones.indexOf(b)], M = new T.Matrix4(), C = new T.Matrix4()
  const own = (o, at, r) => { o.traverse(m => { m.layers.enable(ACTORS); if (m.isMesh) { m.castShadow = m.receiveShadow = true; within(m, at, r) } }); scene.add(o); return o }

  // The brim: a roll round the head, and wool standing off it on all sides but the inner one.
  const [y0, , z0, wide, deep, tilt] = RINGS[0], thick = .015, edge = (a, out) => out.set(Math.cos(a) * wide, 0, Math.sin(a) * deep).setY(Math.sin(a) * deep * tilt).add(new V(0, y0, z0))
  const roll = new T.Curve(); roll.getPoint = (t, out = new V()) => edge(t * Math.PI * 2, out)
  const fleece = lit(new T.MeshStandardMaterial({color: new T.Color(...FLEECE).multiplyScalar(.55), roughness: 1}), {bounceScale: 1.3, spill: .5, edge: 1.4}), a = new V(), b = new V(), c = new V(), d = new V()
  const wool = grow(3000, (i, o) => {
    const at = lot() * Math.PI * 2, turn = lot() * Math.PI * 2; edge(at, a); b.set(Math.cos(at) / wide, 0, Math.sin(at) / deep).normalize(); c.set(0, 1, 0)
    o.normal.copy(b).multiplyScalar(Math.cos(turn)).addScaledVector(c, Math.sin(turn)); if (o.normal.dot(b) < -.35) return false
    o.root.copy(a).addScaledVector(o.normal, thick * .8); o.lean.copy(ball(d)).multiplyScalar(.75).addScaledVector(c, -.12); tint(o); o.length = .02 + .017 * lot(); o.width = .0042 + .002 * lot()
  }, lot)
  const brim = own(new T.Group().add(new T.Mesh(new T.TubeGeometry(roll, 40, thick, 8, true), fleece), furMesh(wool)), new V(0, y0, z0), .19); brim.matrixAutoUpdate = false

  // The bobble: a ball of the same wool.
  const puffed = grow(2600, (i, o) => { ball(o.normal); o.root.copy(o.normal).multiplyScalar(BOBBLE * .85); o.lean.copy(ball(d)).multiplyScalar(.5); tint(o); o.length = .034 + .016 * lot(); o.width = .0046 + .002 * lot() }, lot)
  const bobble = own(new T.Group().add(new T.Mesh(new T.IcosahedronGeometry(BOBBLE, 2), fleece), furMesh(puffed)), new V(), .1); bobble.scale.setScalar(size)

  // The cap itself, drawn anew for every picture. V counts rows of stitches.
  const hang = (LINKS - 1) * BETWEEN + 1, rows = RINGS.length + hang, n = rows * (ROUND + 1), at = new Float32Array(n * 3), uv = [], index = []; let long = 0
  for (let k = 0; k < rows; k++) { if (k) long += (k < RINGS.length ? .032 : LINK / BETWEEN) / .0145; for (let i = 0; i <= ROUND; i++) { uv.push(i / ROUND, long); if (k < rows - 1 && i < ROUND) { const q = k * (ROUND + 1) + i, up = q + ROUND + 1; index.push(q, up, q + 1, q + 1, up, up + 1) } } }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(index)
  const middle = new V(), cap = own(new T.Mesh(geo, knitted()), middle, .4 * size)

  const link = Array.from({length: LINKS + 1}, () => new V()), was = link.map(() => new V()), root = new V(), last = new V(), go = new V(), pace = new V(), step = new V(), seg = new T.Line3(), hit = new V(), X = new V(), Y = new V(), Z = new V(), p = new V(), tip = new V(), curve = new T.CatmullRomCurve3(link.map(v => v)); curve.curveType = 'centripetal'
  const tail = new T.Object3D(); tail.matrixAutoUpdate = tail.matrixWorldAutoUpdate = false
  const from = new V(), to = new V(), G = 9.81 * size; let first = true
  function keepOff(v, [one, two, r], by) { from.fromArray(one).applyMatrix4(by); to.fromArray(two).applyMatrix4(by); seg.start.copy(from); seg.end.copy(to); seg.closestPointToPoint(v, true, hit); p.subVectors(v, hit); const d = p.length(), least = r * size; if (d < least && d > 1e-9) v.copy(hit).addScaledVector(p, least / d) }
  function ring(k, center, x, z, rx, rz, low, up) {
    for (let i = 0; i <= ROUND; i++) {
      // Wool is soft: it sags into a few creases, more of them the nearer to the tip.
      const a = i / ROUND * Math.PI * 2, crease = 1 + (k < 2 ? 0 : .05 * Math.sin(a * 3 + k * 1.9) + .035 * Math.sin(a * 5 - k * 2.7)), c = Math.cos(a) * rx * crease, s = Math.sin(a) * rz * crease
      p.copy(center).addScaledVector(x, c).addScaledVector(z, s).addScaledVector(up, s * low).toArray(at, (k * (ROUND + 1) + i) * 3)
    }
  }
  return {
    meshes: [cap, brim, bobble], solid: {on: tail, a: new V(0, -.5, 0), b: new V(0, .5, 0), r: 1.5}, reset() { first = true },
    update(dt) {
      M.multiplyMatrices(head.matrixWorld, rest(head)); C.multiplyMatrices(chest.matrixWorld, rest(chest)); brim.matrix.copy(M); brim.matrixWorldNeedsUpdate = true
      root.fromArray(RINGS[3]).set(RINGS[3][1], RINGS[3][0], RINGS[3][2]).applyMatrix4(M); tip.fromArray(TOP).applyMatrix4(M)
      if (first) { first = false; last.copy(root); pace.set(0, 0, 0); link.forEach((v, i) => { v.fromArray(TOP).add(p.set(.03 * (i - 1), i < 2 ? 0 : -.045 * (i - 1.6), -.035 * (i - 1))).applyMatrix4(M); was[i].copy(v) }) }
      const steps = Math.max(1, Math.round(dt / .0085)), h = dt / steps, keep = Math.exp(-h * 3.2); step.subVectors(root, last).divideScalar(Math.max(dt, 1e-5)); pace.lerp(step, 1 - Math.exp(-dt / .3)); go.copy(pace).multiplyScalar(.42).addScaledVector(step.sub(pace), .86).multiplyScalar(h)
      if (dt < .001) { p.subVectors(root, last); for (let i = 2; i <= LINKS; i++) { link[i].add(p); was[i].add(p) } link[0].copy(root); link[1].copy(tip) } // time stands still, so nothing swings
      else for (let t = 0; t < steps; t++) {
        for (let i = 2; i <= LINKS; i++) { link[i].add(go); was[i].add(go); p.subVectors(link[i], was[i]).multiplyScalar(keep); was[i].copy(link[i]); link[i].add(p); link[i].y -= G * h * h * 1.15 }
        link[0].copy(root); link[1].copy(tip)
        for (let round = 0; round < 6; round++) {
          for (let i = 1; i < LINKS; i++) { p.subVectors(link[i + 1], link[i]); const d = p.length() || 1e-9, off = (d - LINK * size) / d; if (i > 1) { link[i].addScaledVector(p, off * .5); link[i + 1].addScaledVector(p, -off * .5) } else link[i + 1].addScaledVector(p, -off) }
          // It bends, but it does not fold.
          for (let i = 0; i < LINKS - 1; i++) { p.subVectors(link[i + 2], link[i]); const d = p.length() || 1e-9, least = LINK * size * 1.5; if (d < least) { const off = (least - d) / d * .5; if (i > 1) link[i].addScaledVector(p, -off * .5); link[i + 2].addScaledVector(p, off * (i > 1 ? .5 : 1)) } }
          for (let i = 2; i <= LINKS; i++) { keepOff(link[i], HEAD, M); keepOff(link[i], SHOULDERS, C) }
        }
      }
      last.copy(root); middle.copy(link[2])
      // From the head on, one ring after the other, each turned as little as it can be from the one before.
      X.setFromMatrixColumn(M, 0).divideScalar(size); Y.setFromMatrixColumn(M, 1).divideScalar(size); Z.setFromMatrixColumn(M, 2).divideScalar(size)
      RINGS.forEach(([y, x, z, rx, rz, low], k) => ring(k, hit.set(x, y, z).applyMatrix4(M), X, Z, rx * size, rz * size, low, Y))
      for (let k = 0; k < hang; k++) {
        const t = (1 + k / BETWEEN) / LINKS; curve.getPoint(t, hit); curve.getTangent(t, Y); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y)
        const q = k / BETWEEN, i = Math.min(WIDE.length - 2, Math.floor(q)), r = lerp(WIDE[i], WIDE[i + 1], q - i) * size; ring(RINGS.length + k, hit, X, Z, r, r, 0, Y)
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals()
      const N = geo.attributes.normal; for (let k = 0; k < rows; k++) { const q = k * (ROUND + 1), e = q + ROUND; a.fromBufferAttribute(N, q).add(b.fromBufferAttribute(N, e)).normalize(); N.setXYZ(q, a.x, a.y, a.z); N.setXYZ(e, a.x, a.y, a.z) }
      const end = link[LINKS]; bobble.position.copy(end).addScaledVector(Y, BOBBLE * .75 * size); bobble.quaternion.setFromRotationMatrix(C.makeBasis(X, Y, Z))
      // One stick from the crown to the bobble, so that the picture knows how it moved.
      a.subVectors(bobble.position, tip); b.crossVectors(a, X).normalize(); c.crossVectors(b, a).normalize(); tail.matrixWorld.makeBasis(c, a, b).setPosition(d.addVectors(bobble.position, tip).multiplyScalar(.5))
    }
  }
}
