// Read-only audit of the actual browser walking graph. Run from app/:
// node scripts/audit-map-geography.mjs
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const map = new URL('../public/map/', import.meta.url)
const D = JSON.parse(readFileSync(new URL('data.json', map), 'utf8'))
const sandbox = { self: {} }
runInNewContext(readFileSync(new URL('route.js', map), 'utf8'), sandbox)
const R = sandbox.self.SQRoute
const G = R.buildGraph(D)
const visited = new Set(), components = []
for (let n = 0; n < G.NN; n++) {
  if (visited.has(n)) continue
  const queue = [n]
  visited.add(n)
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i]
    for (let k = G.deg[a]; k < G.deg[a + 1]; k++) {
      const b = G.adjN[k]
      if (!visited.has(b)) { visited.add(b); queue.push(b) }
    }
  }
  components.push(queue.length)
}
const places = D.places.filter(p => p.acc?.length)
let unreachable = 0
const detours = []
for (let i = 0; i < places.length; i++) {
  const a = places[i], run = R.dijkstra(G, a)
  for (let j = i + 1; j < places.length; j++) {
    const b = places[j], m = R.reachOf(run, b).m
    if (m >= 1e8) { unreachable++; continue }
    const direct = Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) / 10
    if (direct >= 30) detours.push({ from: a.label, to: b.label, route: Math.round(m), direct: Math.round(direct), ratio: +(m / direct).toFixed(2) })
  }
}
console.log(JSON.stringify({
  nodes: G.NN, edges: G.NE, components: components.sort((a, b) => b - a),
  destinations: D.places.length, withoutAccess: D.places.filter(p => !p.acc?.length).map(p => p.label),
  pairs: places.length * (places.length - 1) / 2, unreachable,
  longestRelativeDetours: detours.sort((a, b) => b.ratio - a.ratio).slice(0, 20),
  largestMinimumAccessOffsets: places.map(p => ({ place: p.label, metres: Math.min(...p.acc.map(a => a[1])) / 10 }))
    .sort((a, b) => b.metres - a.metres).slice(0, 10),
}, null, 2))
// These are investigation signals, not proof of missing paths or public access.
