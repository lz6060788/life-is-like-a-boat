import * as THREE from 'three'
import { randomFrom, smooth } from '../noise.ts'
import type { Place } from '../places.ts'
import { submergedY } from './banks.ts'
import { motes } from './model.ts'

const { sin, cos, PI } = Math
const ivory = 0xfff3cb, chalk = 0xfffae5, ochre = 0xd7be8d
// Longitudinal distance, lateral offset, height above the silt, half-width, half-depth.
type Section = [number, number, number, number, number?]

function axis(u:number, v:number) {
  const bend = .86*sin(.225*(u+9)) + 1.73*smooth(4,14,u)*sin(.325*(u-4))
  return { x:.954*u-.303*v, z:.303*u+.954*v+bend }
}

function ossuary(place:Place) {
  const random = randomFrom(place.seed)
  const vertices:number[] = [], colors:number[] = [], faces:number[] = []
  const shadows:number[] = [], shade:number[] = [], strips:number[] = []
  const tint = new THREE.Color()

  // Sweep irregular elliptical cross-sections. A second, feathered strip hugs
  // the bottom, so even the broken ends and tilted bones have contact shadows.
  function bone(path:Section[], hex=ivory, sides=8) {
    const base = vertices.length/3
    const cast = path.some(p=>p[3]>.2)
    const points = path.map(([u,v])=>axis(u,v))
    tint.setHex(hex)
    for(let i=0;i<path.length;i++) {
      const [,,h,w,r=w] = path[i]
      const {x,z} = points[i], a = points[i-1] ?? points[i], b = points[i+1] ?? points[i]
      const len = Math.hypot(b.x-a.x,b.z-a.z)
      const dx = len ? (a.z-b.z)/len : 1, dz = len ? (b.x-a.x)/len : 0
      const slope = Math.atan2((path[i+1] ?? path[i])[2]-(path[i-1] ?? path[i])[2],len)
      const y = place.height(x,z)+h
      const stain = .88+.16*random()
      for(let j=0;j<sides;j++) {
        const angle = j*2*PI/sides
        const offset = w*cos(angle)*(.94+.12*random())
        const light = stain*(.49+.61*Math.max(0,sin(angle)))
        const height = r*sin(angle), back = sin(slope)*height
        vertices.push(x+dx*offset-dz*back,submergedY(Math.min(-.56,y+cos(slope)*height)),z+dz*offset+dx*back)
        colors.push(tint.r*light,tint.g*light,tint.b*light)
        if(i) {
          const k = base+i*sides+j, l = base+i*sides+(j+1)%sides
          faces.push(k-sides,k,l-sides,k,l,l-sides)
        }
      }
      if(cast) {
        for(const j of [-1,0,1]) {
          const d = j*(w*1.63+.21)
          const sx = x+d*dx-.11*h, sz = z+d*dz+.16*h
          shadows.push(sx,submergedY(place.height(sx,sz)+.085),sz)
          shade.push(.014,.016,.017,j ? 0 : .67)
        }
        const k = shadows.length/3-3
        if(i) strips.push(k-3,k,k-2,k,k+1,k-2,k-2,k+1,k-1,k+1,k+2,k-1)
      }
    }
    const end = base+(path.length-1)*sides
    for(let j=1;j<sides-1;j++) faces.push(base,base+j,base+j+1,end,end+j+1,end+j)
  }

  function mesh() {
    const g = new THREE.BufferGeometry(), ao = new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    g.setIndex(faces)
    g.computeVertexNormals()
    const bones = new THREE.Mesh(g,new THREE.MeshLambertMaterial({
      vertexColors:true, flatShading:true, side:THREE.DoubleSide,
    }))
    bones.receiveShadow = true
    ao.setAttribute('position',new THREE.Float32BufferAttribute(shadows,3))
    ao.setAttribute('color',new THREE.Float32BufferAttribute(shade,4))
    ao.setIndex(strips)
    const contact = new THREE.Mesh(ao,new THREE.MeshBasicMaterial({
      vertexColors:true, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    }))
    return [bones,contact]
  }
  return { bone, mesh }
}

