// One light model for the whole night.
// The kitchen is baked in Cycles once per light source: the moon's bounce, each tea light, the fairy lights. The game
// mixes them as fires are lit. The moon itself and the match in the hero's hand are live, with live shadows.
import * as T from 'three'
import {CORDS, LONG} from './spines.js'
import {LAMPS} from './lamps.js'
import {FINE} from './phone.js'

// Two sun shadow maps. Light 0 covers the whole kitchen and is drawn once.
// Light 1 follows the spider at a tenth of a millimetre per texel. It adds no
// light of its own. Every material takes the darker of the two shadows.
const sunLine = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/
const chunk = T.ShaderChunk.lights_fragment_begin
if (!sunLine.test(chunk)) throw new Error('Three.js light chunk changed')
const fireLine = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
// Point light 0 is the match. The others are the tea lights: what stands still already has their light baked in, so
// there they only add their highlight.
if (!chunk.includes(fireLine)) throw new Error('Three.js light chunk changed')
T.ShaderChunk.lights_fragment_begin = chunk.replace(fireLine, `
    #if defined( BAKED ) && UNROLLED_LOOP_INDEX > 0
      { vec3 had = reflectedLight.directDiffuse; ${fireLine} reflectedLight.directDiffuse = had; }
    #elif defined( BAKED )
      { vec3 full = directLight.color; directLight.color *= firelit( material.diffuseColor );
        #ifdef ROUND
          directLight.color *= smoothstep( .01, .18, dot( geometryNormal, directLight.direction ) ); // a round thing made of flat pieces: the light is gone before a whole piece turns away from it, or its edge would show
        #endif
        ${fireLine} directLight.color = full; }
    #else
      ${fireLine}
    #endif`).replace(sunLine, line => `{ vec3 sunlit = directLight.color;
    #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
      if ( directLight.visible && receiveShadow ) {
        directLight.color *= wideShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize.x, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, 2.2, vDirectionalShadowCoord[ 0 ] );
        directLight.color = min( directLight.color, sunlit * closeShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize.x, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, directionalLightShadows[ 1 ].shadowIntensity, vDirectionalShadowCoord[ 1 ] ) );
      }
    #else
      ` + line + `
    #endif
    #if defined( BAKED ) && UNROLLED_LOOP_INDEX == 0
      directLight.color *= moonlit( material.diffuseColor );
    #endif
    }`)

// The close shadow. The sun is a disc, so a shadow is crisp where it starts and softens with distance from
// whatever casts it. `turn` counts frames: every pixel looks at a different ring of points each time and
// the camera blends them. Inside a coat hairs dim the light little by little instead of cutting it.
// `soft` is how fast it softens, in map widths per map depth.
export const FIRE = {near: .0016, far: .62, wick: .0034} // a flame is a few millimetres wide: everything close to it throws a wide, soft shadow
const pointShadow = /float getPointShadow\([\s\S]*?\n\t\}\n/
if (!pointShadow.test(T.ShaderChunk.shadowmap_pars_fragment)) throw new Error('Three.js shadow chunk changed')
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(pointShadow, `
  #ifdef ROUND
    #define WICK .0085 // light wanders about in china and in fruit, so no shadow on them has a hard edge
  #else
    #define WICK ${FIRE.wick}
  #endif
  float getPointShadow( sampler2D map, vec2 size, float intensity, float bias, float turn, vec4 coord, float near, float far ) {
    float len = length( coord.xyz ); if ( len >= far || len <= near ) return 1.;
    float dp = ( len - near ) / ( far - near ) + bias, ty = .5 / size.y; vec3 dir = coord.xyz / len, a = normalize( abs( dir.y ) < .9 ? cross( dir, vec3( 0., 1., 0. ) ) : cross( dir, vec3( 1., 0., 0. ) ) ), b = cross( dir, a );
    float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), ring = fract( turn * .7548777 ), sum = 0., n = 0., wide = clamp( WICK / len, .008, .16 );
    for ( int i = 0; i < 6; i ++ ) {
      float t = float( i ) * 2.399963 + spin, d = unpackRGBAToDepth( texture2D( map, cubeToUV( dir + ( a * cos( t ) + b * sin( t ) ) * sqrt( ( float( i ) + ring ) / 6. ) * wide, ty ) ) );
      if ( d < dp ) { sum += near + d * ( far - near ); n ++; }
    }
    if ( n < .5 ) return 1.;
    float block = sum / n; wide = clamp( WICK * ( len - block ) / max( block, .001 ) / len, 1.5 * ty, .22 ); float open = 0.;
    for ( int i = 0; i < 10; i ++ ) {
      float t = float( i ) * 2.399963 + spin; open += step( dp, unpackRGBAToDepth( texture2D( map, cubeToUV( dir + ( a * cos( t ) + b * sin( t ) ) * sqrt( ( float( i ) + ring ) / 10. ) * wide, ty ) ) ) );
    }
    #ifdef CHINA
      intensity *= mix( .2, .78, smoothstep( .02, .06, len - block ) ); // a handle stands so close to its cup that light finds a way round it
    #elif defined( ROUND )
      intensity *= .78;
    #endif
    return mix( 1., open / 10., intensity );
  }
  // Inside a coat hairs dim the fire little by little. deep: metres.
  float coatFire( sampler2D map, vec2 size, float turn, float deep, vec3 to, float near, float far ) {
    float len = length( to ); if ( len >= far || len <= near ) return 1.;
    float ty = .5 / size.y, spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), open = 0.; vec3 dir = to / len, a = normalize( cross( dir, vec3( .3, 1., .1 ) ) ), b = cross( dir, a );
    for ( int i = 0; i < 4; i ++ ) { float t = float( i ) * 1.5708 + spin; open += 1. - clamp( ( len - near - unpackRGBAToDepth( texture2D( map, cubeToUV( dir + ( a * cos( t ) + b * sin( t ) ) * ( i > 1 ? 3.4 : 1.4 ) * ty, ty ) ) ) * ( far - near ) ) / deep, 0., 1. ); }
    return open / 4.;
  }
`)
export const CLOSE = {near: .02, far: .85, soft: half => (.85 - .02) / half / 2 * .016}
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(/#endif\s*$/, `
  // The wide shadow has half a millimetre per texel. The light is a disc, .03 wide from here: the frame of the window is an arm's length away and throws a soft edge, the handle of a cup a finger's width and throws a sharp one.
  // The map only knows what the light meets first, so what is near and what is far are asked for one after the other, and where the frame hides the cup nobody says that there is none. A plate that rises around whoever stands in it is not in the way.
  // Offsets are in metres, the map covers 2.6 by 2 and is 4.1 deep. wide: an edge is never sharper than so many texels.
  float wideShadow( sampler2D map, float size, float bias, float turn, float wide, vec4 c ) {
    vec3 p = c.xyz / c.w, dx = dFdx( p ), dy = dFdy( p ); p.z += bias; if ( p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1. || p.z > 1. ) return 0.; // all the moonlight there is comes through the window, and the map covers that
    float det = dx.x * dy.y - dx.y * dy.x; vec2 tilt = abs( det ) < 1e-14 ? vec2( 0. ) : clamp( vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det, -2.4, 2.4 ); // the surface itself does not stand in its own light
    float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), ring = fract( turn * .7548777 ), least = wide / size * 2.3, near = 0., nearAt = 0., far = 0., farAt = 0., open = 1.;
    #define AWAY( o ) ( ( p.z + dot( o, tilt ) - unpackRGBAToDepth( texture2D( map, p.xy + o ) ) ) * 4.1 )
    for ( int i = 0; i < 9; i ++ ) {
      float a = float( i ) * 2.399963 + spin, r = i == 0 ? 0. : sqrt( ( float( i ) - 1. + ring ) / 8. ) * .02; vec2 o = vec2( cos( a ), sin( a ) ) * r / vec2( 2.6, 2. ); float d = AWAY( o );
      if ( d > .25 ) { far ++; farAt += d; } else if ( d > .0008 + max( r - least, 0. ) * 1.3 ) { float w = 1. / ( d * d + 1e-6 ); near += w; nearAt += d * w; }
    }
    if ( far > 8.5 ) return 0.;
    if ( far > 0. ) {
      float k = min( farAt / far * .03, .02 ); open = 0.;
      for ( int i = 0; i < 9; i ++ ) { float a = float( i ) * 2.399963 + spin + 1., r = sqrt( ( float( i ) + ring ) / 9. ) * k; vec2 o = vec2( cos( a ), sin( a ) ) * r / vec2( 2.6, 2. ); open += step( AWAY( o ), .25 ) / 9.; }
    }
    if ( near > 0. && open > 0. ) {
      float k = clamp( nearAt / near * .03, least, max( least, .0075 ) ), known = 0., free = 0.;
      for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 2.399963 + spin, r = sqrt( ( float( i ) + ring ) / 8. ) * k; vec2 o = vec2( cos( a ), sin( a ) ) * r / vec2( 2.6, 2. ); float d = AWAY( o ); if ( d <= .25 ) { known ++; free += step( d, .0004 + max( r - least, 0. ) * 24. ); } }
      open *= free / max( known, 1. );
    }
    return open;
  }
  float closeShadow( sampler2D map, float size, float bias, float turn, float soft, vec4 c ) {
    vec3 p = c.xyz / c.w; p.z += bias;
    if ( p.x < .005 || p.y < .005 || p.x > .995 || p.y > .995 || p.z > 1. ) return 1.;
    float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), ring = fract( turn * .7548777 ), sum = 0., n = 0.;
    for ( int i = 0; i < 7; i ++ ) {
      float a = float( i ) * 2.399963 + spin, d = p.z - unpackRGBAToDepth( texture2D( map, p.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + ring ) / 7. ) * 7. / size ) );
      if ( d > 0. ) { sum += d; n ++; }
    }
    if ( n < .5 ) return 1.;
    if ( n > 6.5 ) return 0.;
    float wide = clamp( sum / n * soft, 1.6 / size, 14. / size ), open = 0.;
    for ( int i = 0; i < 12; i ++ ) {
      float a = float( i ) * 2.399963 + spin, d = p.z - unpackRGBAToDepth( texture2D( map, p.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + ring ) / 12. ) * wide ) );
      open += step( d, 0. );
    }
    return open / 12.;
  }
  float coatShadow( sampler2D map, float size, float bias, float turn, float deep, vec4 c ) {
    vec3 p = c.xyz / c.w; p.z += bias;
    if ( p.x < .005 || p.y < .005 || p.x > .995 || p.y > .995 || p.z > 1. ) return 1.;
    float a = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), open = 0.; vec2 o = vec2( cos( a ), sin( a ) ) * 2.2 / size;
    for ( int i = 0; i < 4; i ++ ) { open += 1. - clamp( ( p.z - unpackRGBAToDepth( texture2D( map, p.xy + o ) ) ) / deep, 0., 1. ); o = vec2( - o.y, o.x ) * ( i == 1 ? .6 : 1. ); }
    return open / 4.;
  }
