import * as THREE from 'three'
import { noise, randomFrom, smooth } from '../noise.ts'

// Local carving coordinates are east, south, relief above the sand. The head
// lies face up. Its broken right temple sinks into the seabed.
type Point = [number, number, number]
const marble=0xe2dbbe, ivory=0xf9ecc8, vein=0x9d9982, recess=0x414f4c
const bronze=0xc7a364, verdigris=0x57817a, hair=0xbdb39a
const {sin,cos,abs,exp,sqrt,PI}=Math
const bulge=(x:number,z:number)=>exp(-x*x-z*z)

export function* seaKing(origin:Point,yaw:number):Generator<void,THREE.Mesh> {
  const c=cos(yaw),s=sin(yaw)
  const positions:number[]=[], colors:number[]=[]
  const color=new THREE.Color()
  const rand=randomFrom(91906)

  // Erode all parts together so that the shear continues through the diadem,
  // curls and underlying skull. Keep the gouged surfaces darker than the ridges.
  function vertex([x,z,y]:Point) {
    const cleft=x+.51*z+.23*sin(3*z)+.16*sin(6*x)
    const broken=smooth(2.61,3.37,x-.39*z+.37*noise(x*.88,z*.88))
    const patina=noise(x*.73,z*.73)
    const across=x+.73*z+.16*sin(7*z)-.23*cos(x*4)
    const crack=Math.max(smooth(.33,.074,abs(cleft-.72))*smooth(-.64,-1.29,z),
      smooth(.3,.06,abs(across+1.82))*smooth(-.75,-1.85,x))
    const h=y-.052*x+.085*patina-broken*(.76+.56*noise(2*x,2*z))-.24*crack
    const tint=(.93+.13*patina)*(1-.68*crack-.35*broken)*smooth(-1,1.41,h)
    positions.push(origin[0]+c*x+s*z,origin[2]+h,origin[1]+c*z-s*x)
    colors.push(color.r*tint,color.g*tint,color.b*tint)
  }
  function facet(c:number,...corners:Point[]) {
    color.setHex(c)
    for(let i=1;i<corners.length-1;i++) {
      vertex(corners[0])
      vertex(corners[i])
      vertex(corners[i+1])
    }
  }

  // A tapered gouge with an elliptical cross section follows a carved line.
  function ridge(points:Point[],r:number,c:number,depth=1,steps=9,sides=5) {
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)))
    let prev:Point[]=[]
    for(let i=0;i<=steps;i++) {
      const u=i/steps, p=path.getPoint(u), dir=path.getTangent(u)
      const d=r*(.08+.92*sin(PI*u)**.59)*(1.2-u*.42)/Math.hypot(dir.x,dir.y)
      const ring:Point[]=[]
      for(let k=0;k<sides;k++) {
        const a=2*PI*k/sides
        ring.push([p.x+dir.y*d*sin(a),p.y-dir.x*d*sin(a),p.z+depth*d*cos(a)])
      }
      if(i) for(let k=0;k<sides;k++) {
        const j=(k+1)%sides
        facet(c,prev[k],ring[k],ring[j],prev[j])
      }
      prev=ring
    }
  }

  // One continuous surface from forehead to jaw, with recessed eye sockets,
  // projected cheekbones and a high, nearly straight bridge.
  function face(x:number,z:number):Point {
    const u=abs(x)
    const cranial=1-(x/4.23)**2-((z+.43)/6.08)**2
    const orbit=bulge((u-1.54)/1.07,(z+.81)/.72)
    let h=-.86+3.94*sqrt(Math.max(0,cranial))
    h+=.49*bulge((u-2.28)/1.17,(z-.31)/.88)-.68*orbit
    h+=.34*bulge((u-1.22)/1.5,(z+1.71+.15*u)/.56)
    h+=.53*bulge(x/1.61,(z-2.63)/1.27)
    h+=bulge(x/(.46+.1*smooth(-1,1,z)),0)*smooth(-2.4,1.35,z)**.63*smooth(1.95,.91,z)*1.44
    h+=.61*bulge((u-.55)/.38,(z-1.22)/.4)
    return [x,z,h]
  }
  const rows=Array.from({length:43},(_,i)=>Array.from({length:47},(_,j)=>
    face((j-23)*.188,(i-23)*.25)))
  for(let i=0;i<rows.length-1;i++) for(let j=0;j<rows[i].length-1;j++) {
    if(!j && i%12===0) yield
    const a=rows[i], b=rows[i+1]
    if(Math.max(a[j][2],a[j+1][2],b[j][2],b[j+1][2])<-.3) continue
    const [x,z]=a[j]
    const socket=bulge((abs(x+.094)-1.6)/1.49,(z+.94)/.8)
    facet(socket>.66?recess:socket>.13?vein:marble,a[j],b[j],b[j+1],a[j+1])
  }

  ridge([[0,2.55,1.51],[0,5.23,.48],[0,8.05,.16]],2.69,vein,.54,8,10)
  for(const s of [-1,1]) {
    yield
    const line=(points:Point[],r:number,c:number,depth=1,n=9)=>
      ridge(points.map(([x,z,y])=>[s*x,z,y]),r,c,depth,n)
    // Undercut lids in shadow beneath the brow arch.
    line([[.46,-1.53,3.31],[1.84,-1.93,2.98],[2.81,-1.86,2.22],[3.28,-1.27,1.49]],.43,ivory)
    line([[.54,-.76,2.93],[1.53,-.87,2.28],[2.65,-1.15,2.08]],.44,marble,1.25)
    line([[.59,-.68,2.88],[1.49,-.54,2.59],[2.21,-.64,2.41],[2.77,-.98,2.12]],.105,recess)
    line([[.68,-.54,2.83],[1.52,-.36,2.43],[2.41,-.56,2.32]],.155,hair)
    line([[.32,1.42,3.76],[.59,1.31,3.87],[.89,1.44,3.22]],.19,recess)
    // Heavy moustache sweeps across the sunken cheeks into spiral locks.
    line([[0,1.9,3.04],[.73,2.05,3.11],[1.64,2.52,2.48],[2.71,3.31,1.68],[3.29,2.68,1.39]],.51,marble)
    line([[.08,1.83,3.09],[.82,1.86,3.04],[1.94,2.36,2.4],[2.9,2.87,1.57]],.2,hair)
    line([[.06,2.21,3.13],[.7,2.41,3.22],[1.74,2.96,2.41],[2.45,3.39,1.76]],.23,vein)
    // Five interlocked stone waves run down either side of the broken face.
    line([[3.28,-3.71,.12],[4.01,-1.58,.53],[4.19,1.39,.31],[3.04,3.82,.32]],1.17,vein,.8)
    for(let i=0;i<5;i++) {
      if(i===2) yield
      if(s===1 && i===0) continue
      const z=i*1.32-3.78+.24*sin(i*3.7), w=4.15-.084*z*z
      const v=.9+rand()*.42
      line([[w-.63,z+.28,1.02],[w+.39,z-.24,1.36],[w+1.37*v,z+.23,.89],
        [w+1.28*v,z+1.13,.82],[w+.49,z+1.21,1.08],[w+.41,z+.63,1.47],
        [w+.91,z+.67,1.33]],.66,i%2?hair:marble,.94,16)
      line([[w-.52,z+.12,1.54],[w+.27,z-.35,1.87],[w+1.31*v,z+.07,1.47],
        [w+1.51*v,z+.78,1.14]],.14,ivory)
    }
    for(let i=0;i<4;i++) {
      if(i%2===0) yield
      const x=.46+i*.94,z=3.17-.14*i
      const y=2.12-.11*x*x, l=8.83-.24*x*x-rand()*.59
      const a=.58*rand()-.19
      line([[x,z,y+.16],[x+.32,z+.89,y+.14],[x-.21+a,(l+z)*.5,y-.26],
        [x+.28+a,l-.66,.66],[x-.49+a,l,.31],[x-.71+a,l-.62,.37]],
        .79,i%2?hair:marble,1.12,14)
      line([[x,z,y+.32],[x+.15,z+.96,y+.87],[x-.48+a,(l+z)*.5,y+.56],
        [x+.12+a,l-.62,1.11],[x-.33+a,l,.63]],.19,ivory,1,12)
    }
  }
  ridge([[-1.34,2.8,2.62],[0,2.71,3.07],[1.34,2.8,2.62]],.18,recess)
  ridge([[-1.15,2.93,2.42],[0,3.01,2.95],[1.15,2.93,2.42]],.25,marble)

  // The crown's beaten metal rays have a raised keel and chipped tips.
  yield
  // Its eastern half has lost several rays along the same fracture.
  for(const [i,len] of [2.5,3.7,2.41,4.68,5.45,4.19,.63,0,1.85].entries()) {
    if(!len) continue
    const a=(i-4)*.313
    const ray=(w:number,t:number,h:number):Point=>[
      (4.29+t)*sin(a)+w*cos(a),-(4.21+t)*cos(a)+w*sin(a),h+1.97-.59*abs(a)-t*.37]
    const left=ray(-.87,0,0), right=ray(.87,0,0), crest=ray(0,.25,.73)
    const chip=len<3?.38:.074
    const tip=ray(-chip,len,0), end=ray(chip,len-.17,.07)
    facet(verdigris,left,tip,crest)
    facet(bronze,crest,end,right)
    facet(ivory,crest,tip,end)
    facet(hair,left,crest,right,ray(.8,-1.03,-.63),ray(-.8,-1.03,-.63))
    facet(vein,left,ray(-.71,0,-1.56),ray(-chip,len,-.52),tip)
    facet(vein,right,end,ray(chip,len,-.66),ray(.71,0,-1.56))
    if(len>2) ridge([crest,ray(0,len*.55,.55),tip],.108,ivory)
  }
  const band=(offset:number,h:number,c:number,r:number)=>{
    const points:Point[]=[]
    for(let i=-6;i<=5;i++) {
      const a=i*.216
      points.push([4.57*sin(a),offset-3.47*cos(a),h+2.64-1.14*a*a])
    }
    ridge(points,r,c,1,26)
  }
  band(-.21,0,verdigris,.61)
  band(-.53,.41,bronze,.19)
  band(.23,.21,ivory,.21)
  facet(bronze,[-.85,-3.82,3],[0,-4.77,2.88],[.85,-3.82,3],[0,-2.69,3.03])
  for(const s of [-1,1]) facet(s<0?verdigris:ivory,[0,-3.82,3.86],[0,-4.48,3.16],[s*.56,-3.82,3.22],[0,-3,3.2])

  yield
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const statue=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
  statue.castShadow=statue.receiveShadow=true
  return statue
}
