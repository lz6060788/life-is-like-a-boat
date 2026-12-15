import * as THREE from 'three'
import type { Place } from '../places.ts'
import { randomFrom } from '../noise.ts'
import { submergedY } from './banks.ts'

const { cos, sin, PI } = Math
const ivory=0xffedbd, stone=0xc6ac7f, rim=0x86755a, bronze=0x98572b
const gold=0xffb637, light=0xffe997, patina=0x167e77, green=0x094344, dark=0x11292e
const angle=.32
const stonework=[0xc4ab80,0xffeca9,0xe5c996,0xb29976,0xeeebca]
type Plan=[number,number]
type Point=[number,number,number] // x, z, physical elevation

// The stonework and the luminous inlays each share a single draw call.
function relief() {
  const vertices:number[]=[], colors:number[]=[]
  const palette=new Map<number,THREE.Color>()
  function face(a:Point,b:Point,c:Point,hex:number,shade=1) {
    let color=palette.get(hex)
    if(!color) {
      color=new THREE.Color(hex)
      palette.set(hex,color)
    }
    const r=color.r*shade, g=color.g*shade, blue=color.b*shade
    vertices.push(a[0],submergedY(a[2]),a[1],b[0],submergedY(b[2]),b[1],c[0],submergedY(c[2]),c[1])
    colors.push(r,g,blue,r,g,blue,r,g,blue)
  }
  function quad(a:Point,b:Point,c:Point,d:Point,hex:number,shade=1) {
    face(a,b,c,hex,shade)
    face(a,c,d,hex,shade)
  }
  function mesh() {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
    m.receiveShadow=true
    return m
  }
  return {face,quad,mesh}
}

const radial=(a:number,r:number):Plan=>[r*sin(a),-r*cos(a)]
const at=([x,z]:Plan,y:number):Point=>[x,z,y]
const around=(x:number,z:number,w:number,d:number,spin=0)=>([u,v]:Plan):Plan=>
  [x+w*u*cos(spin)+d*v*sin(spin),z-w*u*sin(spin)+d*v*cos(spin)]
const square:Plan[]=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
const gem:Plan[]=[[0,-1],[1,0],[0,1],[-1,0]]

