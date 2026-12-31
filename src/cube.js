// Films the sides of a cube, for what the room and the spider's eyes reflect.
// A graphics card gets every surface ready anew for every make of picture it is drawn into, and a phone takes a third
// of a second for each. So a side is drawn into a picture of the same make as the game's own and copied over from there.
import * as T from 'three'
import {LOOK} from './phone.js'

export function createSides(size) {
  const plate = new T.WebGLRenderTarget(size, size, {type: T.HalfFloatType, samples: LOOK.samples, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType)})
  const copy = new T.ShaderMaterial({uniforms: {plate: {value: plate.texture}}, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D plate;void main(){gl_FragColor=texelFetch(plate,ivec2(gl_FragCoord.xy),0);}', depthTest: false, depthWrite: false, toneMapped: false})
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), copy), table = new T.Scene(), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); sheet.frustumCulled = false; table.add(sheet)
  return {
    draw(renderer, scene, eye, cube, side) {
      const target = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate
      renderer.setRenderTarget(plate); renderer.clear(); renderer.render(scene, eye.children[side])
      // The smaller sizes are made once, when all six sides are there.
      cube.texture.generateMipmaps = side === 5; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(cube, side); renderer.render(table, flat)
      renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(target)
    },
    dispose() { plate.depthTexture.dispose(); plate.dispose(); copy.dispose(); sheet.geometry.dispose() }
  }
}
