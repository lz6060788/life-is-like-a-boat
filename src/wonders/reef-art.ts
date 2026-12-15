import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { motes, sculpture, V } from './model.ts'
import { submergedY } from './banks.ts'
import { crystalReef, forest, sandfall, temple } from './shelves.ts'

const ivory=0xffedc1, old=0xc7b189
const { sin,cos }=Math
type Model=ReturnType<typeof sculpture>

function skeleton(m:Model,place:Place) {
  // The arched jaw, rib cage and tapering vertebrae follow a crooked spine.
  function point(u:number,h:number,v=0) {
    const x=u-.31*v, z=.31*u+v+.7*sin(.61*u)
    return new V(x,place.height(x,z)+h,z)
  }
  const spine=(u:number)=>point(u,.72-.043*u)
  for (let i=0;i<29;i++) {
    const u=-4.65+i*.51, r=.36-.008*i
    const p=spine(u)
    m.rod(p,spine(u+.42),r,r*.91,ivory)
    m.rod(p,point(u+.08,1.12-.063*u),r*.48,.07,old)
    if (i>12) continue
    for (const side of [-1,1]) {
      if (side===1 && i===9) continue
      const w=side*(1.23+1.14*sin(.29*i+.34))
      let last=p
      for (let j=1;j<=6;j++) {
        const a=j*.34
        const next=point(u+.15*j+.25*sin(a),.83+.74*sin(a*1.8)-.047*j,w*sin(a))
        const thickness=.157-.012*j
        m.rod(last,next,thickness+.025,thickness,ivory)
        last=next
      }
    }
  }
  m.pebble(point(-5.27,.8),1.1,.71,1.67,old,-.31)
  m.rod(point(-5.4,.97),point(-10,.35),.78,.13,ivory,5)
  for (const s of [-1,1]) {
    m.pebble(point(-5.85,.93,1.18*s),.59,.43,.58,ivory)
    m.pebble(point(-6,1.21,1.23*s),.35,.21,.34,0x453524)
    let a=point(-5.1,.51,1.36*s)
    for (let j=1;j<=9;j++) {
      const b=point(-5.1-.56*j,.57,1.86*s*cos(j*.17))
      m.rod(a,b,.245-.012*j,.22-.012*j,ivory)
      a=b
    }
    m.rod(point(-3.9,.32,2*s),point(-3,.41,3.61*s),.31,.19,old)
    for (let k=0;k<4;k++) m.rod(point(-3,.44,3.61*s),point(-1.18+k*.22,.27,(5.47-.38*k)*s),.113,.045,ivory)
  }
}

function garden(m:Model,p:Place,hole:boolean) {
  const rand=randomFrom(p.seed)
  for(let i=0;i<(hole?142:57);i++) {
    const a=i*2.4, r=11.5+rand()*5
    if(hole && cos(4*a)+.6*sin(7*a)<-.61) continue
    const x=hole ? cos(a)*r-.12*sin(a)*r : rand()*23-11
    const z=hole ? sin(a)*r*.91 : x*.31+(i%2?1:-1)*(.92+rand()*4)
    const y=p.height(x,z)
    if (y< -4.4) continue
    const size=.22+rand()**2*(hole?1.19:.77)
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
  if(place.key==='temple') return temple()
  if(place.key==='crystals') return crystalReef(place)
  if(place.key==='kelp') return forest(place)
  if(place.key==='sandfall') return sandfall(place)
  const group=new THREE.Group(), m=sculpture()
  const hole=place.key==='bluehole'
  if(!hole) skeleton(m,place)
  garden(m,place,hole)
  group.add(m.mesh())
  if(hole) {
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
  } else {
    const fish=motes(16,0xffb44b,new THREE.OctahedronGeometry())
    group.add(fish.mesh)
    group.userData.update=(t:number,night:number)=>{
      fish.mesh.material.color.setHex(0xffb44b).multiplyScalar(1-.75*night)
      fish.animate(t,(o,i,time)=>{
        const a=time*.33+.9*sin(i*3.7)+i%2*3.1, r=4+sin(i*6.7)
        o.position.set(r*cos(a),-.65+.09*sin(i+time*2),r*.71*sin(a)+1.5*cos(a)+.53*sin(2*i))
        o.rotation.y=Math.atan2(-.71*r*cos(a)+1.5*sin(a),-r*sin(a))+.24*sin(i+time*10)
        o.scale.set(.23,.071,.083)
      })
    }
  }
  return group
}