type Bone = ReturnType<typeof ossuary>['bone']

function skull(bone:Bone) {
  // Occipital shield, paired maxillae, nasal trough and open temporal fossae.
  bone([[-13.8,0,1,.24],[-12.7,0,1.31,1.03,.67],[-11.45,0,1.42,1.38,.99],
    [-10.42,0,1.22,1.66,1.14],[-9.68,0,1.24,1.23,.7],[-9.4,0,1.38,.57,.45]],ivory,12)
  bone([[-21.95,0,.59,.07],[-18.6,0,.91,.24],[-15,0,1.25,.45],
    [-13.36,0,1.52,.4],[-12.45,0,1.82,.2]],0x9a805f)
  for(const s of [-1,1]) {
    bone([[-22.05,.09*s,.65,.084],[-20.9,.32*s,.87,.27,.34],
      [-18.65,.66*s,1.07,.49,.51],[-16.43,1.02*s,1.16,.78,.55],
      [-14.44,1.29*s,1.23,1.02,.64],[-13.44,1.66*s,1.11,1.36,.81],
      [-12.87,1.91*s,.94,1.2,.79],[-12.44,2.48*s,.81,.44,.58]],ivory,10)
    bone([[-20.94,.25*s,1.07,.08],[-18.17,.37*s,1.55,.16],
      [-15.14,.57*s,1.84,.22],[-13.57,.61*s,1.97,.34],[-12.44,.46*s,2.07,.28],
      [-11.19,.18*s,2.29,.17],[-10.1,.09*s,2.17,.09]],chalk)
    bone([[-13.29,2.5*s,1.31,.45],[-12.65,3.08*s,1.41,.34],[-11.82,3.19*s,1.2,.17],
      [-11.01,2.95*s,1.02,.26],[-10.31,2.34*s,1.18,.52],
      [-10.19,1.46*s,1.39,.52],[-10.86,.9*s,1.73,.53]],chalk)
    bone([[-12.8,1.52*s,1.48,.38],[-12.42,1.24*s,1.84,.3],
      [-11.28,.82*s,1.94,.34],[-10.77,.27*s,2.13,.35]])

    // The detached lower jaw halves have settled at different angles.
    const drift = s>0 ? .52 : -.19
    bone([[-22.53,(.57+drift)*s,.44,.21],[-21.83,(1.44+drift)*s,.59,.27],
      [-20.29,(2.67+drift)*s,.78,.33,.45],[-18.1,(3.63+drift)*s,.91,.36,.53],
      [-16.07,(4.07+drift)*s,1.09,.41,.68],[-13.26,(4.27+drift)*s,1.12,.49,.76],
      [-11.89,(4.11+drift)*s,1.04,.58,.93],[-10.87,(3.69+drift)*s,.87,.43,.56],
      [-10.24,(3.29+drift)*s,.88,.64,.77],[-9.97,(3.12+drift)*s,.76,.45,.48]],ivory,10)
  }
}

