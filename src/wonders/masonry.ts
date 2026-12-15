import * as THREE from 'three'
import { noise, randomFrom } from '../noise.ts'

export type Plan = [number,number]
type Point = [number,number,number]
const {cos,sin,PI}=Math
const tau=2*PI
export const shift=([x,z]:Plan,a:number,u:number,v:number):Plan=>
  [x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a)]
export const polar=(p:Plan,a:number,r:number)=>shift(p,a,0,r)
export const at=([x,z]:Plan,y:number):Point=>[x,y,z]
export const marble=0xe7dbb8, ochre=0xc2965b, lime=0xbfb59a, granite=0x858173
export const moss=0x66816b, slate=0x465352, copper=0x489185, pale=0xfff2cc

// One vertex-coloured batch for the whole city. Pieces are defined in metres
// on the seabed, including tilt, chipped corners and the dark bedding joints.
export function masonry(seed:number) {
  const rand=randomFrom(seed)
  const positions:number[]=[], colors:number[]=[], indices:number[]=[], normals:number[]=[]
  const tint=new THREE.Color()
  const first=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3()
  function face(points:Point[],color:number,shade=1) {
    const index=positions.length/3
    tint.setHex(color)
    // Each cut has its own vertices. Compute its flat normal while streaming
    // the stones to avoid a second pass over the whole city in one frame.
    first.fromArray(points[0])
    u.fromArray(points[1]).sub(first)
    v.fromArray(points[points.length-1]).sub(first)
    u.cross(v).normalize()
    for(const [x,y,z] of points) {
      const stain=noise(x*.57,z*.57)
      const light=shade*(.96+.22*stain)
      positions.push(x,y,z)
      normals.push(u.x,u.y,u.z)
      colors.push(tint.r*light,tint.g*light,tint.b*light)
    }
    for(let j=1;j<points.length-1;j++) indices.push(index,index+j,index+j+1)
  }
  function solid(cap:Point[],base:Point[],color:number,shade=1) {
    face(cap,color,shade)
    for(let i=0;i<cap.length;i++) {
      const j=(i+1)%cap.length
      face([cap[j],cap[i],base[i],base[j]],color,shade*(.38+.21*rand()))
    }
  }
  function slab(p:Plan,a:number,w:number,d:number,top:number,h:number,color:number,
                roll=0,pitch=0) {
    const x=w/2,z=d/2,c=Math.min(.44,x*.61,z*.61)*(.36+rand())
    const cap=[[-x,-z+c],[-x,z],[x-c,z],[x,z-c],[x,-z],[-x+c,-z]].map(
      ([u,v])=>at(shift(p,a,u,v),top+roll*u+pitch*v))
    solid(cap,cap.map(([x,y,z])=>[x,y-h,z]),color)
  }
  function drum(p:Plan,r:number,y:number,h:number,c:number,n=10,lean:Plan=[0,0]) {
    const cap:Point[]=[],base:Point[]=[]
    for(let j=0;j<n;j++) {
      const q=polar(p,tau*j/n,r)
      cap.push(at([q[0]+lean[0],q[1]+lean[1]],y))
      base.push(at(q,y-h))
    }
    solid(cap,base,c)
  }
  function wedge(p:Plan,a:number,b:number,r:number,w:number,y:number,h:number,c:number,slope=0) {
    const cap=[at(polar(p,a,r),y),at(polar(p,a,r+w),y),
      at(polar(p,b,r+w),y+slope),at(polar(p,b,r),y+slope)]
    solid(cap,cap.map(([x,t,z])=>[x,t-h,z]),c)
  }

  // Truncated drums, broken entablatures and a few surviving capitals. The
  // lean is continuous across the seams between the individual stone courses.
  function column(p:Plan,r:number,y:number,h:number,intact=false) {
    const dx=(rand()-.5)*.24*h, dz=(rand()-.5)*.24*h
    slab(p,.12,3.2*r,3.2*r,y+.26,.72,granite)
    drum(p,r*1.37,y+.45,.24,marble)
    const n=Math.max(1,Math.round(h/1.1)), step=(h-.41)/n
    for(let i=0;i<n;i++) {
      const s=i/n
      drum([p[0]+dx*s,p[1]+dz*s],r*(1-.15*s),y+.41+step*(i+1),step-.018,i%2?lime:marble,9,[dx/n,dz/n])
    }
    const q:Plan=[p[0]+dx,p[1]+dz]
    if(intact) {
      drum(q,r*1.22,y+h+.18,.28,ochre)
      slab(q,.12,r*2.85,r*2.85,y+h+.46,.31,marble)
    } else slab(q,rand()*3,r*1.42,r*1.27,y+h+.07,.39,marble,.29,-.16)
    return q
  }

  // A fallen pillar is a line of separate stone cylinders. The fracture
  // opens progressively, leaving the end cap and last drums half buried.
  function fallen(p:Plan,a:number,y:number,r:number,count:number) {
    for(let i=0;i<count;i++) {
      const angle=a+.13*(rand()-.5)*i
      const q=shift(p,a,(rand()-.5)*i*.21,i*2.17*r)
      const top:Point[]=[],end:Point[]=[]
      const height=y+.69*r-.18*i+.22*rand()
      for(let j=0;j<9;j++) {
        const t=j*tau/9
        const point=(v:number)=>at(shift(q,angle,cos(t)*r,v*r),height+sin(t)*r-v*.09)
        top.push(point(.95))
        end.push(point(-.94))
      }
      solid(top,end,i%3?marble:lime)
      face(end,granite)
    }
  }

  // Wedged stones with chipped tops make rubble fans, slumped silt and
  // encrusted rock outcrops without extra materials or transform nodes.
  function rock(p:Plan,y:number,r:number,h:number,c:number) {
    const cap:Point[]=[],base:Point[]=[]
    const tilt=rand(), stretch=.57+rand()*.48
    for(let j=0;j<6;j++) {
      const a=tau*(j+rand()*.46)/6
      const u=cos(a)*r,v=sin(a)*r*stretch
      const k=.33+rand()*.47
      cap.push(at(shift(p,tilt,u*k,v*k),y+h*(.5+rand()*.5)))
      base.push(at(shift(p,tilt,u,v),y-h*.46-.18))
    }
    solid(cap,base,c,.74+.3*rand())
  }
  function finish() {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    g.setIndex(indices)
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
    const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
    m.castShadow=m.receiveShadow=true
    return m
  }
  return {face,solid,slab,wedge,drum,column,fallen,rock,finish}
}
