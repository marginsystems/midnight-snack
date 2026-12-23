// Where somebody one inch tall can walk on this table, and the shortest way there. For the film and for the check that every candle can be reached.
import {Vector3} from 'three'
const STEP = .01, W = 170, H = 94, X = -.845, Z = -.465
export function createPaths(bvh) {
  const open = new Float32Array(W * H), p = new Vector3(), hit = {}
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let least = 1; for (const y of [.0095, .016, .0235]) { bvh.closestPointToPoint(p.set(X + i * STEP, y, Z + j * STEP), hit); least = Math.min(least, hit.distance) } open[j * W + i] = least }
  const cell = (x, z) => Math.min(H - 1, Math.max(0, Math.round((z - Z) / STEP))) * W + Math.min(W - 1, Math.max(0, Math.round((x - X) / STEP)))
  const near = c => { if (open[c] > .0068) return c; let best = c, d = 1e9; for (let k = 0; k < W * H; k++) if (open[k] > .0075) { const e = Math.hypot(k % W - c % W, Math.floor(k / W) - Math.floor(c / W)); if (e < d) { d = e; best = k } } return best }
  return {
    open,
    // The way from one place to another: points [x, z], or null when there is none.
    way(x0, z0, x1, z1) {
      const from = near(cell(x0, z0)), to = near(cell(x1, z1)), cost = new Float32Array(W * H).fill(1e9), back = new Int32Array(W * H).fill(-1), list = [from]; cost[from] = 0
      while (list.length) {
        let b = 0; for (let i = 1; i < list.length; i++) if (cost[list[i]] < cost[list[b]]) b = i
        const c = list.splice(b, 1)[0]; if (c === to) break; const x = c % W, y = Math.floor(c / W)
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (open[n] < .0068) continue; const g = cost[c] + Math.hypot(dx, dy) * (1 + 1.2 * Math.max(0, .02 - open[n]) / .02); if (g < cost[n] - 1e-6) { if (cost[n] > 1e8) list.push(n); cost[n] = g; back[n] = c } }
      }
      if (cost[to] > 1e8) return null; const out = []; for (let c = to; c >= 0; c = back[c]) out.unshift([X + c % W * STEP, Z + Math.floor(c / W) * STEP])
      for (let k = 0; k < 12; k++) for (let i = 1; i < out.length - 1; i++) { const a = out[i - 1], b = out[i + 1], c = out[i], x = c[0] * .5 + (a[0] + b[0]) * .25, z = c[1] * .5 + (a[1] + b[1]) * .25; if (open[cell(x, z)] > .0068) out[i] = [x, z] }
      return out
    }
  }
}
// Follow a way: which direction next, looking a little ahead.
export function follow(way, pos, ahead = .022) { let best = 0, d = 1e9; way.forEach(([x, z], i) => { const e = Math.hypot(x - pos.x, z - pos.z); if (e < d) { d = e; best = i } }); let i = best; while (i < way.length - 1 && Math.hypot(way[i][0] - pos.x, way[i][1] - pos.z) < ahead) i++; const [x, z] = way[i], l = Math.hypot(x - pos.x, z - pos.z) || 1; return [(x - pos.x) / l, (z - pos.z) / l, i === way.length - 1 ? l : 1] }
