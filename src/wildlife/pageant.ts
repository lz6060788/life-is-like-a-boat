import * as THREE from 'three'
import { humpback } from './whale.ts'
import { ternShape } from './terns.ts'
import { phantom } from './phantom.ts'
import { clamp, smooth, randomFrom } from '../noise.ts'
import { motes } from '../wonders/model.ts'
import { strength, type Moment } from '../events.ts'
import type { Daylight } from '../daylight.ts'
import type { Point } from '../archipelago.ts'

const {sin,cos,PI}=Math
type Pose=(age:number,fade:number,hull:Point,light:Daylight)=>void

// Sample by local age, not frame count. A map visit can interrupt a pass at
// any time and resume the exact same pose without simulating skipped frames.
function breach(root:THREE.Group):Pose {
  const rand=randomFrom(313)
  const pod=[[-8,-8,.74,5.4],[1,-14,.57,8.2],[9,-6,.68,11.7]].map(([x,z,size,peak])=>{
    const whale=humpback(rand)
    whale.mesh.scale.setScalar(size)
    const shade=new THREE.Mesh(whale.mesh.geometry,new THREE.MeshBasicMaterial({
      color:0x04233b,side:THREE.DoubleSide,transparent:true,
    }))
    shade.matrixAutoUpdate=false
    shade.frustumCulled=false
    root.add(whale.mesh,shade)
    return {x,z,peak,whale,shade}
  })
  const spray=motes(330,0xd6faff)
  root.add(spray.mesh)
  return (t,fade,hull,light)=>{
    const {axis}=light.light
    for(const {x,z,peak,whale,shade} of pod) {
      const u=t-peak, px=x+4.55*u
      shade.visible=whale.mesh.visible=Math.abs(u)<2.6
      if(!whale.mesh.visible) continue
      whale.swim(3+.86*u)
      // Pitch down through re-entry while rolling onto the pale flank.
      const clearance=smooth(5,12,Math.hypot(hull.x-px,hull.z-z))
      whale.mesh.position.set(px,Math.max(-16,3.36-4.9*u*u)-14*(1-clearance*fade),z)
      whale.mesh.rotation.set(.89+.67*sin(1.5*u),.13,-.1-.83*clamp(u,-1.2,1.2),'YZX')
      whale.mesh.updateMatrix()
      shade.material.opacity=.54*smooth(-1.7,2.8,whale.mesh.position.y)
      shade.visible=shade.material.opacity>.002
      shade.matrix.set(1,-axis.x/axis.y,0,0, 0,.001,0,-.14, 0,-axis.z/axis.y,1,0, 0,0,0,1)
        .multiply(whale.mesh.matrix)
      shade.matrixWorldNeedsUpdate=true
    }
    spray.animate(t,(o,i,time)=>{
      const {x,z,peak}=pod[Math.floor(i/110)]
      const a=i*2.4, launch=i%4===0
      const u=time-peak-(launch?-1.36:.64)
      const cx=x+(launch?-5:5)
      const strength=fade*smooth(4,10,Math.hypot(hull.x-cx,hull.z-z))
      const age=clamp(u,0,3.5), s=sin(i*61.7)
      const r=1.32+age*1.96+.41*s+.32*sin(i*38.91)
      const lift=Math.max(0,age*(5.57+1.91*s-4.91*age))
      o.position.set(cx+cos(a)*r*1.37,.06+lift,z+sin(a)*r)
      o.rotation.y=-a
      const k=strength*(launch?.93:1.24)*smooth(0,.12,u)*smooth(3.3,.72,u)*(.8+.2*s)
      o.scale.set(.21*k,(.09+.18*lift)*k,(.4+.11*age)*k)
    })
  }
}

function baitball(root:THREE.Group):Pose {
  // One draw call, including the forked tail and the dark dorsal surface.
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    1,0,0, 0,.24,0, 0,0,.15, 0,-.22,0, 0,0,-.15, -.9,0,0,
    -1.34,.33,0, -1.2,0,0, -1.34,-.33,0,
  ],3))
  geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4,5,6,7,5,7,8])
  const fish=motes(480,0xffffff,geometry)
  fish.mesh.material.side=THREE.DoubleSide
  root.add(fish.mesh)
  const random=randomFrom(815)
  const school=Array.from({length:fish.mesh.count},()=>({
    ring:random(),phase:random()*PI*2,u:random()-.5,s:.21+random()*.13,
  }))
  const color=new THREE.Color()
  return (t,fade,hull)=>{
    fish.animate(t,(o,i)=>{
      const {ring,phase,u,s}=school[i]
      const a=phase+t*(.88+.18*ring)+sin(t*.53+ring*2)*.4
      const r=2.1+ring*5.18+u+.74*sin(3*a-.7*t)+.55*sin(t*.78)+3*(1-fade)
      const x=cos(a)*r, z=sin(a)*r*.84-1.1
      const avoid=smooth(3.6,.7,Math.hypot(x-hull.x,z-hull.z))
      const dive=(1-fade)*9+.76+2.2*ring+u+.37*sin(a*2+t)+avoid*2.3
      o.position.set(x,-dive,z)
      o.rotation.y=-a-PI*.5+.18*sin(14*t+i)
      o.scale.setScalar(s)
      const flash=Math.max(0,cos(2*a+ring*3-t*1.85+u*2))**4
      fish.mesh.setColorAt(i,color.setHex(0xcfeaff).multiplyScalar(.27+.12*sin(i)+flash*1.76))
    })
    fish.mesh.instanceColor!.needsUpdate=true
  }
}