export function temple(place:Place) {
  const random=randomFrom(place.seed)
  const masonry=relief(), jewels=relief()
  const {face,quad}=masonry
  // A flat base and contrasting bevels keep the masonry readable through
  // refraction, even when the camera sees very little of the vertical walls.
  function slab(p:Plan[],top:number,color:number,h=.3,bevel=.09) {
    const x=p.reduce((v,q)=>v+q[0],0)/p.length, z=p.reduce((v,q)=>v+q[1],0)/p.length
    const cap:Point[] = p.map(([u,v])=>[u+(x-u)*bevel,v+(z-v)*bevel,top])
    const base=p.map(q=>at(q,top-h)), lip=p.map(q=>at(q,top-Math.min(.09,h*.4)))
    for(let i=0;i<p.length;i++) {
      const j=(i+1)%p.length
      quad(base[i],base[j],lip[j],lip[i],color,.36)
      quad(lip[i],lip[j],cap[j],cap[i],color,.82+.47*cos(i*2*PI/p.length))
      if(i>0 && j>0) face(cap[0],cap[i],cap[j],color)
    }
  }
  function block(x:number,z:number,w:number,d:number,spin:number,y:number,c:number,h=.3) {
    slab(square.map(around(x,z,w,d,spin)),y,c,h)
  }
  function facet(p:Plan[],base:number,peak:Point,c:number,mat=masonry) {
    for(let i=0;i<p.length;i++) {
      const a=p[i], b=p[(i+1)%p.length]
      // Hand-cut ridges on the relief need more contrast than Lambert alone
      // provides after submergedY has compressed their height.
      const shade=.81+.37*Math.cos(Math.atan2(a[1]+b[1]-2*peak[1],a[0]+b[0]-2*peak[0])+.9)
      mat.face(at(a,base),at(b,base),peak,c,shade)
    }
  }
  function band(a:number,b:number,r:number,R:number,y:number,c:number,n=1,h=.27) {
    for(let i=0;i<n;i++) {
      const u=a+(b-a)*i/n, v=a+(b-a)*(i+1)/n
      slab([radial(u,r),radial(u,R),radial(v,R),radial(v,r)],y,c,h,.055)
    }
  }
  function disk(x:number,z:number,r:number,y:number,c:number,n=12,h=.27) {
    slab(Array.from({length:n},(_,i)=>[x+sin(i*2*PI/n)*r,z-cos(i*2*PI/n)*r]),y,c,h)
  }

  // A fractured tholos, with a sunburst of bronze and cut stone around
  // the fallen sea god. Leave the south arcade open to the processional stair.
  disk(0,0,10.2,-2.21,dark,72,1.97)
  disk(0,0,8.49,-1.76,green,72,.61)
  disk(0,0,7.88,-1.73,dark,72)
  for(let i=0;i<36;i++) {
    const a=i*PI/18, w=PI/36, y=-1.67-random()*.17
    if([6,7,23,31].includes(i)) {
      const [x,z]=radial(a,9.22)
      const chip:Plan[]=[[-.56,-.43],[.52,-.43],[.37,.12],[-.07,.46],[-.44,.3]]
      slab(chip.map(around(x,z,1.32,1.24,.7-a)),y-.21,rim,.52)
      continue
    }
    band(a-w+.003,a+w-.003,8.57,10.12,y,stonework[i%5],1,.61)
    band(a-w,a+w-.004,8.05,8.37,-1.53,gold)
    band(a-w+.008,a+w-.009,9.73,9.87,y+.025,bronze)
    const tip=i%3===0?4.7:6.37
    facet([radial(a,tip),radial(a-w*.89,7.41),radial(a,7.95),radial(a+w*.89,7.41)],
      -1.71,at(radial(a,7.21),-1.04),i%3?bronze:gold)
    if(i%3===0) {
      const [x,z]=radial(a,9.19)
      facet(gem.map(around(x,z,.55,.55,-a)),y+.01,[x,z,y+.19],green)
      facet(gem.map(around(x,z,.36,.36,-a)),y+.11,[x,z,y+.24],patina,jewels)
    }
  }

  // A shell crown, an angular marble face with recessed glass eyes, and
  // locks cut into the verdigris beard. Coordinates are in the court's plane.
  function god() {
    const mirror=(s:number)=>([x,z]:Plan):Plan=>[s*x,z]
    disk(0,.16,4.6,-1.67,green,18)
    for(const s of [-1,1]) {
      const side=mirror(s)
      const carve=(path:Plan[],y:number,[x,z,t]:Point,c:number)=>
        facet(path.map(side),y,[s*x,z,t],c)
      for(let i=0;i<4;i++) {
        const u=2.69-i*.64, z=1.5+i*.36
        carve([[u-.69,z],[u+.28,z-.86],[u+1.34,z+.54],[u+.99,z+1.97],
          [u-.65,z+3.47],[u-.19,z+1.79]],-1.68,[u+.46,z+1.33,-1.14],0x34796f)
        carve([[u-.17,z],[u+.91,z+.57],[u+.72,z+1.65],[u-.49,z+2.98]],
          -1.4,[u+.37,z+1.22,-.96],0x79b49b)
      }
      for(let i=0;i<3;i++) {
        const z=-2.5+i*1.22
        carve([[2,z-1.06],[3.7,z-.41],[4.78,z+1.62],[4.04,z+1.14],
          [3.76,z+2.13],[2.32,z+.9]],-1.61,[3.56,z+.3,-1.07],patina)
        carve([[2.48,z-1],[3.68,z-.06],[4.08,z+.9],[2.53,z+.05]],-1.5,
          [3.26,z,-.94],0x81b69a)
      }
      carve([[0,-3.16],[2.69,-2.76],[2.95,-.29],[2.57,1.31],[1.51,2.65],[0,2.99]],
        -1.43,[.52,.22,-1.26],stone)
      carve([[.57,-.18],[2.74,-.67],[2.31,1.4],[1.82,2.17],[.66,1.36]],
        -1.3,[1.87,.49,-.87],ivory)
      carve([[.47,-1.42],[2.67,-1.8],[2.64,-.49],[1.53,.05],[.61,-.06]],
        -1.13,[1.43,-.69,-1],dark)
      carve([[.32,-1.18],[1.96,-1.86],[2.71,-1.77],[2.97,-1.23],[1.92,-1.31],[.41,-.67]],
        -1.02,[1.43,-1.3,-.62],ivory)
      const eye:Plan[]=[[.77,-.51],[1.83,-.97],[2.21,-.92],[1.87,-.49],[1.29,-.32]]
      facet(eye.map(side),-.96,[1.49*s,-.63,-.78],0x7dffff,jewels)
      carve([[.04,1.31],[1.02,1.14],[2.4,1.66],[3.1,2.68],[2.89,3.59],[1.98,2.67],[.18,2]],
        -1.1,[1.34,1.94,-.77],0x84af91)
      carve([[.1,1.15],[.63,1.06],[1.67,1.56],[2.53,2.22],[1.27,1.99],[.24,1.66]],
        -.92,[.99,1.53,-.63],0xd5d8a0)
      carve([[0,-2.8],[2.96,-2.5],[2.65,-1.62],[1.73,-1.83],[0,-1.04]],
        -1.23,[.48,-1.76,-.83],ivory)
    }
    facet([[0,2.55],[1.15,2.97],[.97,4.72],[0,6.64],[-.97,4.72],[-1.15,2.97]],
      -1.4,[0,3.72,-.86],0x88ae93)
    facet([[-.86,2.08],[0,1.91],[.86,2.08],[0,2.72]],-1.08,[0,2.4,-.8],stone)
    facet([[-.44,-1.31],[.44,-1.31],[.54,.44],[.93,1],[0,1.49],[-.93,1],[-.54,.44]],
      -.87,[0,.84,-.48],ivory)
    for(let i=-3;i<=3;i++) {
      const a=i*.352, r=i===-3?4.87:7.52-.58*Math.abs(i)
      const tip=radial(a,r)
      facet([radial(a,2),radial(a-.26,3.21),tip,radial(a+.26,3.21)],
        -1.49,at(radial(a,3.68),-.7),gold)
      facet([radial(a,2.7),radial(a-.14,3.62),radial(a,r-.51),radial(a+.14,3.62)],
        -1.17,at(radial(a,3.71),-.59),i%2?light:patina)
    }
    band(-1.28,1.28,2.45,2.95,-.62,gold,12)
    facet(gem.map(around(0,-2.88,.84,1.1)),-.61,[0,-2.88,-.5],light)
    facet(gem.map(around(0,-2.88,.56,.78)),-.55,[0,-2.88,-.455],0x1dfacf,jewels)
  }
  god()

  // Fluted drum shafts also serve as fallen fragments on the sand.
  function shaft(start:Point,end:Point,r:number) {
    const a=new THREE.Vector3(...start), b=new THREE.Vector3(...end)
    const axis=b.clone().sub(a).normalize()
    const u=new THREE.Vector3(-axis.y,axis.x,0)
    if(u.lengthSq()<.01) u.set(1,0,0)
    u.normalize()
    const v=new THREE.Vector3().crossVectors(axis,u)
    const edge=(origin:THREE.Vector3,i:number,rad:number):Point=>{
      const t=i*PI/10
      return origin.clone().addScaledVector(u,sin(t)*rad).addScaledVector(v,cos(t)*rad).toArray()
    }
    for(let i=0;i<20;i++) {
      const x=i%2?.89:1, y=i%2?1:.89
      const p=edge(b,i,.91*r*x), q=edge(b,i+1,.91*r*y)
      const u=edge(a,i,r*x),v=edge(a,i+1,r*y)
      quad(u,v,q,p,i%2?stone:ivory)
      face(u,v,start,rim)
      face(p,q,end,i%3?stone:rim)
    }
  }
  function column(x:number,z:number,spin:number,y:number,intact:boolean) {
    const top=intact?-.96:y+.64+.58*random()
    // Contact shade and a longer shadow across the adjacent paving.
    block(x-.43,z+.18,2.57,2.23,spin,y+.03,dark)
    block(x,z,1.86,1.86,spin,y+.24,stone)
    disk(x,z,.82,y+.36,rim)
    disk(x,z,.75,y+.49,ivory)
    shaft([x,z,y+.4],[x,z,top],.56)
    if(!intact) return
    disk(x,z,.68,top+.05,gold)
    disk(x,z,.8,top+.17,ivory)
    block(x,z,1.73,1.73,spin,top+.32,ivory,.16)
    block(x,z,1.21,1.21,spin,top+.355,rim,.08)
  }
  const step=PI/11
  const breaches=[-6,3,8]
  const intact=[-8,-7,-4,-3,-2,-1,0,2,5,6,7]
  for(let i=-9;i<=9;i++) {
    const a=i*step
    if(breaches.includes(i)) continue
    band(a-step*.5,a+step*.49,10.03,13.93,-2.83,dark,2,1.33)
    band(a-step*.48,a+step*.47,10.34,13.58,-2.57,stonework[(i+10)%5],2,.38)
    const [x,z]=radial(a,11.95)
    column(x,z,-a,-2.57,intact.includes(i))
    if(!intact.includes(i)||!intact.includes(i+1)) continue
    band(a+.003,a+step-.003,11.17,12.73,-.536,ivory,2)
    band(a,a+step,11.65,12.25,-.505,patina,2)
    band(a,a+step,11.86,12.04,-.475,gold,2)
  }

  // Uneven steps descend to a broken pair of propylaea.
  for(let i=0;i<10;i++) {
    const z=10.31+i*.72, y=-1.83-i*.142, w=4.88+.105*i
    block(0,z,w*2,.72,0,y-.1,dark,2.31-.142*i)
    for(let j=-2;j<=2;j++) {
      if((j===-2&&i===5)||(i>=8&&j===2)) continue
      block(j*w*.4,z,w*.4-.054,.645,0,y,j===0?green:stonework[(i+2*j+5)%5],.29)
    }
    block(0,z,.25,.67,0,y+.04,gold,.1)
    for(const s of [-1,1]) {
      block(s*.92,z,.13,.66,0,y+.04,gold,.1)
      if(i<5) block(s*(i===4?.36:.59),z,.15,.66,i===4?s*.56:0,y+.04,gold,.1)
    }
  }
  for(const s of [-1,1]) {
    const x=s*7.15
    block(x,13.11,3.48,6.6,0,-2.84,rim,1.14)
    block(x,13.11,3.04,6.16,0,-2.67,stone)
    for(const z of [11.36,14.81]) column(x,z,0,-2.67,z>12||s<0)
    if(s<0) {
      block(x,13.09,1.52,4.94,0,-.56,ivory)
      block(x,13.09,.87,4.66,0,-.535,patina,.14)
      for(const z of [11.45,13.09,14.73]) {
        facet(gem.map(around(x,z,.36,.71)),-.53,[x,z,-.47],gold)
      }
    }
  }
  // Low precinct walls, overturned drums and coral outcrops break up the
  // outline where the marble gives way to the natural seabed.
  function bed(x:number,z:number) {
    return place.height(x*cos(angle)+(z-1)*sin(angle),(z-1)*cos(angle)-x*sin(angle))
  }
  function floor(x:number,z:number) {
    const segment=Math.round(Math.atan2(x,-z)/step)
    return Math.hypot(x,z)<13.65 && !breaches.includes(segment)?-2.57:bed(x,z)
  }
  for(const [x,z,a,d] of [[-15.65,-6.2,-.36,9],[15.83,2,-.13,12],[-12.75,9,.7,5],[2,-15.4,-1.4,8]]) {
    const pos=around(x,z,1,1,a)
    for(let i=0;i<d/2;i++) {
      const [u,v]=pos([0,i*2-d*.5+1])
      const y=-2.26-random()*.46, spin=a+(random()-.5)*.18
      if(x>15 && i===4) continue
      block(u,v,3.37,1.98,spin,y-.19,dark,1.94)
      block(u,v,2.89,1.88,spin,y,stonework[i%5])
      if(i%3===0) column(u,v,spin,y,i===3&&x<0)
      else if(i%3===1) {
        block(u,v,1.43,1.68,spin,y+.56,ivory,.62)
        block(u,v,1.61,1.81,spin,y+.71,rim,.19)
        block(u,v,1.28,1.56,spin,y+.82,gold,.13)
        facet(gem.map(around(u,v,.46,.73,spin)),y+.84,[u,v,y+1.12],patina)
      }
    }
  }
  for(const [x,z,a] of [[-13,1,-1.12],[-13.5,3.3,-1.29],[10,-8,.85],[9.2,11,.96],
    [-6.11,-12,-.63],[12.3,-5.34,1.42],[-8.53,13.64,-1.36],[7.9,-13.4,.83]]) {
    const pos=around(x,z,1,1,a)
    for(let i=0;i<3;i++) {
      const [u,v]=pos([0,i*1.52])
      const [p,q]=pos([.09*random(),i*1.52+1.38])
      const y=floor(u,v), end=floor(p,q)
      if(Math.min(y,end)<-4.16) continue
      block((u+p)/2-.29,(v+q)/2+.14,1.6,1.52,a,(y+end)/2+.19,dark,.87)
      shaft([u,v,y+.54],[p,q,end+.52],.67)
    }
  }
  for(let i=0;i<156;i++) {
    const a=random()*2*PI, r=13.8+5.4*random()
    const [x,z]=radial(a,r), y=bed(x,z)
    if(y< -4.1 || z>10&&Math.abs(x)<9 || sin(a*6)<-.66) continue
    const size=.31+random()**2*1.38, spin=a+random()
    const rubble:Plan[]=[[-.5,-.3],[.16,-.55],[.5,-.27],[.48,.5],[-.41,.42]]
    slab(rubble.map(around(x,z,size,size*(.6+random()*.65),spin)),y+size*.65,stonework[i%5],size,.28)
  }
  // Plate coral grows in overlapping shelves. The fans and kelp pick out
  // only some of the broken joints, leaving broad patches of bare stone.
  function garden(x:number,z:number,y:number,scale:number) {
    const palette=[0xff7156,0xf0a14c,0xe34c64,0xc5619a]
    const color=palette[Math.floor(random()*4)]
    const oval:Plan[]=Array.from({length:8},(_,i)=>radial(i*PI/4,.8+random()*.29))
    for(let i=0;i<11;i++) {
      const a=i*2.38, r=scale*Math.sqrt(i)*.4
      const u=x+sin(a)*r, v=z+cos(a)*r*.8
      const base=y-.12-r*.29
      const rock=oval.map(around(u,v,scale*.64,scale*.57,a))
      facet(rock,Math.min(base-.61,bed(u,v)-.12),[u,v,y+.47],i%3?green:rim)
      for(let j=0;j<3;j++) {
        const dir=j*2+a, w=.16+.22*random(), length=.47+.5*random()
        facet(gem.map(around(u+.42*sin(dir),v+.42*cos(dir),w,length*.55,dir)),
          base+.13,[u+.31*sin(dir),v+.31*cos(dir),y+.63],j===1?0x93ac45:0x45864c)
      }
      if(i%3===0) continue
      const radius=scale*(.24+random()*.3)
      const shape=oval.map(around(u,v,radius,radius*.83,a))
      const top=y+.41+random()*.45
      facet(shape,top,[u,v,base],color)
      facet(shape,top,[u,v,top+.21],i%2?color:0xff936d)
    }
  }
  for(const [x,z,s] of [[-16,2.3,1.73],[-12.9,-10,1.24],[2.61,-16,1.67],[12.92,-8,1.84],
    [15.7,8,1.23],[12.3,13.1,1.18],[-10.5,13,1.5],[-2,17.13,.94],[17.83,-2,.98]]) {
    const y=bed(x,z)
    if(y> -4.15) garden(x,z,y+.55,s)
  }
  for(const [x,z,s] of [[-8.17,5.36,.93],[7.6,-5.2,1.02],[10,6.9,.68],[-8.6,-7.74,.78],
    [1.58,-9.34,.62],[5.17,13.26,.88],[-14.9,-5.7,.87]]) garden(x,z,-1.92,s)

  const root=new THREE.Group(), monument=masonry.mesh(), glass=jewels.mesh()
  root.rotation.y=angle
  monument.position.z=glass.position.z=-1
  root.add(monument,glass)
  root.userData.update=(t:number,night:number)=>{
    glass.material.emissive.setHex(0x1cfedb).multiplyScalar((.19+night*.71)*(.86+.14*cos(t*1.24)))
  }
  return root
}
