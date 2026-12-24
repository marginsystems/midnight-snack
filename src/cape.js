// The cape: a cloth of points held together by threads, hung from the shoulders. It swings, drags in a run and lets the fire shine through.
import * as T from 'three'
import {lit} from './light.js'
import {ACTORS} from './lens.js'
import {FLEECE, createCollar, createHem} from './nightcap.js'
import {REMIX} from './remix.config.js'
const V = T.Vector3, {lerp} = T.MathUtils, W = 13, H = 17, n = W * H, ALONG = .62, JERK = .88
export function createCape(scene, {left, right, neck, chest, pelvis, legs, arms}, size) {
  const at = new Float32Array(n * 3), was = new Float32Array(n * 3), uv = [], index = [], threads = [], LONG = 1.14 * size, TOP = .43 * size, WIDE = 1.02 * size, STEP = LONG / (H - 1), G = 9.81 * size
  const wide = j => lerp(TOP, WIDE, (j / (H - 1)) ** .75) / (W - 1), id = (i, j) => j * W + i
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    uv.push(i / (W - 1), j / (H - 1)); const k = id(i, j)
    if (i < W - 1) threads.push([k, k + 1, wide(j), .8]); if (j < H - 1) threads.push([k, k + W, STEP, 1]); if (i < W - 1 && j < H - 1) { threads.push([k, k + W + 1, Math.hypot(STEP, wide(j)), .35], [k + 1, k + W, Math.hypot(STEP, wide(j)), .35]); index.push(k, k + W, k + 1, k + 1, k + W, k + W + 1) }
    if (i < W - 2) threads.push([k, k + 2, wide(j) * 2, .12]); if (j < H - 2) threads.push([k, k + W * 2, STEP * 2, .2]) // it bends, but not like paper
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(at, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(index)
  const cloth = lit(new T.MeshStandardMaterial({color: new T.Color(...REMIX.player.capeColor), roughness: .8, side: T.DoubleSide}), {bounceScale: 1.35, spill: .5, edge: 1.3}), before = cloth.onBeforeCompile
  cloth.defines = {...cloth.defines, USE_UV: ''}
  cloth.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.fragmentShader = 'float relief = 0., nap = 1.;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 w = vUv * vec2(150., 190.); float far = 1. - smoothstep(.3, 1.3, length(fwidth(w))), weave = sin(w.x * 6.2832) * sin(w.y * 6.2832), edge = min(min(vUv.x, 1. - vUv.x) * .9, 1. - vUv.y), hem = smoothstep(.062, .05, edge);
        // The threads are too few to fall in folds, so the folds are drawn: narrow at the shoulders, wide at the hem.
        float run = vUv.x * 29. + sin(vUv.y * 3.3 + vUv.x * 8.) * 1.3 + sin(vUv.x * 17.) * .5, fold = .5 + .5 * sin(run + .55 * sin(run * 1.7 + vUv.y * 2.4)), deep = smoothstep(.0, .5, vUv.y); fold = mix(.62, fold, mix(.35, 1., deep));
        relief = fold * .95 * mix(.4, 1., vUv.y) + weave * far * .03; diffuseColor.rgb *= mix(.2, 1.2, smoothstep(.0, .72, fold)) * (1. - .34 * smoothstep(.72, 1., vUv.y)); nap = smoothstep(.1, .7, fold);
        diffuseColor.rgb *= 1. + .22 * weave * far; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${FLEECE.map(v => v * .9).join()}), hem); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        normal = normalize(abs(det) * normal + sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * .001 * faceDirection); }`)
      .replace('#include <lights_fragment_end>', `
      #if NUM_POINT_LIGHTS > 0
      { vec3 to = pointLights[ 0 ].position - geometryPosition; float d = length( to ); reflectedLight.directDiffuse += max( dot( -geometryNormal, to / d ), 0. ) * .55 * pointLights[ 0 ].color * getDistanceAttenuation( d, pointLights[ 0 ].distance, pointLights[ 0 ].decay ) * BRDF_Lambert( material.diffuseColor ) * vec3( 1., .5, .4 );
        // Wool has a nap: seen from the side its fibres stand in the light, so every fold has a soft bright flank.
        float flank = 1. - abs( dot( geometryNormal, normalize( vViewPosition ) ) ); reflectedLight.directDiffuse += nap * flank * flank * flank * .16 * pointLights[ 0 ].color * getDistanceAttenuation( d, pointLights[ 0 ].distance, pointLights[ 0 ].decay ) * RECIPROCAL_PI * vec3( .85, .2, .12 ) * ( .35 + .65 * max( dot( geometryNormal, to / d ), 0. ) ); }
      #endif
      #include <lights_fragment_end>`)
  }
  cloth.customProgramCacheKey = () => 'cape'
  const mesh = new T.Mesh(geo, cloth); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.layers.enable(ACTORS); scene.add(mesh)
  const edges = [...Array.from({length: W - 1}, (_, i) => ({a: id(i, H - 1), b: id(i + 1, H - 1), c: id(i, H - 2), d: id(i + 1, H - 2), long: wide(H - 1) / size})), ...[[0, 1], [W - 1, W - 2]].flatMap(([edge, next]) => Array.from({length: H - 2}, (_, j) => ({a: id(edge, j + 1), b: id(edge, j + 2), c: id(next, j + 1), d: id(next, j + 2), long: STEP / size})))]
  const hem = createHem(scene, edges, size), collar = createCollar(scene, size)
  // Four rails across the cloth, so that the picture knows how it moved.
  const rails = [2, 6, 10, 14].map(j => { const o = new T.Object3D(); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.row = j; return o }), solid = rails.map(on => ({on, a: new V(-.5, 0, 0), b: new V(.5, 0, 0), r: 2.8}))
  const L = new V(), R = new V(), N = new V(), C = new V(), P = new V(), across = new V(), up = new V(), back = new V(), mid = new V(), v = new V(), a = new V(), b = new V(), hit = new V(), seg = new T.Line3(), x = new V(), y = new V(), z = new V(); let clock = 0, first = true, push = 1
  function hang(k, i, out) { const t = i / (W - 1) * 2 - 1, bow = 1 - t * t; return out.copy(mid).addScaledVector(across, t * .45).addScaledVector(up, (.045 + .02 * bow) * size).addScaledVector(back, (.055 + .09 * bow) * size) }
  function frame() { left.getWorldPosition(L); right.getWorldPosition(R); neck.getWorldPosition(N); chest.getWorldPosition(C); pelvis.getWorldPosition(P); across.subVectors(R, L); mid.addVectors(L, R).multiplyScalar(.5); up.subVectors(N, C).normalize(); back.crossVectors(across, up).normalize() }
  // A leg moves the cloth aside. It does not throw it, so most of that way counts as if the cloth had always been there.
  function limb(k, from, to, r) { seg.start.copy(from); seg.end.copy(to); v.fromArray(at, k); a.copy(v); seg.closestPointToPoint(v, true, hit); v.sub(hit); const d = v.length(); if (d < r) { if (v.dot(back) < 0 && d < r * .8) v.addScaledVector(back, r - v.dot(back)); v.setLength(r).add(hit).sub(a); const far = v.length(); if (far > push) v.multiplyScalar(push / far); v.add(a).toArray(at, k); was[k] += (v.x - a.x) * .92; was[k + 1] += (v.y - a.y) * .92; was[k + 2] += (v.z - a.z) * .92 } }
  const knees = legs.map(l => l.map(() => new V())), elbows = arms.map(l => l.map(() => new V())), last = new V(), go = new V(), pace = new V(), step = new V()
  // Heavy wool: next to whoever wears it, it is never faster than this, and it never flies higher than the shoulders.
  function weigh(h, steps) {
    const most = 3.2 * size * h, x = (mid.x - last.x) / steps - go.x, y = (mid.y - last.y) / steps - go.y, z = (mid.z - last.z) / steps - go.z // `go` it has already
    for (let k = W; k < n; k++) {
      const q = k * 3, dx = at[q] - was[q] - x, dy = at[q + 1] - was[q + 1] - y, dz = at[q + 2] - was[q + 2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > most) { const e = most / d; was[q] = at[q] - x - dx * e; was[q + 1] = at[q + 1] - y - dy * e; was[q + 2] = at[q + 2] - z - dz * e }
      const top = mid.y + (.04 - .012 * Math.floor(k / W)) * size; if (at[q + 1] > top) { was[q + 1] += top - at[q + 1]; at[q + 1] = top; was[q + 1] = Math.max(was[q + 1], at[q + 1]) }
    }
  }
  // After a roll it would hang from one shoulder like a rope, because nothing tells the threads where they belong. A shrug does: it draws every
  // thread back to its own place across the shoulders, and out from under the arms.
  const flat = new V()
  function shrug(h, how) {
    const wideness = across.length(), k = 1 - Math.exp(-h * 5 * how), m = 1 - Math.exp(-h * 9 * how); flat.copy(across).divideScalar(wideness || 1)
    for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) {
      const q = id(i, j) * 3, t = i / (W - 1) * 2 - 1, x = at[q] - mid.x, y = at[q + 1] - mid.y, z = at[q + 2] - mid.z, side = x * flat.x + y * flat.y + z * flat.z, rear = x * back.x + y * back.y + z * back.z
      const want = t * wideness * (.4 + .25 * j / H), off = want - side, d = Math.sign(off) * Math.max(0, Math.abs(off) - .06 * size) * k, e = Math.max(0, .1 * size - rear) * m, dx = flat.x * d + back.x * e, dy = flat.y * d + back.y * e, dz = flat.z * d + back.z * e
      at[q] += dx; at[q + 1] += dy; at[q + 2] += dz; was[q] += dx * .9; was[q + 1] += dy * .9; was[q + 2] += dz * .9
    }
  }
  return {
    mesh, solid, reset() { first = true },
    update(dt, tumbling = 0) {
      frame(); clock += dt; const fresh = first
      if (first) { first = false; last.copy(mid); pace.set(0, 0, 0); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = id(i, j) * 3; hang(k, i, v); v.y -= j * STEP * .97; v.addScaledVector(back, j * STEP * .16); v.addScaledVector(across, (i / (W - 1) - .5) * .5 * j / H); v.toArray(at, k); v.toArray(was, k) } }
      legs.forEach((l, i) => l.forEach((o, j) => o.getWorldPosition(knees[i][j]))); arms.forEach((l, i) => l.forEach((o, j) => o.getWorldPosition(elbows[i][j]))); const steps = Math.max(1, Math.round(dt / .0085)), h = dt / steps, keep = Math.exp(-h * (1.5 + tumbling * 6)); push = fresh ? 1 : 5 * size * h; step.subVectors(mid, last).divideScalar(Math.max(dt, 1e-5)); pace.lerp(step, 1 - Math.exp(-dt / .3)); go.copy(pace).multiplyScalar(ALONG).addScaledVector(step.sub(pace), JERK).multiplyScalar(h)
      for (let turn = 0; turn < steps; turn++) {
        // At this size a step forward is a jerk of five times its own weight, and the cloth would stand out like a skirt. So it goes along with nearly
        // all of a jerk and with a part of a steady pace.
        for (let k = W; k < n; k++) { const q = k * 3; at[q] += go.x; at[q + 1] += go.y; at[q + 2] += go.z; was[q] += go.x; was[q + 1] += go.y; was[q + 2] += go.z }
        for (let k = W; k < n; k++) { const q = k * 3, gust = Math.sin(clock * 2.1 + at[q] * 160 + at[q + 1] * 90) * .5 + Math.sin(clock * 3.7 + at[q + 2] * 210) * .3
          for (let c = 0; c < 3; c++) { const now = at[q + c]; at[q + c] += (now - was[q + c]) * keep + ((c === 1 ? -G : 0) + (c === 0 ? back.x : c === 2 ? back.z : 0) * gust * G * .16) * h * h; was[q + c] = now } }
        for (let i = 0; i < W; i++) { hang(0, i, v); v.toArray(at, i * 3); v.toArray(was, i * 3) }
        for (let round = 0; round < 5; round++) for (const [i, j, far, stiff] of threads) {
          const p = i * 3, q = j * 3, dx = at[q] - at[p], dy = at[q + 1] - at[p + 1], dz = at[q + 2] - at[p + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, pin = i < W, pull = (d - far) / d * stiff * (j < W ? 0 : 1), mine = pin ? 0 : .5, other = pin ? 1 : .5
          at[p] += dx * pull * mine; at[p + 1] += dy * pull * mine; at[p + 2] += dz * pull * mine; at[q] -= dx * pull * other; at[q + 1] -= dy * pull * other; at[q + 2] -= dz * pull * other
        }
        // The boots have buckles and a guard at the knee: 11 cm from the middle of the leg, and a little more, because the cloth is straight from point to point.
        for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) { const k = id(i, j) * 3; limb(k, P, C, .2 * size); limb(k, L, R, .165 * size); for (const l of elbows) limb(k, l[0], l[1], .085 * size); for (const l of knees) { limb(k, l[0], l[1], .118 * size); limb(k, l[1], l[2], .126 * size) } if (at[k + 1] < .0005) { at[k + 1] = .0005; was[k] = lerp(was[k], at[k], .3); was[k + 2] = lerp(was[k + 2], at[k + 2], .3) } }
        weigh(h, steps); if (tumbling < .5) shrug(h, 1 - tumbling * 2)
      }
      last.copy(mid)
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); hem.update(at); collar.update(mid, across, up, back)
      for (const o of rails) { a.fromArray(at, id(1, o.row) * 3); b.fromArray(at, id(W - 2, o.row) * 3); x.subVectors(b, a); y.fromArray(at, id(W >> 1, o.row - 1) * 3).sub(v.fromArray(at, id(W >> 1, o.row + 1) * 3)).normalize(); z.crossVectors(x, y).normalize(); o.matrixWorld.makeBasis(x, y, z).setPosition(a.add(b).multiplyScalar(.5)) }
    }
  }
}
