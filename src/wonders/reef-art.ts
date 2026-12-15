import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { motes, sculpture, V } from './model.ts'
import { submergedY } from './banks.ts'
import { crystalReef, forest, sandfall } from './shelves.ts'
import { temple } from './temple.ts'
import { whalefall } from './whalefall.ts'

const { sin,cos }=Math
type Model=ReturnType<typeof sculpture>

function garden(m:Model,p:Place) {
  const rand=randomFrom(p.seed)
  for(let i=0;i<142;i++) {
    const a=i*2.4, r=11.5+rand()*5
    if(cos(4*a)+.6*sin(7*a)<-.61) continue
    const x=cos(a)*r-.12*sin(a)*r
    const z=sin(a)*r*.91
    const y=p.height(x,z)
    if (y< -4.4) continue
    const size=.22+rand()**2*1.19
    m.pebble(new V(x,y,z),size,size*.75,size*.79,i%3?0x456265:0x878678,a)
    if (i%3===0) continue
    const c=[0xf68165,0xbb5e96,0xffae68,0xd54351][i%4]
    const top=new V(x,Math.min(-1,y+size*.73+.27),z)
    m.rod(new V(x,y,z),top,.132,.078,c)
    for(let j=-1;j<=1;j++) {
      const v=top.clone().add(new V(j*.31,.28+rand()*.16,j*.19))
      m.rod(top,v,.084,.054,c)
      for(const side of [-1,1]) m.rod(v,v.clone().add(new V(.13*side,.18,.08)),.062,.035,c)
    }
  }
}

export function reefArt(place:Place) {
  if(place.key==='temple') return temple(place)
  if(place.key==='whalefall') return whalefall(place)
  if(place.key==='crystals') return crystalReef(place)
  if(place.key==='kelp') return forest(place)
  if(place.key==='sandfall') return sandfall(place)
  const group=new THREE.Group(), m=sculpture()
  garden(m,place)
  group.add(m.mesh())
  const air=motes(51,0xc7fbff)
  group.add(air.mesh)
  group.userData.update=(t:number,night:number)=>{
    air.mesh.material.color.setHex(0xc7fbff).multiplyScalar(1-.74*night)
    air.animate(t,(o,i,time)=>{
      const u=(time*(.32+.04*sin(i))+i*.381)%1
      const a=[1.8,3.75,5.94][i%3]+.066*sin(i*23)+.016*cos(time*4+i)
      o.position.set(9*cos(a),submergedY(-3.7+3.4*u),8.6*sin(a)+.21*cos(6*u+i))
      o.scale.setScalar(.082*sin(Math.PI*u)**.5)
    })
  }
  return group
}
