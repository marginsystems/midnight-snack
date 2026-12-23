// Keys, mouse, touch. This only finds out what the player wants; the game decides what comes of it.
import {Vector2} from 'three'
import {$} from './hud.js'
export function createInput({screen, coarse, free, on}) {
  const keys = new Set(), stick = new Vector2(); let drag = null, run = false
  const lock = () => { if (!coarse && !free) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
  addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && screen() === 'play') e.preventDefault()
    if (e.repeat || e.metaKey || e.ctrlKey) return
    keys.add(e.code)
    if (e.code === 'KeyM') on.sound()
    else if (screen() === 'play') { if (e.code === 'Space') on.roll(); else if (e.code === 'Escape' || e.code === 'KeyP') on.pause() }
    else if (['Enter', 'Space', 'KeyR'].includes(e.code) && !document.activeElement?.matches('button')) { e.preventDefault(); on.begin() }
  })
  addEventListener('keyup', e => keys.delete(e.code))
  const away = () => { keys.clear(); on.pause() }
  if (!free) { addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away() }) }
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause() })
  $('#world').addEventListener('pointerdown', e => { if (screen() !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); drag = {id: e.pointerId, x: e.clientX, y: e.clientY} })
  addEventListener('pointermove', e => {
    if (screen() !== 'play') return
    if (document.pointerLockElement) on.look(e.movementX, e.movementY, .0021)
    else if (drag?.id === e.pointerId) { on.look(e.clientX - drag.x, e.clientY - drag.y, coarse ? .0062 : .004); drag.x = e.clientX; drag.y = e.clientY }
  })
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (drag?.id === e.pointerId) drag = null })
  // The thumb: pushed all the way out it runs.
  const pad = $('#stick'), nub = pad.firstElementChild
  const steer = e => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 42, y = -(e.clientY - r.top - r.height / 2) / 42; run = Math.hypot(x, y) > 1.3; stick.set(x, y).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)`; pad.classList.toggle('run', run) }
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); steer(e) }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) }); pad.addEventListener('lostpointercapture', () => { stick.set(0, 0); run = false; nub.style.transform = ''; pad.classList.remove('run') })
  $('#roll').addEventListener('pointerdown', e => { e.preventDefault(); on.roll() })
  const down = (...c) => c.some(k => keys.has(k)) ? 1 : 0
  return {
    keys, lock, clear() { keys.clear(); stick.set(0, 0); run = false },
    way(out) { return out.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1) },
    sprint: () => run || !!down('ShiftLeft', 'ShiftRight')
  }
}
