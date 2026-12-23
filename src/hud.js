// Everything written over the picture. Words never change between two frames: the old ones leave, the new ones spring in.
export const $ = s => document.querySelector(s)
const SPRING = 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)'
export function swap(el, text) {
  if (el.textContent === text) return
  if (el.textContent.trim() && el.offsetParent && getComputedStyle(el.closest('#menu') || el).opacity > .1) {
    const old = el.cloneNode(true), box = el.offsetParent; old.removeAttribute('id'); old.setAttribute('aria-hidden', 'true'); const look = getComputedStyle(el)
    for (const k of ['font', 'letterSpacing', 'color', 'textShadow', 'whiteSpace', 'textAlign', 'margin']) old.style[k] = look[k]
    Object.assign(old.style, {position: 'absolute', left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: el.offsetWidth + 1 + 'px', margin: 0, pointerEvents: 'none'}); box.append(old)
    old.animate([{opacity: 1, translate: '0 0'}, {opacity: 0, translate: '0 -10px'}], {duration: 190, easing: 'ease-in', fill: 'forwards'}).onfinish = () => old.remove()
  }
  const button = el.closest('button'), wide = button?.offsetWidth; el.textContent = text
  if (wide && button.offsetWidth !== wide) button.animate([{width: wide + 'px'}, {width: button.offsetWidth + 'px'}], {duration: 520, easing: SPRING})
  el.animate([{opacity: 0, translate: '0 12px'}, {opacity: 1, translate: '0 0'}], {duration: 620, easing: SPRING, delay: 90, fill: 'backwards'})
}
let said = '', timer = 0
// One line at a time. `ms` = 0 keeps it until something else is said.
export function hint(text, ms = 4200) {
  const h = $('#hint'), was = h.classList.contains('on'); if (text === said && (was || !text)) return
  said = text; clearTimeout(timer); h.classList.remove('on'); if (!text) return
  timer = setTimeout(() => { h.textContent = text; h.classList.add('on'); if (ms) timer = setTimeout(() => { said = ''; h.classList.remove('on') }, ms) }, was ? 220 : 0)
}
export const lights = n => [...$('#lights').children].forEach((e, i) => e.classList.toggle('on', i < n))
