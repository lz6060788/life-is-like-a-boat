import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { motes, sculpture, V } from './model.ts'
import { submergedY } from './banks.ts'
import { crystalReef } from './crystals.ts'
import { forest } from './forest.ts'
import { sandfall } from './sandfall.ts'
import { temple } from './temple.ts'
import { whalefall } from './whalefall.ts'

const { sin,cos }=Math
type Model=ReturnType<typeof sculpture>

function garden(m:Model,p:Place) {
  const rand=randomFrom(p.seed)
  // Stepped ledges descending inside the shaft. Use the same shear and
  // foreshortening as the lip so the rock strata follow the cavity.
  for(let layer=0;layer<3;layer++) {
    for(let i=0;i<46;i++) {
      const a=(i+layer*.4)*Math.PI/23
      if(sin(5*a+layer)+.72*cos(9*a)<-.71) continue
      const r=11.48-layer*1.31+.54*sin(3*a)+rand()*.54
      const z=sin(a)*r*.91,x=cos(a)*r-.13*z
      const top=-1.43-layer*1.36-.72*rand()
      if(p.height(x,z)>top-.08) continue
      const ridge=.94+rand()*.59
      const u=new V(x,top-1.41,z)
      m.rod(new V(x,Math.min(-9,p.height(x,z)-.2),z),u,ridge,ridge*.96,0x334567)
      m.pebble(u,ridge,1.62,1.48,layer===0?0x888b68:0x3c5d79,-a)
      if(i%3===0) for(let k=0;k<4;k++) {
        const size=.77-k*.12
        const v=new V(x-.71*cos(a+k*.4),top-.31-k*.18,z-.71*sin(a+k*.4))
        m.pebble(v,size,.134,size*.81,i%2?0xff8542:0xec4b8e,a)
      }
    }
  }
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
