import * as THREE from 'three'
import type { Island } from './archipelago.ts'
import { randomFrom } from './noise.ts'

const V = THREE.Vector3
const { sin, cos, PI } = Math
const turn = PI / 6
const chalk = 0xead9b7, joint = 0x8d7861, gold = 0xe6af5a, jade = 0x287b78

export function createRuins(isle: Island): THREE.Group {
  const random = randomFrom(isle.seed ^ 0x39291)
  const jitter = (r: number) => r * (random() * 2 - 1)
  const stone = () => [0xdacaaa,0xdac4a1,0xe4d0ae,0xc7bda7][Math.floor(random()*4)]
  const positions: number[] = [], colors: number[] = []
  const color = new THREE.Color()
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tint: number, light = 1) {
    positions.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z)
    color.setHex(tint).multiplyScalar(light)
    for (let i=0; i<3; i++) colors.push(color.r,color.g,color.b)
  }

  // The top edge can be fractured while the foot still sits on a level bed.
  function cut(rim: THREE.Vector3[], bottom: number, tint: number, bevel = .046) {
    const middle = rim.reduce((p,q) => p.add(q),new V()).divideScalar(rim.length)
    const foot = rim.map(p => new V(p.x,bottom,p.z))
    const edge = rim.map(p => new V(p.x,p.y-bevel,p.z))
    const lip = rim.map(p => p.clone().lerp(middle,bevel / p.distanceTo(middle)))
    for (let i=0; i<rim.length; i++) {
      const j = (i+1)%rim.length
      const shade = .86+jitter(.09)
      face(foot[i],edge[i],edge[j],tint,shade)
      face(foot[i],edge[j],foot[j],tint,shade)
      face(edge[i],lip[i],lip[j],tint)
      face(edge[i],lip[j],edge[j],tint)
      face(lip[i],middle,lip[j],tint,1+jitter(.046))
      if (i>0 && j) face(foot[0],foot[i],foot[j],tint,.66)
    }
  }
  function block(p: THREE.Vector3, width: number, depth: number, h: number, tint: number, a=0) {
    cut([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => {
      const x = i*width*.5, z = j*depth*.5
      return new V(p.x+x*cos(a)-z*sin(a),p.y,p.z+x*sin(a)+z*cos(a))
    }),p.y-h,tint)
  }
  function drum(p: THREE.Vector3, r: number, h: number, tint: number, broken=false) {
    const n = r > 1 ? 24 : 10
    const phase = random()*turn
    cut(Array.from({length:n},(_,i) => {
      const a = 2*PI*i/n
      const chip = broken ? .25*sin(a+phase)+jitter(.14) : 0
      return new V(p.x+r*sin(a),p.y+chip,p.z-r*cos(a))
    }),p.y-h,tint,Math.min(.04,h*.23))
  }
  const floor = isle.height(0,-.5)+1.26
  const ring = (a: number, r: number, h: number) => new V(r*sin(a),floor+h,-.5-r*cos(a))
  function sector(a: number, b: number, r: number, inner: number, h: number, depth: number, tint: number) {
    cut([ring(a,r,h),ring(b,r,h),ring(b,inner,h),ring(a,inner,h)],floor+h-depth,tint)
  }

  // Two courses of individual wedge stones laid over a darker core.
  drum(ring(0,0,-.57),5.36,2,joint)
  drum(ring(0,0,-.11),4.87,.49,joint)
  for (let i=0; i<24; i++) {
    const a = i*turn/2
    sector(a+.003,a+turn/2-.003,5.54+jitter(.07),4.74,-.35+jitter(.05),.58,stone())
    sector(a+.003,a+turn/2-.003,5.02+jitter(.04),2.3,jitter(.024),.39,stone())
  }
  // Inlaid compass rose, with longer cardinal points and a bronze boss.
  drum(ring(0,0,.051),2.42,.2,chalk)
  drum(ring(0,0,.086),2.19,.06,jade)
  for (let i=0; i<8; i++) {
    const a = i*PI/4
    const tip = ring(a,i%2 ? 1.42 : 2.05,.11)
    const hub = ring(a,0,.11)
    face(tip,hub,ring(a+.39,.69,.11),chalk)
    face(tip,ring(a-.39,.69,.11),hub,gold)
    sector(a+.29,a+.49,1.96,1.77,.11,.058,0x76bfb0)
  }
  drum(ring(0,0,.19),.36,.11,gold)

  // Staggered seams in the approach stairs. Each block reaches the hillside.
  const landing = isle.height(0,7.13)+.1
  for (let i=0; i<7; i++) {
    const z = 4.63+.42*i, y = floor+(landing-floor)*(i+1)/7
    const split = i%2 ? .54 : -.54
    for (const s of [-1,1]) {
      const x = (split+s*1.62)/2
      block(new V(x,y+jitter(.01),z),1.61-s*split,.44,y-isle.height(x,z)+.54,stone())
    }
  }

  // Ivy trails down over the cornices. Flower clusters share the same batch.
  function tuft(p: THREE.Vector3, r: number, tint: number) {
    const top = new V(p.x,p.y+r*.84,p.z), base = new V(p.x,p.y-r*.6,p.z)
    const leaves = Array.from({length:5},(_,i) => {
      const a = i*2*PI/5
      return new V(p.x+r*cos(a),p.y+jitter(r*.24),p.z+r*sin(a))
    })
    for (let i=0; i<5; i++) {
      const next = leaves[(i+1)%5]
      face(leaves[i],top,next,tint,1+jitter(.17))
      face(next,base,leaves[i],tint,.68)
    }
  }
  function ivy(p: THREE.Vector3, drop: number) {
    for (let i=0; i<12; i++) {
      const shoot = new V(p.x+jitter(.48),p.y+jitter(.08),p.z+jitter(.29))
      const r = .2+random()*.26
      tuft(shoot,r,i%3 ? 0x567c37 : 0x81a243)
      if (i%3===0) for (let j=0; j<4; j++) {
        tuft(new V(shoot.x+jitter(r*.6),shoot.y+r*.64,shoot.z+jitter(r*.59)),.108,j%2 ? 0xff8d82 : 0xd54768)
      }
    }
    for (let i=-1; i<=1; i++) {
      const length = drop*(.66+jitter(.33))
      for (let d=0; d<length; d+=.105) {
        const x = p.x+i*.21+.067*sin(d*6)+jitter(.032)
        tuft(new V(x,p.y-d,p.z+.21+jitter(.04)),.18-.08*d/length,d%1>.62 ? 0x83a949 : 0x477541)
      }
    }
  }

  // Only two runs of lintel survive. Lower stumps keep the southern view open.
  const pillars = [1,5,5,5,2,5,5,3,1]
  for (let i=0; i<pillars.length; i++) {
    const a = (i-4)*turn, count = pillars[i]
    block(ring(a,4.12,.26),1.29,1.26,.31,stone(),a)
    drum(ring(a,4.12,.44),.58,.19,chalk)
    for (let j=1; j<=count; j++) {
      drum(ring(a,4.12,.44+.81*j),.48-.016*j,.81,stone(),j===count && count<5)
    }
    if (count===5) {
      drum(ring(a,4.12,4.65),.54,.18,chalk)
      block(ring(a,4.12,4.9),1.18,1.18,.26,stone(),a)
      if (pillars[i+1]===5) {
        sector(a,a+turn,4.63,3.61,5.36,.47,stone())
        sector(a,a+turn,4.74,3.5,5.53,.18,chalk)
        ivy(ring(a+turn*.6,3.47,5.53),1.52+random()*.94)
      }
    } else ivy(ring(a,4.12,.44+.81*count),.99)
  }
  for (const a of [-2.35,-1.43,.63,2.22,2.61]) {
    for (let i=0; i<6; i++) {
      const p = ring(a+jitter(.16),5.99+random()*.84,0)
      p.y = isle.height(p.x,p.z)
      const h = .2+random()*.66
      block(new V(p.x,p.y+h,p.z),.48+random()*.84,.59,h+.38,stone(),a+jitter(.58))
      if (i%3===0) ivy(new V(p.x,p.y+h,p.z),h)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}))
  mesh.castShadow = mesh.receiveShadow = true
  return new THREE.Group().add(mesh)
}
