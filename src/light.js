// One light model for the whole night.
// The kitchen is baked in Cycles once per light source: the moon's bounce, each tea light, the fairy lights. The game
// mixes them as fires are lit. The moon itself and the match in the hero's hand are live, with live shadows.
import * as T from 'three'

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
    #else
      ${fireLine}
    #endif`).replace(sunLine, line => `{ vec3 sunlit = directLight.color;
    ` + line + `
    #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
      directLight.color = min( directLight.color, sunlit * closeShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize.x, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, directionalLightShadows[ 1 ].shadowIntensity, vDirectionalShadowCoord[ 1 ] ) );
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
  float getPointShadow( sampler2D map, vec2 size, float intensity, float bias, float turn, vec4 coord, float near, float far ) {
    float len = length( coord.xyz ); if ( len >= far || len <= near ) return 1.;
    float dp = ( len - near ) / ( far - near ) + bias, ty = .5 / size.y; vec3 dir = coord.xyz / len, a = normalize( abs( dir.y ) < .9 ? cross( dir, vec3( 0., 1., 0. ) ) : cross( dir, vec3( 1., 0., 0. ) ) ), b = cross( dir, a );
    float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), ring = fract( turn * .7548777 ), sum = 0., n = 0., wide = clamp( ${'.0034'} / len, .008, .16 );
    for ( int i = 0; i < 6; i ++ ) {
      float t = float( i ) * 2.399963 + spin, d = unpackRGBAToDepth( texture2D( map, cubeToUV( dir + ( a * cos( t ) + b * sin( t ) ) * sqrt( ( float( i ) + ring ) / 6. ) * wide, ty ) ) );
      if ( d < dp ) { sum += near + d * ( far - near ); n ++; }
    }
    if ( n < .5 ) return 1.;
    float block = sum / n; wide = clamp( ${'.0034'} * ( len - block ) / max( block, .001 ) / len, 1.5 * ty, .22 ); float open = 0.;
    for ( int i = 0; i < 10; i ++ ) {
      float t = float( i ) * 2.399963 + spin; open += step( dp, unpackRGBAToDepth( texture2D( map, cubeToUV( dir + ( a * cos( t ) + b * sin( t ) ) * sqrt( ( float( i ) + ring ) / 10. ) * wide, ty ) ) ) );
    }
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
export const fires = {
  warm: {value: new T.Color(...WARM)}, candles: {value: null}, fairy: {value: null},
  candleGlow: {value: new T.Vector3()}, // what the baked light of each tea light is multiplied by
  candle: {value: new T.Vector3()}, // its strength in candela
  teaAt: {value: [new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0)]},
  nearest: {value: new T.Vector3()}, // which of the three has live shadows: 1, 0, 0
  fairyGlow: {value: 0}, tea: {value: new T.Vector3()}
}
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
  glint: {value: 1} // how much of what it reflects can be seen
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
// Every probe holds six faces of each source: the night, three tea lights (indirect only) and the fairy lights.
let raw = null, cells = 0, spread = null
export function setProbes(buffer, grid) {
  const [x, y, z] = grid.counts; cells = x * y * z; spread = grid.spread
  if (buffer.byteLength !== cells * 6 * 9 * 2) throw new Error('Unexpected probe size')
  const u = new Uint16Array(buffer); raw = new Float32Array(u.length); for (let i = 0; i < u.length; i++) { const v = u[i] / 65535; raw[i] = v * v * spread[Math.floor(i % 9 / 3)] }
  const volume = () => Object.assign(new T.Data3DTexture(new Uint8Array(cells * 4), x, y, z), {minFilter: T.LinearFilter, magFilter: T.LinearFilter})
  field.probeA.value = volume(); field.probeB.value = volume()
  field.probeOrigin.value.fromArray(grid.origin); field.probeStep.value.fromArray(grid.spacing); field.probeCount.value.fromArray(grid.counts)
  mixed.fill(-1); mixProbes([0, 0, 0], 0)
}
// The light in the air as it is now. Packed as one direction, its colour and what comes from everywhere.
const mixed = [-1, -1, -1, -1], six = new Float32Array(18), lum = new Float32Array(6), packs = {a: null, c: null}
export function mixProbes(tea, fairy) {
  const now = [...tea, fairy]; if (!raw || now.every((v, i) => Math.abs(v - mixed[i]) < .004)) return
  now.forEach((v, i) => { mixed[i] = v }); packs.a ||= new Float32Array(cells * 4); packs.c ||= new Float32Array(cells * 4); if (packs.a.length !== cells * 4) { packs.a = new Float32Array(cells * 4); packs.c = new Float32Array(cells * 4) }
  const {a, c} = packs; let range = 1e-6
  for (let p = 0; p < cells; p++) {
    for (let f = 0; f < 6; f++) {
      const o = (p * 6 + f) * 9, warm = raw[o + 3] * tea[0] + raw[o + 4] * tea[1] + raw[o + 5] * tea[2]
      for (let k = 0; k < 3; k++) six[f * 3 + k] = raw[o + k] + warm * WARM[k] + raw[o + 6 + k] * fairy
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
export const probeGLSL = `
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
}`

// Feed the probes to a standard material on a moving object. What stands `still` is part of the room and keeps its own light.
export function lit(material, {bounceScale = 1, still = false} = {}) {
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
      }`)
  }
  material.customProgramCacheKey = () => 'lit' + bounceScale + (still ? 'still' : '')
  return material
}

// In a tight corner the lens backs into the cake, so whatever stands between it and
// the spider is cut away. xyz: the spider in view space, w: radius of the opening.
export const cutaway = {value: new T.Vector4(0, 0, -1, 0)}
export const turn = {value: 0} // counts frames: whatever is thinned out with dots averages out to a smooth fade

// The bake knows nothing about what moves, so moving bodies darken the ambient light
// near them here. xyz: centre in metres, w: radius. Without this they seem to hover.
export const BLOCKERS = 14
export const blockers = {value: Array.from({length: BLOCKERS}, () => new T.Vector4(0, -9, 0, 0))}

// Scanned textures run out at about an eighth of a millimetre, which is a leg's width
// to a spider. These add the next step down, each octave fading before it can shimmer.
export const noise = `
float speck(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float speck(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(speck(i),speck(i+vec2(1,0)),f.x),mix(speck(i+vec2(0,1)),speck(i+vec2(1,1)),f.x),f.y);}
float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(speck(i),speck(i+vec3(1,0,0)),f.x),mix(speck(i+vec3(0,1,0)),speck(i+vec3(1,1,0)),f.x),f.y),mix(mix(speck(i+vec3(0,0,1)),speck(i+vec3(1,0,1)),f.x),mix(speck(i+vec3(0,1,1)),speck(i+vec3(1,1,1)),f.x),f.y),f.z);}
float seen(float size){return 1.-smoothstep(.35,.95,size);}
// The relief of the scanned wood, seen from so close that its compression blocks show as tiles.
// Averaged over two blocks along the grain it leaves ridges, which is what wood has.
vec3 along(sampler2D t,vec2 uv){float dot1=1./float(textureSize(t,0).x),near=1.-smoothstep(.5,1.2,fwidth(uv.x)/dot1);if(near<=0.)return texture2D(t,uv).xyz;
  vec3 sum=vec3(0.);for(int k=0;k<7;k++){float o=float(k-3);sum+=texture2D(t,uv+vec2(o*1.7*dot1*near,0.)).xyz*(4.-abs(o))/16.;}return sum;}`
// Tea from the cup that was knocked over, and what a damp cloth left behind. x: how wet, 0 to 1. y: the height of the water in mm.
export const puddle = `
float soft2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec3 q;
  vec4 h;for(int k=0;k<4;k++){q=fract(vec3((i+vec2(k&1,k>>1)).xyx)*.1031);q+=dot(q,q.yzx+33.33);h[k]=fract((q.x+q.y)*q.z);}return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
