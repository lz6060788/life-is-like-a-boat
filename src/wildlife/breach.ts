import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Point } from '../archipelago.ts'
import { motes } from '../wonders/model.ts'
import { humpback } from './whale.ts'

const {sin,cos,PI,hypot}=Math
// Two different arcs on opposite sides of the group. The third whale
// stays with the pod, blows, then lifts its flukes as the others dive.
const adult={x:-8,z:-11,size:.89,heading:.19,speed:4.16,peak:8.5,rise:4.05,roll:1.9}
const calf={x:13,z:.7,size:.53,heading:1.22,speed:4.7,peak:12.3,rise:1.68,roll:-.67}
const escort={x:-9,z:9.4,size:.78,heading:-.08,speed:2.33,peak:10.8}
const jumpers=[adult,calf]
const pod=[adult,calf,escort] as const
type Track=typeof pod[number]

function position(a:Track,t:number,lead=0) {
  const u=t-a.peak
  // Ease out of the sprint once submerged, without stopping at the apex.
  const d=lead+a.speed*(a===escort ? u : .56*u+1.1*Math.tanh(u/2.5))
  return {x:a.x+cos(a.heading)*d,z:a.z-sin(a.heading)*d}
}
function clearance(a:Track,p:Point,hull:Point) {
  const dx=hull.x-p.x, dz=hull.z-p.z
  const along=dx*cos(a.heading)-dz*sin(a.heading)
  const across=dz*cos(a.heading)+dx*sin(a.heading)
  const gap=hypot(Math.max(0,Math.abs(along)-8.8*a.size),across)
  return smooth(3.8,8.1,gap)
}

function crossing(a:Track,u:number,lead:number,power:number,blow=false) {
  const start=a.peak+u
  return {...position(a,start,lead),start,power,a,blow}
}
const splashes=[
  crossing(adult,-1.24,1.25,.73),crossing(adult,.68,2.1,1.26),
  crossing(calf,-.86,.77,.47),crossing(calf,.47,1.22,.79),
  crossing(escort,0,3.94,.39,true),crossing(escort,5.74,-5.95,.71),
]

// Both the airborne spray and the residual foam use the same contacts.
// No projected whale mesh. The water darkens softly under an airborne body.
export function breachWater() {
  const contacts=splashes.map(()=>new THREE.Vector4())
  const shadows=jumpers.map(()=>new THREE.Vector4())
  function update(t:number,hull:Point) {
    splashes.forEach(({x,z,power,start,a},i)=>{
      contacts[i].set(x,z,t-start,power*clearance(a,{x,z},hull))
    })
    jumpers.forEach((a,i)=>{
      const p=position(a,t)
      const airborne=smooth(1.17,0,Math.abs(t-a.peak))*clearance(a,p,hull)
      shadows[i].set(p.x,p.z,a.size,airborne)
    })
  }
  return {contacts,shadows,update}
}

function mist(root:THREE.Group,rand:()=>number) {
  const particles=splashes.flatMap((hit,index)=>{
    const count=hit.blow ? 182 : Math.floor(247*hit.power)
    return Array.from({length:count},(_,j)=>{
      const angle=rand()*2*PI
      const along=cos(angle), across=sin(angle)
      const speed=hit.blow ? rand()*1.25 : .53+rand()*2.94
      return {hit,along,across,speed,side:j%2?1:-1,seed:rand(),
        delay:rand()*(hit.blow?.85:.48),size:.035+rand()**2*.097,index}
    })
  })
  const spray=motes(particles.length,0xe0fbff,new THREE.OctahedronGeometry())
  root.add(spray.mesh)
  const color=new THREE.Color()
  for(const [i,p] of particles.entries()) {
    spray.mesh.setColorAt(i,color.setRGB(.48+.52*p.seed,.85+.15*p.seed,1))
  }
  return (t:number,hull:Point,fade:number)=>{
    const force=splashes.map(hit=>fade*clearance(hit.a,hit,hull))
    spray.animate(t,(o,i)=>{
      const {hit,along,across,speed,side,seed,delay,size,index}=particles[i]
      const {a,blow,start,power}=hit
      const age=t-start-delay
      const velocity=blow ? 7.2+seed*3 : (2.91+5.65*seed)*Math.sqrt(power)*(1-.65*delay)
      const life=velocity/4.9
      if(age<0 || age>life || !force[index]) {
        o.scale.setScalar(0)
        return
      }
      const drift=age*speed
      const dx=blow ? a.speed*delay+drift*along : (1.7+drift)*along*power*1.5+age*.85
      const dz=blow ? age*(side*.66+speed*across) : (1.24+drift)*across*power
      const h=age*(velocity-4.9*age)
      o.position.set(hit.x+cos(a.heading)*dx+sin(a.heading)*dz,
        h+(blow?.65:.035),hit.z-sin(a.heading)*dx+cos(a.heading)*dz)
      const r=size*force[index]*smooth(0,.11,age)*smooth(life,life*.63,age)*(blow?.68:1.31)
      o.scale.set(r,r*(1+.34*Math.abs(velocity-9.8*age)),r)
      o.rotation.set(.31*across,0,-.27*along)
    })
  }
}

