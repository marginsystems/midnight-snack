// The camera: 4x MSAA HDR frame, mist marched through the live shadows of the moon and of every flame,
// reflections in the wet table, a golden-angle bokeh gather, bloom and a filmic finish.
import {createPace} from './pace.js'
import {LOOK} from './phone.js'
import * as T from 'three'
import {createSteady, squeeze} from './steady.js'
import {FIRE, WARM, fires, puddle, turn} from './light.js'
import {disposeDrift, drift} from './mist.js'
import {LAMPS} from './lamps.js'

const full = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const u = value => ({value})
export const ACTORS = 6, SHADE = 8 // the layers of everything that moves, and of what is only there to throw a shadow

function materialKey(m) {
  if (!m) return ''
  const defs = m.defines ? Object.keys(m.defines).sort().map(k => k + ':' + m.defines[k]).join(',') : ''
  const custom = m.customProgramCacheKey?.() || ''
  const shader = m.isShaderMaterial ? (m.vertexShader + '|' + m.fragmentShader) : (m.onBeforeCompile && m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile.toString() : '')
  return [
    m.type, custom, shader, defs,
    +!!m.map, m.map?.channel ?? -1,
    +!!m.normalMap, +!!m.roughnessMap, +!!m.metalnessMap, +!!m.aoMap,
    +!!m.lightMap, m.lightMap?.channel ?? -1,
    +!!m.emissiveMap, +!!m.bumpMap, +!!m.alphaMap, +!!m.envMap,
    +!!m.vertexColors, +!!m.transparent, m.blending, m.blendSrc, m.blendDst,
    m.side, +!!m.depthTest, +!!m.depthWrite, +!!m.alphaToCoverage,
    +!!m.flatShading, +!!m.fog, +!!m.toneMapped, +((m.iridescence || 0) > 0),
    +(m.alphaTest > 0)
  ].join('|')
}

export function pipelineKey(o) {
  const mats = Array.isArray(o.material) ? o.material : [o.material]
  const attrs = o.geometry?.attributes ? Object.keys(o.geometry.attributes).sort().join(',') : ''
  return [
    o.type,
    +(!!o.isInstancedMesh && !!o.instanceColor),
    +!!o.geometry?.isInstancedBufferGeometry,
    +!!o.receiveShadow,
    attrs,
    ...mats.map(materialKey)
  ].join(';')
}

export function shadowKey(o) {
  const mats = Array.isArray(o.material) ? o.material : [o.material]
  return [
    o.type,
    +!!o.geometry?.isInstancedBufferGeometry,
    o.customDepthMaterial?.uuid || '',
    o.customDistanceMaterial?.uuid || '',
    ...mats.map(m => m ? `${m.side}|${m.shadowSide ?? ''}|${+(m.alphaTest > 0)}|${+!!m.alphaMap}|${+!!m.displacementMap}` : '')
  ].join(';')
}

export function uniquePipelines(root) {
  const had = new Set(), hadShadow = new Set(), list = []
  root.traverse(o => {
    if (!o.material || !o.geometry) return
    const pk = pipelineKey(o), sk = o.castShadow ? shadowKey(o) : null
    if (!had.has(pk) || (sk && !hadShadow.has(sk))) {
      had.add(pk)
      if (sk) hadShadow.add(sk)
      list.push(o)
    }
  })
  return list
}
// How brightly the mist lights up around the match, around a candle, in the moonlight, and by itself.
export const HAZE = new T.Vector4(.38, .36, .46, .34)
// The mood of the night. air: what the mist makes of moonlight. gleam: how bright a reflection in bare wood may get, and
// damp: how wet the table is where nothing was spilled. halo: the glow around bright things. rich, deep: colour and contrast.
// edge: how dark the corners are. teal: how far the shadows turn toward it.
export const MOOD = {air: u(new T.Vector3(.4, .87, 1.06)), gleam: u(6), damp: u(.5), halo: u(.1), rich: u(1.41), deep: u(.55), edge: u(.7), teal: u(1)}

