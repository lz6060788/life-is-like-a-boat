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

// The sky, the separate wildlife pass, the shadow camera and sea reflections
// share one clock. Blend in linear light, keeping a positive light elevation.
export class Daylight {
  hour = 12
  automatic = true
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
    l.axis.copy(day.axis).lerp(horizon.axis,warm).lerp(moon.axis,n).normalize()
    l.key.copy(day.key).lerp(horizon.key,warm).lerp(moon.key,n)
    l.sky.copy(day.sky).lerp(horizon.sky,warm).lerp(moon.sky,n)
    l.ground.copy(day.ground).lerp(horizon.ground,warm).lerp(moon.ground,n)
    l.sun = lerp(lerp(day.sun,horizon.sun,warm),moon.sun,n)
    l.ambient = lerp(lerp(day.ambient,horizon.ambient,warm),moon.ambient,n)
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
