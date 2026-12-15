import * as THREE from 'three'
import { lerp, randomFrom, smooth } from '../noise.ts'
import type { Place } from '../places.ts'
import { submergedY } from './banks.ts'

const { sin, cos, PI } = Math
const palettes = [
  [0x184d32,0x63a438,0xc5d852],
  [0x074736,0x2baa63,0x93e366],
  [0x603920,0xce7831,0xffd359],
  [0x093435,0x167860,0x6bcc82],
  [0x323d1a,0xa6a72b,0xffdd5a],
]

// Holdfast beds run along two edges of the shelf. Shoots grow to different
// levels in the water, leaving a winding lane of open sand between the beds.
// Each row gives the centre, radii, number of holdfasts and dominant colour.
const beds = [
  [-14,-6.9,2.4,1.7,5,3],[-9.2,-6.8,3.5,2.5,9,0],[-4.4,-8.6,2.8,2,7,4],
  [-11.8,-1.3,2.6,2.4,7,2],[-7.6,1.6,2.7,1.8,6,1],[-2.3,.85,2.7,1.7,6,3],
  [-.65,-4.9,2.3,2.1,6,1],[3.6,-1.1,3.1,1.8,8,0],[9,.32,3.3,2.3,9,4],
  [.28,5.49,2.6,2.1,8,0],[4.3,8.4,2.6,1.8,6,2],[9.5,6.3,2.8,2.5,7,1],
]

