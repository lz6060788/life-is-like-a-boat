import type { Vessel } from './sailing'
import type { Place } from './places'
import { bearingTo, homePort, mapRange, paintCoast, survey, type Waypoint } from './cartography'

const tau = Math.PI*2
const radius = 73
const symbols = {
  lighthouse: new Path2D('M-3 4H3L2-1H-2ZM-3-2H3V-4L0-6 -3-4Z'),
  village: new Path2D('M-5 0 0-5 5 0H3.5V4H1V1H-1V4H-3.5V0Z'),
  arch: new Path2D('M-5 3V0A5 5 0 0 1 5 0V3H2.5V0A2.5 2.5 0 0 0-2.5 0V3Z'),
  dolphins: new Path2D('M-6 2Q-4-2-1-2L-2-4Q0-4 1-2Q4-2 5 0L6 1Q0 0-3 3L-6 4Z'),
}
const needle = new Path2D('M0-11 7 8 0 5-7 8Z')
const pin = new Path2D('M0-6 5 0 0 6-5 0Z')
const north = new Path2D('M0-87 3-82H-3Z')
const anchor = new Path2D('M0-3V5M-3-1H3M-5 1Q-5 4 0 5Q5 4 5 1M-1.6-4.5A1.6 1.6 0 1 0 1.6-4.5A1.6 1.6 0 1 0-1.6-4.5')

