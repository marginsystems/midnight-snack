// The rules of the night, without anything that draws, so they can be tested.
export const LIFE = 46, REACH = .036, SAFE = .125 // how long a match burns, s; how close to a candle to light it, how far its light keeps the spider away, m
export const START = {x: -.436, z: .172, yaw: Math.PI}
export const MATCHES = [[-.205, .155, .7], [.19, .055, 2.2], [.27, .33, .3], [.235, -.255, 1.4], [-.16, -.27, 2.7]] // x, z, turn
export const blank = () => ({time: 0, left: 1, burning: 0, lit: 0, lives: 2, dodged: 0, taught: 0, over: 0, won: false, slow: 1, alarm: 0, edge: 0, low: false, target: -1, sung: false})
// One step. A match burns faster in the wind of a run and is as good as new at a candle. Returns what there is to say.
export function rules(g, dt, {fast = false, rolling = false, near = false} = {}) {
  g.time += dt; if (!g.burning) return ''
  g.left = near ? Math.min(1, g.left + dt * 1.4) : Math.max(0, g.left - dt / LIFE * (rolling ? 2.2 : fast ? 1.55 : 1))
  if (g.left <= 0) { g.burning = 0; g.low = false; return 'out' }
  if (g.left < .2 && !g.low) { g.low = true; return 'low' }
  if (g.left > .3) g.low = false
  return ''
}
export const points = g => Math.max(100, Math.round(10000 - g.time * 60 + g.dodged * 150 + (g.lives - 1) * 500))
