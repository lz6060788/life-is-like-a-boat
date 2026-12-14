import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth, WildlifeSound } from './types.ts'
import { createWhale } from './whale.ts'

// Parallel lanes leave room for both neighbours' outstretched pectorals.
// The youngest whale stays on the shorter, inside track.
const formation = [
  { side: 0,  size: 1,   delay: 0 },
  { side:-14, size: .87, delay: 3.35 },
  { side: 13, size: .66, delay: 6.7 },
]

function channel(boat: Vessel, depth: WaterDepth, rand: () => number) {
  const x = boat.x + 6*boat.vx, z = boat.z + 6*boat.vz
  if (depth(x,z)<10) return null
  const heading = Math.hypot(boat.vx,boat.vz)>1.5
    ? Math.atan2(boat.vx,-boat.vz) + (rand()<.5 ? -1 : 1)*(.55+.5*rand())
    : rand()*2*Math.PI
  // A single clear line is not sufficient. Check the full swept area for
  // each whale, from the trailing flukes on entry to the snout on exit.
  search: for (let attempt=0; attempt<12; attempt++) {
    const yaw = heading + attempt*Math.PI/6
    const fx = Math.sin(yaw), fz = -Math.cos(yaw)
    for (const { side, size } of formation) {
      for (let i=-11;i<=75;i+=2) {
        const along = i*size - 17.5
        for (let j=-4;j<=4;j++) {
          const across = side+1.8*j*size
          if (depth(x+along*fx-across*fz,z+along*fz+across*fx)<9.5) continue search
        }
      }
    }
    return { x:x-17.5*fx, z:z-17.5*fz, yaw, fx, fz }
  }
  return null
}

export function createMigration(boat: Vessel, seed: number, depth: WaterDepth,
  sound?: WildlifeSound): Encounter | null {
  const rand = randomFrom(seed)
  const path = channel(boat,depth,rand)
  if (!path) return null

  const body = new THREE.Group(), effects = new THREE.Group()
  const pod = formation.map(({ side, size, delay }) => {
    const x = path.x - side*path.fz, z = path.z + side*path.fx
    // Keep the single whale's model, spray, wake and collision checks in
    // the same local units. Only sound positions are reported in world space.
    const member = createWhale({x:0,z:0},path.yaw,rand()*4294967296,
      (cue,u,v) => sound?.(cue,x+size*u,z+size*v))
    member.effects.position.set(x,0,z)
    member.effects.scale.setScalar(size)
    member.body.scale.setScalar(size)
    member.body.visible = member.effects.visible = false
    body.add(member.body)
    effects.add(member.effects)
    return { member, x, z, size, delay, finished:false }
  })
  const local = { ...boat }
  let time = 0
  function update(dt: number, vessel: Vessel, water: WaterDepth) {
    time += dt
    for (const p of pod) {
      if (p.finished || time<=p.delay) continue
      const { member, x, z, size } = p
      local.x = (vessel.x-x)/size
      local.z = (vessel.z-z)/size
      const live = member.update(Math.min(dt,time-p.delay),local,water)
      p.finished = !live
      member.body.visible = member.effects.visible = live
      // Small whales still enter below the water shader's visibility limit.
      const pos = member.body.position
      const deep = Math.min(0,pos.y+4)
      pos.set(x+pos.x*size,pos.y*size+deep*(1-size),z+pos.z*size)
    }
    return !pod.every(p => p.finished)
  }
  return { body, effects, update }
}
