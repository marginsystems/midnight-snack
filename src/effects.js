// Dust in the air.
import * as T from 'three'
import {screen as hairScreen} from './hair.js'

// Dust. It shows only where the moon reaches, read from the shadow map.
export function createDust(scene) {
  const n = 700, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 2, Math.random() * .75, (Math.random() - .5) * 1.3], i * 3); k.set([Math.random() * 6.28, .4 + Math.random()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {time: {value: 0}, open: {value: 1}, screen: hairScreen, map: {value: null}, matrix: {value: new T.Matrix4()}}, vertexShader: `#include <packing>
    attribute vec2 k;uniform float time,open;uniform vec2 screen;uniform sampler2D map;uniform mat4 matrix;varying float vL;
    void main(){vec3 p=position+vec3(sin(time*.21*k.y+k.x),sin(time*.17+k.x*3.)*.6,cos(time*.19*k.y+k.x*2.))*.035;vec4 s=matrix*vec4(p,1.);s.xyz/=s.w;vL=mix(1.,step(s.z-.001,unpackRGBAToDepth(texture2D(map,s.xy))),open);
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.00042*k.y*projectionMatrix[1][1]*screen.y/-v.z,1.2,26.);vL*=min(1.,.03/-v.z+.3)*smoothstep(.035,.11,-v.z);}`,
    fragmentShader: 'varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.1,1.5,2.1)*smoothstep(.5,.1,d)*vL,1.);}'})
  const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); return m.uniforms
}
