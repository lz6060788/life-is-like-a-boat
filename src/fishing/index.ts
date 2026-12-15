import * as THREE from 'three'
import type { SeaAudio } from '../audio.ts'
import type { Daylight } from '../daylight.ts'
import { clamp } from '../noise.ts'
import { regionAt, worldPlaces } from '../places.ts'
import { sail, type Vessel } from '../sailing.ts'
import type { WaterDepth } from '../wildlife/types.ts'
import { castPoint, durations, fishingLine, type Stage } from './line.ts'
import { catchLog } from './log.ts'
import { collection, portrait } from './collection.ts'
import { choose, mass, weigh, type Species } from './species.ts'
import { fish } from './fish.ts'
import { invertebrates } from './invertebrates.ts'
import { createRig } from './rig.ts'
import './fishing.css'

const pool = [...fish,...invertebrates]
const hints: Record<Stage,string> = {
  idle:'抛竿', cast:'抛竿中', wait:'等鱼咬钩', nibble:'浮漂轻动', bite:'收竿', reel:'收线中', miss:'收线中',
}
const el = (id:string) => document.getElementById(id)!
function storage() {
  try { return window.localStorage } catch { return undefined }
}

export function createFishing(vessel:()=>Vessel, depth:WaterDepth, daylight:Daylight, audio:SeaAudio) {
  const line = fishingLine(), rig = createRig(), log = catchLog(storage())
  const book = collection(pool,log)
  const bite = el('bite'), ring = bite.querySelector('[pathLength]')!
  const action = el('cast'), label=el('cast-label')
  const toast = el('catch-toast'), icon = toast.querySelector('img')!
  const notice = toast.querySelector('small')!
  const anchor = new THREE.Vector3()
  let target = {x:0,z:0}, remaining = 0

  function report(title:string, detail='', species?:Species, saved=true) {
    icon.hidden=!species
    if (species) icon.src=portrait(species)
    toast.querySelector('strong')!.textContent=title
    toast.querySelector('span')!.textContent=detail
    notice.hidden=saved
    notice.textContent=saved?'':'存储不可用，记录仅本次有效'
    remaining=species?3.6:1.7
    toast.hidden=false
  }
  function land(b:Vessel) {
    const s=choose(pool), grams=weigh(s)
    const result=log.add({ id:s.id, grams, at:Date.now(), hour:daylight.hour,
      x:b.x, z:b.z, region:regionAt(b.x,b.z) })
    const text=result.first ? '首次捕获 · 已收入图鉴' :
      result.record ? '新纪录！上次最重 '+mass(result.previous!) : '已记录'
    report(s.name+'  '+mass(grams),text,s,result.saved)
    audio.cue('splash',target.x-b.x,target.z-b.z)
  }
  function showStage() {
    action.dataset.stage=line.stage
    label.textContent=hints[line.stage]
    bite.hidden=line.stage!=='bite'
  }
  function press() {
    const b=vessel()
    if (line.stage==='idle') {
      // Allow casting at speed. Aim from the expected stopping position.
      const stopped={...b}
      sail(stopped,{thrust:0,turn:0,brake:true},worldPlaces,durations.cast)
      const p=castPoint(stopped,depth)
      if(!p) { report('靠岸太近，换个位置试试'); return }
      target=p
      remaining=0
      toast.hidden=true
    }
    const old=line.stage
    if (line.press()) land(b)
    else if (old!==line.stage && line.stage==='miss') report('收早了，等感叹号出现')
    showStage()
  }
  function reset() {
    line.reset()
    rig.root.visible=false
    toast.hidden=true
    remaining=0
    showStage()
  }
  function update(dt:number, moving:boolean) {
    if(remaining>0) {
      remaining-=dt
      if(remaining<=0) toast.hidden=true
    }
    if(moving && line.stage!=='idle') {
      line.reset()
      showStage()
    }
    const before=line.stage
    line.tick(dt)
    if(before!==line.stage) {
      showStage()
      if(line.stage==='miss') report('溜走了，再试一次')
      if(line.stage==='bite' || line.stage==='wait') {
        const b=vessel()
        audio.cue(line.stage==='bite'?'splash':'dive',target.x-b.x,target.z-b.z)
      }
    }
    return line.stage!=='idle'
  }
  function draw(boat:THREE.Group,camera:THREE.Camera,time:number,zoom:number) {
    rig.update(boat,target,line.stage,line.age,time,zoom)
    if (line.stage!=='bite') return
    // Keep the cue by the hull, opposite the line, across map-edge camera clamps.
    const side=target.x>=boat.position.x?-1:1
    anchor.copy(boat.position)
    anchor.x+=side*1.35
    anchor.y+=1.25
    anchor.project(camera)
    bite.style.left=clamp((anchor.x+1)*innerWidth*.5+side*20,30,innerWidth-30)+'px'
    bite.style.top=clamp((1-anchor.y)*innerHeight*.5-8,63,innerHeight-14)+'px'
    ring.setAttribute('stroke-dashoffset',String(line.age/durations.bite))
  }
  showStage()
  return { press, update, draw, book, reset, root:rig.root }
}

export type Fishing = ReturnType<typeof createFishing>
