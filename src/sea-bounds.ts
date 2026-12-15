import type { Point } from './archipelago.ts'

export const seaRadius = { x: 440, z: 340 }

export function seaLevel(p: Point) {
  return Math.hypot(p.x / seaRadius.x, p.z / seaRadius.z)
}

// Signed distance in metres along a ray from the home lagoon. Positive inside.
export function seaEdgeDistance(p: Point) {
  const level = seaLevel(p)
  return level ? (1 - level) * Math.hypot(p.x, p.z) / level : Math.min(seaRadius.x, seaRadius.z)
}

export function limitPoint(p: Point): Point {
  const level = Math.max(1, seaLevel(p))
  return { x: p.x / level, z: p.z / level }
}