float pool(vec2 p,vec2 at,vec2 size,float turn){vec2 d=p-at;float c=cos(turn),s=sin(turn);d=vec2(c*d.x+s*d.y,c*d.y-s*d.x)/size;return 1.-length(d);}
vec2 wetness(vec2 p){
  float edge=(soft2(p*34.)-.5)*.5+(soft2(p*95.)-.5)*.2,k=max(max(pool(p,vec2(.06,.215),vec2(.1,.052),.12),pool(p,vec2(-.055,.19),vec2(.062,.036),-.35)),max(pool(p,vec2(-.155,.155),vec2(.044,.03),.5),pool(p,vec2(.175,.185),vec2(.045,.03),.2)));
  k=max(k,max(pool(p,vec2(-.215,.045),vec2(.03,.02),.7),max(pool(p,vec2(.235,.265),vec2(.034,.022),.3),pool(p,vec2(-.12,.085),vec2(.02,.014),0.))));
  k+=edge*.55;float film=smoothstep(.42,.72,soft2(p*6.+3.)+(soft2(p*21.)-.5)*.35)*.34;
  return vec2(max(smoothstep(.0,.1,k),film),smoothstep(.0,.3,k));}`
// Each sets relief (mm), shade (colour factor) and rub (added roughness). mm: position in millimetres.
const surfaces = {
  // Fibres and open pores along the grain, which runs along U on the table.
  table: `vec2 g=vMapUv*550.;float px=length(fwidth(g)),a=seen(px*3.),b=seen(px*8.);
    float fibre=grain(vec2(g.x*.35,g.y*3.2)),fine=grain(vec2(g.x*1.1,g.y*9.)),pore=smoothstep(.6,.98,grain(vec2(g.x*.16+7.,g.y*5.2)))*(.4+.6*fibre);
    relief=(fibre*.02-pore*.016)*a+fine*.009*b;shade=1.+((fibre-.5)*.22-pore*.2)*a+(fine-.5)*.2*b;rub=(pore*.2+(fine-.5)*.14)*a;`,
  wood: `float px=length(fwidth(mm)),a=seen(px*2.),b=seen(px*6.),n=grain(mm*2.),k=grain(mm*6.);
    relief=n*.02*a+k*.008*b;shade=1.+(n-.5)*.24*a+(k-.5)*.22*b;rub=(k-.5)*.15*b;`,
  crumb: `float px=length(fwidth(mm)),a=seen(px*1.7),b=seen(px*5.),n=grain(mm*1.7),k=grain(mm*5.);
    relief=n*.07*a+k*.026*b;shade=1.+(n-.5)*.3*a+(k-.5)*.3*b;rub=(k-.5)*.2*b;`,
  // Wax with fine scuffs and dust, not a mirror.
  peel: `float px=length(fwidth(mm)),a=seen(px*1.3),b=seen(px*5.),n=grain(mm*1.3),k=grain(mm*5.);
    relief=n*.012*a+k*.0035*b;shade=1.+(n-.5)*.14*a+(k-.5)*.12*b;rub=(n-.5)*.14*a+smoothstep(.62,.9,k)*.12*b;`,
  glaze: `float px=length(fwidth(mm)),a=seen(px*.8),b=seen(px*4.),n=grain(mm*.8),k=grain(mm*4.),dust=smoothstep(.83,.93,k);
    relief=n*.006*a+dust*.008*b;shade=1.-dust*.1*b+(n-.5)*.05*a;rub=dust*.3*b+(n-.5)*.05*a;`,
  plain: `float px=length(fwidth(mm)),a=seen(px*1.5),b=seen(px*5.),n=grain(mm*1.5),k=grain(mm*5.);
    relief=n*.008*a+k*.004*b;shade=1.+(n-.5)*.12*a+(k-.5)*.12*b;rub=(k-.5)*.1*b;`
}
const kind = name => /table wood/.test(name) ? 'table' : /crumbs|sugar/.test(name) ? 'crumb' : /cutting|bowl|spoon|shelves|floor/.test(name) ? 'wood' : /cake|croissant/.test(name) ? 'crumb' : /apple|pomegranate|lemon|kiwi/.test(name) ? 'peel' : /tea_set|vase|jug|pot_enamel/.test(name) ? 'glaze' : 'plain'

// Static surfaces: the atlas already holds sky and bounce light, so the
// environment only supplies reflections, dimmed where the bake is dark.
export function baked(material, atlas, range) {
  const surface = kind(material.name), close = !!material.map
  material.lightMap = atlas
  material.lightMapIntensity = range * Math.PI
  material.onBeforeCompile = shader => {
    shader.uniforms.cutaway = cutaway; shader.uniforms.turn = turn; shader.uniforms.blockers = blockers; Object.assign(shader.uniforms, fires)
    shader.fragmentShader = `#define BAKED\nuniform float turn,fairyGlow;uniform vec4 cutaway,blockers[${BLOCKERS}];uniform sampler2D candles,fairy;uniform vec3 warm,candleGlow,candle,nearest,tea,teaAt[3];float relief=0.,shade=1.,rub=0.;vec2 wet=vec2(0.);\n` + noise + puddle + '\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cutaway.w > 0.) { vec3 p = -vViewPosition; float t = dot(p, cutaway.xyz) / dot(cutaway.xyz, cutaway.xyz);
        float open = length(p - cutaway.xyz * t) / (cutaway.w * min(1., (1. - t) * 4.));
        if (t < .94 && smoothstep(1.2, .5, open) > fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715))))) discard; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${close ? `{ vec3 mm = (cameraPosition - vViewPosition * mat3(viewMatrix)) * 1000.; ${surfaces[surface]} ${surface === 'table' ? 'if (mm.y > -.6) { wet = wetness(mm.xz * .001); relief *= 1. - wet.y; shade *= 1. - .5 * wet.x; }' : ''} diffuseColor.rgb *= shade; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + rub, .04, 1.); roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * .62, wet.x), .055, wet.y);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${/^wax/.test(material.name) ? `{ vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix); for (int i = 0; i < 3; i++) { vec3 d = p - teaAt[i]; totalEmissiveRadiance += vec3(1., .36, .075) * tea[i] * (1.5 * exp(-length(d) / .0052) + .22 * exp(-length(d) / .014)); } }` : ''}`)
      // Plus, where three.js has minus: vViewPosition points from the surface to the eye, so both tangents are negated.
      .replace('#include <normal_fragment_maps>', `${surface === 'table' ? T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', 'along( normalMap, vNormalMapUv )') : '#include <normal_fragment_maps>'}
      ${surface === 'table' ? 'normal = normalize(mix(normal, nonPerturbedNormal, wet.y * .97));' : ''}
      ${close ? `{ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        normal = normalize(abs(det) * normal + sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * .001); }` : ''}`)
      .replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '').replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv ); lightMapTexel.rgb *= lightMapTexel.rgb; // stored as its square root, see tools/lights.py')
        + `
      vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), wn = nonPerturbedNormal * mat3(viewMatrix), bent = geometryNormal * mat3(viewMatrix);
      {
        // Each tea light: its baked light, bent by the relief of the surface, and for the nearest one the live shadow of whoever stands in it.
        vec3 burn = texture2D(candles, vLightMapUv).rgb; burn *= burn * candleGlow;
        for (int i = 0; i < 3; i++) if (candle[i] > 0.) {
          vec3 l = teaAt[i] - spot; float d2 = dot(l, l); l /= sqrt(d2); float flatly = dot(wn, l);
          if (flatly > .01) burn[i] *= mix(1., clamp(max(0., dot(bent, l)) / max(flatly, .06), 0., 2.6), .85);
          #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 1
          if (nearest[i] > .5 && flatly > 0.) { float e = candle[i] * flatly / d2, s = getPointShadow(pointShadowMap[1], pointLightShadows[1].shadowMapSize, 1., pointLightShadows[1].shadowBias, pointLightShadows[1].shadowRadius, vPointShadowCoord[1], pointLightShadows[1].shadowCameraNear, pointLightShadows[1].shadowCameraFar);
            burn[i] = max(burn[i] - e * (1. - s), burn[i] * .1); }
          #endif
        }
        vec3 bulbs = texture2D(fairy, vLightMapUv).rgb; irradiance += (burn.x + burn.y + burn.z) * warm + bulbs * bulbs * fairyGlow;
      }
      {
        float open = dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)) * ${range.toFixed(4)};
        radiance *= clamp(open * 9., .08, 1.15);
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        float open = 1.;
        for (int i = 0; i < ${BLOCKERS}; i++) { vec3 d = blockers[i].xyz - spot; float r = blockers[i].w, q = dot(d, d);
          if (q < r * r * 40.) open *= 1. - .92 * clamp(dot(wn, d) / sqrt(q) * .8 + .2, 0., 1.) * min(1., r * r / q); }
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open;
      }`)
  }
  material.customProgramCacheKey = () => 'baked' + (close ? surface : '') + (/^wax/.test(material.name) ? 'wax' : '')
  return material
}