#endif`)

function flat(rgba) {
  const t = new T.Data3DTexture(new Uint8Array(rgba), 1, 1, 1)
  t.needsUpdate = true
  return t
}
// The colour of a candle flame in this night: next to blue moonlight it reads as gold.
export const WARM = [1, .5, .155]
// And the moonlight that comes back off the walls is drawn a little further from it.
export const NIGHT = [.74, .97, 1.14]
export const fires = {
  warm: {value: new T.Color(...WARM)}, candles: {value: null}, fairy: {value: null},
  candleGlow: {value: new T.Vector3()}, // what the baked light of each tea light is multiplied by
  candle: {value: new T.Vector3()}, // its strength in candela
  teaAt: {value: [new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0)]},
  nearest: {value: new T.Vector3()}, // which of the three has live shadows: 1, 0, 0
  fairyGlow: {value: 0}, tea: {value: new T.Vector3()},
  // The three tall candles by the window: their baked light, how bright it is, where their flames are and how high each of them burns.
  tall: {value: null}, tallGlow: {value: 0}, tallAt: {value: [new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0)]}, tallNow: {value: new T.Vector3()},
  melt: {value: new T.Vector3()}, // how far the wax of each has melted, 0 to 1
  fill: {value: .1}, // the least light the night leaves in a dark corner
  kick: {value: .6} // the cold edge round what stands in the dark
}
// How much gold there is on the backs of the books, see spines.js.
export const spines = {value: null}
// The sharp light and dark of the scans that are seen from closest, see tools/fine.mjs.
export const fines = Object.fromEntries(FINE.map(n => [n, {value: null}]))
export const GLOW = 7 // the layer of what only cameras inside the room see
export const field = {
  probeA: {value: flat([128, 255, 128, 40])},
  probeB: {value: flat([60, 62, 66, 50])},
  probeOrigin: {value: new T.Vector3()},
  probeStep: {value: new T.Vector3(1, 1, 1)},
  probeCount: {value: new T.Vector3(1, 1, 1)},
  probeRange: {value: 1},
  sunView: {value: new T.Vector3(0, 1, 0)},
  settled: {value: 1}, // 0: the spider alone in the dark, 1: at home in the kitchen
  glint: {value: 1}, // how much of what it reflects can be seen
  edging: {value: 2.2} // how bright the cold line is that the window draws round them
}
// The kitchen comes up out of the dark, all of it at the same pace.
export function arrives(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? ''
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms.settled = field.settled
    if (!/uniform float [^;]*settled/.test(shader.fragmentShader)) shader.fragmentShader = 'uniform float settled;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n      gl_FragColor.rgb *= settled;')
  }
  material.customProgramCacheKey = () => 'arrives' + key
}
// Pictures of the room are taken with its lights fully up, however dark it still is on screen.
export function litUp(scene, shoot) {
  const was = field.settled.value, sky = scene.backgroundIntensity
  field.settled.value = 1; scene.backgroundIntensity = scene.userData.sky ?? sky
  try { return shoot() } finally { field.settled.value = was; scene.backgroundIntensity = sky }
}
// Every probe holds six faces of each source: the night, three tea lights (indirect only), the fairy lights and the tall candles.
let raw = null, cells = 0, spread = null
export function setProbes(buffer, grid) {
  const [x, y, z] = grid.counts; cells = x * y * z; spread = grid.spread
  if (buffer.byteLength !== cells * 6 * 10 * 2) throw new Error('Unexpected probe size')
  const u = new Uint16Array(buffer); raw = new Float32Array(u.length); for (let i = 0; i < u.length; i++) { const v = u[i] / 65535; raw[i] = v * v * spread[Math.floor(i % 10 / 3)] }
  const volume = () => Object.assign(new T.Data3DTexture(new Uint8Array(cells * 4), x, y, z), {minFilter: T.LinearFilter, magFilter: T.LinearFilter})
  field.probeA.value = volume(); field.probeB.value = volume()
  field.probeOrigin.value.fromArray(grid.origin); field.probeStep.value.fromArray(grid.spacing); field.probeCount.value.fromArray(grid.counts)
  mixed.fill(-1); mixProbes([0, 0, 0], 0, 0)
}
// The light in the air as it is now. Packed as one direction, its colour and what comes from everywhere.
const mixed = [-1, -1, -1, -1, -1], six = new Float32Array(18), lum = new Float32Array(6), packs = {a: null, c: null}
export function mixProbes(tea, fairy, tall) {
  const now = [...tea, fairy, tall]; if (!raw || now.every((v, i) => Math.abs(v - mixed[i]) < .004)) return
  now.forEach((v, i) => { mixed[i] = v }); packs.a ||= new Float32Array(cells * 4); packs.c ||= new Float32Array(cells * 4); if (packs.a.length !== cells * 4) { packs.a = new Float32Array(cells * 4); packs.c = new Float32Array(cells * 4) }
  const {a, c} = packs; let range = 1e-6
  for (let p = 0; p < cells; p++) {
    for (let f = 0; f < 6; f++) {
      const o = (p * 6 + f) * 10, warm = raw[o + 3] * tea[0] + raw[o + 4] * tea[1] + raw[o + 5] * tea[2] + raw[o + 9] * tall
      for (let k = 0; k < 3; k++) six[f * 3 + k] = raw[o + k] * NIGHT[k] + warm * WARM[k] + raw[o + 6 + k] * fairy
      lum[f] = six[f * 3] * .2126 + six[f * 3 + 1] * .7152 + six[f * 3 + 2] * .0722
    }
    const dx = lum[0] - lum[1], dy = lum[2] - lum[3], dz = lum[4] - lum[5], amp = Math.hypot(dx, dy, dz), i = p * 4, k = 1 / Math.max(amp, 1e-6); let around = 0
    a[i] = dx * k; a[i + 1] = dy * k; a[i + 2] = dz * k; a[i + 3] = amp / 2
    for (let q = 0; q < 3; q++) { c[i + q] = Math.max(0, ((six[q] - six[3 + q]) * a[i] + (six[6 + q] - six[9 + q]) * a[i + 1] + (six[12 + q] - six[15 + q]) * a[i + 2]) / 2); for (let f = 0; f < 6; f += 2) around += Math.min(six[f * 3 + q], six[f * 3 + 3 + q]) / 9 }
    c[i + 3] = around; range = Math.max(range, a[i + 3], c[i], c[i + 1], c[i + 2], around)
  }
  const A = field.probeA.value.image.data, B = field.probeB.value.image.data, s = 255 / range
  for (let i = 0; i < cells * 4; i += 4) { for (let q = 0; q < 3; q++) { A[i + q] = a[i + q] * 127.5 + 128; B[i + q] = c[i + q] * s } A[i + 3] = a[i + 3] * s; B[i + 3] = c[i + 3] * s }
  field.probeA.value.needsUpdate = field.probeB.value.needsUpdate = true; field.probeRange.value = range
}
// What comes right up to the lens turns its dark side to it, and half the picture would be a black hole. So a weak, cold light stands at the lens. It reaches no further than a finger.
const lens = `vec3 atLens(vec3 to, vec3 n){float d=length(to);return vec3(.052,.07,.098)*smoothstep(.12,.025,d)*(.3+.7*max(dot(n,to/d),0.));}\n`
export const probeGLSL = lens + `
#define FILL .045
uniform highp sampler3D probeA, probeB;
uniform vec3 probeOrigin, probeStep, probeCount;
uniform float probeRange, settled;
vec3 bounce(vec3 at, vec3 n) {
  // Alone in the dark: a cool glow from above and a little warmth off the wood.
  vec3 alone = mix(vec3(.075, .046, .028), vec3(.2, .215, .25), n.y * .5 + .5) + vec3(.3, .24, .17) * max(0., dot(n, vec3(-.36, .3, .88)));
  if (settled <= 0.) return alone;
  vec3 uvw = (clamp((at - probeOrigin) / probeStep, vec3(0.), probeCount - 1.) + .5) / probeCount;
  vec4 a = texture(probeA, uvw), b = texture(probeB, uvw);
  vec3 toward = a.rgb * 2. - 1.;
  float strength = a.a * 2.;
  vec3 energy = b.rgb * 2.;
  vec3 tint = energy / max(dot(energy, vec3(.2126, .7152, .0722)), .015);
  float facing = dot(n, toward) * .5 + .5;
  vec3 room = probeRange * (b.a * mix(vec3(1.), tint, .55) + facing * facing * strength * tint);
  #ifndef STILL
  // Close to the wood, in the shade, there is a third of the light there is above it, and whoever stands there is lost. Like the soft lamp of a film crew: it lifts what is darkest and leaves the rest nearly as it was.
  float dim = dot(room, vec3(.2126, .7152, .0722));
  room = room * sqrt(1. + FILL * FILL / max(dim * dim, FILL * FILL * .09)) + vec3(.6, .9, 1.3) * FILL * .25 * smoothstep(FILL * 1.6, 0., dim) * (n.y * .5 + .5);
  #endif
  return mix(alone, room, settled);
}
// The window stands behind the table, so it draws a cold line round whoever is in front of it.
uniform float edging;
vec3 outline(vec3 n, vec3 v) {
  float turned = 1. - max(dot(n, v), 0.);
  return vec3(.17, .62, .8) * edging * settled * turned * turned * turned * smoothstep(-.3, .7, dot(n, vec3(-.363, .454, -.814)));
}`