export function createLens(canvas, scene, camera, moon, match, taper) {
  const passes = []
  const pass = (uniforms, fragmentShader) => passes[passes.push(new T.ShaderMaterial({uniforms, vertexShader: full, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false})) - 1]
  const renderer = new T.WebGLRenderer({canvas, powerPreference: 'high-performance', alpha: false, antialias: false, depth: false, stencil: false})
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.NoToneMapping
  renderer.info.autoReset = false
  const half = {type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false}
  const frame = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType, samples: Number(new URLSearchParams(location.search).get('aa')) || LOOK.samples, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType)})
  // `fog` is last read by mWhole, while `rough` is first written by mBokeh: non-overlapping lifetimes share one half-res RGBA16F target.
  const fog = new T.WebGLRenderTarget(4, 4, half), whole = new T.WebGLRenderTarget(4, 4, half), pre = new T.WebGLRenderTarget(4, 4, half), rough = fog, bokeh = pre.clone()
  const mips = Array.from({length: 5}, () => new T.WebGLRenderTarget(4, 4, half)), ups = Array.from({length: 4}, () => new T.WebGLRenderTarget(4, 4, half))
  const near = camera.near, far = camera.far
  const common = {frame: u(whole.texture), depth: u(frame.depthTexture), pixel: u(new T.Vector2()), sharp: u(new T.Vector2(.1, .1)), aperture: u(1), time: u(0)}
  const zfn = `float metres(float z){return ${near.toFixed(5)}*${far.toFixed(2)}/(${far.toFixed(2)}-z*(${far.toFixed(2)}-${near.toFixed(5)}));}
  float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`
  const coc = `uniform vec2 sharp;uniform float aperture;
  // Signed blur radius as a fraction of frame height. Negative is in front of the sharp band.
  // The table stays readable. What is further away than its edge is the room, and that is only light and colour.
  float blurOf(float d){return clamp(aperture*(d-clamp(d,sharp.x,sharp.y))/max(d,1e-3)*.0105,-.013,.0105)+aperture*aperture*.0125*smoothstep(.42,1.5,d);}`

  const steady = createSteady(pass, frame, common, camera, coc, zfn), held = u(null)

  const eyes3 = {inverse: u(new T.Matrix4()), eye: u(new T.Vector3())}
  // What is in the air. rgb: light scattered toward the lens. a: how much of what is behind it still comes through.
  // The moon is marched in even steps. Around a flame light falls off so fast that steps are laid out by angle instead.
  const mFog = pass({depth: common.depth, ...eyes3, moonMap: u(null), moonMatrix: u(new T.Matrix4()), moonDir: u(new T.Vector3()), moonColor: u(new T.Color()), time: common.time, turn, mist: u(1), drift: u(null),
    matchMap: u(null), taperMap: u(null), matchAt: u(new T.Vector3()), matchGlow: u(new T.Vector3()), taperAt: u(new T.Vector3()), taperGlow: u(new T.Vector3()), side: u(1024), taperSide: u(512), teaAt: fires.teaAt, tallAt: fires.tallAt, tallNow: fires.tallNow, candle: fires.candle, nearest: fires.nearest, fairyGlow: fires.fairyGlow, haze: u(HAZE), air: MOOD.air}, `
  #include <packing>
  precision highp sampler3D;
  uniform sampler2D depth,moonMap,matchMap,taperMap;uniform sampler3D drift;uniform mat4 inverse,moonMatrix;uniform vec3 eye,moonDir,moonColor,matchAt,matchGlow,taperAt,taperGlow,teaAt[3],tallAt[3],tallNow,candle,nearest;uniform float time,turn,mist,side,taperSide,fairyGlow;uniform vec4 haze;uniform vec3 air;
  ${zfn}
  const vec3 WARM=vec3(${WARM.join()});
  float thick(vec3 p){
    vec3 q=p*vec3(7.,15.,7.)+vec3(time*.012,-time*.008,time*.009);float n=texture(drift,q).r*.62+texture(drift,q*2.9+.37).r*.38,h=abs(p.y);
    float past=max(max(abs(p.x)-.86,abs(p.z)-.48),0.); // it lies on the table: past the edge there is nothing for it to lie on
    return .3+(1.5*smoothstep(.34,.74,n)*exp(-h/.034)+.45*smoothstep(.4,.7,n)*exp(-h/.16))*exp(-past/.12);
  }
  float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
  vec2 cubeToUV(vec3 v,float t){
    vec3 a=abs(v);float s=1./max(a.x,max(a.y,a.z));a*=s;v*=s*(1.-2.*t);vec2 p=v.xy;float one=1.-1.5*t;
    if(a.z>=one){if(v.z>0.)p.x=4.-v.x;}else if(a.x>=one){float g=sign(v.x);p.x=v.z*g+2.*g;}else if(a.y>=one){float g=sign(v.y);p.x=v.x+2.*g+2.;p.y=v.z*g-2.;}
    return vec2(.125,.25)*p+vec2(.375,.75);
  }
  float seen(sampler2D map,vec3 to,float size){float l=length(to),d=(l-${FIRE.near})/(${FIRE.far}-${FIRE.near});return l>${FIRE.far}?1.:step(d-.006,unpackRGBAToDepth(texture2D(map,cubeToUV(to/l,.5/size))));}
  void main(){
    float z=texture2D(depth,vUv).x;vec4 w=inverse*vec4(vUv*2.-1.,z*2.-1.,1.);vec3 end=w.xyz/w.w,ray=end-eye;
    float len=min(length(ray),2.8);ray=normalize(ray);
    float jitter=fract(hash(gl_FragCoord.xy)+turn*.618034),through=0.;vec3 sum=vec3(0.);
    // moon, the glow of the room, and how much is swallowed on the way
    float phase=.55*hg(dot(ray,moonDir),.72)+.45*.0796,swallowed=0.,last=0.;
    for(int i=0;i<20;i++){
      float t=(float(i)+jitter)/20.;t=mix(t,t*t,.75)*len;float dt=t-last;last=t;vec3 p=eye+ray*t;float d=thick(p)*mist;swallowed+=d*dt;
      vec4 s=moonMatrix*vec4(p,1.);s.xyz/=s.w;float side0=float(i)*2.4+jitter*6.2832;s.xy+=vec2(cos(side0),sin(side0))*sqrt(fract(jitter*7.31+float(i)*.37))*.017; // a window is wide, so its light has no hard edge in the air
      float open=(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.)?step(s.z-.0006,unpackRGBAToDepth(texture2D(moonMap,s.xy))):0.;
      sum+=(moonColor*air*open*phase*haze.z+vec3(.011,.019,.034)*air*haze.w+vec3(.017,.0096,.004)*fairyGlow)*d*dt*exp(-swallowed);
    }
    // the match
    if(matchGlow.x>0.){
      float mid=dot(matchAt-eye,ray),h=max(length(eye+ray*mid-matchAt),.0012),a=atan(-mid/h),b=atan((len-mid)/h);vec3 glow=vec3(0.);
      for(int i=0;i<10;i++){float g=mix(a,b,(float(i)+jitter)/10.),t=mid+h*tan(g);vec3 p=eye+ray*t,to=p-matchAt;glow+=thick(p)*seen(matchMap,to,side)*(.6*hg(dot(ray,normalize(-to)),.45)+.4*.0796)*exp(-t*mist*.9)*mix(.42,1.,smoothstep(-.5,.1,g));} // thinner in front of whoever carries it
      sum+=matchGlow*glow*(b-a)/(10.*h)*mist*haze.x;
    }
    // the tea lights: the nearest with the shadows of whoever walks through it
    for(int k=0;k<3;k++)if(candle[k]>0.){
      vec3 at=teaAt[k];float mid=dot(at-eye,ray),h=max(length(eye+ray*mid-at),.0016),a=atan(-mid/h),b=atan((len-mid)/h),n=nearest[k]>.5?8.:3.;vec3 glow=vec3(0.);
      for(int i=0;i<8;i++){if(float(i)>=n)break;float g=mix(a,b,(float(i)+jitter)/n),t=mid+h*tan(g);vec3 p=eye+ray*t,to=p-at;glow+=thick(p)*(n>4.?seen(taperMap,to,taperSide):1.)*(.6*hg(dot(ray,normalize(-to)),.45)+.4*.0796)*exp(-t*mist*.9);}
      sum+=WARM*candle[k]*glow*(b-a)/(n*h)*mist*haze.y;
    }
    // the lights at the other end of the room: far away and without shadows, so their glow can be written down
    vec4 lamp;vec3 shine;${LAMPS.map(({at, spread, mist}) => `lamp=vec4(${[...at, spread].map(v => v.toFixed(4)).join()});shine=vec3(${mist.map(v => v.toFixed(5)).join()});{vec3 to=lamp.xyz-eye;float mid=dot(to,ray),h=sqrt(max(dot(to,to)-mid*mid,0.)+lamp.w*lamp.w);sum+=shine*(atan((len-mid)/h)+atan(mid/h))/h*exp(-swallowed*.6)*mist;}`).join('')}
    for(int k=0;k<3;k++)if(tallNow[k]>0.){vec3 to=tallAt[k]+vec3(0.,.012,0.)-eye;float mid=dot(to,ray),h=sqrt(max(dot(to,to)-mid*mid,0.)+.0002);sum+=vec3(.0021,.00108,.00036)*tallNow[k]*(atan((len-mid)/h)+atan(mid/h))/h*exp(-swallowed*.6)*mist;}
    gl_FragColor=vec4(sum,exp(-swallowed));
  }`)
  // Puts the mist in front of the picture, and the picture into the wet table.
  const mWhole = pass({frame: u(frame.texture), depth: common.depth, fog: u(fog.texture), pixel: common.pixel, ...eyes3, screen: u(new T.Matrix4()), before: u(new T.Matrix4()), soft: u(null), movers: u([new T.Vector4(0, -9, 0, 0), new T.Vector4(0, -9, 0, 0)]), turn, wet: u(1), gleam: MOOD.gleam, damp: MOOD.damp, flames: u(Array.from({length: 4}, () => new T.Vector4()))}, `
  uniform sampler2D frame,depth,fog,soft;uniform vec2 pixel;uniform mat4 inverse,screen,before;uniform vec4 movers[2];uniform vec3 eye;uniform vec4 flames[4];uniform float turn,wet,gleam,damp;
  ${zfn}${puddle}
  vec3 place(vec2 uv,float z){vec4 w=inverse*vec4(uv*2.-1.,z*2.-1.,1.);return w.xyz/w.w;}
  // A flame has no depth, so whatever stands behind it would look just as bright in the table, and in rags. A ray that ends there looks somewhere around it instead.
  vec2 past(vec2 o,float wide,float a){for(int k=0;k<4;k++){vec4 f=flames[k];vec2 e=(o-f.xy)/(f.zw*wide);if(dot(e,e)<1.)return f.xy+vec2(cos(a),sin(a))*f.zw*wide*(1.+.6*fract(a*3.7));}return o;}
  void main(){
    float z=texture2D(depth,vUv).x,far=metres(z);vec3 c=texture2D(frame,vUv).rgb,p=place(vUv,z);
    if(wet>0.&&abs(p.y)<.0007+far*.0012&&abs(p.x)<.858&&abs(p.z)<.478){
      vec2 w=wetness(p.xz);w.x=max(w.x,damp);vec3 v=normalize(p-eye);float n1=fract(hash(gl_FragCoord.xy)+turn*.618034),n2=fract(hash(gl_FragCoord.yx+17.)+turn*.7548777);
      // Water is a mirror. A film or bare varnish only smears what it reflects.
      float rough=mix(mix(.052,.026,w.x),.0025,w.y),a=n1*6.2832,r=sqrt(n2)*rough*.3; // most of the roughness is in the looks below: a ray for every pixel would sparkle
      vec2 g=mat2(.82,.57,-.57,.82)*p.xz,h=mat2(.42,-.91,.91,.42)*p.xz; // two grids laid across each other, or the lights in the tea turn into little squares
      vec2 wave=(vec2(soft2(g*240.)+soft2(h*170.),soft2(g*240.+7.)+soft2(h*170.+3.))*.5-.5)*mix(.05,.007,w.y)*(1.-smoothstep(.0015,.005,far*pixel.y/max(-v.y,.02))),tilt=vec2(cos(a),sin(a))*r+wave;
      vec3 n=normalize(vec3(tilt.x,1.,tilt.y)),d=reflect(v,n);d.y=max(d.y,.004);
      float fresnel=mix(.03,.02,w.y)+pow(clamp(1.-dot(-v,n),0.,1.),5.)*mix(mix(.3,.62,w.x),1.,w.y),t=.0006+n2*.0008,step1=.0011;
      if(fresnel>.012){
        // open: the last place on its way where nothing stood before the ray.
        vec3 got=vec3(0.);float hit=1.,was=0.;vec2 at=vUv,open=vUv;bool ahead=true,met=false;
        for(int i=0;i<34;i++){
          was=t;t+=step1*(.75+.5*n1);step1*=1.2;vec4 q=screen*vec4(p+d*t,1.);if(q.w<=0.){hit=0.;break;}at=q.xy/q.w*.5+.5;if(at.x<0.||at.y<0.||at.x>1.||at.y>1.){hit=0.;break;}
          float deep=q.w-metres(texture2D(depth,at).x);
          if(deep<=0.){open=at;ahead=true;continue;}
          if(deep<step1*1.6+.004){
            float lo=was,hi=t;for(int k=0;k<5;k++){float m=(lo+hi)*.5;q=screen*vec4(p+d*m,1.);at=q.xy/q.w*.5+.5;deep=q.w-metres(texture2D(depth,at).x);if(deep>0.)hi=m;else lo=m;}
            if(abs(deep)<.0007+step1*.12){open=at;met=true;break;}
          }
          // It went behind the edge of something, and what is there cannot be seen from here. Behind a bowl or a saucer that is its own underside,
          // so the last bit of it that can be seen stands in for the rest. Whoever leaps has nothing but air behind them, and there it is what can be seen
          // right beside that edge. If the ray comes out again on the other side, it goes on: a match is thin.
          if(ahead){vec3 o=place(at,texture2D(depth,at).x);if(distance(o,movers[0].xyz)>movers[0].w&&distance(o,movers[1].xyz)>movers[1].w)open=at;}
          ahead=false;
        }
        // Where nothing on the table is in its way, the ray goes on into the room. What is out of focus there is out of focus in the mirror too,
        // so it comes from the last picture, which has it blurred already. Varnish draws a lamp out into a long streak.
        if(hit>0.&&(metres(texture2D(depth,open).x)>.5||!met&&ahead)){
          vec4 q=before*vec4(p+reflect(v,normalize(vec3(wave.x,1.,wave.y)))*2.4,1.);vec2 o=q.xy/q.w*.5+.5;float all=0.;hit=0.;
          if(q.w>0.)for(int k=0;k<7;k++){float y=(float(k)-3.+n1-.5)/3.;vec2 u=past(o+vec2((n2-.5)*(.1-v.y)*pixel.x/pixel.y,y)*rough*2.2,1.8,a+float(k)*2.4),e=smoothstep(vec2(0.),vec2(.07),u)*smoothstep(vec2(0.),vec2(.07,.24),1.-u);float g=exp(-2.2*y*y);all+=g;vec3 l=texture2D(soft,u).rgb;got+=l*min(1.,gleam/max(l.r,max(l.g,max(l.b,.001))))*e.x*e.y*g;}
          got/=max(all,.001);
        }
        // It fades where the ray itself comes near the edge of the picture, also when something else stands in for what it met.
        vec2 e=smoothstep(vec2(0.),vec2(.08),at)*smoothstep(vec2(0.),vec2(.08),1.-at);at=open;
        if(hit>0.){float most=mix(gleam,9.,w.y),there=metres(texture2D(depth,at).x),smear=min(rough*1.2*t/(far+t),.05);
          // One ray in a hundred meets a small lamp far away, and that would be a bright dot in the varnish. So each looks around a little where it ends.
          bool burns=past(at,1.25,0.)!=at;if(burns)most=.35;int looks=burns||smear>.0015?7:1;for(int k=0;k<looks;k++){vec2 o=at;if(looks>1){float b=a+float(k)*2.399963,s=smear*sqrt((float(k)+n2)/float(looks));o+=vec2(cos(b)*pixel.x/pixel.y,sin(b))*s;if(metres(texture2D(depth,o).x)<there*.6)o=at;}
            o=past(o,1.25,a+float(k)*2.4);
            vec4 air=texture2D(fog,o);vec3 g=texture2D(frame,o).rgb*air.a+air.rgb;got+=g*min(1.,most/max(g.r,max(g.g,max(g.b,.001))));}
          got*=e.x*e.y/float(looks);}
        c+=got*fresnel*wet;
      }
    }
    // The mist is drawn at half size. Where it meets an edge only the side with the right depth counts.
    vec4 mist=vec4(0.);float sum=0.;for(int i=0;i<4;i++){vec2 q=vUv+(vec2(i&1,i>>1)-.5)*pixel*2.;float k=1./(.004+abs(metres(texture2D(depth,q).x)-far)/far);mist+=texture2D(fog,q)*k;sum+=k;}
    mist/=sum;gl_FragColor=vec4(c*mist.a+mist.rgb,1.);
  }`)
  const mPre = pass({held, pixel: common.pixel}, `
  uniform sampler2D held;uniform vec2 pixel;${squeeze}
  void main(){
    // Weigh down fireflies while shrinking, and keep the nearest blur.
    vec3 c=vec3(0.);float w=0.,b=1.;
    for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*pixel;vec4 t=texture2D(held,vUv+o);vec3 s=min(opened(t.rgb),vec3(40.));float k=1./(1.+max(s.r,max(s.g,s.b)));c+=s*k;w+=k;b=min(b,t.a/BLUR);}
    gl_FragColor=vec4(c/w,b);
  }`)
  const mBokeh = pass({map: u(pre.texture), ratio: u(1), time: common.time}, `
  uniform sampler2D map;uniform float ratio;${zfn}
  void main(){
    vec4 mid=texture2D(map,vUv);float reach=max(.013,mid.a*1.02),spin=hash(gl_FragCoord.xy)*6.2832;
    vec3 sum=mid.rgb;float w=1.,nearSum=0.,front=0.;
    for(int i=1;i<49;i++){
      float r=sqrt(float(i)/48.),a=float(i)*2.399963+spin;
      vec2 o=vec2(cos(a)*ratio,sin(a))*r*reach;vec4 s=texture2D(map,vUv+o);
      float rad=r*reach,size=abs(s.a);
      // Things behind the focus cannot bleed over sharp things in front of them.
      if(s.a>mid.a&&s.a>0.)size=min(size,abs(mid.a)*1.6);
      float k=smoothstep(rad-.0016,rad+.0004,size);
      sum+=s.rgb*k;w+=k;if(s.a<0.)front+=k;
    }
    gl_FragColor=vec4(sum/w,clamp(front/18.,0.,1.));
  }`)
  // The spin noise is balanced over every 3x3 block, so one small box filter removes it.
  const mFill = pass({map: u(rough.texture), step: u(new T.Vector2())}, `uniform sampler2D map;uniform vec2 step;void main(){vec4 c=vec4(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(map,vUv+vec2(x,y)*step);gl_FragColor=c/9.;}`)
  const mDown = pass({map: u(null), pixel: u(new T.Vector2()), first: u(0)}, `uniform sampler2D map;uniform vec2 pixel;uniform float first;
  vec3 s(vec2 o){vec3 c=min(texture2D(map,vUv+o*pixel).rgb,vec3(30.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,3.2,l);}return c;}
  void main(){gl_FragColor=vec4((s(vec2(0.))*4.+s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.))+(s(vec2(1.4,0.))+s(vec2(-1.4,0.))+s(vec2(0.,1.4))+s(vec2(0.,-1.4)))*2.)/16.,1.);}`)
  const mUp = pass({map: u(null), base: u(null), pixel: u(new T.Vector2())}, `uniform sampler2D map,base;uniform vec2 pixel;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(map,vUv+vec2(x,y)*pixel).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*.95+texture2D(base,vUv).rgb,1.);}`)
  const mEnd = pass({held, pixel: common.pixel, bokeh: u(bokeh.texture), bloom: u(ups[0].texture), time: common.time, speed: u(0), fade: u(0), exposure: u(1), grey: u(0), ratio: u(1), cold: u(1), halo: MOOD.halo, rich: MOOD.rich, deep: MOOD.deep, edge: MOOD.edge, teal: MOOD.teal}, `
  uniform sampler2D held,bokeh,bloom;uniform vec2 pixel;uniform float time,speed,fade,exposure,grey,ratio,cold,halo,rich,deep,edge,teal;${squeeze}
  // AgX, Troy Sobotka. Polynomial fit by Benjamin Wrensch.
  vec3 agx(vec3 v){
    v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;
    v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);
    vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
    float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.22,1.24,1.27));v=l+rich*(v-l);
    v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;
    return clamp(v,0.,1.);
  }
  void main(){
    vec2 p=vUv-.5;float r=dot(p,p);vec2 q=vUv;
    vec4 own=texture2D(held,q);float b=own.a/BLUR;
    vec3 round=(texture2D(held,q+vec2(pixel.x,0.)).rgb+texture2D(held,q-vec2(pixel.x,0.)).rgb+texture2D(held,q+vec2(0.,pixel.y)).rgb+texture2D(held,q-vec2(0.,pixel.y)).rgb)*.25;
    vec3 sharp=opened(clamp(own.rgb+(own.rgb-round)*.22,0.,.985));
    if(speed>.01){sharp=vec3(0.);for(int i=0;i<8;i++)sharp+=opened(texture2D(held,q-p*speed*float(i)*.0065*smoothstep(.02,.3,r)).rgb);sharp/=8.;}
    vec4 soft=texture2D(bokeh,q);
    float k=max(smoothstep(.0009,.0028,abs(b)),soft.a);
    vec3 c=mix(sharp,soft.rgb,k)+texture2D(bloom,q).rgb*halo;
    c*=exposure*(1.-edge*smoothstep(.12,.62,r));
    c=agx(c);
    // Moonlight pulls the dark parts toward teal, fire pulls the bright ones toward gold.
    float l=dot(c,vec3(.2126,.7152,.0722));c+=vec3(-.018,.004,.022)*teal*cold*(1.-smoothstep(0.,.42,l))*smoothstep(0.,.05,l)+vec3(.02,.004,-.022)*smoothstep(.45,.95,l);c=mix(c,c*c*(3.-2.*c),deep);
    c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(1.02,.98,.92),grey);
    c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.007; // enough to hide banding, and it stands still
    c+=(fract(sin(dot(gl_FragCoord.xy+fract(time*7.)*91.,vec2(39.3468,11.135)))*24634.6345)-.5)*.016*(1.-l)*(.4+l); // film grain
    gl_FragColor=vec4(c*(1.-fade),1.);
  }`)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mEnd), post = new T.Scene(), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false; post.add(quad)
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(post, flat) }
  let W = 0, H = 0, quality = 1, disposed = false
  function resize() {
    if (disposed) return
    const dpr = Math.min(devicePixelRatio || 1, LOOK.dpr) * quality, w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr))
    if (w === W && h === H) return
    W = w; H = h; renderer.setSize(w, h, false); frame.setSize(w, h); steady.resize(w, h)
    const hw = w >> 1, hh = h >> 1
    whole.setSize(w, h); for (const t of [pre, bokeh, fog]) t.setSize(hw, hh)
    mips.forEach((t, i) => t.setSize(Math.max(1, w >> i + 2), Math.max(1, h >> i + 2))); ups.forEach((t, i) => t.setSize(Math.max(1, w >> i + 2), Math.max(1, h >> i + 2)))
    common.pixel.value.set(1 / w, 1 / h); mBokeh.uniforms.ratio.value = h / w
    camera.aspect = w / h; camera.updateProjectionMatrix()
  }
  resize(); addEventListener('resize', resize)
  // The tea light nearest to the action throws live shadows, but only of what moves: the rest is in the bake.
  const only = new T.Camera(), whoever = new T.Camera(), shadows = renderer.shadowMap.render.bind(renderer.shadowMap), activeLights = []; only.layers.set(ACTORS)
  let rehearsing = false
  renderer.shadowMap.render = (lights, scene, camera) => {
    const all = renderer.shadowMap.needsUpdate, {mask} = camera.layers; whoever.layers.mask = mask | (mask & 1) << SHADE
    activeLights.length = 0; let hasTaper = false
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]
      if (l === taper) { hasTaper = true; continue }
      if (l === match && !rehearsing && match.intensity <= 0) continue
      activeLights.push(l)
    }
    shadows(activeLights, scene, whoever)
    if (taper.intensity > 0 && hasTaper) { taper.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; shadows([taper], scene, only); renderer.shadowMap.needsUpdate = all && renderer.shadowMap.needsUpdate }
  }
  // A flame throws its shadows into six pictures, and fur and crumbs say for each how many of them are in it. For none of them nothing is handed over.
  const direct = renderer.renderBufferDirect; renderer.renderBufferDirect = function (eye, from, geometry, material, object, group) { if (geometry.instanceCount !== 0 && object.count !== 0) direct.call(this, eye, from, geometry, material, object, group) }
  const spot = new T.Vector3()
  function render({time, near, far, aperture = 1, speed = 0, fade = 0, exposure = 1, grey = 0, cast = [], mist = 1, wet = 1, cold = 1}) {
    renderer.info.reset(); turn.value = (turn.value + 1) % 32; match.shadow.radius = taper.shadow.radius = turn.value
    common.time.value = time; common.sharp.value.set(near, far); common.aperture.value = aperture
    steady.nudge(W, H); renderer.setRenderTarget(frame); renderer.render(scene, camera)
    const f = mFog.uniforms, m = mWhole.uniforms
    f.inverse.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); f.eye.value.copy(camera.position); m.before.value.copy(m.screen.value); m.movers.value.forEach((v, i) => { const one = cast[i]; if (one) { v.setFromMatrixPosition(one.root.matrixWorld); v.y += one.up || 0; v.w = one.wide } else v.set(0, -9, 0, 0) }); m.soft.value = bokeh.texture; m.screen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); m.wet.value = wet
    // Where the flames are in the picture, and how wide and high.
    m.flames.value.forEach((v, i) => { const lit = i ? fires.candle.value.getComponent(i - 1) : match.intensity, away = -spot.copy(i ? fires.teaAt.value[i - 1] : match.position).applyMatrix4(camera.matrixWorldInverse).z; if (!(lit > 0) || away < camera.near) return v.set(9, 9, 1, 1); spot.applyMatrix4(camera.projectionMatrix); const high = .0095 * camera.projectionMatrix.elements[5] / away / 2; v.set(spot.x / 2 + .5, spot.y / 2 + .5, high * H / W * .8, high) })
    f.mist.value = mist; f.drift.value ||= drift(); f.moonMap.value = moon.shadow.map.texture; f.moonMatrix.value.copy(moon.shadow.matrix); f.moonDir.value.copy(moon.position).sub(moon.target.position).normalize(); f.moonColor.value.copy(moon.color).multiplyScalar(moon.intensity)
    f.matchMap.value = match.shadow.map?.texture; f.matchAt.value.copy(match.position); f.matchGlow.value.set(match.color.r, match.color.g, match.color.b).multiplyScalar(match.shadow.map ? match.intensity : 0); f.side.value = match.shadow.mapSize.x
    f.taperMap.value = taper.shadow.map?.texture; f.taperSide.value = taper.shadow.mapSize.x
    draw(mFog, fog); draw(mWhole, whole); steady.blend(draw, cast); held.value = steady.texture()
    draw(mPre, pre); draw(mBokeh, rough); mFill.uniforms.step.value.set(1 / rough.width, 1 / rough.height); draw(mFill, bokeh)
    let from = pre
    mips.forEach((t, i) => { mDown.uniforms.map.value = from.texture; mDown.uniforms.first.value = i ? 0 : 1; mDown.uniforms.pixel.value.set(1 / from.width, 1 / from.height); draw(mDown, t); from = t })
    for (let i = 3; i >= 0; i--) { mUp.uniforms.map.value = (i === 3 ? mips[4] : ups[i + 1]).texture; mUp.uniforms.base.value = mips[i].texture; const t = mUp.uniforms.map.value.image; mUp.uniforms.pixel.value.set(1 / t.width, 1 / t.height); draw(mUp, ups[i]) }
    const e = mEnd.uniforms; e.speed.value = speed; e.fade.value = fade; e.exposure.value = exposure; e.grey.value = grey; e.cold.value = cold
    draw(mEnd, null)
  }
  // Shaders are built by the graphics card in the background, so the picture never stands still for them.
  // Asked for one by one while drawing, they hold everything up for many seconds on a first visit.
  // With `pause` they are handed over a few per frame, so what is already on screen keeps moving.
  async function warm(things, onPart = () => {}, pause = null) {
    if (disposed) return
    const had = new Set(renderer.info.programs), into = (t, job) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(t); job(); renderer.setRenderTarget(was) }
    if (pause) {
      const seen = new Set(), list = []; let start = performance.now()
      things.traverse(o => { if (!o.material || !o.geometry) return; const key = pipelineKey(o); if (!seen.has(key)) { seen.add(key); list.push(o) } })
      for (const o of list) { if (disposed) return; into(frame, () => renderer.compile(o, camera, scene)); if (performance.now() - start > 8) { await pause(); if (disposed) return; start = performance.now() } }
    }
    if (disposed) return
    const kinds = new T.Group(), end = new T.Group(); for (const m of passes) (m === mEnd ? end : kinds).add(new T.Mesh(quad.geometry, m))
    into(frame, () => { if (!pause) renderer.compile(things, camera, scene); renderer.compile(kinds, flat) }); into(null, () => renderer.compile(end, flat))
    for (;;) { if (disposed) return; const list = renderer.info.programs.filter(p => !had.has(p)), done = list.filter(p => p.isReady()).length; onPart(list.length ? done / list.length : 1); if (done === list.length) return; await new Promise(r => setTimeout(r, 30)) }
  }
  // The first time something is drawn it costs far more than ever after, on a phone a third of a second. So each kind of
  // thing is drawn once where nobody sees it, one after the other, before any of it is shown, and the bar can move on.
  // `shadows` draws the shadow it throws on the way, too.
  async function rehearse(things, lights, sky, pause, {tell = () => {}, shadows = false} = {}) {
    const eye = camera.clone(), all = lights, spot = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType, samples: frame.samples, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType)})
    const bare = scene.background, auto = renderer.shadowMap.autoUpdate, target = renderer.getRenderTarget(), hadShadow = new Set()
    eye.layers.set(5); for (const l of all) l.layers.enable(5)
    let start = performance.now(), done = 0, first = true
    rehearsing = true
    try {
      for (const o of things) {
        if (disposed) return
        const culled = o.frustumCulled, count = o.count, inst = o.geometry?.isInstancedBufferGeometry ? o.geometry.instanceCount : null
        const up = []; for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { p.visible = true; up.push(p) }
        let doShadow = false
        if (shadows && o.castShadow) {
          const sk = shadowKey(o)
          if (!hadShadow.has(sk)) { hadShadow.add(sk); doShadow = true }
        }
        o.frustumCulled = false; if (count === 0) o.count = 1; if (inst === 0) o.geometry.instanceCount = 1; o.layers.enable(5)
        renderer.shadowMap.autoUpdate = doShadow; scene.background = first ? sky : null; first = false
        try { renderer.setRenderTarget(spot); renderer.render(scene, eye) } finally { renderer.setRenderTarget(target); renderer.shadowMap.autoUpdate = auto; scene.background = bare; for (const p of up) p.visible = false; o.frustumCulled = culled; if (count === 0) o.count = 0; if (inst === 0) o.geometry.instanceCount = 0; o.layers.disable(5) }
        tell(++done / things.length); if (performance.now() - start > 8) { await pause(); if (disposed) return; start = performance.now() }
      }
    } finally { rehearsing = false; for (const l of all) l.layers.disable(5); spot.depthTexture.dispose(); spot.dispose() }
  }
  // Hold the frame rate by moving resolution in small steps.
  const pace = createPace(), sizeOut = [0, 0]
  function adapt(ms) { const q = pace(ms); if (q !== quality) { quality = q; resize() } }
  function dispose() {
    if (disposed) return
    disposed = true
    removeEventListener('resize', resize)
    frame.depthTexture?.dispose()
    for (const t of [frame, fog, whole, pre, bokeh, ...mips, ...ups]) t.dispose()
    steady.dispose()
    quad.geometry.dispose()
    for (const m of passes) m.dispose()
    passes.length = 0
    mFog.uniforms.drift.value = null
    disposeDrift()
  }
  return {renderer, render, resize, adapt, warm, rehearse, dispose, forget: steady.forget, size: () => (sizeOut[0] = W, sizeOut[1] = H, sizeOut), quality: () => quality}
}
