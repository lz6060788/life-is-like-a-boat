import type { Point } from './archipelago.ts'
import { worldPlaces, type Place } from './places.ts'
import { clamp } from './noise.ts'

export interface Waypoint extends Point { label: string }
export const homePort: Waypoint = { x:0, z:0, label:worldPlaces[0].label }
export const chartScales = { local:2, regional:.45 } // pixels per metre

// Local charts include individual harbour landmarks. The full chart shows
// one label per island so the four harbour marks don't obscure the lagoon.
export function survey(center:Point,halfW:number,halfH:number,regional=false) {
  const places:Place[] = [], points:Waypoint[] = []
  for (const p of worldPlaces) {
    const dx = Math.abs(p.x-center.x), dz = Math.abs(p.z-center.z)
    if (dx>halfW+p.radius || dz>halfH+p.radius) continue
    places.push(p)
    if (dx>=halfW || dz>=halfH || (regional && p.landmark)) continue
    points.push({x:p.x,z:p.z,label:p.label})
  }
  return {places,points}
}

// Share the same depth palette and continuous shoreline on both charts.
// The uppermost seabed wins at overlapping banks near the launch lagoon.
export function soundings(center: Point, places: Place[], width: number, height: number, scale: number) {
  const depths = new Float32Array(width*height).fill(-20)
  for (const p of places) {
    if (p.landmark==='dolphins') continue
    const px = width/2 + (p.x-center.x)*scale
    const py = height/2 + (p.z-center.z)*scale
    const r = p.radius*scale
    for (let y=Math.max(0, Math.floor(py-r)); y<Math.min(height,py+r); y++) {
      for (let x=Math.max(0, Math.floor(px-r)); x<Math.min(width,px+r); x++) {
        const k = y*width+x
        depths[k] = Math.max(depths[k],p.height((x-px)/scale,(y-py)/scale))
      }
    }
  }
  return depths
}

export function paintCoast(ctx: CanvasRenderingContext2D, center: Point, places: Place[], scale: number) {
  const {width,height} = ctx.canvas
  const image = ctx.createImageData(width,height)
  const depths = soundings(center,places,width,height,scale)
  for (let k=0; k<depths.length; k++) {
    const h = depths[k]
    if (h < -7) continue
    const color = h>.55 ? 0x90b581 : h>=0 ? 0xffdfa1 : h>-.45 ? 0xbce7c9 :
      h>-2 ? 0x64bcb1 : h>-4 ? 0x318d98 : 0x226782
    image.data[4*k] = color >> 16
    image.data[4*k+1] = (color >> 8) & 255
    image.data[4*k+2] = color & 255
    image.data[4*k+3] = 255 * clamp((h+7)/2)
  }
  ctx.putImageData(image,0,0)
}

export function mapRange(boat: Point, places: Place[]) {
  let nearest = Infinity
  for (const p of places) {
    if (p.landmark!=='dolphins') nearest = Math.min(nearest,Math.hypot(p.x-boat.x,p.z-boat.z))
  }
  return clamp(2.25*nearest-48,100,640)
}

// North is -Z. A target beyond the chart stays on its true bearing at the rim.
export function bearingTo(boat: Point, target: Point, range: number) {
  const dx = target.x-boat.x, dz = target.z-boat.z
  const metres = Math.hypot(dx,dz)
  const length = Math.max(range,metres)
  return { x:dx/length, z:dz/length, metres, angle:Math.atan2(dx,-dz) }
}

interface Label { x:number; y:number; width:number; height:number }

// Work in CSS pixels, independent of the chart's raster resolution. Reserve all
// pin positions before placing the first label, including on a narrow screen.
export function labelLayout(w: number, h: number, labels: Label[], vessel={x:w/2,y:h/2}) {
  const occupied = [
    {left:vessel.x-15, right:vessel.x+15, top:vessel.y-15, bottom:vessel.y+15},
    {left:w-45, right:w, top:0, bottom:27},
    {left:0, right:w*.112+18, top:h-32, bottom:h},
    ...labels.map(({x,y}) => ({left:x-4,right:x+4,top:y-4,bottom:y+4})),
  ]
  // Place the most constrained labels at the chart margins before filling
  // the gaps towards the middle. Keep results in the original button order.
  const margin = (p:Label) => Math.min(p.x,w-p.x,p.y,h-p.y)
  const order = labels.map((_,i)=>i).sort((a,b)=>margin(labels[a])-margin(labels[b]))
  const offsets:{shift:number;lift:number}[] = []
  for (const i of order) {
    const { x,y,width,height } = labels[i]
    let best = Infinity, left = 0, top = 0
    const rows = [8,-8-height,-height/2,height+12,-2*height-12]
    for (const r of occupied) rows.push(r.bottom+3-y,r.top-3-height-y)
    for (const dy of rows) {
      for (const dx of [-width/2,8,-8-width,-width*.75,-width*.25]) {
        const u = clamp(x+dx,3,w-width-3), v = clamp(y+dy,3,h-height-3)
        const d = Math.hypot(u+width/2-x,v+height/2-y)
        let score = d
        for (const r of occupied) {
          const overlapX = Math.min(u+width,r.right+3)-Math.max(u,r.left-3)
          const overlapY = Math.min(v+height,r.bottom+3)-Math.max(v,r.top-3)
          if (overlapX>0 && overlapY>0) score += 100+overlapX*overlapY
        }
        if (score < best) { left=u; top=v; best=score }
      }
    }
    occupied.push({left,right:left+width,top,bottom:top+height})
    offsets[i] = {shift:left+width/2-x, lift:top-y}
  }
  return offsets
}
