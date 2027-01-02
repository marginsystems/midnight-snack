// Keys, mouse, touch. This only finds out what the player wants; the game decides what comes of it.
import {Vector2} from 'three'
import {$} from './hud.js'
export function createInput({screen, coarse, free, on}) {
  const keys = new Set(), stick = new Vector2(); let drag = null, run = false, rear = false, round = false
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
  const away = () => { keys.clear(); rear = round = false; on.pause() }
  if (!free) { addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away() }) }
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause() })
  // The second mouse button looks back, like C.
  addEventListener('mousedown', e => { if (e.button === 2 && screen() === 'play') rear = true }); addEventListener('mouseup', e => { if (e.button === 2) rear = false }); $('#world').addEventListener('contextmenu', e => e.preventDefault())
  $('#world').addEventListener('pointerdown', e => { if (screen() !== 'play' || e.button) return; if (!coarse && !document.pointerLockElement) lock(); drag = {id: e.pointerId, x: e.clientX, y: e.clientY} })
  addEventListener('pointermove', e => {
    if (screen() !== 'play') return
    if (document.pointerLockElement) on.look(e.movementX, e.movementY, .0021)
    else if (drag?.id === e.pointerId) { on.look(e.clientX - drag.x, e.clientY - drag.y, coarse ? .0062 : .004); drag.x = e.clientX; drag.y = e.clientY }
  })
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (drag?.id === e.pointerId) drag = null })
  // The thumb: pushed all the way out it runs.
  const pad = $('#stick'), nub = pad.firstElementChild
  let padRect = null
  const clearRect = () => { padRect = null }
  addEventListener('resize', clearRect); addEventListener('orientationchange', clearRect)
  const steer = e => {
    const r = padRect || (padRect = pad.getBoundingClientRect()), x = (e.clientX - r.left - r.width / 2) / 42, y = -(e.clientY - r.top - r.height / 2) / 42
    const nextRun = Math.hypot(x, y) > 1.3; stick.set(x, y).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)`
    if (nextRun !== run) { run = nextRun; pad.classList.toggle('run', run) }
  }
  pad.addEventListener('pointerdown', e => { padRect = pad.getBoundingClientRect(); pad.setPointerCapture(e.pointerId); steer(e) })
  pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) })
  pad.addEventListener('lostpointercapture', () => { padRect = null; stick.set(0, 0); run = false; nub.style.transform = ''; pad.classList.remove('run') })
  $('#roll').addEventListener('pointerdown', e => { e.preventDefault(); on.roll() })
  const down = (...c) => c.some(k => keys.has(k)) ? 1 : 0
  return {
    keys, lock, clear() { keys.clear(); stick.set(0, 0); run = rear = round = false },
    way(out) { return out.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - (round ? 0 : down('KeyS', 'ArrowDown'))).add(stick).clampLength(0, 1) },
    // Held to look back. With S on top of it they turn round, and that lasts until the key is let go.
    back(turn) { const held = rear || !!down('KeyC'); if (!held) round = false; else if (!round && down('KeyS', 'ArrowDown') && turn()) round = true; return held && !round },
    sprint: () => run || !!down('ShiftLeft', 'ShiftRight')
  }
}
