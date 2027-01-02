// What a day of meals leaves on a table: crumbs, flakes off the croissant, spilled sugar. At one inch tall it is gravel, roof tiles and ice.
import * as T from 'three'
import {lit} from './light.js'
import {SHADE} from './lens.js'
const V = T.Vector3
let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }, between = (a, b) => a + (b - a) * rnd()
// Everything comes twice: as it looks, and with a few corners only, which is all that its shadow needs.
function lump() { // no two bites are alike
  const k = [between(.6, 1.2), between(.45, .9), between(.6, 1.2)], o = [rnd() * 9, rnd() * 9, rnd() * 9]; return [4, 1].map(fine => { const g = new T.IcosahedronGeometry(1, fine), p = g.attributes.position, v = new V()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = 1 + .22 * Math.sin(v.x * 2.6 + o[0]) * Math.sin(v.y * 3.1 + o[1]) + .13 * Math.sin(v.z * 6.3 + o[2]) * Math.sin(v.x * 5.2 + o[1]) + .06 * Math.sin(v.y * 13 + o[0]) * Math.sin(v.z * 11 + o[2]); p.setXYZ(i, v.x * w * k[0], v.y * w * k[1], v.z * w * k[2]) }
  g.computeVertexNormals(); return g })
}
function flake() { // a scale of crust, curled up at the edges
  const o = [rnd() * 9, rnd() * 9]; return [[7, 40], [2, 20]].map(([rings, n]) => { const g = new T.BufferGeometry(), p = [], uv = [], index = []
  for (let r = 0; r <= rings; r++) for (let a = 0; a < n; a++) { const t = a / n * 6.2832, edge = .74 + .17 * Math.sin(t * 2 + o[0]) + .1 * Math.sin(t * 5 + o[1]) + .05 * Math.sin(t * 11 + o[0]), d = r / rings * edge, x = Math.cos(t) * d, z = Math.sin(t) * d * .72; p.push(x, .34 * x * x + .12 * z * z + .035 * Math.sin(x * 9 + o[1]) * Math.sin(z * 7 + o[0]), z); uv.push(x, z) }
  for (let r = 0; r < rings; r++) for (let a = 0; a < n; a++) { const b = (a + 1) % n, i = r * n + a, j = r * n + b; index.push(i, j, i + n, j, j + n, i + n) }
  g.setIndex(index); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g })
}
// spots: x, z, how far around, how many
const CRUMBS = [[-.075, .255, .1, 80], [-.3, .02, .16, 46], [.27, .2, .12, 46], [.02, -.3, .16, 40], [-.44, .17, .08, 26], [.05, .07, .14, 40]]
const FLAKES = [[-.075, .235, .1, 22], [-.13, .13, .12, 14], [.09, .13, .1, 9], [-.36, .1, .09, 6]], SUGAR = [[.3, .055, .045, 150], [-.345, -.062, .034, 110], [.02, -.3, .03, 60], [.408, .15, .03, 50], [-.24, .1, .07, 60]]
const REACH = .28, REACH2 = REACH * REACH // metres. Further from the flame than this a crumb throws no shadow anybody could see

// O(N) in-place partition placing every item with squared XZ distance < reachSq into [0, near).
// Returns {near, changed} so callers only upload VBOs when REACH membership actually changes.
export function partitionNear(set, fx, fz, reachSq = REACH2, prevNear = 0) {
  const len = set.length
  let changed = false
  for (let i = 0; i < prevNear; i++) {
    const e = set[i][0].elements, dx = e[12] - fx, dz = e[14] - fz
    if (dx * dx + dz * dz >= reachSq) { changed = true; break }
  }
  if (!changed) {
    for (let i = prevNear; i < len; i++) {
      const e = set[i][0].elements, dx = e[12] - fx, dz = e[14] - fz
      if (dx * dx + dz * dz < reachSq) { changed = true; break }
    }
  }
  if (!changed) return {near: prevNear, changed: false}
  let lo = 0, hi = len - 1
  while (lo <= hi) {
    const eLo = set[lo][0].elements, dxLo = eLo[12] - fx, dzLo = eLo[14] - fz
    if (dxLo * dxLo + dzLo * dzLo < reachSq) { lo++; continue }
    const eHi = set[hi][0].elements, dxHi = eHi[12] - fx, dzHi = eHi[14] - fz
    if (dxHi * dxHi + dzHi * dzHi >= reachSq) { hi--; continue }
    const tmp = set[lo]; set[lo] = set[hi]; set[hi] = tmp
    lo++; hi--
  }
  return {near: lo, changed: true}
}