function backbone(bone:Bone, rand:()=>number) {
  for(let i=0;i<44;i++) {
    const u = -9.11+.85*i-.0028*i*i
    const tail = smooth(12,44,i)
    const w = .61+.09*sin(i*.19)-.54*tail
    const length = (.85-.0056*i)*.426
    const v = (.16+.48*tail)*(rand()-.5)
    const h = 1.39-1.06*tail+.14*sin(.46*i)
    bone([[u-length,v,h,w*.92],[u-.7*length,v,h,w],[u,v,h,w*.77],
      [u+.76*length,v,h,w],[u+length,v,h,w*.92]],ivory)
    // Neural spines are canted slightly towards one side. The transverse
    // processes remain visible after the ribs stop, then taper into the tail.
    if(i<36 && i!==17 && i!==26) {
      bone([[u-.19,v,h+w*.48,w*.48],[u+.09,v+.09,h+w*1.19,w*.41],
        [u+.27,v+.33*w,h+w*1.72,w*.23],[u+.36,v+.46*w,h+w*1.87,w*.2]],chalk,6)
    }
    if(i<12 || i>34) continue
    for(const s of [-1,1]) {
      if((i===22 || i===16) && s===1) continue
      const reach = w*(2.7+.48*rand())
      bone([[u-.11,v,h,w*.43],[u+.04,v+s*w,h+.14,w*.39],
        [u+.31,v+s*reach*.84,h+.07,w*.28],[u+.37,v+s*reach,h-.04,w*.19]],ivory,6)
    }
  }

  for(const s of [-1,1]) {
    for(let i=0;i<13;i++) {
      if((s<0 && i===4) || (s>0 && i===10)) continue
      const u = -9.11+.85*i-.0028*i*i
      const sweep = .72+i*.19+.25*rand()-.9*smooth(8,13,i)
      const r = (2.21+2.24*sin(.56+.235*i)+.26*rand())*s
      const w = .249-.006*i
      const rib:Section[] = [[u-.09,.4*s,1.44,w*1.23],[u+.12,.34*r,1.81,w],
        [u+.26*sweep,.58*r,2.09,w*.87],[u+.42*sweep,.8*r,2.17,w*.87],
        [u+.65*sweep,.945*r,1.88,w*.78],[u+.85*sweep,r,1.37,w*.76],
        [u+1.06*sweep,.977*r,.85,w*.66],[u+1.21*sweep,.91*r,.54,w*.57],
        [u+1.35*sweep,.78*r,.21,w*.48]]
      if((s<0 && i===8) || (s>0 && i===3)) rib.length=4
      if(i===11 || (s<0 && i===1)) rib.length=6
      bone(rib,i%5===1 ? 0xf4dfb5 : chalk)
    }
  }
}

function flipper(bone:Bone, s:number) {
  const shift = s>0 ? .75 : -.48
  const q = (u:number,v:number,h:number,w:number,r?:number):Section =>
    [u+shift*(v-3)*.42,s*v,h,w,r]
  // Fan-like scapula, humerus and paired forearm bones spread into five digits.
  bone([q(-8.8,3.68,.78,.34),q(-8.16,3.99,.98,.61,.43),q(-7.52,4.13,.77,1.08,.31),
    q(-6.78,4.41,.58,1.32,.29),q(-6.37,4.54,.37,.69,.17)],ochre)
  bone([q(-8.74,3.89,.96,.25),q(-7.81,4.04,1.16,.23),q(-6.65,4.38,.86,.12)])
  bone([q(-8.71,3.79,.85,.44),q(-8.91,4.14,.96,.59),q(-8.89,4.89,.74,.35),
    q(-8.79,5.46,.69,.54),q(-8.63,5.71,.64,.47)])
  for(const d of [-1,1]) {
    bone([q(-8.57+d*.29,5.89,.61,.24),q(-8.31+d*.35,6.27,.72,.2),
      q(-7.64+d*.42,6.89,.68,.15),q(-7.38+d*.34,7.18,.56,.29)])
  }
  for(let digit=0;digit<5;digit++) {
    const n = [3,5,6,5,3][digit]
    const path = (j:number,w:number) => q(
      -7.79+digit*.28+j*(.27+digit*.062)+.02*j*j,
      7.61-.19*digit+j*(.46-.088*digit)-.023*j*j,
      .68+.14*sin(j*.71+digit),w)
    for(let j=0;j<n;j++) {
      const w = .156-.087*j/n
      bone([path(j,w),path(j+.39,.72*w),path(j+.82,.94*w)],ivory,6)
    }
  }
}

