import type { Group } from 'three'
import type { Vessel } from '../sailing.ts'
import type { SeaCue } from '../audio.ts'
import type { Daylight } from '../daylight.ts'

export type WaterDepth = (x: number, z: number) => number
export type WildlifeSound = (cue: SeaCue, x: number, z: number) => void

export interface Encounter {
  body: Group
  effects: Group
  /** A paused time preview can relight the scene without advancing the simulation. */
  setNight?: (night: number) => void
  /** Return false once the animals have left and their last ripples have faded. */
  update: (dt: number, boat: Vessel, depth: WaterDepth, daylight?: Daylight) => boolean
}