export function createLitter(scene, bvh) {
  const strewn = [], ray = new T.Ray(new V(), new V(0, -1, 0)), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new V(), p = new V(), color = new T.Color()
  const free = (x, z) => { ray.origin.set(x, .03, z); const h = bvh.raycastFirst(ray, T.DoubleSide); return h && h.point.y < .0012 && Math.abs(x) < .84 && Math.abs(z) < .46 }
  const lay = ({mesh, set}) => { set.forEach(([matrix, c], j) => { mesh.setMatrixAt(j, matrix); mesh.setColorAt(j, c) }); mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true }
  function strew(shapes, material, spots, place) {
    const sets = shapes.map(() => []); let k = 0
    for (const [cx, cz, wide, n] of spots) for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, d = wide * rnd() ** .7, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (free(x, z)) sets[k++ % shapes.length].push(place(x, z)) }
    shapes.forEach(([g, plain], i) => {
      const set = sets[i], mesh = new T.InstancedMesh(g, material, set.length), shade = new T.InstancedMesh(plain, material, set.length), one = {mesh, set, near: 0}; strewn.push(one); lay(one); shade.instanceMatrix = mesh.instanceMatrix
      mesh.receiveShadow = shade.castShadow = true; shade.layers.set(SHADE); for (const o of [mesh, shade]) { o.computeBoundingSphere(); o.name = 'litter'; scene.add(o); o.updateMatrixWorld(true); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false }
      shade.onBeforeShadow = (renderer, object, camera, sun) => { if (sun.isPerspectiveCamera) shade.count = one.near }; shade.onAfterShadow = () => { shade.count = set.length }
    })
  }
  const bread = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .88})), crust = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .46, side: T.DoubleSide})), sweet = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .16}))
  strew(Array.from({length: 4}, lump), bread, CRUMBS, (x, z) => { const r = .00035 + .0021 * rnd() ** 3.4; return [new T.Matrix4().compose(p.set(x, r * .5, z), q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), s.setScalar(r)), color.setRGB(.52, .3, .115).lerp(new T.Color(.2, .085, .025), rnd() * .8).clone()] })
  strew(Array.from({length: 4}, flake), crust, FLAKES, (x, z) => { const r = between(.0022, .0058), over = rnd() < .3; return [new T.Matrix4().compose(p.set(x, over ? r * .3 : .0002, z), q.setFromEuler(e.set((over ? Math.PI : 0) + between(-.2, .2), rnd() * 6, between(-.16, .16), 'YXZ')), s.set(r, r * between(.7, 1.4), r)), color.setRGB(.5, .235, .07).lerp(new T.Color(.19, .07, .018), rnd() * .7).clone()] })
  const cube = new T.BoxGeometry(1, 1, 1); strew([[cube, cube]], sweet, SUGAR, (x, z) => { const r = between(.00028, .0006); return [new T.Matrix4().compose(p.set(x, r * .5, z), q.setFromEuler(e.set(rnd() < .7 ? 0 : rnd(), rnd() * 6, 0)), s.set(r, r * between(.7, 1), r * between(.8, 1.3))), color.setRGB(.86, .87, .9).clone()] })
  // The flame draws its shadows into six pictures. So whatever lies near it comes first in the row, and only that much of the row is drawn there.
  const last = new V(9, 9, 9)
  return flame => {
    if (last.distanceToSquared(flame) < .0004) return
    last.copy(flame)
    const fx = flame.x, fz = flame.z
    for (let i = 0; i < strewn.length; i++) {
      const one = strewn[i], res = partitionNear(one.set, fx, fz, REACH2, one.near)
      if (!res.changed) continue
      one.near = res.near
      lay(one)
    }
  }
}
