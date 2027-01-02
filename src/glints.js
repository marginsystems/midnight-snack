// Two things you see before you see anything else: its eyes, and the moon behind the garden.
import * as T from 'three'
import {REMIX} from './remix.config.js'
const V = T.Vector3, {smoothstep, clamp, lerp} = T.MathUtils
export function createGlints(scene, level) {
  const make = (n, frag, extra = {}) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('k', new T.BufferAttribute(new Float32Array(n * 2), 2)); const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {high: {value: 1080}, ...extra}, vertexShader: `attribute vec2 k;uniform float high;varying float vK;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;vK=k.x;gl_PointSize=k.y*projectionMatrix[1][1]*high/-v.z;}`, fragmentShader: frag}); const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); return o }
  const eyes = make(4, `varying float vK;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4((vec3(${REMIX.hunter.eyeGlow.join()})*smoothstep(1.,.25,d)+vec3(1.,.95,.8)*smoothstep(.4,.05,d)*2.)*vK,1.);}`)
  const EYES = [[1.55, .35, 9.1, 1.32], [-1.55, .35, 9.1, 1.32], [3.35, 1.1, 7.9, .7], [-3.35, 1.1, 7.9, .7]]
  const disc = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;float lot(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lot(i),lot(i+vec2(1,0)),f.x),mix(lot(i+vec2(0,1)),lot(i+vec2(1,1)),f.x),f.y);}void main(){float d=length(q);float face=smoothstep(.2,.185,d)*(.62+.38*smoothstep(.25,.75,soft(q*13.)*.6+soft(q*31.)*.4)),halo=.05/(d*d*6.+.12)*smoothstep(1.,.3,d);gl_FragColor=vec4(vec3(.72,.86,1.)*(face*7.+halo*1.6),1.);}'}))
  disc.position.set(...level.moon).normalize().multiplyScalar(9); disc.lookAt(0, .1, 0); disc.scale.setScalar(2.6); disc.renderOrder = -1; scene.add(disc); disc.updateMatrixWorld(true); disc.matrixAutoUpdate = disc.matrixWorldAutoUpdate = false
  const p = new V(), to = new V(), dir = new V()
  return {
    disc,
    update(time, hunter, camera, fires, flame) {
      const at = eyes.geometry.attributes.position, k = eyes.geometry.attributes.k, head = hunter.spider.head.matrixWorld; let high = camera.userData.high || innerHeight * Math.min(2, devicePixelRatio); eyes.material.uniforms.high.value = high
      const far = hunter.eyes.distanceTo(camera.position), near = Math.min(1, fires.match.intensity / .006), dark = 1 - clamp(fires.match.intensity / .0125 * .03 / (hunter.eyes.distanceToSquared(fires.match.position) * 30 + .02), 0, .85)
      // They stand for eyes too small to be seen. As soon as the real ones can be, the dots are gone.
      const small = 1 - smoothstep(.00356 * camera.projectionMatrix.elements[5] / far, .028, .036)
      // A blink now and then, so nobody takes them for two dewdrops.
      const blink = time % 4.7 < .11 || (time + 1.9) % 7.3 < .09 ? 0 : 1
      EYES.forEach(([x, y, z, r], i) => { p.set(x, y, z).applyMatrix4(head); dir.set(x * .06, 0, 1).transformDirection(head); to.subVectors(camera.position, p).normalize(); const see = smoothstep(dir.dot(to), .25, .8); at.setXYZ(i, p.x + to.x * .0032, p.y + to.y * .0032, p.z + to.z * .0032); k.setXY(i, see * blink * dark * small * smoothstep(far, lerp(.02, .1, near), lerp(.1, .32, near)) * (i < 2 ? 1.3 : .8) * (1 - fires.fairy), r * .001 * 2.7) }); at.needsUpdate = k.needsUpdate = true
    }
  }
}
