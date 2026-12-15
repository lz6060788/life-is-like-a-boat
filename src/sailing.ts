import type { Island } from './archipelago.ts'
import { clamp, lerp } from './noise.ts'
import { limitPoint, seaEdgeDistance, seaRadius } from './sea-bounds.ts'

export interface Helm {
  thrust: number
  turn: number
  brake: boolean
}

export const launch = () => ({ x: 1.7, z: -4.35, yaw: -2.19, vx: 0, vz: 0, spin: 0 })
export type Vessel = ReturnType<typeof launch>
const frame = 1/90
const cruise = 10.4
const hull = [[0, .96], [1.09, .83], [-1.15, .82], [1.89, .49], [-1.86, .52]]

// Ease only the outward speed into the offshore current. The ellipse's
// normal differs from the bearing to port, especially on diagonal approaches.
function drift(b: Vessel, dt: number) {
  const distance = seaEdgeDistance(b)
  if (distance < 20) {
    const dx = b.x / seaRadius.x ** 2, dz = b.z / seaRadius.z ** 2
    const length = Math.hypot(dx, dz)
    const nx = dx / length, nz = dz / length
    const t = Math.max(0, distance / 20)
    const excess = Math.max(0, b.vx*nx + b.vz*nz - cruise*t*(2-t))
    b.vx -= excess * nx
    b.vz -= excess * nz
  }
  b.x += b.vx * dt
  b.z += b.vz * dt
  // A tangent step can just graze the outside of the curved boundary.
  if (distance < 1) Object.assign(b, limitPoint(b))
}

function displace(b: Vessel, dx: number, dz: number, overlap: number) {
  const len = Math.hypot(dx, dz)
  if (len < .00001) return
  const nx = dx / len, nz = dz / len
  b.x += nx * overlap
  b.z += nz * overlap
  // Remove inward momentum, retaining the tangential component to slide along a shore.
  const inward = Math.min(0, b.vx * nx + b.vz * nz)
  b.vx -= inward * nx * 1.06
  b.vz -= inward * nz * 1.06
}

function collide(b: Vessel, island: Island, fx: number, fz: number) {
  if (Math.hypot(b.x - island.x, b.z - island.z) > island.radius + 3) return
  const { coast, pier, rocks } = island
  for (const [offset, radius] of hull) {
    const x = b.x + offset * fx - island.x, z = b.z + offset * fz - island.z
    const d = coast(x,z)
    if (d < radius + .17) {
      const dx = coast(x+.29,z) - coast(x-.29,z)
      const dz = coast(x,z+.29) - coast(x,z-.29)
      displace(b, dx, dz, Math.min(.26, (radius + .17 - d) * .73))
    }
    if (pier) {
      const dx = x - clamp(x, pier.x-.82, pier.x+.82)
      const dz = z - clamp(z, pier.z-.87, pier.z+3.94)
      const gap = Math.hypot(dx,dz)
      if (gap < radius) displace(b, dx, dz, radius - gap)
    }
    for (const r of rocks) {
      const dx = x - r.x, dz = z - r.z
      const gap = Math.hypot(dx,dz)
      if (gap < r.radius + radius) displace(b, dx, dz, r.radius + radius - gap)
    }
  }
}

// Positive yaw is clockwise from north. Separate the keel's lateral grip from the
// much lower drag in the direction of travel. Substeps keep the bow out of the sand.
export function sail(b: Vessel, input: Helm, islands: Island[], elapsed: number) {
  const n = Math.ceil(elapsed / frame)
  for (let i=0; i<n; i++) {
    const dt = elapsed / n
    const speed = Math.hypot(b.vx, b.vz)
    const steering = input.turn * (1.33 + .61 * Math.min(1,speed/4) - .58 * Math.min(1,speed/10))
    b.spin = lerp(b.spin, steering, 1 - Math.exp(-dt * (input.turn ? 6.1 : 8.9)))
    b.yaw += b.spin * dt
    const fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw)
    let ahead = fx * b.vx + fz * b.vz
    const lateral = (fx * b.vz - fz * b.vx) * Math.exp(-dt * 5.1)
    if (input.brake) ahead *= Math.exp(-dt * 5.6)
    else if (input.thrust !== 0) {
      const target = input.thrust * (input.thrust < 0 ? 3.65 : cruise)
      ahead = lerp(ahead, target, 1 - Math.exp(-dt * (target * ahead < 0 ? 2.05 : .94)))
    } else {
      ahead *= Math.exp(-dt * .57)
      if (Math.abs(ahead) < .045) ahead = 0
    }
    b.vx = fx * ahead - fz * lateral
    b.vz = fz * ahead + fx * lateral
    drift(b, dt)
    for (const island of islands) collide(b, island, fx, fz)
  }
}
