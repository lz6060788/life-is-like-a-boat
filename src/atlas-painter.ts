import type { Point } from './archipelago.ts'
import type { Waypoint } from './cartography.ts'
import { clamp, hash, noise, smooth } from './noise.ts'
import { worldPlaces, type Place } from './places.ts'

interface View extends Point { scale: number }
interface Plot { p: Place; x: number; y: number; label: string; major: boolean }
interface Box { left: number; top: number; right: number; bottom: number }
type Context = CanvasRenderingContext2D
const tau = Math.PI*2

// A continuous depth ramp with thin sounding lines at two and five metres.
// Only the island's own height field determines the coastline and banks.
const water = Array.from({length:901},(_,i) => {
  const d = i/100
  const stops = [[0,244,252,226],[.45,165,223,203],[2,76,195,184],
    [3.5,43,164,172],[5,31,133,153],[9,25,110,135]]
  let j=1
  while (d>stops[j][0]) j++
  const a=stops[j-1], b=stops[j]
  const t=(d-a[0])/(b[0]-a[0])
  const contour = 24*clamp(1-Math.min(Math.abs(d-2),Math.abs(d-5))/.16)
  const shade = (k:number) => a[k]+(b[k]-a[k])*t+contour
  return [shade(1),shade(2),shade(3),255*smooth(9,4,d)]
})

// Refinement yields between strips; a fast wheel gesture should never make
// the user wait for a high-resolution island they have already zoomed past.
function* relief(p:Place, density:number) {
  const tile = document.createElement('canvas')
  const size = Math.ceil(2*p.radius*density)
  tile.width = tile.height = size
  const ctx = tile.getContext('2d')!
  const image = ctx.createImageData(size,size)
  const data = image.data
  const step = 2*p.radius/size
  const groves = p.sites.map(g=>({...g,c:Math.cos(g.angle),s:Math.sin(g.angle)}))
  for (let i=0;i<size*size;i++) {
    if (i>0 && i%7000===0) yield
    const row=Math.floor(i/size), col=i-row*size
    const x = (col+.5)*step-p.radius, z = (row+.5)*step-p.radius
    const h = p.height(x,z)
    if (h<=-9) continue
    const k = i*4
    if (h<0) {
      const c = water[Math.round(-100*h)]
      data[k]=c[0]
      data[k+1]=c[1]
      data[k+2]=c[2]
      data[k+3]=c[3]
      continue
    }
    const n = noise(.77*x,.77*z)+.4*noise(1.72*x,1.72*z)
    const light = .98+.047*n+.08*(hash(col,row)/4294967296-.5)
    let cover = 0
    if (p.zone==='mangroves') cover = smooth(.04,.38,h)*clamp(.85+.44*noise(.135*x+p.seed%71,.135*z))
    else if (p.zone==='stacks') cover = smooth(.2,1,h+.19*n)
    else for (const g of groves) {
      const dx=x-g.x, dz=z-g.z
      const u=(dx*g.c+dz*g.s)/4.45, v=(dz*g.c-dx*g.s)/2.56
      cover = Math.max(cover,smooth(1.4,.72,(u*u+v*v)/(g.scale*g.scale)+.38*n)*smooth(.06,.32,h))
    }
    const stone = p.zone==='stacks'
    if (p.key==='ruins' || p.key==='windmill') cover=Math.max(cover,.84*smooth(.34,1.37,h))
    const volcanic = p.key==='caldera' ? .63+.24*smooth(0,8,h) : 1
    const sand = 1-cover
    data[k]   = (255*sand+(stone ? 146 : 92)*cover)*light*volcanic
    data[k+1] = ((p.key==='gardens' ? 188 : 227)*sand+(stone ? 144 : 155)*cover)*light*volcanic
    data[k+2] = ((p.key==='ribbon' ? 206 : 168)*sand+(stone ? 127 : 99)*cover)*light
    data[k+3] = 255
  }
  ctx.putImageData(image,0,0)
  return tile
}

