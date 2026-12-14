import type { Point } from '../archipelago.ts'
import { clamp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import { fishBatch } from './shoal.ts'
import type { Daylight } from '../daylight.ts'
import { createTerns } from './terns.ts'
import type { Encounter, WaterDepth, WildlifeSound } from './types.ts'

const { cos, sin, hypot } = Math

// A school pressed against the surface. Each impact opens a gap in the shoal
// at the bird's actual entry point, with a brief flash as the fish bank away.
export function createFeeding(center: Point, seed: number, depth: WaterDepth, sound?: WildlifeSound): Encounter | null {
  for (let x=-6; x<=6; x+=2) for (let z=-6; z<=6; z+=2) {
    if (x*x+z*z <= 36 && depth(center.x+x,center.z+z)<4.5) return null
  }
  const rand = randomFrom(seed)
  const count = 100+Math.floor(23*rand())
  const batch = fishBatch(count)
  const fish = Array.from({ length:count },(_,i) => {
    const a = i*2.399963, r = .36+Math.sqrt((i+.5)/count)*2.42
    return {
      a,r,phase:rand()*6.28,size:.55+.29*rand(),layer:.31+.73*rand(),
      x:r*cos(a),z:r*sin(a),angle:a+Math.PI/2,
      ox:0,oz:0,vx:0,vz:0,alarm:0,
    }
  })

  let t = 0, leave = 14.2, nextCall = 2.2, startled = false
  function burst(x: number, z: number) {
    if (t>=leave) return
    sound?.('dive',x,z)
    for (const f of fish) {
      const dx = center.x+f.x-x, dz = center.z+f.z-z
      const d = hypot(dx,dz)
      const kick = smooth(2.8,.15,d)
      if (!kick) continue
      f.vx += 10*dx*kick/Math.max(.12,d)
      f.vz += 10*dz*kick/Math.max(.12,d)
      f.alarm = Math.max(f.alarm,kick)
    }
  }

  const birds = createTerns(center,seed,burst)
  birds.body.add(batch.mesh)
  function update(dt: number, boat: Vessel, depth: WaterDepth, daylight?:Daylight) {
    t += dt
    const bx = boat.x-center.x, bz = boat.z-center.z
    // A fast bow throws the school to port and starboard before reaching it.
    if (t<leave && Math.min(hypot(bx,bz),hypot(bx+.44*boat.vx,bz+.44*boat.vz))<5.1) {
      leave = t
      startled = true
      const fx = sin(boat.yaw), fz = -cos(boat.yaw)
      for (const f of fish) {
        const side = (f.z-bz)*fx - (f.x-bx)*fz
        const push = (side<0 ? -1 : 1)*(8+5*f.layer)
        f.vx -= fz*push
        f.vz += fx*push
        f.alarm = .83
      }
    }
    const present = birds.update(dt,boat,depth,daylight)
    if (t>=nextCall && t<leave) {
      sound?.('tern',center.x+cos(t)*7,center.z+sin(t)*7)
      nextCall = t+5+rand()*3
    }
    if (t>leave+2.3) {
      batch.mesh.visible = false
      return present
    }
    for (let i=0; i<count; i++) {
      const f = fish[i]
      const scatter = smooth(0,startled ? 1.15 : 1.85,t-leave-f.layer*(startled ? .12 : .4))
      const a = f.a + t*(1.15-.13*f.r) + .09*sin(t*2+f.phase)
      const r = f.r + .18*cos(t*3+f.phase)+scatter*2.23
      // The underdamped return keeps the two edges curling after a dive.
      const damp = Math.exp(-4.2*dt)
      f.vx = (f.vx - dt*15*f.ox)*damp
      f.vz = (f.vz - dt*15*f.oz)*damp
      f.ox += f.vx*dt
      f.oz += f.vz*dt
      const x = r*cos(a)+f.ox+.35*sin(t*1.72)
      const z = r*sin(a)*.84+f.oz+.3*cos(t*1.24)
      const dx = x-f.x, dz = z-f.z
      const turn = Math.atan2(dz,dx)-f.angle
      f.angle += clamp(Math.atan2(sin(turn),cos(turn)),-dt*11,dt*11)
      f.x = x
      f.z = z
      const y = -f.layer-.15*sin(a*2+f.phase)-.51*f.alarm-3.31*scatter-2.5*smooth(2,0,t)
      const glint = Math.pow(Math.max(0,cos(2*a-4*t+f.phase*.42)),9)
      batch.pose(i,center.x+x,y,center.z+z,cos(f.angle),sin(f.angle),
        f.size,sin(23*t+f.phase),Math.min(.94,.83*glint+f.alarm))
      f.alarm *= Math.exp(-dt*3.3)
    }
    batch.finish(smooth(0,1.45,t)*smooth(leave+2.25,leave+.45,t))
    return true
  }
  return { body:birds.body,effects:birds.effects,update }
}