export function forest(place:Place) {
  const random = randomFrom(place.seed)
  const vertices:number[] = [], colors:number[] = [], indices:number[] = [], bend:number[] = []
  const dark = new THREE.Color(), body = new THREE.Color(), light = new THREE.Color()
  const tint = new THREE.Color()

  function node(x:number,y:number,z:number,flex:number,shade:number) {
    vertices.push(x,submergedY(y),z)
    colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
    bend.push(flex)
  }

  // All blades share a ribbed cross section. The two margins roll out of
  // phase so the highlights travel alternately along either side of a blade.
  function blade(x:number,y:number,z:number,angle:number,len:number,w:number,base:number) {
    const dx=cos(angle), dz=sin(angle)
    const phase=random()*2*PI, lift=.23+.29*random()
    const twist=.55+random()*.88, curl=len*(.065+.077*random())
    const steps=len>2.8 ? 16 : 9
    for(let i=0;i<=steps;i++) {
      const u=i/steps, n=bend.length
      const ripple=phase+u*PI*(1.82+twist)
      const offset=sin(ripple)*curl*u
      const px=x+len*u*dx-dz*offset
      const pz=z+len*u*dz+dx*offset
      const py=y+lift*sin(PI*.81*u)+.14*u*sin(ripple+.62)-.15*u*u
      const breadth=w*(.052+.99*sin(PI*u)**.61)*(.94+.16*cos(1.82*ripple))
      const roll=twist*sin(ripple+.31)
      const flex=base+(.5+.15*len)*u
      tint.copy(dark).lerp(body,smooth(0,.47,u)).lerp(light,.21+.68*u*u)
      for(const side of [-1,0,1]) {
        const d=breadth*side*(.51+.49*cos(roll))
        const h=side ? .47*side*breadth*sin(roll)+.06*sin(ripple*2+side) : .17*breadth
        const shade=side ? .65+.28*side*cos(ripple+.22) : 1.24+.23*sin(ripple)
        node(px-dz*d,Math.min(-.39,py+h),pz+dx*d,flex,shade)
      }
      if(i) indices.push(n-3,n-2,n,n-2,n+1,n,n-2,n-1,n+1,n-1,n+2,n+1)
    }
  }

  // A pear-shaped gas bladder carries the whole fan. Joined vertices share
  // the same current displacement so the crowns stay attached to the stalks.
  function bladder(x:number,y:number,z:number,r:number,flex:number) {
    tint.copy(body).lerp(light,.61)
    const start=bend.length
    for(const [h,w,shade] of [[-1.6,.18,.22],[-.24,1,.61],[.55,.89,1],[1,.14,1.31]]) {
      const n=bend.length
      for(let i=0;i<7;i++) {
        const a=i*PI*2/7
        node(x+cos(a)*w*r,y+h*r,z+sin(a)*w*r,flex,shade)
        const j=(i+1)%7
        if(n>start) indices.push(n+i-7,n+i,n+j-7,n+i,n+j,n+j-7)
      }
    }
  }

  for(const [cx,cz,rx,rz,count,palette] of beds) {
    for(let i=0;i<count;i++) {
      const a=2.4*i+.34*random(), d=Math.sqrt(i/count)
      const x=cx+rx*cos(a)*d, z=cz+rz*sin(a)*d
      const floor=place.height(x,z)
      if(floor < -8.7) continue
      const tall=i<3 || (i%2===0 && random()<.5)
      const strength=tall ? 1 : .53+.35*random()
      const level=tall ? -.81-.46*random() : -1.48-1.1*random()
      const flow=.35+.42*sin(.37*x-.42*z)+.19*cos(1.23*z)
      const reach=strength*(.87+random())
      const dx=reach*cos(flow), dz=reach*sin(flow)
      const [lo,mid,hi] = palettes[random()<.74 ? palette : Math.floor(random()*palettes.length)]
      dark.setHex(lo)
      body.setHex(mid)
      light.setHex(hi)

      // The stipes rise from the bed and lean downstream into the surface current.
      let last=0
      for(let j=0;j<=7;j++) {
        const v=j/7, n=bend.length
        const u=v*v*(1.66-.66*v)
        const sway=.27*sin(2*PI*v)
        const px=x+u*dx-sway*dz, pz=z+u*dz+sway*dx, py=lerp(floor-.09,level,v)
        tint.copy(dark).lerp(body,.62*v)
        for(const s of [-1,1]) node(px-.063*s*dz,py,pz+.063*s*dx,v*strength,.84+.23*s)
        if(j) indices.push(last,last+1,n,last+1,n+1,n)
        last=n
        if(j===3 || j===5) {
          const dir=flow+(j===3 ? 1 : -1)*(.58+random()*.86)
          blade(px,py,pz,dir,1.4+random()*.93,.19+.13*random(),v*strength)
        }
      }
      const width=(.31+.22*random())*strength
      const blades=tall ? 6 : 4
      const length=(3.1+2.31*random())*strength
      bladder(x+dx,level,z+dz,.19*strength,strength)
      for(let k=0;k<blades;k++) {
        const fan=k/(blades-1)-.5
        const dir=flow+fan*1.47+.12*sin(k*3.71)
        const len=length*(.96-.66*fan*fan+.28*(random()-.5))
        blade(x+dx,level,z+dz,dir,len,width*(.73+.37*random()),strength)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('kelpFlex',new THREE.Float32BufferAttribute(bend,1))
  geometry.setIndex(indices)
  // Flat shading derives the actual normals after the GPU bends the leaves.
  const up=new Int8Array(vertices.length)
  for(let i=1;i<up.length;i+=3) up[i]=1
  geometry.setAttribute('normal',new THREE.BufferAttribute(up,3))
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),place.radius)
  const material=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,flatShading:true})
  const time={ value:0 }
  material.onBeforeCompile=shader=>{
    shader.uniforms.kelpTime=time
    shader.vertexShader='attribute float kelpFlex; uniform float kelpTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float current = kelpTime*.91 - .45*position.x + .34*position.z - kelpFlex*.68;
      transformed.x += kelpFlex*(.27*sin(current)+.085*sin(1.8*current));
      transformed.z += kelpFlex*(.32*cos(.81*current)+.1*sin(1.47*current));
      transformed.y += kelpFlex*.033*sin(1.7*current);`,
    )
  }
  const canopy=new THREE.Mesh(geometry,material)
  canopy.userData.update=(t:number)=>{time.value=t}
  return canopy
}
