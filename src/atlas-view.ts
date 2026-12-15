import type { Point } from './archipelago.ts'
import { seaRadius } from './sea-bounds.ts'
import { clamp, lerp, smooth } from './noise.ts'

// CSS pixels per metre, measured along the east-west axis at the centre.
export type View = Point & { scale: number }

const tanHalfFov = Math.tan(29*Math.PI/360)

export function bounds(width: number, height: number, detail: boolean): [number,number] {
  const short = Math.max(1,Math.min(width,height))
  const long = Math.max(1,width,height)
  const max = short / (detail ? 14 : 48)
  // Leave the rim clear of the top bar and the bottom controls at overview.
  const fit = Math.min(width*.94/(2*seaRadius.x), Math.max(height*.62,height-146)/(2*seaRadius.z))
  return [Math.min(max,detail ? long/220 : Math.max(1e-4,fit)),max]
}

export function cameraPose(view: View, width: number, height: number) {
  const [min,max] = bounds(width,height,true)
  const scale = clamp(view.scale,min,max)
  const distance = Math.max(1,height) / (2*tanHalfFov*scale)
  const pitch = lerp(55,70,smooth(14,220,Math.max(width,height)/scale))*Math.PI/180
  // At maximum magnification the eye is still over 22 m above the sea.
  // Leave headroom for the 15 m cliffs and enough empty depth for deep water.
  return { pitch,distance,near:distance*.15,far:distance*2+24 }
}

// Intersect the screen ray with Y=0. Positive screen Y points south (+Z).
export function project(view: View, width: number, height: number, detail: boolean,
  sx: number, sy: number): Point {
  const dx = sx-width/2, dy = sy-height/2
  if (!detail) return { x:view.x+dx/view.scale, z:view.z+dy/view.scale }
  const { pitch,distance } = cameraPose(view,width,height)
  const focal = Math.max(1,height)/(2*tanHalfFov)
  const s = Math.sin(pitch)
  const factor = distance / (focal*s + dy*Math.cos(pitch))
  return { x:view.x+dx*s*factor, z:view.z+dy*factor }
}

// Re-evaluate the ray at the new scale, since zooming also changes the pitch.
export function anchored(view: View, width: number, height: number, detail: boolean,
  anchor: Point, sx: number, sy: number, scale: number): View {
  const next = { ...view, scale:clamp(scale,...bounds(width,height,detail)) }
  const point = project(next,width,height,detail,sx,sy)
  next.x += anchor.x-point.x
  next.z += anchor.z-point.z
  return next
}
