import { noise, smooth } from '../noise.ts'
import type { Place } from '../places.ts'

// Navigable shelves have no coastline, chart symbol or hull collider. Keep the
// optical and habitat depths identical, including while a mesh is unloaded.
export function submergedY(y:number) {
  return y > -.72 ? y : -.72+(y+.72)*.28
}

export const hole = { x:227, z:-175 }
function sinkhole(x:number,z:number) {
  const r = Math.hypot(x+.13*z,1.1*z)
  const shelf = noise(x*.12,z*.12)
  const edge = r + .49*noise(x*.68,z*.68) + 1.45*shelf
  const bank = edge + 2.6*noise(x*.11+42,z*.08) + 1.3*Math.sin(x*.43+z*.16)
  return -(2.24+.5*shelf+.21*noise(x*.7,z*.7)
    + 10*smooth(12,7.9,edge) + 11*smooth(15,26,bank))
}

function ossuary(x:number,z:number) {
  const r = Math.hypot(x*.77,(z-.32*x)*1.52)
  return -(2.52+.18*noise(x*.46,z*.52)+.28*noise(x*.17,z*.21)
    +11*smooth(8,19,r+1.5*noise(x*.23,z*.15)))
}

function bank(key:string,label:string,x:number,z:number,radius:number,height:Place['height']):Place {
  return { key,label,x,z,radius,height,seed:Math.abs(x*137+z),coast:()=>99,zone:'coral',sites:[],rocks:[] }
}
export const banks = [
  bank('bluehole','深海蓝洞',hole.x,hole.z,36,sinkhole),
  bank('whalefall','鲸落遗迹',-78,223,31,ossuary),
]

export const wonders = [
  ...banks.map(({key,label,x,z})=>({key,label,x,z,span:key==='bluehole'?54:33})),
  {key:'falls',label:'海上瀑布',x:-306,z:-68,span:37},
]