// Seamless, very low contrast ocean wash. Translate it with the chart; the
// coastline layer is drawn afterwards so no texture can obscure a small cay.
function wash(ctx:Context) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const brush = tile.getContext('2d')!
  const image = brush.createImageData(256,256)
  for (let z=0;z<256;z++) for (let x=0;x<256;x++) {
    const a=x*tau/256, b=z*tau/256
    const n=noise(6*Math.sin(a)+3*Math.cos(b),7*Math.sin(b)-3*Math.cos(a))+
      .4*noise(19*Math.sin(b),21*Math.sin(a))+.65*(hash(x,z)/4294967296-.5)
    const k=(z*256+x)*4
    image.data[k]=139
    image.data[k+1]=229
    image.data[k+2]=221
    image.data[k+3]=10+9*n
  }
  brush.putImageData(image,0,0)
  return ctx.createPattern(tile,'repeat')!
}

function sea(ctx:Context, texture:CanvasPattern, v:View, w:number, h:number) {
  const ocean=ctx.createRadialGradient(w*.48,h*.42,0,w*.48,h*.42,.69*Math.hypot(w,h))
  ocean.addColorStop(0,'#155974')
  ocean.addColorStop(.64,'#0a405c')
  ocean.addColorStop(1,'#062d48')
  ctx.fillStyle=ocean
  ctx.fillRect(0,0,w,h)
  const ox=w/2-v.x*v.scale, oy=h/2-v.z*v.scale
  ctx.save()
  ctx.translate(ox%256,oy%256)
  ctx.fillStyle=texture
  ctx.fillRect(-256,-256,w+512,h+512)
  ctx.restore()

  const unit = 10**Math.floor(Math.log10(150/v.scale))
  const step = unit*v.scale
  const gap = step>80 ? step : step>38 ? 2*step : 5*step
  ctx.beginPath()
  for (let x=ox%gap;x<w;x+=gap) { ctx.moveTo(x,0);ctx.lineTo(x,h) }
  for (let y=oy%gap;y<h;y+=gap) { ctx.moveTo(0,y);ctx.lineTo(w,y) }
  ctx.strokeStyle='#ade9ed18'
  ctx.lineWidth=.85
  ctx.stroke()
  ctx.beginPath()
  for (let x=ox%gap;x<w;x+=gap) for (let y=oy%gap;y<h;y+=gap) {
    ctx.moveTo(x-3,y);ctx.lineTo(x+3,y)
    ctx.moveTo(x,y-3);ctx.lineTo(x,y+3)
  }
  ctx.strokeStyle='#bce2de40'
  ctx.stroke()
}