// Feed the probes to a standard material on a moving object. What stands `still` is part of the room and keeps its own light.
// `spill` is what the match throws round corners: it is a finger away and everything near it glows.
export function lit(material, {bounceScale = 1, still = false, spill = .1, edge = 1} = {}) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    Object.assign(shader.uniforms, field)
    shader.fragmentShader = (still ? '\n#define STILL\n' : '') + probeGLSL + '\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      {
        vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 wn = geometryNormal * mat3(viewMatrix);
        reflectedLight.indirectDiffuse = material.diffuseColor * bounce(at, wn) * ${bounceScale.toFixed(3)};
        #ifndef STILL
        reflectedLight.indirectDiffuse += (material.diffuseColor + .05) * atLens(cameraPosition - at, wn);
        reflectedLight.directDiffuse += (material.diffuseColor * .8 + .03) * outline(wn, normalize(cameraPosition - at)) * ${edge.toFixed(2)};
        #if NUM_POINT_LIGHTS > 0
        { vec3 to = pointLights[0].position - geometryPosition; float d = length(to), round = dot(geometryNormal, to / d) * .5 + .5;
          reflectedLight.indirectDiffuse += material.diffuseColor * RECIPROCAL_PI * pointLights[0].color * min(getDistanceAttenuation(d, pointLights[0].distance, pointLights[0].decay), 1800.) * round * round * ${spill.toFixed(3)}; }
        #endif
        #endif
      }`)
  }
  material.customProgramCacheKey = () => 'lit' + bounceScale + (still ? 'still' : '') + spill + 'e' + edge
  return material
}

// In a tight corner the lens backs into the cake, so whatever stands between it and
// the hero is cut away. xyz: the hero in view space, w: radius of the opening. The table stays.
export const cutaway = {value: new T.Vector4(0, 0, -1, 0)}
export const turn = {value: 0} // counts frames: whatever is thinned out with dots averages out to a smooth fade

// The bake knows nothing about what moves, so moving bodies darken the ambient light
// near them here. xyz: centre in metres, w: radius. Without this they seem to hover.
export const BLOCKERS = 14
export const blockers = {value: Array.from({length: BLOCKERS}, () => new T.Vector4(0, -9, 0, 0))}

// White china at night. A camera that is set for dark wood burns it out in the moonlight and paints it orange beside a flame.
// An eye does neither, so what is white takes less of both, and less of their colour.
const china = `
vec3 moonlit(vec3 c){return mix(vec3(1.),vec3(.4,.42,.46),smoothstep(.2,.66,dot(c,vec3(.2126,.7152,.0722))*.45+max(c.r,max(c.g,c.b))*.55));}
vec3 firelit(vec3 c){return mix(vec3(1.),vec3(.52,.68,1.05),smoothstep(.2,.7,dot(c,vec3(.2126,.7152,.0722))));}
`
// Scanned textures run out at about an eighth of a millimetre, which is a leg's width
// to a spider. These add the next step down, each octave fading before it can shimmer.
export const noise = `
float speck(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float speck(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(speck(i),speck(i+vec2(1,0)),f.x),mix(speck(i+vec2(0,1)),speck(i+vec2(1,1)),f.x),f.y);}
float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(speck(i),speck(i+vec3(1,0,0)),f.x),mix(speck(i+vec3(0,1,0)),speck(i+vec3(1,1,0)),f.x),f.y),mix(mix(speck(i+vec3(0,0,1)),speck(i+vec3(1,0,1)),f.x),mix(speck(i+vec3(0,1,1)),speck(i+vec3(1,1,1)),f.x),f.y),f.z);}
float seen(float size){return 1.-smoothstep(.35,.95,size);}
// Slits along x, one in a cell at most, each with its own place, length and width. size: of a cell, half0: half a slit's width, both in mm. many: how many cells have one. px: a pixel in mm, along and across.
// What gets thinner than a pixel gets paler instead, so nothing flickers.
float pores(vec2 g,vec2 size,float half0,float many,vec2 px){float row=floor(g.y/size.y),h=speck(vec2(row,7.)),x=g.x/size.x+h*17.,cell=floor(x);vec2 at=vec2(cell,row);float r=speck(at),q=speck(at+61.);if(r>many)return 0.;
  float l=.18+.3*q,mid=mix(l,1.-l,speck(at+23.)),dx=(abs(x-cell-mid)-l)*size.x,dy=abs(g.y-(row+.5+(q-.5)*.4)*size.y),wide=half0*(.6+.8*speck(at+5.))*smoothstep(0.,-.28*size.x*l,dx);
  float soft=max(px.y*1.1,.014);return (1.-smoothstep(-soft,soft,dy-wide))*step(dx,0.)*min(1.,wide/soft*1.6)*seen(max(px.y*1.5,px.x*.12));}
const mat3 askew=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
// Points strewn about, one in every cell: how far it is to the nearest of them, and to the second.
vec2 cells(vec3 p){p=askew*p;vec3 i=floor(p-.5);float a=9.,b=9.;for(int k=0;k<8;k++){vec3 o=i+vec3(k&1,(k>>1)&1,k>>2),h=vec3(speck(o),speck(o+31.),speck(o+57.)),v=p-o-.5-(h-.5)*.8;float d=dot(v,v);if(d<a){b=a;a=d;}else b=min(b,d);}return sqrt(vec2(a,b));}
// The relief of the scanned wood, seen from so close that its compression blocks show as tiles.
// Averaged over two blocks along the grain it leaves ridges, which is what wood has.
vec3 along(sampler2D t,vec2 uv){float dot1=1./float(textureSize(t,0).x),near=1.-smoothstep(.5,1.2,fwidth(uv.x)/dot1);if(near<=0.)return texture2D(t,uv).xyz;
  vec3 sum=vec3(0.);for(int k=0;k<7;k++){float o=float(k-3);sum+=texture2D(t,uv+vec2(o*1.7*dot1*near,0.)).xyz*(4.-abs(o))/16.;}return sum;}`
// A scan as sharp as it was made: the colour of the packed picture, which is soft, and the drawing of the one that has no colour.
// `mark` is how much lighter or darker a point is than what is around it, so it is good for relief too. What is gold is brighter there than anything else.
// Further away the packed picture is enough.
const scanned = `
uniform sampler2D fine;float mark=1.,gold=0.;
vec3 scanned(sampler2D t,vec2 uv,vec3 had,float punch){vec2 n=vec2(textureSize(t,0)),dx=dFdx(uv)*n,dy=dFdy(uv)*n;float p=dot(dx,dx),q=dot(dy,dy),near=1.-smoothstep(.4,1.8,.5*log2(max(max(p,q),1e-8))),l=max(.5*log2(max(min(p,q),1e-8)),0.)+2.;
  if(near<=0.)return had;float a=texture2D(fine,uv).r/.82,b=max(min(textureLod(fine,uv,l+1.).r/.82,1.),.02);gold=smoothstep(1.07,1.16,a);mark=mix(1.,pow(max(a/b,.05),2.1*punch),near);return mix(had,textureLod(t,uv,l).rgb*mark,near);}`
// Tea from the cup that was knocked over, and what a damp cloth left behind. x: how wet, 0 to 1. y: the height of the water in mm.
export const puddle = `
float soft2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec3 q;
  vec4 h;for(int k=0;k<4;k++){q=fract(vec3((i+vec2(k&1,k>>1)).xyx)*.1031);q+=dot(q,q.yzx+33.33);h[k]=fract((q.x+q.y)*q.z);}return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
