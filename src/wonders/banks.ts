import { noise, smooth } from '../noise.ts'
import type { Place } from '../places.ts'

// Navigable shelves have no coastline, chart symbol or hull collider. Keep the
// optical and habitat depths identical, including while a mesh is unloaded.
export function submergedY(y:number) {
  return y > -.72 ? y : -.72+(y+.72)*.28
}

export const hole = { x:227, z:-175 }
export const city = { x:107, z:-233, radius:62 }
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

// The old quays are separated by deep channels. Keep the surrounding
// basin below the turquoise shoal band right through to the open sea.
function basin(x:number,z:number) {
  const r=Math.hypot(x,z)
  const canals=smooth(3.3,1.35,Math.min(Math.abs(r-13),Math.abs(r-29)))
  const silt=.38*noise(.1*x,.1*z)+.16*noise(.32*x,.32*z)
  const bed=8.74+.85*smooth(23,49,r)+silt+1.45*canals
  return -(bed+(13-bed)*smooth(46,60,r+1.6*noise(.2*x,.19*z)))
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
  bank('atlantis','亚特兰蒂斯',city.x,city.z,city.radius,basin),
  bank('sandfall','海底沙瀑',211,239,33,sandfall),
]

const spans:Record<string,number>={bluehole:48,atlantis:112,whalefall:61}
export const wonders = [
  ...banks.map(({key,label,x,z})=>{
    const span=spans[key]??33
    return {key,label,x,z,span,boat:{x,z:z+span*.32}}
  }),
  {key:'falls',label:'海上瀑布',x:-312,z:-76,span:30,boat:{x:-306,z:-60}},
]
