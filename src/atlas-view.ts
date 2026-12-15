import type { Point } from './archipelago.ts'
import { seaRadius } from './sea-bounds.ts'
import { clamp, lerp, smooth } from './noise.ts'

// CSS pixels per metre, measured along the east-west axis at the centre.
export type View = Point & { scale: number }

export const tanHalfFov = Math.tan(29*Math.PI/360)

function bounded(value:number,low:number,high:number) {
  // In the fitted chart the shorter map axis has padding on both sides.
  return low>=high ? 0 : clamp(value,low,high)
}

// A tilted camera sees a trapezoid. Its far edge is wider and extends
// farther north than the near edge extends south.
export function cameraFocus(center:Point,aspect:number,pitch:number,distance:number) {
  const span = distance*tanHalfFov
  const q = tanHalfFov/Math.tan(pitch)
  const east = seaRadius.x - aspect*span/(1-q)
  const north = span/(Math.sin(pitch)*(1-q)) - seaRadius.z
  const south = seaRadius.z - span/(Math.sin(pitch)*(1+q))
  return {x:bounded(center.x,-east,east),z:bounded(center.z,north,south)}
}

export function constrainView(view:View,width:number,height:number,detail:boolean):View {
  const scale = clamp(view.scale,...bounds(width,height,detail))
  if (detail) {
    const {pitch,distance} = cameraPose({...view,scale},width,height)
    return {...cameraFocus(view,width/Math.max(1,height),pitch,distance),scale}
  }
  const x = seaRadius.x-width/(2*scale), z = seaRadius.z-height/(2*scale)
  return {x:bounded(view.x,-x,x),z:bounded(view.z,-z,z),scale}
}

// At very wide zooms reduce foreshortening before it can push the boat
// outside the near corners of the frame while the camera is stopped.
export function followPose(zoom:number,aspect:number) {
  const span = Math.min(245/aspect, Math.max(57.6,Math.min(105,89/aspect))*zoom)
  const tilt = .72 + smooth(.29,.95,zoom)*.139 + smooth(1,1.65,zoom)*.12
  const pitch = Math.max(tilt,Math.atan(tanHalfFov*span*aspect/26))
  return {distance:span/(2*tanHalfFov),pitch}
}

export function bounds(width: number, height: number, detail: boolean): [number,number] {
  const short = Math.max(1,Math.min(width,height))
  const long = Math.max(1,width,height)
  const max = short / (detail ? 14 : 48)
  // Keep the overview clear of the top bar and the bottom controls.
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
