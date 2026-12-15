import { smooth } from './noise.ts'
import type { Vessel } from './sailing.ts'
import type { WaterDepth } from './wildlife/types.ts'
import type { Point } from './archipelago.ts'

type Area = (p:Point,depth:WaterDepth,speed:number)=>boolean
interface SceneSpec extends Point {
  label:string
  span:number
  seconds:number
  sample:number
  weight:number
  delay:number
  light:'any'|'sun'|'moon'
  area:Area
}

// Positions here are for previews only. Sailing encounters are placed once
// in world space, so the player can sail out of a shower or miss it entirely.
export const events = {
  cloud: {label:'云影掠海',x:-126,z:-213,span:83,seconds:38,sample:16,weight:4,delay:40,
    light:'sun',area:()=>true},
  rain: {label:'局部阵雨',x:-219,z:-125,span:77,seconds:55,sample:24,weight:2,delay:92,
    light:'any',area:p=>p.z<0 || p.x< -100},
  fog: {label:'海雾漂移',x:-169,z:66,span:72,seconds:69,sample:31,weight:2,delay:110,
    light:'any',area:p=>p.x< -65},
  bloom: {label:'蓝眼泪',x:141,z:128,span:48,seconds:47,sample:18,weight:4,delay:84,
    light:'moon',area:(p,depth)=>p.z>25 && depth(p.x,p.z)>1},
  river: {label:'海底星河',x:72,z:216,span:57,seconds:52,sample:15,weight:2,delay:186,
    light:'moon',area:(p,depth)=>p.z>85 && depth(p.x,p.z)>5},
  mirror: {label:'月光镜海',x:267,z:212,span:63,seconds:59,sample:25,weight:2,delay:154,
    light:'moon',area:(p,depth)=>p.x>0 && depth(p.x,p.z)>8},
} satisfies Record<string,SceneSpec>

export type EventId=keyof typeof events
export const eventIds=Object.keys(events) as EventId[]
export type Moment=Point & {id:EventId,age:number}
export function sampleEvent(id:EventId):Moment {
  const {x,z,sample}=events[id]
  return {id,x,z,age:sample}
}
export function strength(event:Moment,night:number) {
  const scene:SceneSpec=events[event.id]
  const fade=Math.min(6,scene.seconds*.21)
  return smooth(0,fade,Math.min(event.age,scene.seconds-event.age))*
    (scene.light==='moon'?smooth(.38,.94,night):scene.light==='sun'?1-smooth(.2,.79,night):1)
}

export function createEvents(depth:WaterDepth,random=Math.random) {
  let active:Moment|undefined
  let clock=0, due=0, quiet=0, last:EventId|undefined
  const allowed=new Map<EventId,number>()
  function reset(preview?:EventId) {
    active=preview && sampleEvent(preview)
    last=preview
    clock=quiet=0
    allowed.clear()
    for(const id of eventIds) allowed.set(id,events[id].delay*(1+random()*.6))
    due=50+random()*35
  }
  reset()
  function update(dt:number,b:Vessel,night:number,busy:boolean) {
    if(dt<=0) return
    clock+=dt
    if(active) {
      active.age+=dt
      if(active.age>=events[active.id].seconds) {
        active=undefined
        quiet=clock+12
        due=clock+76+random()*79
      }
      return
    }
    if(clock<due || busy) return
    due=clock+7+random()*6
    const speed=Math.hypot(b.vx,b.vz)
    const p={x:b.x+b.vx*4,z:b.z+b.vz*4}
    if(Math.abs(p.x)>390 || Math.abs(p.z)>290) return
    const options=eventIds.filter(id=>{
      const scene:SceneSpec=events[id]
      if(id===last || clock<allowed.get(id)!) return false
      if(scene.light==='sun' && night>.2 || scene.light==='moon' && night<.88) return false
      return scene.area(p,depth,speed)
    })
    let choice=random()*options.reduce((sum,id)=>sum+events[id].weight,0)
    for(const id of options) {
      choice-=events[id].weight
      if(choice>=0) continue
      active={id,...p,age:0}
      last=id
      allowed.set(id,clock+events[id].seconds+Math.max(210,events[id].delay)*(1+random()))
      return
    }
  }
  return {reset,update,get current(){return active},get reserved(){return !!active || clock<quiet}}
}
