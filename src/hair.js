// Real strands. Each hair is five camera-facing triangles, bent in the vertex
// shader and lit with a Kajiya-Kay model plus light passing through from behind.
import * as T from 'three'
import {FIRE, field, probeGLSL, turn} from './light.js'
export {turn}

const SEG = 3, ENOUGH = 1.5, LEAST = .4 // how much of a pixel a hair has to cover before all of them are drawn is 1 / ENOUGH, and this part of them always is
function strand() {
  const g = new T.InstancedBufferGeometry(), p = [], index = []
  for (let i = 0; i < SEG; i++) p.push(-1, i / SEG, 0, 1, i / SEG, 0)
  p.push(0, 1, 0)
  for (let i = 0; i < SEG - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  index.push(SEG * 2 - 2, SEG * 2 - 1, SEG * 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(index)
  return g
}
const vertex = (shadow, fire) => `
attribute vec3 root, normalDir, lean, tint;
attribute vec3 shape; // length, width, random
uniform vec2 screen;
uniform vec3 wind;
uniform float puff;
${fire ? 'uniform vec3 from;' : ''}
varying vec3 vTint, vTangent, vNormalW, vWorld;
varying float vT, vRand, vCover;
${shadow ? '#include <common>' : '#include <common>\n#include <shadowmap_pars_vertex>'}
void main() {
  float t = position.y;
  vec3 dir = normalize(normalDir * (.75 + puff) + lean);
  // Gravity-free curl: hairs lift off the skin, then lie down along the lean.
  vec3 tip = normalize(normalDir * (.16 + puff) + lean * 1.35 + wind * (.4 + shape.z));
  float len = shape.x;
  vec3 c = root + len * (dir * t + (tip - dir) * t * t * .5);
  vec3 tangent = normalize(dir + (tip - dir) * t);
  vec4 world = modelMatrix * vec4(c, 1.);
  vec3 tw = normalize(mat3(modelMatrix) * tangent);
  vec3 eye = ${fire ? 'normalize(from - world.xyz)' : shadow ? 'vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])' : 'normalize(cameraPosition - world.xyz)'};
  vec3 side = normalize(cross(tw, eye) + 1e-6);
  float scale = length(modelMatrix[0].xyz);
  float w = shape.y * scale * pow(max(1. - t, 0.), .75);
  vCover = 1.;
  ${shadow ? `w *= 1.5;
  // Never thinner than a dot of the shadow map either: fewer hairs cast, each one whole.
  // The choice is made for the hair, never for one corner of it, or it would stretch across the table.
  float dot1 = 2.4 ${fire ? '* distance(from, world.xyz)' : ''} / (projectionMatrix[0][0] * screen.x), kept = shape.y * scale * 1.1 / dot1; w = max(w, dot1);` : `
  // Never thinner than a pixel. A hair finer than that covers fewer samples instead, so it
  // thins out with distance and does not turn into a needle.
  float fine = w, dist = -(viewMatrix * world).z;
  w = max(w, dist * 2. / (projectionMatrix[1][1] * screen.y));
  vCover = fine / w;
  // Far away most of them only cover a part of a pixel. There some of them are enough, each covering as much more. furMesh() leaves out the same ones.
  float some = scale > .5 ? 1. : clamp(${ENOUGH} * shape.y * scale * projectionMatrix[1][1] * screen.y / (2. * distance(cameraPosition, modelMatrix[3].xyz)), ${LEAST}, 1.);
  vCover = min(1., vCover / some);`}
  world.xyz += side * position.x * w * .5;
  vWorld = world.xyz; vTangent = tw; vT = t; vRand = shape.z;
  vNormalW = normalize(mat3(modelMatrix) * normalDir);
  vTint = tint;
  gl_Position = projectionMatrix * viewMatrix * world;
  if (fract(shape.z * 57.31) > ${shadow ? 'kept' : 'some'}) gl_Position = vec4(2., 2., 2., 1.);
  ${shadow ? '' : `
  vec3 transformedNormal = normalize(mat3(viewMatrix) * vNormalW);
  vec4 worldPosition = world;
  #include <shadowmap_vertex>`}
}`
const fragment = `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${probeGLSL}
uniform float gloss, turn;
varying vec3 vTint, vTangent, vNormalW, vWorld;
varying float vT, vRand, vCover;
void main() {
  vec3 T = normalize(vTangent), N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 albedo = vTint * (.72 + .56 * vRand);
  float deep = mix(.16, 1., smoothstep(0., .72, vT));
  vec3 ambient = bounce(vWorld, normalize(N + T * .35));
  vec3 col = albedo * ambient * deep;
  // Sky reflected along the strand.
  col += ambient * .028 * gloss * pow(max(1. - abs(dot(T, V)), 0.), 2.) * deep;
  #if NUM_DIR_LIGHTS > 0
    vec3 L = normalize((vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz);
    float shadow = 1.;
    #if NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow s = directionalLightShadows[0];
      shadow = coatShadow(directionalShadowMap[0], s.shadowMapSize.x, s.shadowBias, turn, .0002, vDirectionalShadowCoord[0]); shadow = mix(1., shadow, s.shadowIntensity);
    #endif
    #if NUM_DIR_LIGHT_SHADOWS > 1
      s = directionalLightShadows[1];
      shadow = min(shadow, coatShadow(directionalShadowMap[1], s.shadowMapSize.x, s.shadowBias, turn, .0009, vDirectionalShadowCoord[1]));
    #endif
    vec3 sun = directionalLights[0].color * shadow;
    float TL = dot(T, L), TV = dot(T, V);
    float sinL = sqrt(max(0., 1. - TL * TL)), sinV = sqrt(max(0., 1. - TV * TV));
    float wrap = clamp(dot(N, L) * .6 + .4, 0., 1.);
    col += albedo * sun * RECIPROCAL_PI * mix(wrap, sinL * wrap, .5) * deep * 1.25;
    float aim = max(0., sinL * sinV - TL * TV);
    float shift = max(0., sinL * sinV - (TL + .12) * TV);
    float facing = smoothstep(-.25, .35, dot(N, L));
    col += sun * gloss * (.02 * pow(aim, 90.) + albedo * .2 * pow(shift, mix(18., 34., vRand))) * facing * deep;
    // Sun through the tips when it sits behind the animal.
    float behind = pow(max(0., dot(-V, L)), 3.);
    col += (albedo * .9 + .008) * sun * behind * smoothstep(.25, 1., vT) * .55;
  #endif
  col += (albedo * .9 + .02) * outline(N, V) * smoothstep(.15, 1., vT) * mix(1.5, .6, smoothstep(.16, .27, vTint.b));
  // The match and the tea lights: the same strand, lit from close by.
  #if NUM_POINT_LIGHTS > 0
    PointLight lamp; vec3 P = (viewMatrix * vec4(vWorld, 1.)).xyz;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_POINT_LIGHTS; i ++) {
      lamp = pointLights[i];
      { vec3 to = lamp.position - P; float far = length(to); vec3 M = (vec4(to / far, 0.) * viewMatrix).xyz, fire = lamp.color * min(1. / (far * far), 2600.) * (1. + 1.6 * smoothstep(.045, .13, far)); // what comes out of the dark is seen a little earlier than it would be
        #if UNROLLED_LOOP_INDEX == 0
          { float round = dot(N, M) * .5 + .5; col += albedo * min(fire, vec3(9.)) * RECIPROCAL_PI * round * round * deep * mix(.16, .5, smoothstep(.16, .27, vTint.b)); } // the paler the wool, the further light wanders in it
        #endif
        #if UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS
          fire *= coatFire(pointShadowMap[i], pointLightShadows[i].shadowMapSize, turn, .0026, vPointShadowCoord[i].xyz, pointLightShadows[i].shadowCameraNear, pointLightShadows[i].shadowCameraFar);
        #endif
        float TM = dot(T, M), TV = dot(T, V), sinM = sqrt(max(0., 1. - TM * TM)), sinV = sqrt(max(0., 1. - TV * TV)), round = clamp(dot(N, M) * .6 + .4, 0., 1.);
        col += albedo * fire * RECIPROCAL_PI * mix(round, sinM * round, .5) * deep * 1.25;
        float aim = max(0., sinM * sinV - TM * TV), facing = smoothstep(-.25, .35, dot(N, M));
        col += fire * gloss * (.012 * pow(aim, 80.) + albedo * .12 * pow(aim, mix(16., 30., vRand))) * facing * deep;
        col += (albedo * .9 + .012) * fire * pow(max(0., dot(-V, M)), 2.5) * smoothstep(.2, 1., vT) * .5; }
    }
    #pragma unroll_loop_end
  #endif
  gl_FragColor = vec4(col, clamp(vCover * 1.5 + .12 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715)))) - .5) * .25, 0., 1.));
}`
const distance = `
#include <common>
#include <packing>
uniform vec3 from;uniform vec2 reach;varying vec3 vWorld;
void main() { gl_FragColor = packDepthToRGBA(clamp((length(vWorld - from) - reach.x) / (reach.y - reach.x), 0., 1.)); }`
const depth = `
#include <common>
#include <packing>
void main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`

export const screen = {value: new T.Vector2(1920, 1080)}
export const fireSize = {value: new T.Vector2(1024, 1024)} // of one side of a fire's shadow map
export const castSize = {value: new T.Vector2(2048, 2048)} // of the close shadow map
export const wind = {value: new T.Vector3()}
export const puff = {value: 0}
let look, cast, glow
function materials() {
  look ??= new T.ShaderMaterial({
    lights: true, side: T.DoubleSide, alphaToCoverage: true, vertexShader: vertex(false), fragmentShader: fragment,
    uniforms: {...T.UniformsUtils.clone(T.UniformsLib.lights), ...field, screen, wind, puff, turn, gloss: {value: 1}}
  })
  cast ??= new T.ShaderMaterial({
    side: T.DoubleSide, vertexShader: vertex(true), fragmentShader: depth, uniforms: {screen: castSize, wind, puff}
  })
  glow ??= new T.ShaderMaterial({
    side: T.DoubleSide, vertexShader: vertex(true, true).replace('varying float vT', 'varying float vT'), fragmentShader: distance, uniforms: {screen: fireSize, wind, puff, from: {value: new T.Vector3()}, reach: {value: new T.Vector2(FIRE.near, FIRE.far)}}
  })
  return {look, cast, glow}
}

// The coat's shadow drops hairs finer than a dot of the map, on a number each hair carries: `lot` here, `fract` in
// the shader. Hairs are stored in that order, so those that never cast are not even sent to be thrown away.
const lot = x => { x = Math.fround(x) * 57.31; return x - Math.floor(x) }
export const casting = (lots, kept) => { let a = 0, b = lots.length; while (a < b) { const m = a + b >> 1; if (lots[m] <= kept + .001) a = m + 1; else b = m } return a }
// sample(i, out) fills out = {root, normal, lean, tint, length, width}
export function grow(count, sample, random) {
  const g = strand(), data = {root: [], normalDir: [], lean: [], tint: [], shape: []}; let widest = 0
  const out = {root: new T.Vector3(), normal: new T.Vector3(), lean: new T.Vector3(), tint: new T.Color(), length: 1, width: .05}
  let made = 0
  for (let i = 0; i < count; i++) {
    if (sample(i, out) === false) continue
    made++
    data.root.push(...out.root); data.normalDir.push(...out.normal); data.lean.push(...out.lean)
    data.tint.push(out.tint.r, out.tint.g, out.tint.b); data.shape.push(out.length, out.width, random()); widest = Math.max(widest, out.width)
  }
  // Sorted as plain numbers, the place of the hair behind its lot: a hundred thousand of them take a few milliseconds.
  const M = 2 ** 20, order = new Float64Array(made), lots = new Float32Array(made); for (let i = 0; i < made; i++) order[i] = Math.floor(lot(data.shape[i * 3 + 2]) * M) * M + i
  order.sort(); for (let i = 0; i < made; i++) { lots[i] = Math.floor(order[i] / M) / M; order[i] %= M }
  for (const k in data) { const all = new Float32Array(made * 3), from = data[k]; for (let i = 0; i < made; i++) for (let c = 0; c < 3; c++) all[i * 3 + c] = from[order[i] * 3 + c]; g.setAttribute(k, new T.InstancedBufferAttribute(all, 3)) }
  g.instanceCount = made; g.userData = {widest, lots}
  return g
}
export function furMesh(geometry) {
  const {look, cast, glow} = materials(), mesh = new T.Mesh(geometry, look)
  mesh.customDepthMaterial = cast; mesh.customDistanceMaterial = glow
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false; mesh.renderOrder = 1 // after everything solid: strands on the far side of a body are then behind it already and cost nothing
  const {widest, lots} = geometry.userData, across = new T.Vector3()
  const spot = new T.Vector3()
  mesh.onBeforeShadow = (renderer, object, camera, sun) => {
    if (sun.isPerspectiveCamera) { // one of the six sides of a fire: hairs that side cannot see are not sent
      if (mesh.userData.kept) { glow.uniforms.from.value.setFromMatrixPosition(sun.matrixWorld); glow.uniformsNeedUpdate = true; geometry.instanceCount = casting(lots, mesh.userData.kept); return } // it has no place of its own, so it says itself how many
      spot.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(sun.matrixWorldInverse); const thick = across.setFromMatrixColumn(mesh.matrixWorld, 0).length(), wide = thick * 14, seen = -spot.z > -wide && Math.max(Math.abs(spot.x), Math.abs(spot.y)) < -spot.z + wide * 1.5
      glow.uniforms.from.value.setFromMatrixPosition(sun.matrixWorld); glow.uniformsNeedUpdate = true
      geometry.instanceCount = seen ? casting(lots, Math.min(.5, widest * thick * 1.1 * fireSize.value.x / 2.4 / Math.max(.004, spot.length()))) : 0; return
    }
    geometry.instanceCount = casting(lots, widest * across.setFromMatrixColumn(mesh.matrixWorld, 0).length() * 1.1 * sun.projectionMatrix.elements[0] * castSize.value.x / 2.4)
  }
  mesh.onAfterShadow = mesh.onAfterRender = () => { geometry.instanceCount = lots.length }
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const thick = across.setFromMatrixColumn(mesh.matrixWorld, 0).length(), far = spot.setFromMatrixPosition(mesh.matrixWorld).distanceTo(across.setFromMatrixPosition(camera.matrixWorld))
    if (thick < .5) geometry.instanceCount = casting(lots, Math.max(LEAST, Math.min(1, ENOUGH * widest * thick * camera.projectionMatrix.elements[5] * screen.value.y / 2 / far)))
  }
  return mesh
}