// Water drains off the jaw first and the flukes last. Each bead retains
// some forward velocity, then falls independently of the rolling animal.
function runoff(root:THREE.Group,rand:()=>number) {
  const beads=jumpers.flatMap(a=>Array.from({length:Math.round(426*a.size)},(_,i)=>{
    const along=2*rand()-1, side=i%2?1:-1
    const start=a.peak-(.88+.58*along+rand()*.21)*(a===adult?1:.68)
    const origin=position(a,start,along*5.7*a.size)
    const forward=.5+rand()*2.95
    const spread=side*(.31+rand()*2.37)
    return {a,start,origin,side,
      vx:forward*cos(a.heading)+spread*sin(a.heading),
      vz:-forward*sin(a.heading)+spread*cos(a.heading),
      lift:(3.3+5.5*rand())*Math.sqrt(a.size),size:.019+.041*rand()}
  }))
  const drip=motes(beads.length,0xb7eaf4,new THREE.OctahedronGeometry())
  root.add(drip.mesh)
  return (t:number,hull:Point,fade:number)=>{
    drip.mesh.visible=t>adult.peak-1.8 && t<calf.peak+1.5
    if(!drip.mesh.visible) return
    drip.animate(t,(o,i)=>{
      const {a,start,origin,side,vx,vz,lift,size}=beads[i]
      const age=t-start, height=age*(lift-4.9*age)
      if(height<=0) {
        o.scale.setScalar(0)
        return
      }
      const offset=side*a.size*1.28
      o.position.set(origin.x+sin(a.heading)*offset+age*vx,height,origin.z+cos(a.heading)*offset+age*vz)
      const s=size*fade*smooth(.08,.54,height)*clearance(a,origin,hull)
      o.scale.set(s,s*(1+.31*Math.abs(lift-9.8*age)),s)
    })
  }
}

export function breach(root:THREE.Group) {
  const rand=randomFrom(313)
  const actors=pod.map((a,i)=>{
    const whale=humpback(rand)
    whale.mesh.scale.setScalar(a.size)
    whale.mesh.material.color.setHex([0xfff8ef,0xbfe2ff,0x94c1d2][i])
    root.add(whale.mesh)
    return whale
  })
  const spray=mist(root,rand)
  const drip=runoff(root,rand)
  return (t:number,fade:number,hull:Point)=>{
    actors.forEach(({mesh,swim},i)=>{
      const a=pod[i], p=position(a,t), u=t-a.peak
      const clear=clearance(a,p,hull)
      let y:number
      if ('rise' in a) {
        const high=a===adult
        const lift=high ? 1 : .72
        const turn=smooth(-1.66*lift,1.56*lift,u)
        const airborne=smooth(2.74*lift,1.32*lift,Math.abs(u))
        const pitch=(high?1.08:.77)*(1-2.01*turn)
        const roll=a.roll*smooth(-1.6*lift,.73*lift,u)*smooth(2.76*lift,1.01*lift,u)
        const glide=-3.58-.36*sin(1.4*t+i)-7*smooth(4.3,8.54,Math.abs(u))
          -(high?2.95:1.75)*smooth(.5,1.9,u)*smooth(5.8,3,u)
          -(high?4.2:0)*smooth(4,6.7,u)
        const arc=a.rise-4.9*u*u
        y=lerp(glide,Math.max(-8.2,arc),airborne)
        // A lateral roll for the adult and a low headfirst dive for the calf.
        swim(4.51+.81*clamp(u,-4,4))
        mesh.rotation.set(roll,a.heading,pitch*airborne-.12,'YZX')
      } else {
        swim(9.36+u*.81)
        y=-10+6.37*smooth(-8.4,-3.2,u)+2.85*smooth(-3.2,-.19,u)
          -2.57*smooth(1.56,4.97,u)-9.4*smooth(5,9.63,u)
        mesh.rotation.set(.13*sin(.75*t),a.heading,0,'YZX')
      }
      mesh.position.set(p.x,lerp(-14,Math.max(-14,y),fade*clear),p.z)
    })
    spray(t,hull,fade)
    drip(t,hull,fade)
  }
}
