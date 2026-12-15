import type { Vessel } from '../sailing.ts'
import type { WaterDepth } from '../wildlife/types.ts'

export type Stage = 'idle' | 'cast' | 'wait' | 'nibble' | 'bite' | 'reel' | 'miss'
export const windowSeconds = 2
export const durations = { idle: Infinity, cast: .65, wait: 0, nibble: 1, bite: windowSeconds, reel: .68, miss: .65 }
const next: Record<Stage, Stage> = {
  idle: 'idle', cast: 'wait', wait: 'nibble', nibble: 'bite', bite: 'miss', reel: 'idle', miss: 'idle',
}

// Only a fresh press while the exclamation is visible lands a catch. The
// caller gates key repeat and advances the clock only during active sailing.
export function fishingLine(random = Math.random) {
  let stage: Stage = 'idle', age = 0, wait = 0
  function enter(s: Stage) {
    stage = s
    age = 0
  }
  function press() {
    switch (stage) {
      case 'idle':
        wait = 2 + 4 * random()
        enter('cast')
        break
      case 'wait':
      case 'nibble':
        enter('miss')
        break
      case 'bite':
        enter('reel')
        return true
    }
    return false
  }
  function tick(dt: number) {
    if (stage === 'idle') return
    age += dt
    while (age >= (stage === 'wait' ? wait : durations[stage])) {
      age -= stage === 'wait' ? wait : durations[stage]
      stage = next[stage]
    }
  }
  return { press, tick, reset: () => enter('idle'),
    get stage() { return stage }, get age() { return age } }
}

// Pick a reachable patch of water to either side of the boat. The depth
// sampler already handles shallows, dock pilings and rocks. It is never
// involved in deciding what species or size is caught.
export function castPoint(boat: Vessel, depth: WaterDepth) {
  for (const reach of [4.6, 3.1, 1.95]) {
    for (const turn of [1.32,-1.32,1.92,-1.92,.84,-.84,2.45,-2.45,0,Math.PI]) {
      const a = boat.yaw + turn
      const dx = Math.sin(a), dz = -Math.cos(a)
      let wet = true
      for (let r = reach; r > 1; r -= .42) {
        if (depth(boat.x+dx*r,boat.z+dz*r) < .2) { wet = false; break }
      }
      if (wet) return { x:boat.x+dx*reach, z:boat.z+dz*reach }
    }
  }
}
