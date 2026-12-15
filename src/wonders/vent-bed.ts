import * as THREE from 'three'
import { events } from '../events.ts'
import { randomFrom, smooth } from '../noise.ts'
import type { Place } from '../places.ts'
import { submergedY } from './banks.ts'

const { PI, sin, cos } = Math

// A permanent fissure on the caldera floor. The eruption and bubbles use
// the same centre, even when the island is streamed back into the scene.
export function ventBed(isle:Place) {
  const x=events.vent.x-isle.x, z=events.vent.z-isle.z
  const floor=(u:number,v:number)=>isle.height(x+u,z+v)
  const rand=randomFrom(isle.seed+319)
  const vertices:number[]=[], colors:number[]=[]
  const V=THREE.Vector3, C=THREE.Color
  const chasm=new C(0x07141e), basalt=new C(0x3f3740), slate=new C(0x796867)
  const rust=new C(0xc77332), sulphur=new C(0xffda59), salt=new C(0xffed9f)
  function facet(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,color:THREE.Color) {
    const gain=.84+.28*rand()
    for(const p of [a,b,c]) {
      vertices.push(p.x,submergedY(p.y),p.z)
      colors.push(gain*color.r,gain*color.g,gain*color.b)
    }
  }
  function strip(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,color:THREE.Color) {
    facet(a,b,c,color)
    facet(b,d,c,color)
  }

  // The southern lip has collapsed. Keep it low enough to see into the
  // throat from the sailing camera, with a deeper notch between two spurs.
  const centre=new V(0,-3.28,0)
  const rim=Array.from({length:42},(_,i)=>{
    const a=(i+.44*rand())*2*PI/42
    const r=1+.09*sin(3*a)+.073*sin(7*a)+.09*rand()
    const u=1.14*r*cos(a), v=.83*r*sin(a)-.22*r*cos(a)
    const h=-1.38-.33*sin(a)+.14*sin(4*a)-.18*rand()-.52*smooth(.83,1,cos(a-1.88))
    const w=1.79+.34*rand()
    const crust=smooth(-.34,.78,sin(3*a)+.54*cos(7*a)+.49*rand())
    return {crust,profile:[
      new V(.61*u,-3.08+.12*rand(),.61*v),
      new V(.72*u,h-.34-.26*rand(),.72*v),
      new V(.79*u,h,.79*v),
      new V((.87+.15*crust)*u,h+.06*rand(),(.87+.15*crust)*v),
      new V(1.19*u,h-.18-.27*rand(),1.19*v),
      new V(1.46*u,h-.82-.28*rand(),1.46*v),
      new V(w*u,floor(w*u,w*v)-.32,w*v),
    ]}
  })
  for(let i=0;i<rim.length;i++) {
    const {profile:a,crust}=rim[i], b=rim[(i+1)%rim.length].profile
    facet(centre,b[0],a[0],chasm)
    const strata=[chasm.clone().lerp(basalt,.45),basalt.clone().lerp(rust,.68*crust),
      slate.clone().lerp(sulphur,crust),basalt.clone().lerp(slate,rand()),
      basalt.clone().lerp(slate,.51*rand()),basalt]
    strata.forEach((color,k)=>strip(a[k],b[k],a[k+1],b[k+1],color))
    if(crust<.54 || rand()<.51) continue
    // Narrow mineral veins taper down the outer faces.
    const vein=(k:number,f:number)=>a[k].clone().lerp(b[k],f)
    let left=a[3].clone(), right=b[3].clone()
    for(let k=4;k<=6;k++) {
      const f=.16+.56*rand()
      const l=vein(k,f), r=vein(k,f+.23*(7-k)/3)
      l.y+=.09
      r.y+=.09
      strip(left,right,l,r,k===4?salt:sulphur)
      left=l
      right=r
    }
  }

  // Jointed basalt rises in broken clusters at the ends of the fissure.
  for(const [u,v,r,h] of [
    [-1.59,-.56,.48,-1.07],[-1.77,-.14,.33,-1.48],[-1.25,-.88,.36,-1.27],
    [-.86,-1.35,.29,-1.59],[.74,-1.28,.27,-1.26],[1.16,-1.36,.35,-1.13],
    [1.47,-1.19,.27,-1.41],[1.66,.11,.39,-1.57],[1.96,.32,.32,-1.87],
    [-1.83,1.28,.37,-1.91],[-1.34,1.46,.26,-2.09],
  ]) {
    const cap=basalt.clone().lerp(slate,.51+.46*rand())
    const top=new V(u,h,v)
    const ring=Array.from({length:6},(_,j)=>{
      const a=j*PI/3+.3*rand(), w=r*(.83+.21*rand())
      const dx=cos(a)*w, dz=sin(a)*w, y=h-.16*rand()
      return {
        edge:new V(u+.83*dx,y,v+.83*dz),
        bevel:new V(u+dx,y-.22,v+dz),
        foot:new V(u+1.21*dx,floor(u,v)-.55,v+1.21*dz),
      }
    })
    ring.forEach((a,j)=>{
      const b=ring[(j+1)%6]
      facet(top,b.edge,a.edge,cap)
      strip(a.edge,b.edge,a.bevel,b.bevel,rand()<.25?rust:slate)
      strip(a.bevel,b.bevel,a.foot,b.foot,basalt)
    })
  }

  // Brittle sulphur crust chips away into small, uneven facets, especially
  // at the exposed ends of the veins.
  for(const {profile,crust} of rim) {
    if(crust<.63) continue
    for(let i=0;i<3;i++) {
      const c=profile[3].clone().lerp(profile[4],rand()*.77)
      const r=.042+.079*rand()
      c.x+=r*(2*rand()-1)
      c.z+=r*(2*rand()-1)
      const tip=c.clone()
      tip.y=Math.min(-.95,c.y+2.23*r)
      const foot=Array.from({length:5},(_,j)=>{
        const a=(j+.38*rand())*2*PI/5
        return new V(c.x+r*cos(a),c.y-r,c.z+r*sin(a))
      })
      for(let j=0;j<5;j++) facet(tip,foot[(j+1)%5],foot[j],j<3?sulphur:salt)
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}))
  mesh.position.set(x,0,z)
  mesh.receiveShadow=true
  return mesh
}
