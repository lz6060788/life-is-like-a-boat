import * as THREE from 'three'
import { randomFrom, noise, smooth } from '../noise.ts'
import type { Place } from '../places.ts'
import { channel, submergedY } from './banks.ts'
import { sculpture, V, motes } from './model.ts'

const {sin,cos,PI}=Math
export function crystalReef(place:Place) {
  const m=sculpture(), random=randomFrom(48)
  for(const [x,z,h] of [[-5.4,3,1.69],[1,-2,2.51],[3.1,-3.5,1.52],[-.9,.6,2.03],[-2.7,1.84,1.26]]) {
    const floor=place.height(x,z)
    m.pebble(new V(x,floor,z),h*.94,.72,h*.67,0x343b53,x)
    const lean=random()*PI*2
    for(let i=0;i<8;i++) {
      const a=i*2.4+lean, r=Math.sqrt(i)*.49
      const base=new V(x+r*cos(a),floor,z+r*sin(a))
      const length=h*(1-.36*r)+.45*random()
      const reach=length*(.4+.57*random())
      const tip=new V(base.x+reach*cos(a),Math.min(-.46,floor+length),base.z+reach*sin(a))
      const neck=base.clone().lerp(tip,.68)
      const width=(.39+.39*random())*(1-.34*r)
      m.rod(base,neck,width,width*.91,i%3?0x13baba:0x6487d7,6)
      m.rod(neck,tip,width*.91,0,i%3?0x9bffe5:0xc5edff,6)
    }
  }
  const mesh=m.mesh()
  mesh.userData.update=(t:number,night:number)=>{
    mesh.material.emissive.setHex(0x0c665b).multiplyScalar(night*(.88+.18*sin(1.35*t)))
  }
  return mesh
}

export function temple() {
  const m=sculpture()
  const marble=0xf1d9a7,sandstone=0xb49a75,shadow=0x554d4c
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color=marble,spin=0) {
    m.add(new THREE.BoxGeometry(w,h,d).rotateY(spin).translate(x,y,z),color)
  }
  function drum(x:number,z:number,bottom:number,h:number,r:number,color=marble) {
    m.rod(new V(x,bottom,z),new V(x,bottom+h,z),r,r*.94,color,12)
  }
  // The remains of a sun court, its broken colonnades and two eroded
  // guardians. The compass rose echoes the dial on the neighbouring island.
  block(0,-2.98,-.65,12.2,.59,11.3,sandstone)
  for(let i=-3;i<=3;i++) for(let j=-3;j<3;j++) {
    if(i===3 && j===2) continue
    block(i*1.7,-2.61,j*1.7,1.64,.22,1.64,(i+j)%3?0x887c6e:0xa29983)
  }
  for(let i=0;i<5;i++) block(0,-2.52-i*.11,4.5+i*.64,6.9+i*.71,.36,.65,i%2?marble:sandstone)
  drum(0,0,-2.52,.28,3.42,marble)
  drum(0,0,-2.26,.09,3.08,shadow)
  drum(0,0,-2.19,.46,.8,0xffb958)
  for(let j=0;j<8;j++) {
    const a=j*PI/4
    m.rod(new V(.52*cos(a),-2.06,.52*sin(a)),new V(2.83*cos(a),-2.06,2.83*sin(a)),.46,.01,marble)
  }
  for(const s of [-1,1]) {
    for(let i=0;i<4;i++) {
      const x=4.9*s,z=-4.55+i*2.83
      const h=(s<0?[1.44,1.44,.51,.83]:[.35,1.23,1.23,.37])[i]
      block(x,-2.45,z,1.53,.4,1.53,marble)
      drum(x,z,-2.25,.19,.73,sandstone)
      drum(x,z,-2.12,h,.51)
      if(h>1) {
        drum(x,z,h-2.12,.22,.71,sandstone)
        block(x,h-1.86,z,1.43,.18,1.41)
      }
    }
    block(4.9*s,s<0?-.22:-.41,s<0?-3.13:-.31,1.04,.19,4.23)
    const u=s*2.19
    block(u,-1.91,-4.4,1.84,1.36,1.29,sandstone)
    m.pebble(new V(u,-1.03,-4.43),.83,.84,.73,marble)
    block(u,-.74,-3.93,1.31,.31,.34,shadow)
    block(u,-.66,-3.77,.31,.47,.46,marble)
    block(u,-.43,-4.46,1.63,.23,1.38)
  }
  const random=randomFrom(108)
  for(let i=0;i<34;i++) {
    const x=(random()>.5?-1:1)*(5.9+random()*3)
    block(x,-2.77,random()*13-6,.41+random(),.27+random()*.8,.75,random()>.5?sandstone:marble,i)
  }
  const court=m.mesh()
  court.rotation.y=.28
  return court
}

