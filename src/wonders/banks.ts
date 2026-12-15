import { noise, smooth } from '../noise.ts'
import type { Place } from '../places.ts'

// Navigable shelves have no coastline, chart symbol or hull collider. Keep the
// optical and habitat depths identical, including while a mesh is unloaded.
export function submergedY(y:number) {
  return y > -.72 ? y : -.72+(y+.72)*.28
}

export const hole = { x:227, z:-175 }
export const crystals = { x:-279, z:176 }
function sinkhole(x:number,z:number) {
  const r = Math.hypot(x+.13*z,1.1*z)
  const shelf = noise(x*.12,z*.12)
  const edge = r + .49*noise(x*.68,z*.68) + 1.45*shelf
  const bank = edge + 2.6*noise(x*.11+42,z*.08) + 1.3*Math.sin(x*.43+z*.16)
  return -(2.24+.5*shelf+.21*noise(x*.7,z*.7)
    + 10*smooth(12,7.9,edge) + 11*smooth(15,26,bank))
}

function ossuary(x:number,z:number) {
  // A long trough in the current, with room for the outstretched flippers.
  const r = Math.hypot(Math.max(0,Math.abs(x)-20),(z-.32*x)*.92)
  return -(3.45+.14*noise(x*.46,z*.52)
    +10*smooth(10.5,21,r+1.44*noise(x*.23,z*.15)))
}

function temple(x:number,z:number) {
  const r=Math.hypot(x,z)
  return -(3.5+.13*noise(.42*x,.29*z)+10*smooth(21.5,33,r+noise(.2*x,.19*z)*1.6))
}
function fumaroles(x:number,z:number) {
  const r=Math.hypot(x+z*.23,z*1.13)
  return -(3.15+.15*noise(x*.32,z*.29)+10*smooth(13,21,r+noise(x*.26,z*.31)))
}
function forest(x:number,z:number) {
  const r=Math.hypot(.87*x,1.42*(z-.48*x-2*sinBend(x)))
  return -(3.64+.58*noise(x*.32,z*.32)+10*smooth(8,19,r+noise(.12*x,.16*z)*1.71))
}
const sinBend=(x:number)=>Math.sin(x*.41)
export function channel(x:number,z:number) {
  return z+.22*x+sinBend(x)*1.36
}
function sandfall(x:number,z:number) {
  const r=Math.hypot(x*.74,z+.31*x)
  const lip=channel(x,z)
  const ravine=smooth(-1,5,lip)*smooth(10,4,lip)*smooth(14,5,Math.abs(x))
  return -(1.85+.21*noise(.68*x,.64*z)+ravine*9.4+11*smooth(9,20,r+1.47*noise(x*.21,z*.15)))
}

function bank(key:string,label:string,x:number,z:number,radius:number,height:Place['height']):Place {
  return { key,label,x,z,radius,height,seed:Math.abs(x*137+z),coast:()=>99,zone:'coral',sites:[],rocks:[] }
}
export const banks = [
  bank('bluehole','深海蓝洞',hole.x,hole.z,36,sinkhole),
  bank('whalefall','鲸落遗迹',-78,223,48,ossuary),
  bank('temple','海底神殿',342,99,37,temple),
  bank('kelp','巨藻森林',-322,41,32,forest),
  bank('sandfall','海底沙瀑',211,239,33,sandfall),
  bank('crystals','水晶礁群',crystals.x,crystals.z,28,fumaroles),
]

const spans:Record<string,number>={bluehole:48,temple:54,whalefall:61,kelp:39,crystals:36}
export const wonders = [
  ...banks.map(({key,label,x,z})=>{
    const span=spans[key]??33
    return {key,label,x,z,span,boat:{x,z:z+span*.32}}
  }),
  {key:'falls',label:'海上瀑布',x:-312,z:-76,span:30,boat:{x:-306,z:-60}},
]
