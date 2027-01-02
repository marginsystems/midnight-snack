// The room never changes, so two pictures of it are taken once and kept on the graphics card: where the
// sun reaches, and what everything reflects. A graphics reset wipes both. Phones do that to save power
// and busy computers do it too, so the pictures can be taken again, with everything that moves out of shot.
import * as T from 'three'
import {GLOW, litUp} from './light.js'
import {LOOK} from './phone.js'
import {createSides} from './cube.js'

const cube = () => new T.WebGLCubeRenderTarget(LOOK.film, {type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false})

// Seen from the middle of the table, for every reflection.
export function film(renderer, scene, makeSides = createSides) {
  const probe = cube(), eye = new T.CubeCamera(.01, 12, probe), pm = new T.PMREMGenerator(renderer), sides = makeSides(LOOK.film)
  eye.position.set(.08, .16, -.02); eye.layers.enable(GLOW); scene.add(eye); eye.updateMatrixWorld(true)
  if (eye.coordinateSystem !== renderer.coordinateSystem) { eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem() }
  const auto = renderer.shadowMap.autoUpdate
  try {
    renderer.shadowMap.needsUpdate = true
    for (let side = 0; side < 6; side++) {
      sides.draw(renderer, scene, eye, probe, side)
      if (side === 0) renderer.shadowMap.autoUpdate = false
    }
  } finally {
    renderer.shadowMap.autoUpdate = auto
    scene.remove(eye); sides.dispose()
  }
  const shot = pm.fromCubemap(probe.texture); probe.dispose(); pm.dispose(); return shot
}
// A dark room in the same size, before the real one can be filmed. Shaders are built for a room that is reflected, in just
// this size: got ready without one, every large shader of the kitchen would be built a second time, all in one go.
export function darkRoom(renderer) {
  const probe = cube(), pm = new T.PMREMGenerator(renderer), target = renderer.getRenderTarget()
  for (let side = 0; side < 6; side++) { probe.texture.generateMipmaps = side === 5; renderer.setRenderTarget(probe, side); renderer.clear() }
  renderer.setRenderTarget(target); const shot = pm.fromCubemap(probe.texture); probe.dispose(); pm.dispose(); return shot
}

// `fixed` is what never moves: the room and its lights.
export function createRoom(renderer, scene, sun, shoot = film, fixed = scene.children) {
  const room = new Set(fixed); let shot = null, disposed = false
  sun.shadow.autoUpdate = false
  function picture() {
    if (disposed) return
    const moving = scene.children.filter(o => o.visible && !room.has(o)), old = shot
    for (const o of moving) o.visible = false
    // Reflections are turned down to nothing, not taken off: without them every shader of the kitchen would be built once more, just for this.
    const glint = scene.environmentIntensity; scene.environmentIntensity = 0; sun.shadow.needsUpdate = true // drawn along with the first face
    try { shot = litUp(scene, () => shoot(renderer, scene)); scene.environment = shot.texture } finally { scene.environmentIntensity = glint; for (const o of moving) o.visible = true }
    old?.dispose()
  }
  picture()
  return {picture, dispose() { if (disposed) return; disposed = true; if (shot) { if (scene.environment === shot.texture) scene.environment = null; shot.dispose(); shot = null } }}
}
