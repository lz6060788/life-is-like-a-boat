import { smooth } from './noise.ts'
import type { Vessel } from './sailing.ts'
import type { WaterDepth } from './wildlife/types.ts'
import type { Point } from './archipelago.ts'

type Area = (p:Point,depth:WaterDepth,speed:number)=>boolean
function openWater(p:Point,depth:WaterDepth,width:number,length:number,minDepth:number) {
  for(let x=-width;x<=width;x+=3) for(let z=-length;z<=length;z+=3) {
    if(depth(p.x+x,p.z+z)<minDepth) return false
  }
  return true
}
interface SceneSpec extends Point {
  label:string
  span:number
  seconds:number
  weight:number
  delay:number
  light:'any'|'sun'|'moon'
  area:Area
}

// Positions here are for previews only. Sailing encounters are placed once
// in world space, so the player can sail out of a shower or miss it entirely.
export const events = {
  cloud: {label:'云影掠海',x:-126,z:-213,span:83,seconds:38,weight:4,delay:40,
    light:'sun',area:()=>true},
  rain: {label:'局部阵雨',x:-219,z:-125,span:77,seconds:55,weight:2,delay:92,
    light:'any',area:p=>p.z<0 || p.x< -100},
  fog: {label:'海雾漂移',x:-169,z:66,span:72,seconds:69,weight:2,delay:110,
    light:'any',area:p=>p.x< -65},
  bloom: {label:'蓝眼泪',x:141,z:128,span:48,seconds:47,weight:4,delay:84,
    light:'moon',area:(p,depth)=>p.z>25 && depth(p.x,p.z)>1},
  river: {label:'海底星河',x:72,z:216,span:57,seconds:52,weight:2,delay:186,
    light:'moon',area:(p,depth)=>p.z>85 && depth(p.x,p.z)>5},
  mirror: {label:'月光镜海',x:267,z:212,span:63,seconds:59,weight:2,delay:154,
    light:'moon',area:(p,depth)=>p.x>0 && depth(p.x,p.z)>8},
  breach: {label:'鲸群跃海',x:125,z:-183,span:54,seconds:24,weight:3,delay:285,
    light:'sun',area:(p,d,v)=>p.z< -60 && p.x>0 && v<4 && openWater(p,d,39,30,10)},
  baitball: {label:'沙丁鱼风暴',x:235,z:34,span:40,seconds:33,weight:2,delay:147,
    light:'sun',area:(p,d,v)=>p.x>80 && v<4.8 && openWater(p,d,24,24,6)},
  flight: {label:'候鸟过境',x:-197,z:-75,span:59,seconds:32,weight:2,delay:120,
    light:'sun',area:p=>p.x< -45},
  vent: {label:'火山喷泉',x:-231,z:194,span:32,seconds:24,weight:9,delay:64,
    light:'any',area:p=>Math.hypot(p.x+231,p.z-194)<34},
  leviathan: {label:'巨物经过',x:121,z:-133,span:71,seconds:28,weight:1.5,delay:610,
    light:'any',area:(p,d,v)=>p.z< -74 && p.x>40 && v<4 && openWater(p,d,78,30,10)},
  meteors: {label:'流星之夜',x:61,z:170,span:56,seconds:42,weight:1.4,delay:485,
    light:'moon',area:(p,d)=>d(p.x,p.z)>6},
  phantom: {label:'幽灵帆船',x:-233,z:29,span:46,seconds:37,weight:1,delay:925,
    light:'moon',area:(p,d,v)=>p.x< -100 && v<3.4 && openWater(p,d,60,31,7)},
} satisfies Record<string,SceneSpec>

export type EventId=keyof typeof events
export const eventIds=Object.keys(events) as EventId[]
export type Moment=Point & {id:EventId,age:number}
export function sampleEvent(id:EventId):Moment {
  const {x,z}=events[id]
  return {id,x,z,age:0}
}

// Frame the entire passage, including the height of the sails or the jet.
// The navigation anchor remains on the water at the original world position.
export function eventFocus(id:EventId):Point {
  const {x,z}=events[id]
  const north=id==='phantom' ? 9 : id==='vent' ? 3 : id==='breach' ? 2 : 0
  return {x,z:z-north}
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
      active=id==='vent' ? sampleEvent(id) : {id,...p,age:0}
      last=id
      allowed.set(id,clock+events[id].seconds+Math.max(210,events[id].delay)*(1+random()))
      return
    }
  }
  return {reset,update,get current(){return active},get reserved(){return !!active || clock<quiet}}
}
