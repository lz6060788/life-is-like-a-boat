import './atlas.css'
import { createAtlasPainter } from './atlas-painter'
import { anchored, bounds, constrainView, project, type View } from './atlas-view'
import type { Point } from './archipelago'
import type { Waypoint } from './cartography'
import type { Vessel } from './sailing'
import { clamp } from './noise'
import { seaRadius } from './sea-bounds'
import { worldPlaces, regionAt } from './places'
import { wonders } from './wonders/banks'
import { eventFocus, events, eventIds, sampleEvent, type EventId, type Moment } from './events'

const el = (id:string) => document.getElementById('atlas-'+id)!
const button = (id:string) => el(id) as HTMLButtonElement
const heldKeys = ['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowDown','ArrowUp']

export function createAtlas(ship:()=>Vessel, waypoint:()=>Waypoint|undefined,
  pause:()=>void, refresh:()=>void) {
  const root = document.getElementById('atlas')!
  const surface = el('surface')
  const canvas = el('canvas') as HTMLCanvasElement
  const search = el('search'), find = button('find')
  const form = el('jump') as HTMLFormElement
  const east = form.elements.namedItem('east') as HTMLInputElement
  const south = form.elements.namedItem('south') as HTMLInputElement
  const ruler = el('ruler')
  const timeline=el('timeline'), play=button('play'), elapsed=el('elapsed')
  const seek=el('seek') as HTMLInputElement
  const keys = new Set<string>()
  const fingers = new Map<number,Point>()
  const touch = matchMedia('(pointer: coarse)').matches
  let painter: ReturnType<typeof createAtlasPainter> | undefined
  let view: View = {x:0,z:0,scale:1}
  let width=1, height=1, dirty=true, detail=false
  east.min = String(-seaRadius.x)
  east.max = String(seaRadius.x)
  south.min = String(-seaRadius.z)
  south.max = String(seaRadius.z)
  let overviewScale=1
  let demo:Moment|undefined
  let playing=false

  function playback(run:boolean) {
    playing=run
    play.title=run ? '暂停' : '播放'
    play.setAttribute('aria-label',play.title)
    play.querySelector('path')!.setAttribute('d',run ? 'M6 5h4v14H6zm8 0h4v14h-4z' : 'M6 3.5v17L20 12Z')
  }
  function showTime() {
    if (!demo) return
    const value=demo.age.toFixed(1)
    if (elapsed.textContent===value) return
    elapsed.textContent=value
    seek.value=value
    seek.style.setProperty('--progress',100*seek.valueAsNumber/Number(seek.max)+'%')
  }
  play.onclick=()=>playback(!playing)
  button('replay').onclick=()=>{
    if (!demo) return
    demo.age=0
    playback(true)
    showTime()
  }
  // Hold the selected frame until playback is explicitly resumed.
  seek.onpointerdown=e=>{
    if (e.button===0 && playing) playback(false)
  }
  seek.oninput=()=>{
    if (!demo) return
    if (playing) playback(false)
    demo.age=seek.valueAsNumber
    showTime()
  }
  seek.onkeydown=e=>{
    if (e.code==='Space') {
      e.preventDefault()
      if (!e.repeat) playback(!playing)
    }
  }

  function update(next:View) {
    view = constrainView(next,width,height,detail)
    dirty=true
  }
  const overview = () => bounds(width,height,false)[0]
  const origin = {x:0,z:0}
  const closeUp = () => Math.min(width,height)/74

  function mode(real:boolean, center:Point=view, scale?:number, id?:EventId) {
    demo=id && sampleEvent(id)
    timeline.hidden=!demo
    el('tip').hidden=!!demo
    if (demo) {
      el('duration').textContent=seek.max=String(events[demo.id].seconds)
      playback(true)
      showTime()
    }
    if (real && !detail) overviewScale=view.scale
    detail=real
    canvas.hidden=real
    button('flat').setAttribute('aria-pressed',String(!real))
    button('detail').setAttribute('aria-pressed',String(real))
    const action = real ? '空格切换海图' : '点选岛屿看实景'
    el('tip').textContent = touch ? '拖动平移 · 双指缩放' + (real ? '' : ' · '+action) :
      '拖动平移 · 滚轮缩放 · '+action
    update({x:center.x,z:center.z,scale:scale ?? (real ? closeUp() : overviewScale)})
    dismiss()
    refresh()
  }

  function resize() {
    if (root.hidden) return
    const fit = !detail && view.scale===overview()
    width=surface.clientWidth
    height=surface.clientHeight
    update(fit ? {...origin,scale:overview()} : view)
  }
  window.addEventListener('resize',resize)

  function resetInput() {
    keys.clear()
    fingers.clear()
  }
  window.addEventListener('blur',resetInput)
  document.addEventListener('visibilitychange',resetInput)

  function dismiss() {
    search.hidden=true
    find.setAttribute('aria-expanded','false')
    surface.focus({preventScroll:true})
  }
  const groups=el('groups').querySelectorAll('button')
  function selectGroup(name:string) {
    for(const item of groups) {
      const id=item.getAttribute('aria-controls')!
      const selected=id===name
      item.setAttribute('aria-pressed',String(selected))
      document.getElementById(id)!.hidden=!selected
    }
    search.scrollTop=0
  }
  for(const item of groups) item.onclick=()=>selectGroup(item.getAttribute('aria-controls')!)

  function open() {
    if (!root.hidden) return
    pause()
    painter ??= createAtlasPainter(canvas)
    root.hidden=false
    resize()
    mode(false,origin,overview())
  }
  function browse(group:string|null) {
    open()
    if(group==='events'||group==='wonders') {
      selectGroup('atlas-'+group)
      find.click()
    }
  }
  function close() {
    resetInput()
    root.hidden=true
    refresh()
  }
  button('open').onclick=open
  document.getElementById('chart-explore')!.onclick=open
  button('close').onclick=close
  button('flat').onclick=()=>{ if (detail) mode(false,overviewScale<=overview() ? origin : view) }
  button('detail').onclick=()=>{ if (!detail) mode(true) }
  button('overview').onclick=()=>mode(false,origin,overview())
  button('ship').onclick=()=>mode(detail,ship(),detail ? view.scale : Math.max(view.scale,Math.min(width,height)/240))
  find.onclick=()=>{
    if (!search.hidden) return dismiss()
    resetInput()
    search.hidden=false
    find.setAttribute('aria-expanded','true')
    east.value=String(Math.round(view.x))
    south.value=String(Math.round(view.z))
  }
  form.onsubmit=e=>{
    e.preventDefault()
    mode(detail,{x:east.valueAsNumber,z:south.valueAsNumber},detail ? view.scale : Math.max(view.scale,Math.min(width,height)/240))
  }
  function place(label:string, destination:()=>Point, span=74, section='places', id?:EventId) {
    const item=document.createElement('button')
    item.textContent=label
    item.type='button'
    item.onclick=()=>mode(true,destination(),Math.min(width,height)/span,id)
    el(section).append(item)
  }
  place('我的小船',ship)
  for (const p of worldPlaces) place(p.label,()=>p)
  for (const w of wonders) place(w.label,()=>w,w.span,'wonders')
  for (const id of eventIds) {
    const spec=events[id]
    place(spec.label,()=>eventFocus(id),spec.span,'events',id)
  }

  const pointAt=(x:number,y:number)=>project(view,width,height,detail,x,y)
  function zoom(factor:number,x=width/2,y=height/2) {
    const next=anchored(view,width,height,detail,pointAt(x,y),x,y,view.scale*factor)
    update(!detail && next.scale===overview() ? {...origin,scale:next.scale} : next)
  }
  button('in').onclick=()=>{ dismiss();zoom(1.6) }
  button('out').onclick=()=>{ dismiss();zoom(1/1.6) }
  surface.addEventListener('wheel',e=>{
    e.preventDefault()
    const delta=e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? height : 1)
    zoom(Math.exp(-clamp(delta,-400,400)*.0024),e.clientX,e.clientY)
  },{passive:false})

  // Keep the point below the initial finger (or midpoint) fixed while dragging.
  function gesture() {
    const [a,b]=fingers.values()
    if (!b) return {x:a.x,y:a.z,gap:1}
    return {x:(a.x+b.x)/2,y:(a.z+b.z)/2,gap:Math.max(1,Math.hypot(a.x-b.x,a.z-b.z))}
  }
  let start={x:0,y:0,gap:1}, anchor:Point={x:0,z:0}, scale=1, tap=false
  function begin() {
    start=gesture()
    anchor=pointAt(start.x,start.y)
    scale=view.scale
  }
  surface.onpointerdown=e=>{
    if (e.button!==0) return
    tap=fingers.size===0 && search.hidden
    dismiss()
    surface.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,{x:e.clientX,z:e.clientY})
    begin()
  }
  surface.onpointermove=e=>{
    if (!fingers.has(e.pointerId)) return
    fingers.set(e.pointerId,{x:e.clientX,z:e.clientY})
    const {x,y,gap}=gesture()
    if (tap && Math.hypot(x-start.x,y-start.y)<4) return
    tap=false
    update(anchored(view,width,height,detail,anchor,x,y,scale*gap/start.gap))
  }
  function release(e:PointerEvent) {
    if (!fingers.delete(e.pointerId)) return
    if (fingers.size) begin()
    else if (tap && e.type==='pointerup' && !detail) {
      const island=painter?.pick(e.clientX,e.clientY)
      if (island) mode(true,island)
      else update({...pointAt(e.clientX,e.clientY),scale:Math.max(view.scale,Math.min(width,height)/240)})
    }
    tap=false
  }
  surface.onpointerup=surface.onlostpointercapture=surface.onpointercancel=release

  window.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (root.hidden) {
      if (e.code==='KeyG' && !e.repeat && !document.querySelector('dialog[open]:not(#chart)')) open()
      return
    }
    if (e.code==='Escape') {
      if (!e.repeat) search.hidden ? close() : dismiss()
      return
    }
    if (e.target instanceof HTMLInputElement) return
    if (heldKeys.includes(e.code)) {
      e.preventDefault()
      keys.add(e.code)
    } else if (e.code==='Equal' || e.code==='NumpadAdd') zoom(1.3)
    else if (e.code==='Minus' || e.code==='NumpadSubtract') zoom(1/1.3)
    else if (!e.repeat) {
      if (e.code==='KeyG') close()
      if (e.code==='KeyF') button('ship').click()
      if (e.code==='Digit0') button('overview').click()
      if (e.code==='Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        button(detail ? 'flat' : 'detail').click()
      }
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))

  function frame(dt:number) {
    if (demo && playing) {
      demo.age=(demo.age+dt)%events[demo.id].seconds
      showTime()
    }
    if (keys.size && !fingers.size) {
      const key=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
      const dx=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
      const dz=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')
      const step=dt*Math.min(width,height)*.85/view.scale/Math.max(1,Math.hypot(dx,dz))
      update({x:view.x+dx*step,z:view.z+dz*step,scale:view.scale})
    }
    if (!dirty) return
    dirty=false
    if (!detail) painter!.draw(view,ship(),waypoint())
    const {x,z,scale}=view
    el('name').textContent=demo ? events[demo.id].label : regionAt(x,z)
    el('coords').textContent=Math.round(Math.abs(x))+(x<0 ? ' W' : ' E')+'　'+Math.round(Math.abs(z))+(z<0 ? ' N' : ' S')
    el('cross').hidden=!!demo || (!detail && Math.hypot(x-ship().x,z-ship().z)*scale<20)
    const [min,max]=bounds(width,height,detail)
    button('in').disabled=scale>=max
    button('out').disabled=scale<=min
    const desired=Math.min(122,width*.26)/scale
    const base=10**Math.floor(Math.log10(desired))
    const metres=base*(desired>=base*5 ? 5 : desired>=base*2 ? 2 : 1)
    ruler.style.width=metres*scale+'px'
    ruler.textContent=Number(metres.toPrecision(3))+' m'
  }
  return {browse,frame,get active(){return !root.hidden},get detail(){return detail},get view(){return view},get demo(){return demo}}
}