function chartDetails(ctx:Context,p:Place,scale:number) {
  if (scale<.6) return
  ctx.save()
  ctx.scale(scale,scale)
  if (p.key==='windmill' || p.key==='ruins' || p.key==='wreck') {
    ctx.save()
    const factor=clamp(1.85/scale,1,2)
    ctx.scale(factor,factor)
    if (p.key==='windmill') {
      ctx.fillStyle='#ac5137'
      ctx.beginPath()
      ctx.arc(0,0,3.33,0,tau)
      ctx.fill()
      ctx.fillStyle='#fff0cd'
      ctx.rotate(.68)
      for (let i=0;i<4;i++) {
        ctx.fillRect(-1.08,0,1.54,5.25)
        ctx.rotate(tau/4)
      }
    } else if (p.key==='ruins') {
      ctx.beginPath()
      ctx.arc(0,0,5,0,tau)
      ctx.fillStyle='#237376'
      ctx.fill()
      ctx.lineWidth=1.3
      ctx.strokeStyle='#edd69d'
      ctx.stroke()
      ctx.beginPath()
      for (let i=0;i<16;i++) {
        const r=i%2 ? 1.35 : i%4 ? 3.1 : 4.6
        ctx.lineTo(Math.cos(tau*i/16)*r,Math.sin(tau*i/16)*r)
      }
      ctx.fillStyle='#ffdfa2'
      ctx.fill()
    } else {
      ctx.rotate(-.13)
      ctx.fillStyle='#794332'
      ctx.beginPath()
      ctx.ellipse(0,0,5.4,1.65,0,0,tau)
      ctx.fill()
      ctx.fillStyle='#e0ad74'
      for (let x=-3;x<=2;x+=1.25) ctx.fillRect(x,-1.6,.48,3.2)
    }
    ctx.restore()
  }
  if (scale<1.3) { ctx.restore();return }
  if (p.pier) {
    ctx.fillStyle='#91694b'
    ctx.fillRect(p.pier.x-.82,p.pier.z-.87,1.64,4.81)
    ctx.fillStyle='#dcb484'
    for (let i=0;i<12;i++) ctx.fillRect(p.pier.x-.7,p.pier.z-.76+i*.39,1.4,.31)
  }
  for (const rock of p.rocks) {
    ctx.beginPath()
    ctx.ellipse(rock.x,rock.z,rock.radius,rock.radius*.8,rock.x,0,tau)
    ctx.fillStyle='#978c79'
    ctx.fill()
    ctx.strokeStyle='#f2efcc'
    ctx.lineWidth=.15
    ctx.stroke()
  }
  if (p.landmark && p.landmark!=='dolphins') {
    // The navigable gap through the arch is water, not solid rock.
    ctx.fillStyle='#cbb690'
    if (p.landmark==='village') {
      ctx.fillStyle='#996849'
      ctx.fillRect(-7,0,14,1)
      for (const [x,z] of [[-5.58,.49],[0,-1.04],[5.58,.06]]) {
        ctx.fillStyle='#d1aa78'
        ctx.fillRect(x-2.1,z-2.25,4.2,4.5)
        ctx.fillStyle='#b76746'
        ctx.fillRect(x-1.6,z-1.7,3.2,3.4)
      }
    } else for (const x of p.landmark==='arch' ? [-7,7] : [0]) {
      ctx.beginPath()
      ctx.arc(x,0,x ? 2.85 : 3.91,0,tau)
      ctx.fill()
    }
  }
  ctx.restore()
}

function box(x:number,y:number,w:number,h:number):Box {
  return {left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2}
}

function intersects(a:Box,b:Box) {
  return a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom
}