export function createMinimap(button: HTMLButtonElement) {
  const ctx = button.querySelector('canvas')!.getContext('2d')!
  ctx.setTransform(2,0,0,2,180,180)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textAlign = 'center'
  const beam = ctx.createLinearGradient(0,-6,0,-57)
  beam.addColorStop(0,'#fff7cb55')
  beam.addColorStop(1,'#fff7cb00')

  // Cache small, local depth rasters by stable island key. Moving or turning
  // the boat only translates these patches, without triggering a WebGL pass.
  const tiles = new Map<string, HTMLCanvasElement>()
  let places: Place[] = []
  let cx = Infinity, cz = Infinity
  function coasts(b: Vessel, scale: number) {
    for (const p of places) {
      const x = (p.x-b.x)*scale, y = (p.z-b.z)*scale, r = p.radius*scale
      if (Math.hypot(x,y) > 90+r || p.landmark==='dolphins') continue
      let tile = tiles.get(p.key)
      if (!tile) {
        tile = document.createElement('canvas')
        tile.width = tile.height = 3*p.radius
        paintCoast(tile.getContext('2d')!,p,[p],1.5)
        tiles.set(p.key,tile)
      }
      ctx.drawImage(tile,x-r,y-r,2*r,2*r)
    }
    for (const p of places) {
      if (!p.landmark) continue
      const x = (p.x-b.x)*scale, y = (p.z-b.z)*scale
      const d = Math.hypot(x,y)
      if (d>75 || d<13) continue
      ctx.save()
      ctx.translate(x,y)
      ctx.fillStyle='#103a51'
      ctx.strokeStyle='#ffe7b4'
      ctx.lineWidth=1.15
      ctx.beginPath()
      ctx.arc(0,0,scale<.3 ? 3 : 7.2,0,tau)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle='#fff1c9'
      if (scale>=.3) ctx.fill(symbols[p.landmark])
      ctx.restore()
    }
  }

  function frame(b: Vessel, scale: number, pinX: number, pinY: number) {
    const metres = scale>.49 ? 50 : scale>.225 ? 100 : 200
    const step = metres*scale
    ctx.beginPath()
    for (let i=-90; i<=90+step; i+=step) {
      const x = i - ((b.x*scale-90)%step+step)%step
      const z = i - ((b.z*scale-90)%step+step)%step
      ctx.moveTo(x,-90)
      ctx.lineTo(x,90)
      ctx.moveTo(-90,z)
      ctx.lineTo(90,z)
    }
    ctx.strokeStyle='#ceffff26'
    ctx.lineWidth=.8
    ctx.stroke()
    ctx.strokeStyle='#fef1cbac'
    ctx.lineWidth=1
    ctx.beginPath()
    ctx.arc(0,0,81,0,tau)
    ctx.stroke()
    ctx.beginPath()
    for (let k=1;k<48;k++) {
      const x=Math.sin(k*tau/48), y=Math.cos(k*tau/48)
      const r=k%6===0 ? 74 : 78
      ctx.moveTo(81*x,-81*y)
      ctx.lineTo(r*x,-r*y)
    }
    ctx.stroke()
    ctx.fillStyle='#ff9671'
    ctx.fill(north)
    ctx.fillStyle='#fff7dd'
    ctx.strokeStyle='#0b354b'
    ctx.lineWidth=3
    ctx.font='bold 14px Georgia,serif'
    const n = Math.abs(pinX)<11 && pinY < -53 ? 15 : 0
    ctx.strokeText('N',n,-66)
    ctx.fillText('N',n,-66)
    ctx.save()
    if (Math.abs(pinX)<step/2+7 && pinY>49) ctx.translate(pinX<0 ? 26 : -26,-10)
    ctx.font='12px Georgia,serif'
    ctx.strokeText(metres+' m',0,64)
    ctx.fillText(metres+' m',0,64)
    ctx.beginPath()
    ctx.moveTo(-step/2,66)
    ctx.lineTo(-step/2,69)
    ctx.lineTo(step/2,69)
    ctx.lineTo(step/2,66)
    ctx.stroke()
    ctx.strokeStyle='#ffefcd'
    ctx.lineWidth=1.2
    ctx.stroke()
    ctx.restore()
  }

  function course(b: Vessel, range: number, target?: Waypoint) {
    const v = bearingTo(b,target ?? homePort,range)
    const visible = !!target || v.metres>=range*.85
    const edge = v.metres>range ? 81 : radius
    const x=v.x*edge, y=v.z*edge
    frame(b,radius/range,visible ? x : 0,visible ? y : 0)
    if (!visible) return
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(x,y)
    if (target) {
      ctx.setLineDash([3,4])
      ctx.strokeStyle='#64421999'
      ctx.lineWidth=3.4
      ctx.stroke()
      ctx.strokeStyle='#ffda85'
      ctx.lineWidth=1.6
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.translate(x,y)
    ctx.strokeStyle='#082f43'
    ctx.lineWidth=2.5
    if (target) {
      ctx.stroke(pin)
      ctx.fillStyle='#ffca63'
      ctx.fill(pin)
    } else {
      ctx.lineWidth=3.7
      ctx.stroke(anchor)
      ctx.strokeStyle='#fff6da'
      ctx.lineWidth=1.6
      ctx.stroke(anchor)
    }
    ctx.restore()
  }

  let x=Infinity, z=Infinity, yaw=Infinity, previous: Waypoint | undefined
  return (b: Vessel, target?: Waypoint) => {
    if (x===b.x && z===b.z && yaw===b.yaw && previous===target) return
    x=b.x
    z=b.z
    yaw=b.yaw
    previous=target
    if (Math.abs(x-cx)>120 || Math.abs(z-cz)>120) {
      cx=x
      cz=z
      places = survey(b,930,930).places
      const keys = new Set(places.map(p=>p.key))
      for (const key of tiles.keys()) if (!keys.has(key)) tiles.delete(key)
    }
    const range = mapRange(b,places), scale = radius/range
    ctx.clearRect(-90,-90,180,180)
    ctx.save()
    ctx.beginPath()
    ctx.arc(0,0,81,0,tau)
    ctx.clip()
    coasts(b,scale)
    ctx.save()
    ctx.rotate(yaw)
    ctx.fillStyle=beam
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(-19,-57)
    ctx.lineTo(19,-57)
    ctx.fill()
    ctx.restore()
    ctx.restore()
    course(b,range,target)
    ctx.save()
    ctx.rotate(yaw)
    ctx.strokeStyle='#09344b'
    ctx.lineWidth=2.4
    ctx.stroke(needle)
    ctx.fillStyle='#fffdf4'
    ctx.fill(needle)
    ctx.fillStyle='#ff865e'
    ctx.beginPath()
    ctx.moveTo(0,-11)
    ctx.lineTo(4,0)
    ctx.lineTo(-4,0)
    ctx.fill()
    ctx.restore()
  }
}
