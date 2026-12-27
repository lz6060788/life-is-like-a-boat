import { Color, Vector3, type DirectionalLight, type HemisphereLight } from 'three'
import { lerp, smooth } from './noise.ts'

export const times = { dawn:6.3, day:12, sunset:17.7, night:22 }
export type TimeOfDay = keyof typeof times
export const daySeconds = 12*60

function palette(x:number,y:number,z:number,key:number,sky:number,ground:number,sun:number,ambient:number) {
  return { axis:new Vector3(x,y,z).normalize(), key:new Color(key), sky:new Color(sky),
    ground:new Color(ground), sun, ambient }
}

const day = palette(45,63,-33,0xfff4de,0xd6e4fa,0xacafc8,2.67,1.55)
const dawn = palette(73,39,-48,0xffcb9b,0xdcc7f7,0x977fa1,2.6,1.29)
const sunset = palette(-69,35,-47,0xffb460,0xc7d7f4,0x8d8ba0,3.24,1.18)
const moon = palette(28,49,-56,0xa3d9ff,0x789fed,0x63749e,.99,.86)
const winterDay = palette(51,40,-45,0xffcf9a,0xb5ccff,0xc9b1bd,2.52,1.34)
const winterMoon = palette(28,49,-56,0xb1e7ff,0x99b1ff,0xb59ab2,1.16,.91)

// The sky, the separate wildlife pass, the shadow camera and sea reflections
// share one clock. Blend in linear light, keeping a positive light elevation.
export class Daylight {
  hour = 12
  automatic = true
  christmas = false
  readonly phases = new Vector3()
  readonly light = palette(45,63,-33,0,0,0,0,0)

  constructor(preset: string | null = null) {
    if (preset && Object.hasOwn(times,preset)) this.hold(times[preset as TimeOfDay])
    else this.advance(0)
  }

  hold(hour: number) {
    this.hour = hour
    this.automatic = false
    this.advance(0)
  }

  advance(dt: number) {
    if (this.automatic) this.hour = (this.hour + dt*24/daySeconds)%24
    const h = this.hour
    const a = smooth(4.9,6.3,h)*smooth(9.7,6.3,h)
    // After the golden hour, fade sunset directly into moonlight. Fading
    // both independently would bring the midday palette back at twilight.
    const b = smooth(14.3,times.sunset,h)
    const n = 1-smooth(4.95,6.8,h)+smooth(times.sunset,19.35,h)
    this.phases.set(a,b*(1-n),n)
    const warm = a+b, horizon = a>b ? dawn : sunset
    const l = this.light
    const noon = this.christmas ? winterDay : day
    const midnight = this.christmas ? winterMoon : moon
    l.axis.copy(noon.axis).lerp(horizon.axis,warm).lerp(midnight.axis,n).normalize()
    l.key.copy(noon.key).lerp(horizon.key,warm).lerp(midnight.key,n)
    l.sky.copy(noon.sky).lerp(horizon.sky,warm).lerp(midnight.sky,n)
    l.ground.copy(noon.ground).lerp(horizon.ground,warm).lerp(midnight.ground,n)
    l.sun = lerp(lerp(noon.sun,horizon.sun,warm),midnight.sun,n)
    l.ambient = lerp(lerp(noon.ambient,horizon.ambient,warm),midnight.ambient,n)
  }

  illuminate(key: DirectionalLight, sky: HemisphereLight) {
    const l = this.light
    key.position.copy(l.axis)
    key.color.copy(l.key)
    key.intensity = l.sun
    sky.color.copy(l.sky)
    sky.groundColor.copy(l.ground)
    sky.intensity = l.ambient
  }
}