export function createAtlasPainter(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')!
  const texture=wash(ctx)
  const icons={
    lighthouse:new Path2D('M-3 5H3L2-1H-2ZM-3-2H3V-4L0-6 -3-4Z'),
    village:new Path2D('M-6 0 0-5 6 0H4V5H1V1H-1V5H-4V0Z'),
    arch:new Path2D('M-6 4V0A6 6 0 0 1 6 0V4H3V0A3 3 0 0 0-3 0V4Z'),
    dolphins:new Path2D('M-7 2Q-4-2-1-2L-2-5Q0-5 1-2Q4-2 6 0L7 1Q0 0-3 3L-6 4Z'),
  }
  const ship=new Path2D('M0-13 8 9 0 6-8 9Z')
  const pin=new Path2D('M0-8 6 0 0 8-6 0Z')
  const tiles=new Map<string,{tile:HTMLCanvasElement,density:number}>()
  const labels:{bounds:Box; plot:Plot}[]=[]
  const visible:Plot[]=[]
  let scale=1, frame=0, pixels=0

  function store(p:Place,tile:HTMLCanvasElement,density:number) {
    const old=tiles.get(p.key)
    if (old) pixels-=old.tile.width**2
    tiles.set(p.key,{tile,density})
    pixels+=tile.width**2
  }

  // Keep a low-resolution overview visible during gestures. On stationary
  // charts upgrade only visible islands, giving priority to the screen centre.
  function sharpen(plots:Plot[],density:number,view:View,boat:Point & {yaw:number},target?:Waypoint) {
    const distance=({p}:Plot)=>(p.x-view.x)**2+(p.z-view.z)**2
    plots.sort((a,b)=>distance(b)-distance(a))
    let work:ReturnType<typeof relief>|undefined, changed=false, last=0
    function refine() {
      if (!canvas.clientWidth || !canvas.clientHeight || canvas.hidden) return
      const until=performance.now()+6
      while (plots.length && performance.now()<until) {
        const p=plots[plots.length-1].p
        work ??= relief(p,density)
        const piece=work.next()
        if (piece.done) {
          store(p,piece.value,density)
          changed=true
          plots.pop()
          work=undefined
        }
      }
      if (changed && (!plots.length || performance.now()-last>90)) {
        paint(view,boat,target,true)
        last=performance.now()
        changed=false
      }
      frame=plots.length ? requestAnimationFrame(refine) : 0
    }
    frame=requestAnimationFrame(refine)
  }

  function draw(view:View, boat:Point & {yaw:number}, target?:Waypoint) {
    if (frame) cancelAnimationFrame(frame)
    frame=0
    paint(view,boat,target,false)
  }

  function paint(view:View, boat:Point & {yaw:number}, target:Waypoint|undefined, refining:boolean) {
    const w=canvas.clientWidth, h=canvas.clientHeight
    if (!w || !h) return
    const ratio=Math.min(window.devicePixelRatio,2,Math.sqrt(4600000/(w*h)))
    const width=Math.round(w*ratio),height=Math.round(h*ratio)
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width
      canvas.height=height
    }
    ctx.setTransform(width/w,0,0,height/h,0,0)
    ctx.lineJoin='round'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    scale=view.scale
    const sx=(p:Point)=>w/2+(p.x-view.x)*scale
    const sy=(p:Point)=>h/2+(p.z-view.z)*scale
    sea(ctx,texture,view,w,h)
    visible.length=labels.length=0
    const pending:Plot[]=[]
    const density=scale<1 ? 1.5 : scale<2.5 ? 2 : scale<6 ? 2.8 : 4.5
    const draft=Math.min(.7,Math.max(.16,scale*.41))
    for (const p of worldPlaces) {
      const x=sx(p),y=sy(p),r=p.radius*scale
      const reach=Math.max(r,14)
      if (x<-reach || x>w+reach || y<-reach || y>h+reach) continue
      const major=!p.landmark, label=p.label
      const plot={p,x,y,major,label}
      visible.push(plot)
      if (p.landmark==='dolphins') continue
      if (!tiles.has(p.key)) {
        const sketch=relief(p,draft)
        let piece=sketch.next()
        while (!piece.done) piece=sketch.next()
        store(p,piece.value,draft)
      }
      const {tile,density:current}=tiles.get(p.key)!
      if (current<density) pending.push(plot)
      ctx.drawImage(tile,x-r,y-r,r*2,r*2)
      ctx.save()
      ctx.translate(x,y)
      chartDetails(ctx,p,scale)
      ctx.restore()
    }
    // Reclaim off-screen high-resolution tiles after a close inspection.
    if (pixels>4800000) {
      const stay=new Set(visible.map(({p})=>p.key))
      for (const [key,entry] of tiles) if (!stay.has(key)) {
        tiles.delete(key)
        pixels-=entry.tile.width**2
      }
    }
    if (pending.length && !refining) sharpen(pending,density,{...view},{...boat},target)

    const bx=sx(boat),by=sy(boat)
    const tools=w<=515 && h>w ? box(w/2,h-70,202,56) : box(45,h/2,65,240)
    const occupied=[box(bx,by,37,37),box(w/2,h/2,28,28),tools,box(w-42,108,64,96)]
    if (target) {
      const x=sx(target),y=sy(target)
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(bx,by)
      ctx.lineTo(x,y)
      ctx.setLineDash([5,6])
      ctx.strokeStyle='#ffcf7c'
      ctx.lineWidth=1.6
      ctx.stroke()
      ctx.setLineDash([])
      ctx.translate(x,y)
      ctx.strokeStyle='#644228'
      ctx.lineWidth=2.6
      ctx.stroke(pin)
      ctx.fillStyle='#ffcf7c'
      ctx.fill(pin)
      ctx.restore()
      occupied.push(box(x,y,22,22))
    }
    for (const {x,y,p,major} of visible) {
      if (p.landmark && scale>=.38 && Math.hypot(x-bx,y-by)>21 &&
        (!target || Math.hypot(x-sx(target),y-sy(target))>18)) {
        ctx.save()
        ctx.translate(x,y)
        ctx.beginPath()
        ctx.arc(0,0,10,0,tau)
        ctx.fillStyle='#0b3a50'
        ctx.fill()
        ctx.lineWidth=1.2
        ctx.strokeStyle='#fce4b2'
        ctx.stroke()
        ctx.fillStyle='#fff0ce'
        ctx.fill(icons[p.landmark])
        ctx.restore()
      }
      // At broad scales reserve only real symbols and principal islands. The
      // tiny, unlabelled outliers would otherwise exclude most names on mobile.
      if (p.landmark && scale>=.38) occupied.push(box(x,y,20,20))
      else if (scale>.48 || major) occupied.push(box(x,y,12,12))
    }
    const priority=({p,major,x,y}:Plot)=>(p.pier ? 0 : major ? 1 : 2)
      +Math.hypot(x-w/2,y-h/2)/Math.hypot(w,h)
    visible.sort((a,b)=>priority(a)-priority(b))
    for (const plot of visible) {
      const {p,x,y,major,label}=plot
      if (!major && (!p.landmark || scale<.79)) continue
      if (x<0 || x>w || y<0 || y>h) continue
      const font=p.pier ? 17 : p.landmark ? 12 : w<600 ? 13 : 15
      ctx.font='600 '+font+'px "Songti SC",STSong,SimSun,serif'
      const text=major ? label.split('').join('\u200a') : label
      const span=ctx.measureText(text).width+17
      const lift=p.landmark ? 24 : clamp((p.radius-26)*scale+14,24,92)
      for (const dy of [lift,-lift,lift+14,-lift-14]) {
        const tx=clamp(x,span/2+7,w-span/2-7)
        const bounds=box(tx,y+dy,span,font+12)
        if (bounds.left<6 || bounds.top<78 || bounds.right>w-6 || bounds.bottom>h-60 ||
          occupied.some(a=>intersects(a,bounds))) continue
        ctx.lineWidth=4
        ctx.strokeStyle='#063247dc'
        ctx.strokeText(text,tx,y+dy)
        ctx.fillStyle=p.pier ? '#ffdfa2' : major ? '#f3f1d9' : '#cdf0ed'
        ctx.fillText(text,tx,y+dy)
        labels.push({bounds,plot})
        occupied.push(bounds)
        break
      }
    }
    ctx.save()
    ctx.translate(bx,by)
    ctx.rotate(boat.yaw)
    ctx.lineWidth=1.2
    ctx.beginPath()
    ctx.arc(0,0,17,0,tau)
    ctx.fillStyle='#06406180'
    ctx.fill()
    ctx.strokeStyle='#f7fbeb90'
    ctx.stroke()
    ctx.lineWidth=2.5
    ctx.strokeStyle='#0b3346'
    ctx.stroke(ship)
    ctx.fillStyle='#fff9e8'
    ctx.fill(ship)
    ctx.beginPath()
    ctx.moveTo(0,-13);ctx.lineTo(-4.5,0);ctx.lineTo(4.5,0)
    ctx.fillStyle='#ff8658'
    ctx.fill()
    ctx.restore()
  }

  function pick(sx:number,sy:number):Waypoint | undefined {
    const label=labels.find(a=>intersects(a.bounds,box(sx,sy,1,1)))
    let chosen=label?.plot
    if (!chosen) {
      let nearest=Infinity
      for (const plot of visible) {
        const dx=sx-plot.x, dz=sy-plot.y, d=Math.hypot(dx,dz)
        const p=plot.p
        if (d>=nearest || d>Math.max(14,p.radius*scale)) continue
        if (d>14 && p.height(dx/scale,dz/scale)<-4) continue
        nearest=d
        chosen=plot
      }
    }
    if (chosen) return {x:chosen.p.x,z:chosen.p.z,label:chosen.label}
  }
  return {draw,pick}
}
