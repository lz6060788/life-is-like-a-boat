import * as THREE from 'three'
import { breach } from './breach.ts'
import { baitball } from './baitball.ts'
import { ternShape } from './terns.ts'
import { phantom } from './phantom.ts'
import { smooth } from '../noise.ts'
import { motes } from '../wonders/model.ts'
import { strength, type Moment } from '../events.ts'
import type { Daylight } from '../daylight.ts'
import type { Point } from '../archipelago.ts'

const {sin,cos}=Math
type Pose=(age:number,fade:number,hull:Point,light:Daylight)=>void

// Sample by local age, not frame count. A map visit can interrupt a pass at
// any time and resume the exact same pose without simulating skipped frames.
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
