// The backs of the five books. A scanned cover has a finger's width of sharpness for all of its lettering, and whoever
// is an inch tall stands right in front of it. So the gilding is drawn here, at sixteen dots to the millimetre.
import * as T from 'three'

// From the bottom of the pile to the top.
export const TITLES = [
  ['Spiders', 'and how to feed them', 'VIII', 'spider'],
  ['How to Be Small', 'in nine easy lessons', 'I', 'eye'],
  ['Cake', 'a history in crumbs', 'IV', 'cake'],
  ['Running Away', 'an illustrated guide', 'XII', 'star'],
  ['Bedtime Stories', 'for those who do not sleep', 'II', 'moon']
]
export const CORDS = [34, 61, 180, 208] // where the spine is raised, in mm from its left end
export const LONG = 250, HIGH = 36

const SIGNS = {
  spider(c) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -.95 + i * .62; c.beginPath(); c.moveTo(s * 1.2, i * .5 - .6); c.quadraticCurveTo(s * (4.6 + (i % 3) * .3), Math.sin(a) * 6 - 2.4, s * 7.2 * Math.cos(a * .55), Math.sin(a) * 8.2); c.stroke() } c.beginPath(); c.ellipse(0, 2.6, 2.7, 3.5, 0, 0, 7); c.fill(); c.beginPath(); c.arc(0, -1.7, 2, 0, 7); c.fill() },
  eye(c) { c.beginPath(); c.moveTo(-7.4, 0); c.quadraticCurveTo(0, -7.6, 7.4, 0); c.quadraticCurveTo(0, 7.6, -7.4, 0); c.stroke(); c.beginPath(); c.arc(0, 0, 2.3, 0, 7); c.fill(); for (let i = -2; i < 3; i++) { c.beginPath(); c.moveTo(i * 2.5, -5.6 + Math.abs(i) * .7); c.lineTo(i * 3.2, -8.4 + Math.abs(i) * 1); c.stroke() } },
  cake(c) { c.beginPath(); c.moveTo(-7, -1); c.lineTo(5.4, -5.2); c.quadraticCurveTo(7.6, -3.4, 7.2, -1); c.closePath(); c.fill(); for (const y of [.6, 3.4]) c.fillRect(-7, y, 14.2, 1.8); c.beginPath(); c.arc(3.4, -7, 1.5, 0, 7); c.fill() },
  star(c) { c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 2.1 : i % 4 ? 5 : 8.2, a = i / 16 * 2 * Math.PI; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r) } c.closePath(); c.fill() },
  moon(c) { c.beginPath(); c.arc(0, 0, 6.8, .62, 5.66); c.arc(2.9, 0, 4.7, 5.2, 1.08, true); c.closePath(); c.fill(); c.beginPath(); c.arc(4.6, 0, 1.1, 0, 7); c.fill() }
}

function spine(c, [title, below, number, sign]) {
  c.lineWidth = .55; c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'
  // Rules on both sides of every cord and at both ends.
  for (const x of CORDS) for (const s of [-1, 1]) { c.fillRect(x + s * 4.6 - .5, 0, 1, HIGH); c.fillRect(x + s * 6.3 - .17, 0, .34, HIGH) }
  for (const x of [5.5, LONG - 5.5]) { c.fillRect(x - .8, 0, 1.6, HIGH); c.fillRect(x + (x < 99 ? 2.4 : -2.8), 0, .4, HIGH) }
  for (const x of [18.2, LONG - 21]) for (const y of [9, 18, 27]) { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillRect(-1.5, -1.5, 3, 3); c.strokeRect(-2.9, -2.9, 5.8, 5.8); c.restore() }
  c.save(); c.translate((CORDS[0] + CORDS[1]) / 2, HIGH / 2); c.scale(.92, .92); c.lineWidth = .8; SIGNS[sign](c); c.restore()
  // The title in a frame, as large as it goes.
  const [from, to] = [CORDS[1] + 9.4, CORDS[2] - 9.4], wide = to - from, mid = (from + to) / 2; c.strokeRect(from, 5, wide, HIGH - 10)
  for (const x of [from, to]) for (const y of [5, HIGH - 5]) { c.beginPath(); c.arc(x, y, 1.15, 0, 7); c.fill() }
  let size = 15; c.font = `800 ${size}px Fraunces, Georgia, serif`; size *= Math.min(1, (wide - 8) / c.measureText(title).width); c.font = `800 ${size}px Fraunces, Georgia, serif`
  const y = 16.2 + size * .2; c.fillText(title, mid, y); c.font = 'italic 600 6.1px Fraunces, Georgia, serif'; const w = c.measureText(below).width; c.fillText(below, mid, 27.4)
  for (const s of [-1, 1]) if (w / 2 + 4 < wide / 2 - 8) { c.beginPath(); c.moveTo(mid + s * (w / 2 + 3), 25.6); c.lineTo(mid + s * (wide / 2 - 5), 25.6); c.stroke() }
  c.font = `800 ${number.length > 3 ? 7.4 : 9}px Fraunces, Georgia, serif`; c.fillText(number, (CORDS[2] + CORDS[3]) / 2, HIGH / 2 + 3.1)
}

function drawSpines(canvas, wide) {
  const k = wide / LONG, tall = Math.round(HIGH * k)
  canvas.width = wide; canvas.height = tall * TITLES.length
  const c = canvas.getContext('2d', {alpha: false}); c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = c.strokeStyle = '#fff'
  TITLES.forEach((t, i) => { c.save(); c.beginPath(); c.rect(0, i * tall, wide, tall); c.clip(); c.translate(0, i * tall); c.scale(k, k); spine(c, t); c.restore() })
  return canvas
}

// One row for each book, the bottom one first, white on black: how much gold there is.
export async function printSpines(wide = 4096, makeCanvas = () => document.createElement('canvas')) {
  await Promise.all(['800 100px Fraunces', 'italic 600 100px Fraunces'].map(f => typeof document !== 'undefined' && document.fonts?.load(f, 'Spiders XVI'))).catch(() => {})
  const canvas = drawSpines(makeCanvas(), wide)
  const tex = Object.assign(new T.CanvasTexture(canvas), {format: T.RedFormat, flipY: false, anisotropy: 8, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter})
  tex.release = () => { canvas.width = canvas.height = 0 }
  tex.redraw = () => { drawSpines(canvas, wide); tex.needsUpdate = true }
  tex.upload = renderer => {
    if (!canvas.width || !canvas.height) tex.redraw()
    renderer.initTexture(tex)
    tex.release()
  }
  return tex
}