export function forest(place:Place) {
  const random=randomFrom(place.seed)
  const g=new THREE.BufferGeometry()
  const verts:number[]=[],tints:number[]=[],indices:number[]=[],flex:number[]=[]
  const amber=new THREE.Color(0x9b9637), green=new THREE.Color(0x167650)
  function node(x:number,y:number,z:number,w:number,c:THREE.Color,shade:number) {
    verts.push(x,submergedY(y),z)
    tints.push(c.r*shade,c.g*shade,c.b*shade)
    flex.push(w)
  }
  for(let i=0;i<470;i++) {
    const x=random()*34-17, z=.48*x+random()*18-9
    const y=place.height(x,z)
    if(y< -5.2 || noise(.29*x,.31*z)<-.2) continue
    const h=-y-(.41+random()**2*1.95), c=green.clone().lerp(amber,random())
    const a=random()*PI*2
    let prev=0
    for(let j=0;j<=8;j++) {
      const v=j/8, n=flex.length, u=x+v*(.7+.44*cos(a))+.24*sin(a+4*v)
      const b=z+.32*cos(3*v+a)
      for(const s of [-1,1]) node(u+s*.054,y+v*h,b,v,c,.39+.9*v)
      if(j) indices.push(prev,prev+1,n,prev+1,n+1,n)
      prev=n
      if(j<2) continue
      const angle=a+j*2.4, dx=cos(angle),dz=sin(angle),len=.65+.55*random()
      for(const side of [-1,1]) {
        const k=flex.length
        const px=u+dx*len*.43,pz=b+dz*len*.43
        node(px+dz*.198*side,y+v*h+.17,pz-dx*.198*side,v+.11,c,.55+v)
        node(u+dx*len,y+v*h+.27,b+dz*len,v+.25,c,1.63)
        indices.push(n,k,k+1)
      }
    }
  }
  g.setIndex(indices)
  const pos=new THREE.Float32BufferAttribute(verts,3).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position',pos)
  g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3))
  g.computeVertexNormals()
  const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true}))
  mesh.userData.update=(t:number)=>{
    for(let i=0;i<flex.length;i++) {
      const w=flex[i], a=1.21*t+verts[i*3+2]*.47-1.56*w
      pos.setX(i,verts[i*3]+w*w*.52*sin(a))
      pos.setZ(i,verts[i*3+2]+w*.22*cos(.74*a))
    }
    pos.needsUpdate=true
  }
  return mesh
}

export function sandfall(place:Place) {
  // Grains follow the same curved lip and height field as the seabed.
  const sand=motes(410,0xffedbe,new THREE.OctahedronGeometry())
  const random=randomFrom(414)
  const paths=Array.from({length:sand.mesh.count},()=>({
    x:random()*19-9.5, start:random(), speed:.19+.14*random(), width:.05+random()*.11,
  }))
  sand.mesh.userData.update=(t:number,night:number)=>{
    sand.mesh.material.color.setHex(0xffedbe).multiplyScalar(1-.76*night)
    sand.animate(t,(o,i)=>{
      const path=paths[i], v=(path.start+t*path.speed)%1
      const x=path.x*(1-.28*v*v)+.24*sin(i+v*4)
      const z=-channel(x,0)-4.8+8.4*v*v
      const y=place.height(x,z)
      o.position.set(x,submergedY(y+.17+.11*v),z)
      const s=path.width*smooth(0,.27,v)*smooth(1,.82,v)
      o.scale.set(s,s*.38,s*(1.44+2.86*v))
      o.rotation.y=-x*.042
    })
  }
  return sand.mesh
}
