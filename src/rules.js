// The rules of the night, without anything that draws, so they can be tested.
import {REMIX} from './remix.config.js'
const {player, match, candles, points: worth} = REMIX
export const LIFE = match.burnSeconds, REACH = candles.lightDistance, SAFE = candles.safeDistance // how long a match burns, s; how close to a candle to light it, how far its light keeps the spider away, m
export const START = player.start
export const MATCHES = match.spots // x, z, turn
export const blank = () => ({time: 0, left: 1, burning: 0, lit: 0, lives: player.lives, dodged: 0, taught: 0, over: 0, won: false, slow: 1, alarm: 0, edge: 0, low: false, target: -1, sung: false})
// One step. A match burns faster in the wind of a run and is as good as new at a candle. Returns what there is to say.
export function rules(g, dt, {fast = false, rolling = false, near = false} = {}) {
  g.time += dt; if (!g.burning) return ''
  g.left = near ? Math.min(1, g.left + dt * 1.4) : Math.max(0, g.left - dt / LIFE * (rolling ? match.rollCost : fast ? match.runCost : 1))
  if (g.left <= 0) { g.burning = 0; g.low = false; return 'out' }
  if (g.left < .2 && !g.low) { g.low = true; return 'low' }
  if (g.left > .3) g.low = false
  return ''
}
// A night that was lost counts too, for its candles and dodges, but any win is worth more.
export const points = g => {
  const bold = g.dodged * worth.perDodge
  return Math.round(g.won ? Math.max(worth.leastWon, worth.base - g.time * worth.perSecond + bold + (g.lives - 1) * worth.perLife) : Math.min(worth.leastWon - 1, g.lit * worth.perCandle + bold))
}
