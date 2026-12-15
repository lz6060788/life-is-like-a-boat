import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { submergedY } from './banks.ts'
import { V } from './model.ts'

const { sin,cos }=Math

// From the shaded base, through the body of the prism, to the cut faces
// and the narrow internal reflections along the edges.
const minerals=[
  [0x18094a,0x6916c6,0xa84aff,0xe987ff,0xffcaff,0xfaf7ff],
  [0x080e51,0x1d39c2,0x586aff,0x71aeff,0x8cffff,0xf0ffff],
  [0x330a62,0x8812be,0xd149ff,0xff83ff,0xffaff8,0xffedff],
  [0x100958,0x4525b6,0x8058ff,0xab97ff,0xbfd7ff,0xf7ffff],
  [0x021b50,0x1145aa,0x238cff,0x27bef9,0x68fffa,0xe1ffff],
].map(row=>row.map(hex=>new THREE.Color(hex)))
const basalt=[0x090b24,0x171635,0x312456,0x3d336d,0x21457d].map(hex=>new THREE.Color(hex))

export function crystalReef(place:Place) {
  const rand=randomFrom(place.seed)
  const vertices:number[]=[], colors:number[]=[]
  function vertex(p:THREE.Vector3,c:THREE.Color) {
    vertices.push(p.x,p.y,p.z)
    colors.push(c.r,c.g,c.b)
  }
  // Bake the irregular dark matrix into the same vertex buffer as the prisms.
  function rock(x:number,z:number,r:number,h:number,angle:number) {
    const rim:THREE.Vector3[]=[], base:THREE.Vector3[]=[]
    const peak=new V(x+.14*r,submergedY(place.height(x,z)+h),z-.1*r)
    for(let i=0;i<7;i++) {
      const a=angle+i*Math.PI*2/7
      const u=x+cos(a)*r, v=z+sin(a)*r*.82
      const bed=place.height(u,v)
      rim.push(new V(u,submergedY(bed+h*(.45+.16*cos(a*3))),v))
      base.push(new V(x+(u-x)*1.19,submergedY(bed-.46),z+(v-z)*1.19))
    }
    for(let i=0;i<7;i++) {
      const j=(i+1)%7, c=basalt[1+i%4]
      vertex(rim[i],c); vertex(rim[j],c); vertex(peak,basalt[3])
      vertex(base[i],basalt[0]); vertex(base[j],basalt[0]); vertex(rim[i],basalt[1])
      vertex(rim[i],basalt[1]); vertex(rim[j],c); vertex(base[j],basalt[0])
    }
  }
  // Growth direction is specified in plan. A leaning crystal exposes its
  // long facets to the camera even after the sea compresses vertical relief.
  function prism(x:number,z:number,tx:number,tz:number,r:number,y:number,kind:number) {
    const palette=minerals[kind]
    const dx=tx-x,dz=tz-z, len=Math.hypot(dx,dz)
    const base=place.height(x,z)-.16
    const side=rand()<.5?-r:r
    const tip=new V(tx,submergedY(y),tz)
    const cut=.56+.17*rand()
    function point(t:number,w:number,h:number) {
      return new V(x+t*dx-w*side*dz/len,submergedY(h),z+t*dz+w*side*dx/len)
    }
    // A broken hexagonal cross-section. The paired vertices on the ridges
    // form real bevels, which stay attached to the facets under refraction.
    const section=[
      [-1,.48,-.06],[-.93,.41,-.04],[-.39,.065,.08],[-.31,.025,.085],
      [.24,0,.015],[.29,.02,.01],[.86,.44,-.08],[1,.57,-.09],
    ]
    const layer=(t:number,w:number,h:number,skew:number)=>section.map(([s,v,offset])=>
      point(t+skew*offset,w*s,h-v*Math.min(1.15,r*.77)))
    const start=layer(0,.63,base,0)
    const foot=layer(.178,.86,y+.22*(base-y),.33)
    const shoulder=layer(cut,1,y-.11,1)
    const underside=point(cut-.08,.04,y-.32-Math.min(r*1.36,1.85))
    const tones=[3,1,4,2,4,1,0]
    const cuts=[4,3,5,4,5,2,1]
    function tri(l:THREE.Vector3,m:THREE.Vector3,n:THREE.Vector3,A:number,B:number,C:number) {
      vertex(l,palette[A]); vertex(m,palette[B]); vertex(n,palette[C])
    }
    for(let i=0;i<section.length-1;i++) {
      const t=tones[i], c=cuts[i]
      const a=start[i],b=start[i+1],u=foot[i],v=foot[i+1],p=shoulder[i],q=shoulder[i+1]
      tri(a,b,u,0,0,Math.max(t-1,0))
      tri(b,v,u,0,t,Math.max(t-1,0))
      if(r>.63 && (i===1 || i===3 || i===5)) {
        // Offset diagonal cleavage planes catch different parts of the light.
        const l=u.clone().lerp(p,.33+.28*rand()), m=v.clone().lerp(q,.14+.72*rand())
        tri(u,v,l,0,t,t+1)
        tri(l,v,m,t+1,t,c)
        tri(l,m,p,t,t-1,t)
        tri(p,m,q,t,t-1,t+1)
      } else {
        tri(u,v,p,Math.max(t-1,0),t,t)
        tri(p,v,q,t,t,Math.min(t+1,5))
      }
      tri(p,q,tip,c,Math.max(c-1,0),Math.min(5,c+1))
      if(i===0||i===section.length-2) {
        const j=i===0?0:i+1
        tri(start[j],foot[j],underside,0,1,0)
        tri(foot[j],shoulder[j],underside,1,2,0)
        tri(shoulder[j],tip,underside,2,3,0)
      }
    }
  }

  function geode(x:number,z:number,r:number,count:number) {
    rock(x,z,r*1.17,Math.min(1.4,.7*r),.48)
    for(let i=0;i<count;i++) {
      const a=i*2.4, d=r*(.53+.54*rand())
      const u=x+d*cos(a),v=z+.81*d*sin(a)
      const size=.37+rand()*Math.min(r*.51,1.22)
      rock(u,v,size,.81*size+.15,a)
      if(i%3===0) continue
      const reach=.71+rand()*1.28
      prism(u,v,u+reach*cos(a),v+reach*sin(a),.25+.23*rand(),-1.13-.58*rand(),i%5)
    }
    // Shorter, more upright crystals fill the centre of each geode.
    for(let i=0;i<9;i++) {
      const a=i*2.4, reach=(.37+.18*Math.sqrt(i))*Math.min(r,2.05)
      const u=x+cos(a)*reach,v=z+sin(a)*reach
      const size=.25+rand()*.24
      prism(u,v,x+.51*cos(a+.74),z+.64*sin(a+.74),size,-.83-.49*rand(),i%5)
    }
  }

  // The fault runs SW–NE. Leave clear channels between outcrops.
  geode(-1,.65,4.57,30)
  geode(3.81,-2.46,2.35,14)
  geode(-5.2,-1.91,2.53,13)
  geode(7.32,1.84,1.94,10)
  geode(-7.63,4.06,1.57,9)
  geode(2.86,6.23,1.46,8)
  const crown=[
    [-1.83,1.17,1.25,-10.28,2.02,-.45,0],
    [-1.55,.49,-5.63,-7.93,1.52,-.63,1],
    [-2.34,.41,-10.61,-3.31,1.36,-.91,3],
    [-2.47,.88,-8.48,1.35,1.18,-.84,4],
    [-.31,.41,7.69,-7.51,1.64,-.68,3],
    [.63,.93,8.26,-2.76,1.29,-.92,4],
    [-.5,1.17,4.73,2.74,1.26,-.87,0],
    [-.31,1.42,1.09,6.14,1.08,-.82,1],
    [-1.13,1.18,-3.95,7.76,1.21,-.71,3],
    [-1.14,1.61,-5.87,3.34,.89,-1.04,2],
    [-1.15,2.74,-2.68,-3.57,1.23,-.46,2],
    [-1.29,1.64,2.72,-2.66,.85,-.49,1],
    [-1.68,.07,.36,3.62,.81,-.62,0],
    [-.77,1.39,-3.39,.07,.59,-.7,4],
    [-.76,1.73,3.69,.68,.82,-.71,3],
    [7.11,2.06,11.22,-.88,1.05,-.83,0],
    [7.41,2.16,8.15,-1.67,.64,-.96,2],
    [7.17,1.87,10.25,3.31,.77,-1.26,1],
    [6.91,1.95,6.42,4.49,.56,-1.11,3],
    [-7.56,3.84,-11.31,3.22,.77,-1.09,3],
    [-7.4,3.79,-9.1,6.83,.61,-.96,4],
    [-7.61,4.04,-6.51,5.93,.47,-1.19,1],
    [2.69,6.23,5.71,7.96,.73,-1.11,3],
    [2.84,6.09,2.31,9.16,.58,-1.26,0],
    [2.97,6.25,4.52,4.37,.56,-1.02,4],
  ]
  for(const [x,z,tx,tz,r,y,kind] of crown) prism(x,z,tx,tz,r,y,kind)
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  const mineral=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})
  const root=new THREE.Mesh(geo,mineral)
  root.userData.update=(t:number,night:number)=>{
    const pulse=.5+.5*sin(t*1.38)
    mineral.color.setRGB(1-night*(.56-.11*pulse),1-night*(.63-.16*pulse),1-night*(.24-.13*pulse))
  }
  return root
}
