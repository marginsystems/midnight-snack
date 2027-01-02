// Everything that burns: the flames themselves, the light they give, the match in the hand and what flies off it.
import * as T from 'three'
import {FIRE, WARM, field, fires, lit, mixProbes, turn} from './light.js'
import {ACTORS} from './lens.js'
import {LOOK} from './phone.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {clamp, damp, lerp, smoothstep} = T.MathUtils
const TALL = 2.6 // the tall candles light the whole kitchen, so they are brighter than in the bake
const CANDELA = .2 / (4 * Math.PI) // a tea light in the bake: a fifth of a watt, seen from one side

// ---------------------------------------------------------------- flame
// A small volume, marched: hollow and blue where it leaves the wick, white gold in the belly, orange where it tears off.
const box = new T.BoxGeometry(1, 1.2, 1); box.translate(0, .5, 0)
export function createFlame(scene, tall, wide = tall * .62) {
  const uniforms = {time: {value: 0}, seed: {value: Math.random() * 50}, power: {value: 0}, lean: {value: new T.Vector2()}, eye: {value: new V()}, turn}
  const m = new T.ShaderMaterial({uniforms, transparent: true, depthWrite: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: `
    varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `
    uniform float time,seed,power,turn;uniform vec2 lean;uniform vec3 eye;varying vec3 vP;
    float h1(float n){return fract(sin(n*127.1+seed)*43758.5);}
    float wave(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f)-.5;}
    void main(){
      vec3 d=normalize(vP-eye),p=vP;float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+turn*.618034);
      vec3 sum=vec3(0.);float solid=0.;const float H=.052;p+=d*H*jitter;
      for(int i=0;i<30;i++){
        if(max(abs(p.x),abs(p.z))>.505||p.y<-.105||p.y>1.105)break;
        float y=clamp(p.y,0.,1.),up=y*y,low=clamp(-p.y*9.5,0.,1.),foot=smoothstep(-.1,.13,p.y);
        vec2 c=vec2(wave(y*2.2-time*5.1),wave(y*2.4-time*4.6+31.))*.3*up+vec2(wave(y*6.-time*11.+7.),wave(y*6.3-time*12.+19.))*.09*up+lean*up;
        float tip=1.-.13*wave(time*6.3+3.)-.05,q=y/tip,R=.33*pow(clamp(q+.035,0.,1.),.44)*pow(max(0.,1.-q),.62)*1.42+.0001;
        // It holds what it burns like a cup, and gets thinner and thinner towards its lower rim.
        R=max(R,(.175-.05*low)*smoothstep(.34,.04,q));
        float r=length(p.xz-c)/R;
        if(r<1.&&q<1.){
          float skin=smoothstep(1.,.55,r),hollow=1.-.75*(1.-smoothstep(.12,.34,q))*(1.-smoothstep(.2,.8,r));
          vec3 col=mix(vec3(1.,.21,.018),vec3(1.,.56,.13),smoothstep(1.,.35,r)*smoothstep(1.05,.45,q));
          float blue=(1.-smoothstep(.03,.24,q))*smoothstep(.0,.8,r);col=mix(col*smoothstep(.02,.3,q),vec3(.035,.15,1.)*.34,blue);
          float k=skin*hollow*H*(3.2+7.*smoothstep(.12,.5,q))*foot*foot;sum+=col*k*(1.-solid)*9.;solid=min(1.,solid+k*.5);
        }
        p+=d*H;
      }
      if(max(sum.r,sum.b)<.05*power||power<.01)discard;
      gl_FragColor=vec4(sum*power,solid*.8*min(1.,power));
    }`})
  const o = new T.Mesh(box, m), root = new T.Group(); root.add(o); scene.add(root); o.renderOrder = 4; o.frustumCulled = false; o.visible = false; let power = 0, speed = 0
  const from = new V(), last = new V(), bend = new T.Vector2()
  return {
    root, at: root.position, get power() { return power }, set(v) { power = v; speed = 0; o.visible = v > .012 }, kick(v) { speed += v },
    // `wanted` is how high it should burn. It gets there like a flame does: it leaps up past it and settles.
    update(dt, time, wanted, camera) {
      if (power === 0 && wanted === 0 && speed <= 0) {
        if (o.visible) o.visible = false
        speed = 0; last.copy(root.position); return
      }
      speed += ((wanted - power) * 210 - speed * 15) * dt; power = Math.max(0, power + speed * dt); o.visible = power > .012
      if (!o.visible) { if (power === 0 && wanted === 0 && speed <= 0) speed = 0; last.copy(root.position); return }
      const s = Math.min(1.7, power); o.scale.set(wide * (.55 + .45 * s), tall * (.25 + .75 * s), wide * (.55 + .45 * s))
      // It leans away from where it is carried.
      from.copy(root.position).sub(last).divideScalar(Math.max(dt, 1e-3)); last.copy(root.position); if (from.lengthSq() < 4) { bend.x = damp(bend.x, clamp(-from.x * 7, -.62, .62), 11, dt); bend.y = damp(bend.y, clamp(-from.z * 7, -.62, .62), 11, dt) }
      uniforms.lean.value.copy(bend); uniforms.time.value = time; uniforms.power.value = Math.min(1.25, power); root.updateMatrixWorld(true); o.worldToLocal(uniforms.eye.value.copy(camera.position))
    }
  }
}

// ---------------------------------------------------------------- the match
const STICK = .0385, THICK = .00165
// The part above the flame is burnt: black, thinner, a little bent, with an edge that still glows.
const wood = burnt => {
  const m = lit(new T.MeshStandardMaterial({color: new T.Color(.8, .52, .29), roughness: .74}), {spill: .5}), before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms.burnt = burnt
    const warp = `float up=position.y/${STICK.toFixed(5)},gone=smoothstep(burnt.x-.02,burnt.x+.05,up);vUp=up;`
    shader.vertexShader = 'uniform vec3 burnt;varying float vUp;varying vec3 vAt,vFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${warp} vAt=position*1000.;vFace=normal;transformed.xz*=1.-.42*gone;transformed.x+=gone*gone*.0009*(up-burnt.x)*8.;if(up>burnt.y)transformed.y=burnt.y*${STICK.toFixed(5)};`)
    shader.fragmentShader = 'uniform vec3 burnt;varying float vUp;varying vec3 vAt,vFace;\nfloat lot(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float side=abs(vFace.x)>abs(vFace.z)?vAt.z:vAt.x,close=1.-smoothstep(.25,.75,fwidth(side)*11.),thread=side*11.+.5*sin(vAt.y*.21+side*3.),row=floor(thread),fine=fract(thread);
      float fibre=mix(.86,.7+.42*lot(vec2(row,floor(vAt.y*.35+lot(vec2(row,3.))*9.)))-.3*smoothstep(.3,.02,min(fine,1.-fine)),close)*(.9+.2*lot(vec2(floor(side*2.6+.3*sin(vAt.y*.17)),1.))),knot=smoothstep(.75,1.,lot(vec2(row,floor(vAt.y*.09))))*close;
      diffuseColor.rgb*=fibre*mix(vec3(1.),vec3(.72,.55,.42),knot);
      float headed=smoothstep(.915,.93,vUp),char1=smoothstep(burnt.x-.05,burnt.x+.015,vUp);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.022,.014),headed*(1.-char1));
      diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(1.),vec3(.55,.36,.2),smoothstep(burnt.x-.16,burnt.x,vUp)),vec3(.012,.01,.009),char1);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Its own flame stands on top of it and shines down along the wood and into it.
      { float below=max(burnt.x-vUp,0.);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.47,.15)*burnt.z*(2.3*exp(-below*15.)+.5*exp(-below*4.2)); }
      // Behind the flame it is charcoal: an edge that glows, and a few sparks that eat on inside.
      { float past=vUp-burnt.x,spot=lot(floor(vec2(vAt.x+vAt.z*1.7,vAt.y)*5.));totalEmissiveRadiance+=vec3(1.,.16,.02)*burnt.z*step(burnt.x,.99)*(3.6*exp(-abs(past-.008)*110.)*(.4+.6*spot)+1.5*smoothstep(.8,.95,spot)*smoothstep(.0,.02,past)*exp(-past*24.)); }`)
  }
  m.customProgramCacheKey = () => 'match'; return m
}
const stick = (() => { const g = new T.BoxGeometry(THICK, STICK, THICK, 2, 40, 2), p = g.attributes.position; g.translate(0, STICK / 2, 0)
  // The head: dipped, so it is a drop and not a box.
  for (let i = 0; i < p.count; i++) { const up = p.getY(i) / STICK, k = smoothstep(up, .9, .93); if (k > 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = THICK * .78 * Math.sqrt(Math.max(0, 1 - ((up - .955) / .062) ** 2)); if (Math.hypot(p.getX(i), p.getZ(i)) > 1e-6) { p.setX(i, lerp(p.getX(i), Math.cos(a) * r, k)); p.setZ(i, lerp(p.getZ(i), Math.sin(a) * r, k)) } } }
  g.computeVertexNormals(); return g })()
export function createMatch(parent) {
  const burnt = {value: new T.Vector3(1.1, 2, 0)}, mesh = new T.Mesh(stick, wood(burnt)); mesh.receiveShadow = true; mesh.layers.enable(ACTORS); parent.add(mesh); let left = 1
  return {
    mesh, length: STICK, get left() { return left },
    // 1 is a fresh match, 0 has burned down to the fingers. The burnt end breaks off when it gets long.
    burn(v, going) { left = v; const y = lerp(.36, .955, v); burnt.value.set(going ? y : v < 1 ? y : 1.1, v < 1 || going ? Math.min(1.02, y + .17) : 2, going ? 1 : burnt.value.z * .982) },
    tip: out => out.set(0, STICK * lerp(.36, .955, left), 0).applyMatrix4(mesh.matrixWorld)
  }
}

// ---------------------------------------------------------------- light
export function createFires(scene, level) {
  const make = shadow => { const l = new T.PointLight(new T.Color(...WARM), 0, FIRE.far, 2); if (shadow) { l.castShadow = true; l.shadow.mapSize.setScalar(shadow); l.shadow.camera.near = FIRE.near; l.shadow.camera.far = FIRE.far; l.shadow.bias = -.0035; l.shadow.normalBias = .00025 } scene.add(l); return l }
  const match = make(LOOK.fire), taper = make(LOOK.taper), rest = [make(0), make(0)]; taper.shadow.autoUpdate = false; taper.shadow.camera.layers.set(ACTORS)
  const teas = level.tea.map((p, i) => { fires.teaAt.value[i].set(...p); return {at: new V(...p), on: false, level: 0, flame: createFlame(scene, .0145, .0088), since: 0} }); for (const t of teas) t.flame.at.copy(t.at).setY(t.at.y - .0058)
  // Three tall candles stand by the window. With every tea light one of them begins to burn too, as if it were nothing.
  const talls = level.tall.map((p, i) => { fires.tallAt.value[i].set(...p); const flame = createFlame(scene, .034, .0125); flame.at.set(p[0], p[1] - .0022, p[2]); return {of: [2, 0, 1][i], level: 0, flame} })
  const wobble = (t, s) => Math.sin(t * 9.1 + s) * .035 + Math.sin(t * 23.7 + s * 2.3) * .03 + Math.sin(t * 5.3 + s * 4.1) * .04 + Math.sin(t * 41 + s) * .015
  const order = [0, 1, 2], over = new V(), lamps = [taper, ...rest], teaLevels = [0, 0, 0]; let fairy = 0, wanted = 0
  return {
    match, taper, teas, get fairy() { return fairy }, set fairy(v) { wanted = v },
    light(i) { const t = teas[i]; if (t.on) return false; t.on = true; t.since = 0; t.flame.kick(16); return true },
    out() { for (const t of teas) { t.on = false; t.level = 0; t.flame.set(0) } for (const t of talls) { t.level = 0; t.flame.set(0) } fires.tallNow.value.set(0, 0, 0); fires.tallGlow.value = 0; fairy = wanted = 0; fires.fairyGlow.value = 0 },
    // `near` is where the action is. The nearest burning tea light gets the live shadows.
    update(dt, time, near, camera, burning) {
      fairy = damp(fairy, wanted, 2.2, dt); fires.fairyGlow.value = fairy * level.light.fairy * Math.PI * 4.6
      teas.forEach((t, i) => {
        t.since += dt; t.level = damp(t.level, t.on ? 1.32 : 0, t.on ? 3.4 : 7, dt); t.flame.update(dt, time + i * 3.7, t.on ? 1 : 0, camera)
        const now = t.level * (1 + wobble(time, i * 7) * .8 + .5 * Math.exp(-t.since * 3.2) * (t.on ? 1 : 0)); fires.candle.value.setComponent(i, now * CANDELA); fires.candleGlow.value.setComponent(i, now * level.light.candles * Math.PI); fires.tea.value.setComponent(i, now); fires.melt.value.setComponent(i, t.on ? 1 - Math.exp(-t.since / 2.2) : 0)
        teaLevels[i] = t.level
      })
      let high = 0, tallSum = 0; talls.forEach((t, i) => {
        const tea = teas[t.of], on = tea.on && tea.since > .7; if (on && t.level < .001) t.flame.kick(16); t.level = damp(t.level, on ? 1 : 0, on ? 3 : 7, dt); t.flame.update(dt, time * .8 + 20 + i * 5.1, on ? 1 : 0, camera)
        const now = t.level * (1 + wobble(time * .8, 30 + i * 9) * .5); fires.tallNow.value.setComponent(i, now); high += now / 3; tallSum += t.level
      }); fires.tallGlow.value = high * TALL * level.light.tall * Math.PI
      order.sort((a, b) => (teas[b].on - teas[a].on) || teas[a].at.distanceToSquared(near) - teas[b].at.distanceToSquared(near))
      for (let k = 0; k < 3; k++) { const l = lamps[k], t = teas[order[k]]; l.position.copy(t.at); l.position.x += wobble(time * .7, 3) * .006; l.position.z += wobble(time * .8, 5) * .006; l.intensity = fires.candle.value.getComponent(order[k]) }
      // With the string of bulbs on nobody needs the light of the farthest candle. It hangs over the lens instead, or whoever sits before the flame would be a dark shape.
      if (fairy > .001) { const l = rest[rest.length - 1], k = smoothstep(fairy, 0, .9); l.position.lerp(over.copy(camera.position).lerp(near, .2).setY(.12), k); l.intensity = lerp(l.intensity, .032, k) }
      fires.nearest.value.set(0, 0, 0).setComponent(order[0], teas[order[0]].on ? 1 : 0)
      match.intensity = burning * REMIX.match.light * (1 + wobble(time * 1.3, 1) * 1.1); match.position.x += wobble(time, 11) * .004; match.position.z += wobble(time, 13) * .004; match.position.y += wobble(time * 1.1, 17) * .003
      mixProbes(teaLevels, fairy * 2.8, tallSum / 3 * TALL)
    }
  }
}

// ---------------------------------------------------------------- sparks and puffs
export function createSparks(scene) {
  const n = 140, p = new Float32Array(n * 3), k = new Float32Array(n * 2), g = new T.BufferGeometry(), list = Array.from({length: n}, () => ({v: new V(), left: 0, life: 1, up: 0})); p.fill(-9)
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2)); let next = 0
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {high: {value: 1080}}, vertexShader: `attribute vec2 k;uniform float high;varying float vL;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;vL=k.x;gl_PointSize=clamp(k.y*projectionMatrix[1][1]*high/-v.z,1.4,30.);}`,
    fragmentShader: `varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(1.,.13,.01),vec3(1.,.62,.2),vL)*vL*15.*smoothstep(.5,.0,d),1.);}`})
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; o.visible = false; scene.add(o); let active = 0
  return {
    burst(at, amount, power = 1) {
      if (!(amount > 0)) return
      for (let i = 0; i < amount; i++) {
        const c = list[next], j = next * 3; next = (next + 1) % n; const a = Math.random() * 6.28, r = Math.random()
        if (c.left <= 0) active++
        p[j] = at.x; p[j + 1] = at.y; p[j + 2] = at.z; c.v.set(Math.cos(a) * r * .05, .02 + Math.random() * .09, Math.sin(a) * r * .05).multiplyScalar(power); c.life = c.left = .35 + Math.random() * .9; c.up = .03 + Math.random() * .05; k[(j / 3) * 2 + 1] = .00012 + Math.random() * .00022
      }
      o.visible = active > 0
    },
    update(dt, high) {
      if (active === 0) { if (o.visible) o.visible = false; return }
      m.uniforms.high.value = high; let alive = 0
      for (let i = 0; i < n; i++) {
        const c = list[i], j = i * 3; if (c.left <= 0) { k[i * 2] = 0; continue }
        c.left -= dt; c.v.y += (c.up - c.v.y) * dt * 1.6; c.v.x += (Math.random() - .5) * dt * .7; c.v.z += (Math.random() - .5) * dt * .7; c.v.multiplyScalar(Math.exp(-dt * 1.4)); p[j] += c.v.x * dt; p[j + 1] = Math.max(.0004, p[j + 1] + c.v.y * dt); p[j + 2] += c.v.z * dt; k[i * 2] = clamp(c.left / c.life, 0, 1) ** 1.4
        if (c.left <= 0) { p[j + 1] = -9; k[i * 2] = 0 } else alive++
      }
      g.attributes.position.needsUpdate = g.attributes.k.needsUpdate = true; active = alive; o.visible = alive > 0
    }
  }
}
// Smoke from what went out, dust from what landed. Soft, and lit by whatever is around.
export function createPuffs(scene) {
  const n = 64, g = new T.InstancedBufferGeometry(), at = new Float32Array(n * 4), look = new Float32Array(n * 4), list = Array.from({length: n}, () => ({p: new V(0, -9, 0), v: new V(), left: 0, life: 1, from: 0, to: 0, dark: 0})); let next = 0, active = 0
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new T.InstancedBufferAttribute(at, 4)); g.setAttribute('look', new T.InstancedBufferAttribute(look, 4)); g.instanceCount = n
  const uniforms = {match: {value: new V()}, glow: {value: 0}, candle: fires.candle, teaAt: fires.teaAt, warm: fires.warm, fairyGlow: fires.fairyGlow}
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, uniforms, vertexShader: `attribute vec4 at,look;varying vec2 vQ;varying vec4 vLook;varying vec3 vP;varying float vH;void main(){vQ=position.xy;vLook=look;vec4 v=viewMatrix*vec4(at.xyz,1.);float c=cos(look.y),s=sin(look.y);v.xy+=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*at.w;vP=at.xyz;vH=(inverse(viewMatrix)*v).y/at.w;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform vec3 match,candle,teaAt[3],warm;varying float vH;uniform float glow,fairyGlow;varying vec2 vQ;varying vec4 vLook;varying vec3 vP;
    float lot(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lot(i),lot(i+vec2(1,0)),f.x),mix(lot(i+vec2(0,1)),lot(i+vec2(1,1)),f.x),f.y);}
    void main(){float r=length(vQ);if(r>1.)discard;float n=soft(vQ*2.2+vLook.y*9.)*.6+soft(vQ*5.+vLook.y*5.)*.4,a=smoothstep(1.,.1,r+(n-.5)*.9)*vLook.x*smoothstep(0.,.7,vH); // it thins out toward the table, or the table would cut it off
    vec3 l=vec3(.02,.034,.058)+vec3(1.,.55,.2)*fairyGlow*.05,d=match-vP;l+=warm*glow/(dot(d,d)+.0009)*.05;for(int i=0;i<3;i++){d=teaAt[i]-vP;l+=warm*candle[i]/(dot(d,d)+.0009)*.05;}l=.55*(1.-exp(-l*1.8));
    gl_FragColor=vec4(l*mix(vec3(1.),vec3(.9,.7,.52),vLook.z),a);}`})
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; o.visible = false; scene.add(o)
  return {
    uniforms,
    puff(p, v, from, to, life, thick, dusty = 0) { const c = list[next], i = next * 4; next = (next + 1) % n; if (c.left <= 0) active++; c.p.copy(p); c.v.copy(v); c.from = from; c.to = to; c.life = c.left = life; c.thick = thick; look[i + 1] = Math.random() * 6.28; look[i + 2] = dusty; o.visible = true },
    update(dt) {
      if (active === 0) { if (o.visible) o.visible = false; return }
      let alive = 0
      for (let i = 0; i < n; i++) {
        const c = list[i], j = i * 4; if (c.left <= 0) { look[j] = 0; at[j + 1] = -9; continue }
        c.left -= dt; c.v.multiplyScalar(Math.exp(-dt * 1.9)); c.p.addScaledVector(c.v, dt); c.p.y += dt * .004; const t = Math.min(1, 1 - c.left / c.life)
        if (c.left <= 0) { look[j] = 0; at[j + 1] = -9 }
        else { at[j] = c.p.x; at[j + 1] = c.p.y; at[j + 2] = c.p.z; at[j + 3] = lerp(c.from, c.to, Math.sqrt(t)); look[j] = c.thick * smoothstep(t, 0, .08) * (1 - t) ** 1.5; look[j + 1] += dt * .25; alive++ }
      }
      g.attributes.at.needsUpdate = g.attributes.look.needsUpdate = true; active = alive; o.visible = alive > 0
    }
  }
}
