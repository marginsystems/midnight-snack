// The sky outside the window. It is packed as one wide panorama and drawn as a cube. Only the cube stays
// on the graphics card: left to itself three.js keeps the panorama there too, and a depth buffer for
// every side of the cube that nothing ever reads, together 139 MB.
import * as T from 'three'
import {unpack} from './pictures.js'
export function createSky(renderer, file) {
  let cube, resets = 0, full = -1, disposed = false
  const onRestored = () => { resets++ }
  renderer.domElement.addEventListener('webglcontextrestored', onRestored)
  // Once at the start, and again after every graphics reset.
  return {
    get texture() { return cube?.texture ?? null },
    async fill() {
      if (disposed) return
      const turn = resets; if (full === turn) return
      const b = await unpack(file)
      if (disposed) { b.close(); return }
      cube ||= new T.WebGLCubeRenderTarget(b.height, {depthBuffer: false})
      // Bitmaps cannot be flipped on upload, a canvas can.
      const canvas = document.createElement('canvas'); canvas.width = b.width; canvas.height = b.height; canvas.getContext('2d').drawImage(b, 0, 0); b.close()
      const panorama = Object.assign(new T.CanvasTexture(canvas), {mapping: T.EquirectangularReflectionMapping, colorSpace: T.SRGBColorSpace})
      cube.fromEquirectangularTexture(renderer, panorama); panorama.dispose(); canvas.width = canvas.height = 0; full = turn
    },
    dispose() {
      if (disposed) return
      disposed = true
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored)
      cube?.dispose(); cube = null
    }
  }
}