float pool(vec2 p,vec2 at,vec2 size,float turn){vec2 d=p-at;float c=cos(turn),s=sin(turn);d=vec2(c*d.x+s*d.y,c*d.y-s*d.x)/size;return 1.-length(d);}
vec2 wetness(vec2 p){
  float edge=(soft2(p*34.)-.5)*.5+(soft2(p*95.)-.5)*.2,k=max(max(pool(p,vec2(.015,.172),vec2(.215,.062),.05),pool(p,vec2(-.3,.142),vec2(.1,.034),-.14)),max(pool(p,vec2(-.412,.152),vec2(.062,.028),.2),pool(p,vec2(.29,.246),vec2(.1,.042),.12)));
  k=max(k,pool(p,vec2(-.452,.232),vec2(.086,.05),.9));
  k=max(k,max(pool(p,vec2(-.37,.052),vec2(.085,.026),.08),max(pool(p,vec2(.235,.3),vec2(.034,.022),.3),pool(p,vec2(.02,-.275),vec2(.07,.026),-.3))));
  k+=edge*.55;float film=smoothstep(.42,.72,soft2(p*6.+3.)+(soft2(p*21.)-.5)*.35)*.34;
  return vec2(max(smoothstep(.0,.1,k),film),smoothstep(.0,.3,k));}`
// Each sets relief (mm), shade (colour factor) and rub (added roughness). mm: position in millimetres.
const surfaces = {
  // Walnut under a coat of varnish. The grain runs along U: a ring for every year, which gets darker and stops short,
  // and the open pores, long dark slits as fine as a hair. The scan has neither, seen from so close, and its red comes in blotches.
  table: `vec2 g=vMapUv*550.,px=fwidth(g);float a=seen(max(px.y*1.6,px.x*.16)),b=seen(max(px.y*4.5,px.x*.5));
    float sway=grain(vec2(g.x*.011,g.y*.045))*2.+grain(vec2(g.x*.05,g.y*.16)+9.)*.35,fibre=grain(vec2(g.x*.16,g.y*1.7)),fine=grain(vec2(g.x*.5,g.y*5.));
    float ring=g.y*.19+sway*1.6,year=floor(ring),part=ring-year,late=smoothstep(.25,.93,part)*(1.-smoothstep(.95,1.,part))*(.35+.65*speck(vec2(year,3.)))*seen(fwidth(ring)*1.3);
    float slit=max(pores(g,vec2(6.5,.5),.075,.62-.3*late,px),pores(g+vec2(31.7,.23),vec2(3.4,.31),.045,.5-.25*late,px)*.8);
    {float l0=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(1.62,.86,.42),vec3(1.5,.94,.52),smoothstep(.02,.16,l0))*l0,.78);}
    relief=fibre*.012*a+fine*.005*b-slit*.05;shade=(1.+(fibre-.5)*.2*a+(fine-.5)*.16*b)*(1.-.4*late)*(1.-.66*slit);rub=slit*.4+(fibre-.5)*.1*a+(fine-.5)*.08*b;`,
  wood: `float px=length(fwidth(mm)),a=seen(px*2.),b=seen(px*6.),n=grain(mm*2.),k=grain(mm*6.);
    relief=n*.02*a+k*.008*b;shade=1.+(n-.5)*.24*a+(k-.5)*.22*b;rub=(k-.5)*.15*b;`,
  // Somebody painted this bowl for Christmas: fir trees, stars and hearts, cream and red on green, under a thick glaze. Lip and inside are cream, and the foot is bare clay.
  // vUv goes once round the bowl and along its outline, from under the foot up the wall and over the lip to the middle of the inside. See BOWL in blender/world.py.
  bowl: `vec2 at0=vec2(vUv.x*28.,(1.-vUv.y)*323.7);float way=at0.y,px=max(length(fwidth(mm)),.004),a=seen(px*.4),c=seen(px*4.),edge0=max(.1,px*.6),cloud=grain(mm*.05+3.),hand=grain(mm*.3)-.5+.22*(grain(mm*1.3)-.5);
    vec2 p0=vec2((fract(at0.x)-.5)*length(mm.xz-vec2(-672.5,201.9))*.2244,way-98.);float kind0=mod(floor(at0.x),4.),cream=9.,red=9.;
    if(abs(p0.y)<24.){vec2 q=abs(p0);
      if(kind0<.5){cream=min(min(max(q.x*.832+(p0.y-15.)*.555,5.6-p0.y),max(q.x*.804+(p0.y-9.4)*.594,-2.4-p0.y)),min(max(q.x*.776+(p0.y-2.6)*.631,-10.9-p0.y),max(q.x-1.7,max(-14.6-p0.y,p0.y+10.))));
        red=min(min(length(p0-vec2(.4,7.6)),length(p0-vec2(-3.2,.2))),min(min(length(p0-vec2(3.,1.4)),length(p0-vec2(5.6,-7.6))),min(length(p0-vec2(-5.4,-8.)),length(p0-vec2(-.2,-5.6)))))-1.25;cream=max(cream,.55-red);}
      else if(kind0>1.5&&kind0<2.5){vec2 h=(vec2(q.x,p0.y+10.5))/20.;float d=h.x+h.y>1.?length(h-vec2(.25,.75))-.35355:sqrt(min(dot(h-vec2(0.,1.),h-vec2(0.,1.)),dot(h-.5*max(h.x+h.y,0.),h-.5*max(h.x+h.y,0.))))*sign(h.x-h.y);red=d*20.;cream=abs(red-1.5)-.55;}
      else{if(q.y>q.x)q=q.yx;cream=max(max(q.y-5.35,(q.x-q.y-7.57)*.7071),max(.5-q.y,.5-(q.x-q.y)*.7071));red=length(p0)-1.5;cream=max(cream,.5-red);}
      vec2 e=vec2(abs(p0.x)-length(mm.xz-vec2(-672.5,201.9))*.1122,p0.y);red=min(red,length(e)-1.5);cream=min(cream,min(length(e-vec2(0.,5.2)),length(e+vec2(0.,5.2)))-1.);
      cream=min(cream,min(abs(abs(p0.y)-20.4)-.95,abs(abs(p0.y)-23.)-.32));}
    float lip=way-128.6-hand*.8,glazed=smoothstep(-edge0,edge0,way-18.-3.*grain(vec2(at0.x*.45,1.))-1.4*grain(vec2(at0.x*1.6,5.))),paint=smoothstep(edge0,-edge0,cream+hand*.42),dab=smoothstep(edge0,-edge0,red+hand*.42),pale=smoothstep(-edge0,edge0,lip);
    vec3 green=mix(vec3(.011,.058,.052),vec3(.018,.092,.078),smoothstep(.3,.7,cloud)),white0=vec3(.6,.53,.38)*(.9+.2*cloud),clay=vec3(.36,.2,.105)*(.72+.4*cloud+.24*grain(vec3(mm.x*.02,mm.y*1.3,mm.z*.02)));
    diffuseColor.rgb=mix(clay,mix(mix(mix(green,white0*(.88+.3*hand),paint*.96),vec3(.4,.028,.022)*(1.+.5*hand),dab),white0,pale),glazed);
    relief=glazed*.5+(paint+dab)*.09*a+(1.-glazed)*(grain(vec3(mm.x*.02,mm.y*1.3,mm.z*.02))*.07*a+grain(mm*5.)*.012*c);shade=1.;slick=.92*glazed;rub=(1.-glazed)*.5;`,
  crumb: `float px=length(fwidth(mm)),a=seen(px*1.7),b=seen(px*5.),n=grain(mm*1.7),k=grain(mm*5.);
    relief=n*.07*a+k*.026*b;shade=1.+(n-.5)*.3*a+(k-.5)*.3*b;rub=(k-.5)*.2*b;`,
  // A lemon under its wax: every pore is a dent, and between them it shines.
  zest: `float px=length(fwidth(mm)),a=seen(px*.3),b=seen(px*1.5),c=seen(px*5.),swell=grain(mm*.2),k=grain(mm*5.);vec2 c0=b>0.?cells(mm*.58+.4*grain(mm*.7)):vec2(.5,.9);float pit=smoothstep(.52,.05,c0.x)*b;
    diffuseColor.rgb=scanned(map,vMapUv,diffuseColor.rgb,.7);relief=swell*.8*a-pit*.16+(mark-1.)*.12+k*.002*c;shade=(1.-pit*.2)*(1.+(swell-.5)*.12*a)*(1.+(k-.5)*.08*c);even=.8;slick=.62;rub=0.;`,
  // Brown and dry, with a fuzz on it.
  peel: `float px=length(fwidth(mm)),a=seen(px*1.3),b=seen(px*5.),n=grain(mm*1.3),k=grain(mm*5.);
    relief=n*.012*a+k*.0035*b;shade=1.+(n-.5)*.14*a+(k-.5)*.12*b;rub=(n-.5)*.14*a+smoothstep(.62,.9,k)*.12*b;`,
  // An apple polished on a sleeve: the skin is smooth, it only rolls a little, and here and there the bloom is still on it.
  skin: `float px=length(fwidth(mm)),a=seen(px*.5),b=seen(px*5.),n=grain(mm*.4),k=grain(mm*5.),dull=smoothstep(.5,.85,grain(mm*.17));
    diffuseColor.rgb=scanned(map,vMapUv,diffuseColor.rgb,1.);{float l0=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4,.04,.026)*(.55+2.9*l0)+vec3(.5,.36,.16)*smoothstep(.1,.36,l0),.72);}relief=n*.06*a+(mark-1.)*.02+k*.0016*b;shade=1.+(k-.5)*.1*b;even=.86;slick=.72-.34*dull;rub=smoothstep(.66,.9,k)*.08*b;`,
  // A pomegranate is bound in leather too: a hard rind with fine pores, worn shiny where it was carried about, and brown where it rubbed on its neighbours.
  rind: `float px=length(fwidth(mm)),a=seen(px*.5),b=seen(px*1.6),c=seen(px*5.),n=grain(mm*.3),k=grain(mm*5.),dull=smoothstep(.42,.8,grain(mm*.12));vec2 c0=b>0.?cells(mm*.95+.5*grain(mm*.6)):vec2(.4,.8);float net=smoothstep(.0,.3,c0.y-c0.x),pore=smoothstep(.2,.07,c0.x)*smoothstep(.4,.7,grain(mm*.37+4.));
    diffuseColor.rgb=scanned(map,vMapUv,diffuseColor.rgb,1.2);{float l0=dot(diffuseColor.rgb,vec3(.3,.6,.1)),blush=grain(vec3(mm.x*.05,mm.y*.016,mm.z*.05)+2.);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.3,.018,.022),vec3(.5,.075,.03),blush)*(.6+1.6*l0),.8);}relief=n*.3*a+(mark-1.)*.012+net*.004*b-pore*.03*b+k*.002*c;shade=(1.-(1.-net)*.05*b)*(1.-pore*.3*b)*(1.+(k-.5)*.08*c);even=.9;slick=.7-.3*dull;rub=pore*.2+smoothstep(.6,.9,k)*.08*c;`,
  glaze: `float px=length(fwidth(mm)),a=seen(px*.8),b=seen(px*4.),n=grain(mm*.8),k=grain(mm*4.),dust=smoothstep(.83,.93,k);
    relief=n*.006*a+dust*.008*b;shade=1.-dust*.1*b+(n-.5)*.05*a;rub=dust*.3*b+(n-.5)*.05*a;`,
  // Old china: ink and gold under a glaze that has crackled, smooth as water where it has not.
  china: `float px=length(fwidth(mm)),a=seen(px*.3),b=seen(px*4.),n=grain(mm*.21),k=grain(mm*4.),dust=smoothstep(.86,.95,k)*b;
    diffuseColor.rgb=scanned(map,vMapUv,diffuseColor.rgb,1.5);gilt=gold;{float ink0=min(texture2D(fine,vMapUv).r/.82,.86)/.86;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.755,.69)*pow(ink0,3.6),smoothstep(1.6,.4,length(fwidth(vMapUv))*2048.));}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.66,.27),gilt);
    relief=n*.16*a+(min(mark,1.1)-1.)*.05+dust*.008+gilt*.05;shade=1.-dust*.1;rub=dust*.3;even=.94;slick=.7*(1.-gilt);bound=gilt;`,
  // Forty layers of butter and air: the scan knows them all. Where it is darkest it was brushed with egg, and that shines.
  // The scanned one lay on its pale side, and that side faces the window here. So it goes back into the oven for ten minutes.
  crust: `float px=length(fwidth(mm)),b=seen(px*2.2),c=seen(px*6.),n=grain(mm*2.2),k=grain(mm*6.);diffuseColor.rgb=scanned(map,vMapUv,diffuseColor.rgb,1.25);
    float dark=1.-smoothstep(.1,.34,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.8);
    float raw=smoothstep(.13,.24,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),heat=grain(mm*.07)*.6+grain(mm*.19+7.)*.4,done0=smoothstep(.3,.72,heat-(mark-1.)*.6+(mm.y-38.)*.009);
    diffuseColor.rgb*=mix(vec3(1.42,1.78,1.7),mix(vec3(.76,.5,.22),vec3(.4,.19,.065),done0),raw);
    relief=(mark-1.)*.34+n*.03*b+k*.006*c;shade=1.+(n-.5)*.16*b+(k-.5)*.16*c;slick=max(.5*dark,raw*(.16+.3*done0));rub=(k-.5)*.12*c;`,
  plain: `float px=length(fwidth(mm)),a=seen(px*1.5),b=seen(px*5.),n=grain(mm*1.5),k=grain(mm*5.);
    relief=n*.008*a+k*.004*b;shade=1.+(n-.5)*.12*a+(k-.5)*.12*b;rub=(k-.5)*.1*b;`,
  // An open crumb: round air pockets of every size, from as big as a head down to a pinprick, each with a paler rim.
  cake: `float px=length(fwidth(mm)),a=seen(px*.3),b=seen(px*.7),c=seen(px*1.9),d=seen(px*6.),big=grain(mm*.16),lump=grain(mm*.42),k=grain(mm*6.5);vec3 q=mm+1.1*vec3(grain(mm*.31),grain(mm*.31+9.),grain(mm*.31+17.));diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.62)*vec3(2.5,2.02,1.42);
    float c0=a>0.?cells(q*.3).x:1.,c1=b>0.?cells(q*.85+5.).x:1.,c2=c>0.?cells(q*2.3+2.).x:1.,r0=.04+.34*grain(mm*.11+3.),r1=.12+.38*grain(mm*.23+6.),hole=smoothstep(r0,r0-.15,c0)*a,pit=smoothstep(r1,r1-.17,c1)*b,pore=smoothstep(.36,.16,c2)*c;
    relief=big*.42*a+lump*.2*a-hole*.9-pit*.36-pore*.1+k*.02*d;shade=(1.+(big-.5)*.16*a+(lump-.5)*.2*a)*(1.-hole*.5)*(1.-pit*.42)*(1.-pore*.3)*(1.+(k-.5)*.3*d)*(1.+.4*a*smoothstep(r0+.12,r0,c0)*(1.-hole));rub=(k-.5)*.2*d+hole*.1-.06;
    // The scan has its cream on top, where nobody this small can see it. So it ran down the side while it was warm: 47 places round the rim, each drop with its own length.
    vec2 hub=mm.xz-vec2(-70.1,-100.4);float turn0=atan(hub.y,hub.x)*7.4803+.21,at0=floor(turn0),top=117.+4.*grain(vec2(turn0*.6,3.)),ice=top-mm.y,half0=5.4;
    for(int i=-1;i<=1;i++){float n0=mod(at0+float(i),47.),far0=speck(vec2(n0,1.)),wide0=mix(3.4,6.2,speck(vec2(n0,2.))),end0=top-mix(5.,62.,far0*far0),y0=mm.y-end0;
      float own0=wide0*(.86+.36*exp(-pow(y0/wide0*.8,2.))),drop=length(vec2((turn0-at0-float(i)-.5-(speck(vec2(n0,3.))-.5)*.34)*14.,min(y0,0.)))-own0,near0=max(5.-abs(ice-drop),0.)/5.;half0=mix(half0,min(own0*1.04,5.4),smoothstep(1.2,-1.2,drop-ice));ice=min(ice,drop)-near0*near0*1.25;}
    float thick=clamp(-ice/half0,0.,1.),round0=thick*(2.-thick)*.8+.2*sqrt(thick*(2.-thick)),iced=smoothstep(.1,-max(.3,px*.7),ice)*smoothstep(.84,.62,(normalize(vNormal)*mat3(viewMatrix)).y);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.55*exp(-max(ice,0.)/1.7)),vec3(.86,.93,1.),iced);even=iced*.97;slick=iced;milk=iced*smoothstep(0.,.42,thick);
    relief=mix(relief,round0*2.9+grain(mm*.13)*.8,iced);shade=mix(shade,.7+.3*round0,iced);rub=mix(rub,0.,iced);`,
  // The scan of the board is stretched round its sides, so there the fibres are drawn anew: long, thin and with open pores.
  board: `vec3 out0=normalize(vNormal)*mat3(viewMatrix);vec2 g=vec2(dot(mm,normalize(vec3(out0.z,1e-4,-out0.x))),mm.y),wide0=fwidth(g);float px=length(fwidth(mm)),side=smoothstep(.8,.5,abs(out0.y)),thin=mix(px,max(wide0.y,wide0.x*.09),side),a=seen(thin*.9),b=seen(thin*2.6),c=seen(px*6.),n=grain(mm*2.),k=grain(mm*6.);
    float bend=grain(vec2(g.x*.018,g.y*.12))*9.,band=grain(vec2(g.x*.012,g.y*.55+bend)),fibre=grain(vec2(g.x*.07,g.y*2.3+bend)),fine=grain(vec2(g.x*.24,g.y*6.2+bend)),pore=smoothstep(.68,.95,grain(vec2(g.x*.16+7.,g.y*4.4+bend)))*(.35+.65*fibre);
    vec3 all0=textureLod(map,vMapUv,12.).rgb,soft0=all0*dot(texture2D(map,vMapUv,4.).rgb,vec3(.2126,.7152,.0722))/dot(all0,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(diffuseColor.rgb,soft0*vec3(.95,.79,.68)*(1.+(band-.5)*.9),side*a);even=side*a*.9;
    relief=mix(n*.02*b+k*.008*c,fibre*.04*a+fine*.014*b-pore*.03*b,side);shade=mix(1.+(n-.5)*.24*b+(k-.5)*.22*c,1.+(fibre-.5)*.5*a+(fine-.5)*.42*b-pore*.38*b,side);rub=(k-.5)*.15*c+side*(pore*.2-.1);
    // Where it was sawn across there are the rings of the tree, and every fibre is an open end.
    float end0=side*smoothstep(.6,.85,abs(dot(out0.xz,vec2(.988,-.156))));if(end0>0.){vec2 heart=vec2(dot(mm.xz+vec2(30.2,100.4),vec2(.156,.988))*.8+24.,mm.y+38.);float far0=length(heart),ring=grain(vec2(far0*.4+grain(mm*.08)*2.4,2.)),slim=grain(vec2(far0*1.6+grain(mm*.2),5.)),ray0=grain(vec2(atan(heart.x,heart.y)*64.,far0*.06)),hole0=b>0.?smoothstep(.36,.1,cells(mm*1.3).x)*b:0.;
      relief=mix(relief,ring*.07*a+slim*.03*b+ray0*.02*b-hole0*.07+k*.006*c,end0);shade=mix(shade,(1.+(ring-.5)*.85*a+(slim-.5)*.34*b+(ray0-.5)*.26*b)*(1.-hole0*.42)*.8,end0);}`,
  // Printed card. Ink rubs off along the edges first and leaves the paper.
  label: `float px=length(fwidth(mm)),a=seen(px*1.2),b=seen(px*4.),across=grain(vec3((mm.x+mm.z)*1.1,mm.y*6.,1.)),down=grain(vec3((mm.x+mm.z)*5.,mm.y*.9,5.)),k=grain(mm*7.);vec2 e=min(vMapUv,1.-vMapUv)*vec2(54.,35.);
    float rough0=grain(mm*.5),worn=1.-smoothstep(0.,.16+1.5*pow(grain(mm*.33+2.),4.)+.55*pow(grain(mm*1.6),2.),min(e.x,e.y)+.1),nick=smoothstep(.8,.9,grain(mm*1.9))*smoothstep(4.,0.,min(e.x,e.y)),line=grain(vec2(dot(mm.xy,vec2(.42,.91))*3.4,dot(mm.xy,vec2(.91,-.42))*.05)),scuff=smoothstep(.88,.97,line)*.4+smoothstep(.74,.9,k)*.2*b;
    diffuseColor.rgb=mix(diffuseColor.rgb*(.86+.2*rough0),vec3(.6,.47,.31),clamp(max(max(worn,nick*.8),scuff*.55),0.,1.));
    relief=(across+down)*.012*a+k*.004*b-worn*.05;shade=1.+(across+down-1.)*.2*a+(k-.5)*.16*b;rub=worn*.25-(rough0-.5)*.25;`,
  card: `float px=length(fwidth(mm)),a=seen(px*1.2),b=seen(px*4.),across=grain(vec3((mm.x+mm.z)*1.1,mm.y*6.,1.)),down=grain(vec3((mm.x+mm.z)*5.,mm.y*.9,5.)),k=grain(mm*7.),fleck=smoothstep(.8,.92,grain(mm*2.7));
    relief=(across+down)*.016*a+k*.006*b;shade=(1.+(across+down-1.)*.32*a+(k-.5)*.2*b)*(1.-fleck*.3*a)*(.86+.28*grain(mm*.4));rub=(k-.5)*.1;`,
  // Pressed sugar: crystals packed together, each with a flat face of its own that flashes at its own angle.
  sugar: `float px=length(fwidth(mm)),a=seen(px*1.1),b=seen(px*1.7),c=seen(px*6.5),lump=grain(mm*.45),n=grain(mm*1.3),fine=grain(mm*6.5);
    vec3 g=askew*mm*1.9,i0=floor(g-.5),own=vec3(0.);float d1=9.,d2=9.,face=0.;for(int i=0;i<8;i++){vec3 o=i0+vec3(i&1,(i>>1)&1,i>>2),h=vec3(speck(o),speck(o+31.),speck(o+57.)),v=g-o-.5-(h-.5)*.84;float d=dot(v,v);if(d<d1){d2=d1;d1=d;own=h;face=dot(v,fract(h*7.3)-.5);}else d2=min(d2,d);}
    float gap=smoothstep(.16,.0,sqrt(d2)-sqrt(d1)),flash=smoothstep(.965,.995,fract(own.x*9.+dot(normalize(vViewPosition),vec3(3.1,2.3,1.7))))*smoothstep(.34,.1,sqrt(d1))*c;
    relief=lump*.22+n*.035*a+(face*.085-gap*.012)*b+fine*.006*c;shade=(1.-gap*.1*b)*(1.+(own.y-.5)*.1*b)*(1.+(n-.5)*.1*a)*(1.+(fine-.5)*.12*c)*1.2+flash*.9*b;rub=-flash*.5*b;`,
  // Bound in leather a long time ago: grain like dry earth, finer grain inside it, stains, and high places rubbed smooth.
  leather: `float px=length(fwidth(mm)),a=seen(px*.8),b=seen(px*2.3),stain=grain(mm*.13),k=grain(mm*6.);vec2 c0=a>0.?cells(mm*.86+.7*grain(mm*.5)):vec2(0.,1.),c1=b>0.?cells(mm*2.2+9.):vec2(0.,1.);float fold=smoothstep(0.,.32,c0.y-c0.x),fine=smoothstep(0.,.36,c1.y-c1.x);
    relief=fold*.05*a+fine*.018*b+k*.003*b;shade=mix(1.,.6+.4*fold,a)*mix(1.,.8+.2*fine,b)*(.82+.36*stain);rub=(stain-.5)*.3-fold*.1*a;
    // The back of a book: dyed, bound over cords, and gilded with what is printed on it. The pile lies flat, so the height says which book it is.
    vec2 fx=vec2(-dFdx(vMapUv.y)/.1475,-dFdx(mm.y)/180.),fy=vec2(-dFdy(vMapUv.y)/.1475,-dFdy(mm.y)/180.);
    if(vMapUv.x>.587&&vMapUv.y<.157){int n0=mm.y<39.?0:mm.y<75.?1:mm.y<111.?2:mm.y<146.?3:4;float low0[5]=float[5](0.,39.,75.,111.,146.),tall0[5]=float[5](39.,36.,36.,35.,33.);
      vec3 dye0[5]=vec3[5](vec3(.2,.022,.016),vec3(.026,.1,.056),vec3(.4,.18,.055),vec3(.03,.06,.15),vec3(.15,.03,.07));vec2 at0=vec2(1.-(vMapUv.y-.0055)/.1475,1.-clamp((mm.y-low0[n0])/tall0[n0],0.,1.));
      float cord=0.,grime=0.,along0=at0.x*${LONG.toFixed(1)};for(int i=0;i<4;i++){float q=abs(along0-vec4(${CORDS.map(c => c.toFixed(1)).join()})[i]);cord=max(cord,sqrt(max(0.,1.-q*q/7.3)));grime=max(grime,smoothstep(2.2,.0,abs(q-3.1)));}
      float wear=grain(mm*.8)*.55+grain(mm*2.7)*.45;gilt=smoothstep(.34,.62,textureGrad(spines,vec2(at0.x,(float(n0)+at0.y)/5.),fx,fy).r)*smoothstep(.2,.42,wear)*(1.-cord);
      float rubbed=cord*smoothstep(.45,.75,wear)*.5;diffuseColor.rgb=mix(mix(dye0[n0]*(.7+.6*stain),vec3(.36,.2,.11),rubbed),vec3(.98,.68,.26),gilt);bound=1.;even=1.;
      relief=relief*(1.-gilt*.7)+cord*1.5-gilt*.05;shade=mix(shade*(1.-.45*grime),.8+.4*k,gilt);}`,
  // The edge of a thick book: sheet upon sheet, never quite level.
  paper: `float py=max(fwidth(mm.y),length(fwidth(mm.xz))*.06),a=seen(py*1.2),b=seen(py*4.2),w=mm.x+mm.z,sag=grain(vec2(w*.03,mm.y*.1))*1.6,bundle=grain(vec2(w*.012,mm.y*1.6+sag)),sheet=grain(vec2(w*.02,mm.y*5.4+sag*3.4)),fine0=grain(vec2(w*.03,mm.y*11.+sag*7.)),c=seen(py*8.5),sewn=smoothstep(.07,.0,abs(fract(mm.y*.31+sag*.31)-.5))*a;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.58,.44)*(.55+.9*dot(diffuseColor.rgb,vec3(.3,.6,.1))),.62);relief=bundle*.05*a+sheet*.03*b+fine0*.012*c-sewn*.09;shade=(1.+(bundle-.5)*.2*a+(sheet-.5)*.5*b+(fine0-.5)*.42*c)*(1.-sewn*.34)*(.9+.2*grain(mm*.2));rub=0.;`,
  // The side of the box that lights matches: rows of grit, with the marks of the ones that were struck.
  striker: `float px=length(fwidth(mm)),a=seen(px*1.8),k=grain(mm*6.);vec2 h=mm.xz*1.5;h.x+=.5*mod(floor(h.y),2.);float dot0=smoothstep(.42,.3,length(fract(h)-.5));relief=dot0*.05*a+k*.01;shade=1.+dot0*.9*a+(k-.5)*.4;`,
  // Split wood: it never breaks straight.
  splint: `vec2 g=vUv*50.;float px=length(fwidth(mm)),a=seen(px*3.),b=seen(px*8.),fibre=grain(vec2(g.x*5.5,g.y*.28)),fine=grain(vec2(g.x*15.,g.y*.7)),dark=smoothstep(.68,.92,grain(vec2(g.x*4.+3.,g.y*.13)));
    relief=(fibre*.05+dark*-.03)*a+fine*.014*b;shade=(1.+(fibre-.5)*.5*a+(fine-.5)*.36*b)*(1.-dark*.35*a)*(.85+.3*grain(vec2(g.x*2.,g.y*.05)));rub=(fine-.5)*.1;`,
  // A cup of thin aluminium, dented by whoever opened the packet. Its folds are in `pressed`.
  tin: `float px=length(fwidth(mm)),b=seen(px*5.),wall=smoothstep(.75,.35,abs((normalize(vNormal)*mat3(viewMatrix)).y)),smear=grain(vec3(mm.x*.6,mm.y*2.4,mm.z*.6)),k=grain(mm*6.);
    relief=wall*grain(mm*.16)*.3+k*.004*b;shade=1.-(smear-.5)*.2;{ vec2 o=folds(mm);shade*=mix(1.,.42+.7*smoothstep(-1.,-.1,sin(o.x)),o.y); }rub=(smear-.5)*.2+(k-.5)*.1*b-.04;`
}
// The folds of a pressed cup run round it. Their slope is worked out and not measured between two pixels, and it only ever turns sideways, so nothing tears where they run out under the rim.
const folding = `vec2 folds(vec3 mm){vec2 o=mm.xz-teaAt[0].xz*1000.;for(int i=1;i<3;i++){vec2 q=mm.xz-teaAt[i].xz*1000.;if(dot(q,q)<dot(o,o))o=q;}
  float t=atan(o.y,o.x);return vec2(t*58.+1.1*sin(t*7.)+.8*sin(t*17.+1.7),smoothstep(14.4,11.6,mm.y)*smoothstep(-.1,1.2,mm.y)*seen(length(fwidth(mm))*.95)*smoothstep(18.7,19.,length(o)));}\n`
const pressed = `{ vec3 mm = (cameraPosition - vViewPosition * mat3(viewMatrix)) * 1000., wn = normal * mat3(viewMatrix); vec2 o = mm.xz - teaAt[0].xz * 1000.; for (int i = 1; i < 3; i++) { vec2 q = mm.xz - teaAt[i].xz * 1000.; if (dot(q, q) < dot(o, o)) o = q; }
    float turnd = atan(o.y, o.x), px = length(fwidth(mm)), low = smoothstep(14.4, 11.6, mm.y) * smoothstep(-.1, 1.2, mm.y) * smoothstep(.75, .35, abs(wn.y));
    float w = folds(mm).x, slope = cos(w) * (.62 + .38 * sin(turnd * 23. + .6)); slope = slope * .34 + .07 * sin(turnd * 211. + mm.y * .12) * seen(px * 2.2);
    vec2 out2 = normalize(o); normal = normalize(normal + (viewMatrix * vec4(-out2.y, 0., out2.x, 0.)).xyz * slope * low * seen(px * .95)); }`

const OWN = {label: 'label', 'box paper': 'card', strike: 'striker', splint: 'splint', tin: 'tin', carrot_cake: 'cake', wooden_cutting_board: 'board', bowl: 'bowl', sugar: 'sugar', book_encyclopedia_set_01_cover: 'leather', book_encyclopedia_set_01_paper: 'paper'}
export const SHARP = /^(china|crust|zest|skin|rind)$/ // these come with a grey picture of their own, see FINE in phone.js
export const kind = name => OWN[name] || (/table wood/.test(name) ? 'table' : /crumbs/.test(name) ? 'crumb' : /cutting|bowl|spoon|shelves|floor/.test(name) ? 'wood' : /croissant/.test(name) ? 'crust' : /cake/.test(name) ? 'crumb' : /apple/.test(name) ? 'skin' : /pomegranate/.test(name) ? 'rind' : /lemon/.test(name) ? 'zest' : /kiwi/.test(name) ? 'peel' : /tea_set/.test(name) ? 'china' : /vase|jug|pot_enamel/.test(name) ? 'glaze' : 'plain')

// Static surfaces: the atlas already holds sky and bounce light, so the
// environment only supplies reflections, dimmed where the bake is dark.
export function baked(material, atlas, range) {
  const wax = /^wax/.test(material.name), surface = kind(material.name), sharp = SHARP.test(surface), drawn = /^(card|striker|splint|tin|sugar|bowl)$/.test(surface), close = drawn || !!material.map
  // The edges of the pages are thinner than a dot of the light maps, so they take the mean of what is around them. Otherwise they show nothing but blocks.
  const look = map => surface === 'paper' ? `broad(${map}, vLightMapUv)` : `texture2D(${map}, vLightMapUv)`
  if (drawn) material.defines = {...material.defines, USE_UV: ''}
  if (material.name === 'plaster') material.color.multiply(new T.Color(.6, .72, 1.1)) // yellow plaster turns olive in moonlight
  if (surface === 'tin') { material.metalness = .74; material.color.setRGB(.86, .87, .9) }
  material.lightMap = atlas
  material.lightMapIntensity = range * Math.PI
  material.onBeforeCompile = shader => {
    shader.uniforms.cutaway = cutaway; shader.uniforms.turn = turn; shader.uniforms.blockers = blockers; shader.uniforms.spines = spines; if (sharp) shader.uniforms.fine = fines[material.name]; Object.assign(shader.uniforms, fires)
    const round = /^(china|skin|rind|zest|bowl)$/.test(surface)
    // A cup is made of flat pieces, and the piece that turns away from the flame would cast a hard shadow on itself. So it looks for its shadow a millimetre further out.
    if (round) shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', T.ShaderChunk.shadowmap_vertex.replace('pointLightShadows[ i ].shadowNormalBias', '.0012'))
    shader.fragmentShader = `#define BAKED\n${round ? '#define ROUND\n' : ''}${surface === 'china' ? '#define CHINA\n' : ''}uniform float turn,fairyGlow;uniform vec4 cutaway,blockers[${BLOCKERS}];uniform sampler2D candles,fairy,tall,spines;${surface === 'paper' ? 'vec4 broad(sampler2D m,vec2 uv){vec4 s=vec4(0.);for(int k=0;k<8;k++){float t=float(k)*2.4;s+=textureLod(m,uv+vec2(cos(t),sin(t))*sqrt(float(k)+.5)*2.2/vec2(textureSize(m,0)),1.6);}return s*.125;}\n' : ''}uniform float tallGlow;uniform vec3 tallAt[3],tallNow;uniform vec3 warm,candleGlow,candle,nearest,tea,melt,teaAt[3];uniform float fill,kick;float relief=0.,shade=1.,rub=0.,even=0.,milk=0.,slick=0.,gilt=0.,bound=0.;vec2 wet=vec2(0.);\n` + china + noise + (sharp ? scanned : '') + puddle + (surface === 'tin' ? folding : '') + lens + '\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      ${surface === 'table' ? '' : `if (cutaway.w > 0.) { vec3 p = -vViewPosition; float t = dot(p, cutaway.xyz) / dot(cutaway.xyz, cutaway.xyz);
        float open = length(p - cutaway.xyz * t) / (cutaway.w * min(1., (1. - t) * 4.));
        if (t < .94 && smoothstep(1.2, .5, open) > fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715))))) discard; }`}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${close ? `{ vec3 mm = (cameraPosition - vViewPosition * mat3(viewMatrix)) * 1000.; ${surfaces[surface]} ${surface === 'table' ? 'if (mm.y > -.6) { wet = wetness(mm.xz * .001); relief *= 1. - wet.y; shade *= 1. - .5 * wet.x; }' : ''} diffuseColor.rgb *= shade; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(clamp(roughnessFactor + rub, .04, 1.), .17, slick); roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * .62, wet.x), .055, wet.y);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      ${/^(leather|china)$/.test(surface) ? 'roughnessFactor = mix(roughnessFactor, clamp(mix(.56, .36, gilt) + rub * .6, .2, 1.), bound); metalnessFactor = mix(metalnessFactor, gilt * .55, bound);' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${/holders_candles/.test(material.name) ? `{ vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix); for (int i = 0; i < 3; i++) { vec3 d = p - tallAt[i]; if (dot(d.xz, d.xz) < .0006) totalEmissiveRadiance += mix(vec3(1., .3, .055), vec3(1., .6, .24), exp(d.y / .008)) * tallNow[i] * (3.4 * exp(d.y / .0075) + 1.1 * exp(d.y / .03)); } }` : ''}
      ${wax ? `{ vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix); int i = 0; for (int k = 1; k < 3; k++) if (distance(p, teaAt[k]) < distance(p, teaAt[i])) i = k;
        // Light goes into wax: pale round the wick, amber at the rim. What has melted is clear, and the flame stands in it upside down.
        vec2 d = p.xz - teaAt[i].xz; float r = length(d), a = atan(d.y, d.x), rim = mix(.0035, .0135, melt[i]) + .0005 * sin(a * 2. + float(i) * 2.) + .0003 * sin(a * 5. + 1.3), clear = (1. - smoothstep(-.0003, .0005, r - rim)) * smoothstep(.02, .2, melt[i]);
        vec3 deep = mix(vec3(1., .3, .055), vec3(1., .62, .25), exp(-r / .0055)); totalEmissiveRadiance += deep * tea[i] * (4.2 * exp(-r / .0036) + 1.5 * exp(-r / .0155)) * mix(1., .55, clear) + vec3(1., .5, .15) * tea[i] * .3 * exp(-abs(r - rim) / .0007) * smoothstep(.02, .2, melt[i]);
        vec3 v = normalize(cameraPosition - p), up = normalize(vec3(.03 * sin(a * 2. + r * 900.), 1., .03 * cos(a * 3. - r * 700.))), m = reflect(-v, up); float t = dot(teaAt[i].xz - p.xz, m.xz) / max(dot(m.xz, m.xz), 1e-5), y = (p.y + m.y * t - teaAt[i].y + .0058) / .0135, off = length(p.xz + m.xz * t - teaAt[i].xz);
        float face = 1. - max(dot(v, up), 0.), bright = .05 + .95 * face * face * face * face * face; if (t > 0.) totalEmissiveRadiance += vec3(1., .7, .32) * 9. * tea[i] * bright * clear * smoothstep(0., .12, y) * smoothstep(1.05, .5, y) * smoothstep(.0026, .0011, off / (.35 + .65 * smoothstep(1.1, .3, y))); }` : ''}`)
      // Plus, where three.js has minus: vViewPosition points from the surface to the eye, so both tangents are negated.
      .replace('#include <normal_fragment_maps>', `${surface === 'table' ? T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', 'along( normalMap, vNormalMapUv )') : /^(peel|zest|crust)$/.test(surface) ? T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', `texture2D( normalMap, vNormalMapUv, ${surface === 'crust' ? '1.' : '1.9'} ).xyz`) : '#include <normal_fragment_maps>'}
      ${surface === 'table' ? 'normal = normalize(mix(normal, nonPerturbedNormal, wet.y * .97));' : /^(board|cake|leather|skin|rind|china|zest)$/.test(surface) ? 'normal = normalize(mix(normal, nonPerturbedNormal, even));' : ''}
      ${surface === 'tin' ? pressed : ''}
      ${close ? `{ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        // Where two kinds of surface meet, the height jumps from one pixel to the next. No slope is steeper than about fifty degrees, so nothing glitters along an edge.
        vec2 rise = vec2(dFdx(relief), dFdy(relief)), most = vec2(length(px), length(py)) * 1200.; rise = clamp(rise, -most, most);
        normal = normalize(abs(det) * normal + sign(det) * (rise.x * r1 + rise.y * r2) * .001); }` : ''}`)
      .replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '').replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', `vec4 lightMapTexel = ${look('lightMap')}; lightMapTexel.rgb *= lightMapTexel.rgb * vec3(${NIGHT.join()}); // stored as its square root, see tools/lights.py${surface === 'table' ? '' : `
        { float own = dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)), dim = own * ${range.toFixed(4)}; ${surface === 'china'
          // China is many small patches on the light map. A patch must not look at its neighbours there, or the foot of a cup shows them as steps.
          ? `lightMapTexel.rgb = mix(vec3(.8, 1.02, 1.3) * fill * ${(.62 / range).toFixed(4)}, lightMapTexel.rgb, smoothstep(fill * .5, fill * 2.6, dim));`
          : `vec3 low = vec3(0.); for (int k = 0; k < 8; k++) { float turn = float(k) * 2.4; vec2 o = vec2(cos(turn), sin(turn)) * sqrt(float(k) + .5) * 2.6; vec3 q = textureLod(lightMap, vLightMapUv + o / vec2(textureSize(lightMap, 0)), 2.).rgb; low += q * q * .125; }
          float l0 = min(dot(low, vec3(.2126, .7152, .0722)), own * 3. + .0004), most = fill * fill; dim = l0 * ${range.toFixed(4)}; ${surface === 'paper'
          // The edges of the pages are too fine for the light map: where it is dark it holds nothing but blocks. There one even grey stands in for it.
          ? `lightMapTexel.rgb = mix(vec3(.8, 1.02, 1.3) * fill * ${(.55 / range).toFixed(4)}, lightMapTexel.rgb, smoothstep(fill * .7, fill * 3., dim));`
          : `lightMapTexel.rgb = mix(lightMapTexel.rgb, l0 * vec3(.8, 1.02, 1.3), .97 * smoothstep(fill * 1.8, fill * .6, dim)) * sqrt(1. + most / max(dim * dim, most * .035));`}`} }`}`)
        + `
      vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), wn = nonPerturbedNormal * mat3(viewMatrix), bent = geometryNormal * mat3(viewMatrix);
      {
        // Each tea light: its baked light, bent by the relief of the surface, and for the nearest one the live shadow of whoever stands in it.
        vec3 burn = ${look('candles')}.rgb; burn *= burn * candleGlow;${wax ? ' burn *= .004; // its own flame stands on it, see above' : surface === 'sugar' ? ' burn *= .42; // sugar beside a candle is the brightest thing there is, but it is not a lamp' : ''}
        for (int i = 0; i < 3; i++) if (candle[i] > 0.) {
          vec3 l = teaAt[i] - spot; float d2 = dot(l, l); l /= sqrt(d2); float flatly = dot(wn, l);
          if (flatly > .01) burn[i] *= mix(1., clamp(max(0., dot(bent, l)) / max(flatly, .06), 0., 2.6), .85);
          #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 1
          if (nearest[i] > .5 && flatly > 0.) { float e = candle[i] * flatly / d2, s = getPointShadow(pointShadowMap[1], pointLightShadows[1].shadowMapSize, 1., pointLightShadows[1].shadowBias, pointLightShadows[1].shadowRadius, vPointShadowCoord[1], pointLightShadows[1].shadowCameraNear, pointLightShadows[1].shadowCameraFar);
            burn[i] = max(burn[i] - e * (1. - s), burn[i] * .1); }
          #endif
        }
        // The tall candles by the window: three flames, close together, so one direction does for all of them.
        float high = ${look('tall')}.r; high *= high; high *= high; { vec3 l = normalize(tallAt[0] - spot); float flatly = dot(wn, l); if (flatly > .01) high *= mix(1., clamp(max(0., dot(bent, l)) / max(flatly, .06), 0., 2.6), .85); }
        vec3 bulbs = ${look('fairy')}.rgb; irradiance += (burn.x + burn.y + burn.z + high * tallGlow) * warm + bulbs * bulbs * fairyGlow;
        ${surface === 'table' ? '' : 'irradiance += PI * atLens(cameraPosition - spot, bent);'}
        // The far lamps are too weak for shadows of their own. Where the night does not get in, they do not either.
        float nook = clamp(dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)) * ${(range * 7).toFixed(4)}, .3, 1.);
        ${LAMPS.filter(l => l.light).map(({at, light}) => `{ vec3 l = vec3(${at.map(v => v.toFixed(3)).join()}) - spot; float d2 = dot(l, l); irradiance += vec3(${light.map(v => v.toFixed(4)).join()}) * nook * max(0., dot(bent, l) / sqrt(d2) * .85 + .15) / (d2 + .03); }`).join('\n        ')}
      }
      {
        float open = dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)) * ${range.toFixed(4)};
        radiance *= clamp(open * 9., .08, 1.15);
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        float open = 1., stood = 1.;
        for (int i = 0; i < ${BLOCKERS}; i++) { vec3 d = blockers[i].xyz - spot; float r = blockers[i].w, q = dot(d, d); stood *= 1. - .8 * exp(-q / max(r * r * 1.5, 1e-9));
          if (q < r * r * 40.) open *= 1. - .92 * clamp(dot(wn, d) / sqrt(q) * .8 + .2, 0., 1.) * min(1., r * r / q); }
        #if NUM_POINT_LIGHTS > 0
        // What the match lights throws some of it on, so nothing beside it is black, not even in its shadow.
        { vec3 to = pointLights[0].position - geometryPosition; float d = length(to), round0 = dot(geometryNormal, to / d) * .5 + .5; reflectedLight.indirectDiffuse += material.diffuseColor * firelit(material.diffuseColor) * RECIPROCAL_PI * pointLights[0].color * min(getDistanceAttenuation(d, pointLights[0].distance, pointLights[0].decay), 1800.) * ${surface === 'china' ? '(.45 + .55 * round0) * .2' : /^(zest|skin|rind|peel)$/.test(surface) ? '(.4 + .6 * round0) * .15' : surface === 'table' ? '(.1 + .9 * round0 * round0) * .05' : surface === 'leather' ? '(.34 + .66 * round0 * round0 + 5. * smoothstep(-.3, -.9, wn.y)) * .12' : '(.3 + .7 * round0 * round0 + 2.6 * smoothstep(-.3, -.9, wn.y)) * .065'}; } // fruit is mostly water, and light goes round in it. What hangs over the table gets most: the table is lit, and right under it
        #endif
        ${surface === 'table' ? '' : `{ // A cold edge round what stands in the dark, from the window behind it: without it a croissant in front of a dark wall is a hole.
          float turned = 1. - max(dot(geometryNormal, geometryViewDir), 0.), had = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.2126, .7152, .0722));
          reflectedLight.indirectDiffuse += (material.diffuseColor * .75 + .02) * vec3(.34, .78, 1.) * kick * turned * turned * turned * smoothstep(-.7, .5, wn.y) * smoothstep(.05, .0, had); }`}
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= stood; reflectedLight.directSpecular *= stood;
      }
      ${surface === 'sugar' ? `{
        // Light wanders about inside sugar: it bleeds round corners and into shadows.
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
        float seep = wideShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize.x, directionalLightShadows[0].shadowBias, directionalLightShadows[1].shadowRadius, 15., vDirectionalShadowCoord[0]);
        reflectedLight.directDiffuse = reflectedLight.directDiffuse * .86 + diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * seep * .3;
        #endif
        #if NUM_POINT_LIGHTS > 0
        { vec3 to = pointLights[0].position - geometryPosition; float d = length(to), round0 = dot(geometryNormal, to / d) * .5 + .5; reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * pointLights[0].color * min(getDistanceAttenuation(d, pointLights[0].distance, pointLights[0].decay), 1800.) * round0 * .2; }
        #endif
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(dot(reflectedLight.indirectDiffuse, vec3(.3333))), .35) * 2.2;
      }` : ''}
      ${surface === 'cake' ? `if (milk > 0.) {
        // Icing is wet, and light goes into it: it glows round its edges, and the window and the flame stand in it.
        #if NUM_POINT_LIGHTS > 0
        { vec3 to = pointLights[0].position - geometryPosition; float d = length(to), round0 = dot(geometryNormal, to / d) * .5 + .5; reflectedLight.indirectDiffuse += milk * vec3(.92, .86, .74) * RECIPROCAL_PI * pointLights[0].color * min(getDistanceAttenuation(d, pointLights[0].distance, pointLights[0].decay), 1800.) * round0 * .26; }
        #endif
        vec3 v = normalize(cameraPosition - spot), r = reflect(-v, bent); float turned = 1. - max(dot(bent, v), 0.), gleam = .05 + .95 * turned * turned * turned * turned * turned;
        reflectedLight.indirectSpecular += milk * gleam * vec3(.5, .95, 1.25) * smoothstep(.45, .9, dot(normalize(r.xz + 1e-5), vec2(-.407, -.913))) * smoothstep(-.1, .25, r.y) * smoothstep(1., .75, r.y);
      }` : ''}
      ${surface === 'tin' ? `{
        // Thin metal is neither a mirror nor matt. Each fold shows a smear of what stands in front of it: the wood at its foot, the window, the lamps in the room, and the dark between them.
        vec3 v = normalize(cameraPosition - spot), r0 = reflect(-v, bent), seen0 = vec3(0.); float burns = 0., first = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715))));
        for (int i = 0; i < 3; i++) burns += tea[i] * smoothstep(.05, .03, distance(teaAt[i].xz, spot.xz));
        for (int k = 0; k < 6; k++) {
          float at = (float(k) + first) / 6., much = (1. - abs(at * 2. - 1.)) / 3.; vec3 r = normalize(r0 + vec3(0., mix(-.42, .62, at), 0.)); vec2 to = normalize(r.xz + 1e-5); float away = smoothstep(.12, .92, dot(to, vec2(-.407, -.913)));
          vec3 show = vec3(.066, .082, .108) + vec3(.27, .62, .8) * away * smoothstep(-.1, .25, r.y);
          show += (vec3(.62, .34, .13) * smoothstep(.94, .995, dot(to, vec2(.62, .78))) + vec3(.7, .33, .11) * smoothstep(.965, .998, dot(to, vec2(-.32, .95))) + vec3(.5, .22, .07) * smoothstep(.95, .997, dot(to, vec2(-.97, .22)))) * smoothstep(-.05, .2, r.y) * smoothstep(.75, .35, r.y) * .6;
          if (r.y < -.004) { vec3 wood = spot + r * min(max(spot.y, .0004) / -r.y, .3), near = vec3(.012, .009, .009) + vec3(.05, .1, .13) * away; near += vec3(.075, .04, .021) * burns * .16;
            #if NUM_POINT_LIGHTS > 0
            vec3 l = cameraPosition + pointLights[0].position * mat3(viewMatrix) - wood; float d2 = dot(l, l) + .00012; near += vec3(.034, .0185, .0098) * RECIPROCAL_PI * pointLights[0].color * max(l.y, 0.) / (d2 * sqrt(d2));
            #endif
            show = mix(show, near, smoothstep(-.004, -.08, r.y)); }
          seen0 += show * much;
        }
        // The film of oxide on it takes some of the colour out of all that.
        seen0 = mix(seen0, vec3(dot(seen0, vec3(.3, .5, .2))) * vec3(.94, 1., 1.08), .62);
        reflectedLight.indirectSpecular += seen0 * shade * 1.25 * (.5 + .5 * smoothstep(0., .0035, spot.y));
      }` : ''}`)
  }
  material.customProgramCacheKey = () => 'baked' + (close ? surface : '') + (wax ? 'wax' : '')
  return material
}