function flight(root:THREE.Group):Pose {
  const {nodes,faces}=ternShape()
  const count=13
  const geometry=new THREE.BufferGeometry()
  const pos=new THREE.Float32BufferAttribute(new Float32Array(count*nodes.length*3),3)
  const colors=new THREE.Float32BufferAttribute(new Float32Array(pos.array.length),3)
  const indices:number[]=[]
  for(let i=0;i<count;i++) {
    const start=i*nodes.length
    indices.push(...faces.map(j=>start+j))
    nodes.forEach(({color},j)=>colors.setXYZ(start+j,color.r,color.g,color.b))
  }
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',colors)
  geometry.setIndex(indices)
  const birds=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  const shadows=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    color:0x082f43,side:THREE.DoubleSide,transparent:true,opacity:.43,
  }))
  birds.frustumCulled=shadows.frustumCulled=false
  root.add(birds,shadows)
  return (t,fade,_,light)=>{
    const {axis}=light.light
    shadows.scale.y=.001
    shadows.position.set(-9*axis.x/axis.y,-.23,-9*axis.z/axis.y)
    for(let i=0;i<count;i++) {
      const row=Math.ceil(i/2), side=i%2?1:-1
      const x=6*(t-15)+9-3.21*row+sin(.89*t+i)
      const z=7-.2*x+side*2.78*row+1.02*sin(t*.84+i)
      const y=9+.45*sin(1.3*t+i*2.43)
      const beat=.59*sin(t*(6.8+.23*side)+i*1.75)*smooth(-.9,.15,sin(.93*t+i*.4))
      nodes.forEach((node,j)=>{
        const flap=node.wing ? beat*(.62+.43*Math.abs(node.z)) : 0
        const v=node.z*cos(flap)
        const s=1.47*fade
        pos.setXYZ(i*nodes.length+j,x+s*(node.x+.2*v),
          y+s*(node.y+Math.abs(node.z)*sin(flap)),z+s*(v-.2*node.x))
      })
    }
    pos.needsUpdate=true
  }
}

function vent(root:THREE.Group):Pose {
  const jet=motes(315,0xd9fcff)
  root.add(jet.mesh)
  return (t,fade,hull)=>{
    const clear=smooth(.85,3.5,Math.hypot(hull.x,hull.z))
    const pulse=.14+.86*smooth(-.62,.86,sin(t*1.52+.09))
    jet.animate(t,(o,i)=>{
      const a=i*2.4, u=(t*(.68+.13*sin(i))+i*.618)%1
      if(i<211) {
        const r=(.17+.86*u*u)*(.96+.58*cos(a*23))
        const height=clear*fade*pulse*(.65+.35*sin(i))*5.6
        o.position.set(cos(a)*r,4*height*u*(1-u)-.11,sin(a)*r)
        const s=.139*fade*(.75+.25*sin(i*43))*(1-u*u)
        o.scale.set(s,s*(1+height*.48*(1-u)),s)
      } else {
        const r=(t*.53+i*.031+.28*sin(i*72.11))%1
        o.position.set(cos(a)*3.8*r,.045,sin(a)*3.8*r)
        const s=.13*fade*(1-r)*(.83+.3*sin(i))
        o.scale.set(s,.31*s,2.8*s)
        o.rotation.y=-a
      }
    })
  }
}

function actor(id:Moment['id']) {
  const root=new THREE.Group()
  const models={breach,flight,baitball,vent,phantom}
  const pose=Object.hasOwn(models,id) ? models[id as keyof typeof models](root) : null
  if(pose) return {id,root,pose}
}

// Use the swimming pass so that a diving whale does not turn into a shoal
// or generate a shoreline. Only allocate the current event's models.
export function createPageant() {
  const scene=new THREE.Scene()
  const key=new THREE.DirectionalLight(), sky=new THREE.HemisphereLight()
  scene.add(key,sky)
  let current:ReturnType<typeof actor>
  let previous:Moment['id']|undefined
  return (event:Moment|undefined,boat:Point,light:Daylight)=>{
    if(previous!==event?.id) {
      current?.root.removeFromParent()
      current?.root.traverse(node=>{
        if(!(node instanceof THREE.Mesh)) return
        if(node instanceof THREE.InstancedMesh) node.dispose()
        node.geometry.dispose()
        node.material.dispose()
      })
      previous=event?.id
      current=event && actor(event.id)
    }
    if(!current || !event) return null
    light.illuminate(key,sky)
    const {x,z,age}=event
    if(!current.root.parent) scene.add(current.root)
    current.root.position.set(x,0,z)
    current.pose(age,strength(event,light.phases.z),{x:boat.x-x,z:boat.z-z},light)
    return scene
  }
}
