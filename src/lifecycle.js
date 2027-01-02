// Frame loop, tab-visibility pause, WebGL context recovery and idempotent GPU teardown.

export function createLifecycle({
  onFrame,
  onRestore = null,
  onRestoreError = null,
  onDispose = null,
  requestFrame = fn => requestAnimationFrame(fn),
  cancelFrame: cancelNativeFrame = id => cancelAnimationFrame(id),
  now = () => performance.now(),
  isHidden = () => typeof document !== 'undefined' && !!document.hidden
}) {
  let rafId = null
  let disposed = false
  let lost = false
  let hidden = !!isHidden()
  let last = now()
  let contextEpoch = 0
  const cleanups = []

  function cancelFrame() {
    if (rafId !== null) {
      cancelNativeFrame(rafId)
      rafId = null
    }
  }

  function scheduleFrame() {
    if (rafId !== null || disposed || hidden || lost) return false
    rafId = requestFrame(loop)
    return true
  }

  function loop(t) {
    rafId = null
    if (disposed || hidden || lost) return
    const ms = Math.max(0, t - last)
    last = t
    try {
      onFrame(ms, t)
    } finally {
      scheduleFrame()
    }
  }

  function start() {
    if (disposed) return false
    hidden = !!isHidden()
    last = now()
    return scheduleFrame()
  }

  function onVisibilityChange(nextHidden = isHidden()) {
    hidden = !!nextHidden
    if (hidden) {
      cancelFrame()
      return
    }
    if (disposed || lost) return
    if (rafId === null) {
      last = now()
      scheduleFrame()
    }
  }

  function onContextLost(event) {
    if (disposed) return
    event?.preventDefault?.()
    lost = true
    contextEpoch++
    cancelFrame()
  }

  async function onContextRestored() {
    if (disposed) return
    const epoch = ++contextEpoch
    const active = () => !disposed && epoch === contextEpoch
    try {
      await onRestore?.(active)
    } catch (e) {
      if (active()) onRestoreError?.(e)
      return
    }
    if (!active()) return
    lost = false
    last = now()
    scheduleFrame()
  }

  function onPageHide(event) {
    if (event?.persisted) return
    dispose()
  }

  function dispose() {
    if (disposed) return false
    disposed = true
    cancelFrame()
    for (const detach of cleanups.splice(0)) detach()
    onDispose?.()
    return true
  }

  function listen(target, type, fn) {
    if (!target?.addEventListener) return
    target.addEventListener(type, fn)
    cleanups.push(() => target.removeEventListener?.(type, fn))
  }

  function attach({win, doc, canvas} = {}) {
    if (disposed) return
    if (doc) {
      hidden = !!doc.hidden
      listen(doc, 'visibilitychange', () => onVisibilityChange(doc.hidden))
    }
    if (win) {
      listen(win, 'pagehide', e => onPageHide(e))
      listen(win, 'pageshow', e => { if (e?.persisted) onVisibilityChange(doc ? doc.hidden : isHidden()) })
      listen(win, 'beforeunload', () => dispose())
    }
    if (canvas) {
      listen(canvas, 'webglcontextlost', e => onContextLost(e))
      listen(canvas, 'webglcontextrestored', () => { void onContextRestored() })
    }
  }

  return {
    get rafId() { return rafId },
    get disposed() { return disposed },
    get hidden() { return hidden },
    get lost() { return lost },
    scheduleFrame,
    cancelFrame,
    start,
    onVisibilityChange,
    onContextLost,
    onContextRestored,
    onPageHide,
    onBeforeUnload: dispose,
    attach,
    dispose
  }
}

function collectMaterialTextures(material, textures) {
  for (const value of Object.values(material)) {
    if (value?.isTexture) textures.add(value)
  }
  if (material.uniforms && typeof material.uniforms === 'object') {
    for (const uniform of Object.values(material.uniforms)) {
      const value = uniform?.value
      if (value?.isTexture) textures.add(value)
      else if (Array.isArray(value)) {
        for (const item of value) if (item?.isTexture) textures.add(item)
      }
    }
  }
}

export function disposeScene(scene) {
  if (!scene) return {geometries: 0, materials: 0, textures: 0, lights: 0}
  const geometries = new Set()
  const materials = new Set()
  const textures = new Set()
  const lights = new Set()
  const skeletons = new Set()

  scene.traverse?.(obj => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') geometries.add(obj.geometry)
    if (obj.skeleton && typeof obj.skeleton.dispose === 'function') skeletons.add(obj.skeleton)
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of list) {
        if (!m) continue
        materials.add(m)
        collectMaterialTextures(m, textures)
      }
    }
    if (obj.isLight) lights.add(obj)
  })

  if (scene.environment?.isTexture) textures.add(scene.environment)
  if (scene.background?.isTexture) textures.add(scene.background)
  scene.environment = null
  scene.background = null

  for (const s of skeletons) { try { s.dispose?.() } catch {} }
  for (const g of geometries) { try { g.dispose?.() } catch {} }
  for (const t of textures) { try { t.dispose?.() } catch {} }
  for (const m of materials) { try { m.dispose?.() } catch {} }
  for (const l of lights) {
    try {
      if (typeof l.dispose === 'function') l.dispose()
      else { l.shadow?.map?.dispose?.(); l.shadow?.mapPass?.dispose?.() }
    } catch {}
  }

  return {geometries: geometries.size, materials: materials.size, textures: textures.size, lights: lights.size}
}

export function releaseRenderer(renderer) {
  if (!renderer) return
  let gl = null
  try { gl = renderer.getContext?.() } catch {}
  try { renderer.dispose?.() } catch {}
  try { gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.() } catch {}
}