function garden(bone:Bone, rand:()=>number) {
  // Patches of branching coral and encrusting sponges leave negative space
  // around the skull and along the arch of the rib cage.
  for(const [u,v,r] of [[-17,-4.4,1.1],[-10.87,3.8,.9],[-6.2,-5.46,1.3],
    [-3.7,5.31,.84],[3.35,-3.23,.62],[6.36,2.76,1.28],[15.5,-1.66,.85],[19.1,1.3,.6]]) {
    for(let i=0;i<12;i++) {
      const a = i*2.4, d = Math.sqrt(i)*r*.56
      const x = u+d*cos(a), z = v+d*sin(a), size = r*(.33+.48*rand())
      const rock = [0x334950,0x616961,0x63656e,0x415954][i%4]
      bone([[x-size,z,.02,.32*size],[x-.14*size,z,.14,size,size*.82],
        [x+size*.75,z+.2,.04,size*.62,size*.44]],rock,6)
      if(i%2) continue
      const color = [0xff744d,0xffbc50,0xdb4679,0xc785ca][Math.floor(rand()*4)]
      for(let branch=-2;branch<=2;branch++) {
        const spread = r*branch*.34, h = size+.62+r*(.56+rand()*.59)
        const bud = (f:number,y:number,w:number):Section =>
          [x+spread*f*cos(a),z+spread*f*sin(a),y,w]
        bone([[x,z,.22,.15],bud(.25,h*.55,.134),bud(.85,h*.8,.109),
          bud(.97,h,.071)],color,5)
      }
    }
  }
  for(const [u,v] of [[-5,5.7],[.8,-5.1],[3.6,3.8],[8.9,3.3],[16,-1.56],[19.3,2.3]]) {
    for(let i=0;i<4;i++) {
      const x = u+rand()*2, z = v+rand()*1.5
      const a = rand()*PI, w = .091+rand()*.11, l = .32+rand()**2*1.21
      bone([[x,z,.12,w],[x+l*.51*cos(a),z+l*.48*sin(a),.39,w*1.21],
        [x+l*cos(a+.24),z+l*sin(a+.24),.29,w*.63]],i%3 ? ochre : ivory,6)
    }
  }
}

function anthias() {
  // Forked tails and contrasting flanks read even against pale ribs.
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    .97,0,0, .25,.48,0, .25,0,.33, .25,-.34,0, .25,0,-.33,
    -.75,0,0, -1.17,.4,.18, -.99,0,0, -1.17,-.35,-.18,
  ],3))
  g.setAttribute('color',new THREE.Float32BufferAttribute([
    1,.84,.31, 1,.18,.01, .37,.064,0, 1,.83,.51, .37,.064,0,
    1,.37,.032, 1,.9,.51, .97,.32,.02, 1,.83,.31,
  ],3))
  g.setIndex([0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4,5,6,7,5,7,8])
  const fish = motes(32,0xffffff,g)
  fish.mesh.material.vertexColors = true
  fish.mesh.material.side = THREE.DoubleSide
  return fish
}

export function whalefall(place:Place):THREE.Group {
  const group = new THREE.Group(), { bone,mesh } = ossuary(place)
  const rand = randomFrom(place.seed+326)
  skull(bone)
  backbone(bone,rand)
  flipper(bone,-1)
  flipper(bone,1)
  garden(bone,rand)
  group.add(...mesh())
  const fish = anthias()
  group.add(fish.mesh)
  group.userData.update = (t:number,night:number)=>{
    fish.mesh.material.color.setScalar(1-.76*night)
    fish.animate(t,(o,i,time)=>{
      const a = time*.31+.54*sin(i*3.7)+i%2*PI
      const r = 6.1+1.2*sin(i*6.7)
      const x = (i%2 ? -8 : 5)+r*cos(a), z = x*.31+r*.63*sin(a)+.66*cos(2*i)
      o.position.set(x,submergedY(-.47+.13*sin(i+time*2)),z)
      o.rotation.y = Math.atan2(.31*sin(a)-.63*cos(a),-sin(a))+.19*sin(i+time*10)
      o.scale.setScalar(.27+.036*cos(i))
    })
  }
  group.userData.update(0,0)
  return group
}
