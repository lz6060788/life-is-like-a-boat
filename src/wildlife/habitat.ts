import type { Place } from '../places.ts'
import type { Vessel } from '../sailing.ts'
import type { WaterDepth } from './types.ts'

// Reuse streamed descriptors, not the (visually compressed) rendered seafloor.
export function depthSampler(places: Place[]): WaterDepth {
  return (x,z) => {
    let water = 13
    for (const place of places) {
      const u = x - place.x, v = z - place.z
      if (place.landmark === 'dolphins' || u*u + v*v > place.radius**2) continue
      if (place.landmark && place.coast(u,v) < .25) return 0
      const pier = place.pier
      if (pier && Math.abs(u-pier.x) < 1 && v > pier.z-1 && v < pier.z+4.1) return 0
      for (const r of place.rocks) {
        if ((u-r.x)**2 + (v-r.z)**2 < (r.radius+.25)**2) return 0
      }
      water = Math.min(water, -place.height(u,v))
      if (water <= 0) return 0
    }
    return water
  }
}

// Plan the entire pass first. At 3.5 m/s the midpoint of the whale reaches
// the boat's predicted position five seconds after it starts to surface.
export function whalePass(boat: Vessel, depth: WaterDepth, random: () => number) {
  const cx = boat.x + boat.vx*5, cz = boat.z + boat.vz*5
  if (depth(cx,cz) < 10) return null
  const moving = Math.hypot(boat.vx,boat.vz) > 1.5
  const heading = moving ? Math.atan2(boat.vx,-boat.vz) : random()*Math.PI*2
  const side = random() > .5 ? 1 : -1
  const angle = .36 + random()*.44
  for (let i = 0; i < 12; i++) {
    const yaw = heading + side * (i%2 ? -1 : 1) * (angle + Math.floor(i/2)*.51)
    const fx = Math.sin(yaw), fz = -Math.cos(yaw)
    let clear = true
    for (let along = -29; along <= 57 && clear; along += 2) {
      const x = cx + along*fx, z = cz + along*fz
      for (let across = -6; across <= 6; across += 3) {
        if (depth(x - across*fz, z + across*fx) < 9.5) {
          clear = false
          break
        }
      }
    }
    if (clear) return { start: { x: cx - 17.5*fx, z: cz - 17.5*fz }, yaw }
  }
  return null
}
