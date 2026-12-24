// The way of the spider to its place at the flame, once the night is over: round the things on the table rather than over them, not past anybody's
// feet, never across a flame, and if it can be helped not through the picture between the lens and whoever stands there.
import * as T from 'three'
const V = T.Vector3, {clamp, smoothstep} = T.MathUtils
const CELL = .02, W = 81, H = 45, STEP = .01 // the table in squares, how many of them there are, and what counts as equally far, m
export function createWays(bvh, flames) {
  const p = new V(), ray = new T.Ray(), hit = {}, down = new V(0, -1, 0)
  const place = (n, to = new V()) => to.set((n % W - (W - 1) / 2) * CELL, 0, (Math.floor(n / W) - (H - 1) / 2) * CELL)
  const square = ({x, z}) => clamp(Math.round(z / CELL + (H - 1) / 2), 0, H - 1) * W + clamp(Math.round(x / CELL + (W - 1) / 2), 0, W - 1)
  // How much room is there in every square? What lies flat on the table does not count, it just walks over it.
  const room = Float32Array.from({length: W * H}, (_, n) => {
    place(n, p); if (Math.abs(p.x) > .79 || Math.abs(p.z) > .43) return 0
    ray.origin.copy(p).setY(.5); ray.direction.copy(down); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.point.y > .01) return 0
    const near = bvh.closestPointToPoint(p.setY(.034), hit, 0, .03); return near ? near.distance : .03
  })
  const beside = (q, a, b) => { const x = b.x - a.x, z = b.z - a.z, t = clamp(((q.x - a.x) * x + (q.z - a.z) * z) / (x * x + z * z || 1), 0, 1); return Math.hypot(a.x + x * t - q.x, a.z + z * t - q.z) }
  // All ways round flame number i that begin at `start`. hero: who stands at it. lens: where they are seen from.
  return (i, start, hero, lens) => {
    const f = flames[i], cost = new Float32Array(W * H).fill(1e9), back = new Int16Array(W * H).fill(-1), done = new Uint8Array(W * H), next = [[square(start)]]; cost[next[0][0]] = 0
    const price = room.map((r, n) => { place(n, p); return 1 + 5 * (1 - smoothstep(r, .014, .026)) + 9 * (1 - smoothstep(p.distanceTo(hero), .05, .08)) + 99 * (1 - smoothstep(Math.hypot(p.x - f.x, p.z - f.z), .04, .055)) + 2 * (1 - smoothstep(beside(p, lens, hero), .03, .05)) })
    for (let d = 0; d < next.length; d++) for (const n of next[d] || []) { // from near to far, every square once
      if (done[n]) continue; done[n] = 1; const x = n % W, z = Math.floor(n / W)
      for (let v = Math.max(0, z - 1); v <= Math.min(H - 1, z + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) {
        const m = v * W + u, c = cost[n] + Math.hypot(u - x, v - z) * CELL * (price[n] + price[m]) / 2; if (c < cost[m]) { cost[m] = c; back[m] = n; (next[Math.floor(c / STEP)] ||= []).push(m) }
      }
    }
    return {
      // As long as this way feels, m. Whatever is in the way makes it longer.
      long: to => cost[square(to)],
      // The points it leads through, without corners.
      to(end) {
        const out = [end.clone().setY(0)]; for (let n = back[square(end)]; n >= 0; n = back[n]) if (back[n] >= 0) out.unshift(place(n))
        for (let k = 0; k < 8; k++) for (let j = 1; j < out.length - 1; j++) { p.copy(out[j - 1]).add(out[j + 1]).multiplyScalar(.25).addScaledVector(out[j], .5); if (price[square(p)] < price[square(out[j])] + .3) out[j].copy(p) }
        return out
      }
    }
  }
}
