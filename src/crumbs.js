// What a day of meals leaves on a table: crumbs, flakes off the croissant, spilled sugar. At one inch tall it is gravel, roof tiles and ice.
import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3
let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }, between = (a, b) => a + (b - a) * rnd()
function lump() { // no two bites are alike
  const g = new T.IcosahedronGeometry(1, 4), p = g.attributes.position, v = new V(), k = [between(.6, 1.2), between(.45, .9), between(.6, 1.2)], o = [rnd() * 9, rnd() * 9, rnd() * 9]
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = 1 + .22 * Math.sin(v.x * 2.6 + o[0]) * Math.sin(v.y * 3.1 + o[1]) + .13 * Math.sin(v.z * 6.3 + o[2]) * Math.sin(v.x * 5.2 + o[1]) + .06 * Math.sin(v.y * 13 + o[0]) * Math.sin(v.z * 11 + o[2]); p.setXYZ(i, v.x * w * k[0], v.y * w * k[1], v.z * w * k[2]) }
  g.computeVertexNormals(); return g
}
function flake() { // a scale of crust, curled up at the edges
  const g = new T.BufferGeometry(), rings = 7, n = 40, p = [], uv = [], index = [], o = [rnd() * 9, rnd() * 9]
  for (let r = 0; r <= rings; r++) for (let a = 0; a < n; a++) { const t = a / n * 6.2832, edge = .74 + .17 * Math.sin(t * 2 + o[0]) + .1 * Math.sin(t * 5 + o[1]) + .05 * Math.sin(t * 11 + o[0]), d = r / rings * edge, x = Math.cos(t) * d, z = Math.sin(t) * d * .72; p.push(x, .34 * x * x + .12 * z * z + .035 * Math.sin(x * 9 + o[1]) * Math.sin(z * 7 + o[0]), z); uv.push(x, z) }
  for (let r = 0; r < rings; r++) for (let a = 0; a < n; a++) { const b = (a + 1) % n, i = r * n + a, j = r * n + b; index.push(i, j, i + n, j, j + n, i + n) }
  g.setIndex(index); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
// spots: x, z, how far around, how many
const CRUMBS = [[-.075, .255, .1, 80], [-.3, .02, .16, 46], [.27, .2, .12, 46], [.02, -.3, .16, 40], [-.44, .17, .08, 26], [.05, .07, .14, 40]]
const FLAKES = [[-.075, .235, .1, 22], [-.13, .13, .12, 14], [.09, .13, .1, 9], [-.36, .1, .09, 6]], SUGAR = [[.3, .055, .045, 150], [-.345, -.062, .034, 110], [.02, -.3, .03, 60], [.408, .15, .03, 50], [-.24, .1, .07, 60]]
export function createLitter(scene, bvh) {
  const ray = new T.Ray(new V(), new V(0, -1, 0)), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new V(), p = new V(), color = new T.Color()
  const free = (x, z) => { ray.origin.set(x, .03, z); const h = bvh.raycastFirst(ray, T.DoubleSide); return h && h.point.y < .0012 && Math.abs(x) < .84 && Math.abs(z) < .46 }
  function strew(shapes, material, spots, place) {
    const sets = shapes.map(() => []); let k = 0
    for (const [cx, cz, wide, n] of spots) for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, d = wide * rnd() ** .7, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (free(x, z)) sets[k++ % shapes.length].push(place(x, z)) }
    shapes.forEach((g, i) => { const mesh = new T.InstancedMesh(g, material, sets[i].length); sets[i].forEach(([matrix, c], j) => { mesh.setMatrixAt(j, matrix); mesh.setColorAt(j, c) }); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.name = 'litter'; scene.add(mesh) })
  }
  const bread = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .88})), crust = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .46, side: T.DoubleSide})), sweet = lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .16}))
  strew(Array.from({length: 4}, lump), bread, CRUMBS, (x, z) => { const r = .00035 + .0021 * rnd() ** 3.4; return [new T.Matrix4().compose(p.set(x, r * .5, z), q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), s.setScalar(r)), color.setRGB(.52, .3, .115).lerp(new T.Color(.2, .085, .025), rnd() * .8).clone()] })
  strew(Array.from({length: 4}, flake), crust, FLAKES, (x, z) => { const r = between(.0022, .0058), over = rnd() < .3; return [new T.Matrix4().compose(p.set(x, over ? r * .3 : .0002, z), q.setFromEuler(e.set((over ? Math.PI : 0) + between(-.2, .2), rnd() * 6, between(-.16, .16), 'YXZ')), s.set(r, r * between(.7, 1.4), r)), color.setRGB(.5, .235, .07).lerp(new T.Color(.19, .07, .018), rnd() * .7).clone()] })
  strew([new T.BoxGeometry(1, 1, 1)], sweet, SUGAR, (x, z) => { const r = between(.00028, .0006); return [new T.Matrix4().compose(p.set(x, r * .5, z), q.setFromEuler(e.set(rnd() < .7 ? 0 : rnd(), rnd() * 6, 0)), s.set(r, r * between(.7, 1), r * between(.8, 1.3))), color.setRGB(.86, .87, .9).clone()] })
}
