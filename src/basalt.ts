import * as THREE from 'three'
import type { Island } from './archipelago.ts'
import { noise, randomFrom, smooth } from './noise.ts'

// The fractured inner wall is a bed of hexagonal basalt. Sample the foot of
// each column on the slope so the changing relief never leaves floating rock.
export function createBasalt(isle:Island) {
  const rand = randomFrom(isle.seed+625)
  const vertices:number[] = [], colors:number[] = []
  const charcoal = new THREE.Color(0x4e4749), slate = new THREE.Color(0x817672)
  const fern = new THREE.Color(0x657b45), lichen = new THREE.Color(0xaeb267)
  const point = new THREE.Vector3()
  function put(p:THREE.Vector3,c:THREE.Color,gain:number) {
    vertices.push(p.x,p.y,p.z)
    colors.push(c.r*gain,c.g*gain,c.b*gain)
  }
  for (let row=-20;row<=8;row++) for (let col=-18;col<=18;col++) {
    const x = (col+.5*(row%2))*1.55+.43*(rand()-.5), z = row*1.34+.39*(rand()-.5)
    const inset = -isle.coast(x,z)
    if (inset<1.45 || z>7 || (z>1 && x>0)) continue
    const bed = isle.height(x,z)
    const bank = noise(x*.095-7,z*.12)+.5*noise(x*.21,z*.19)
    if (bank<-.32 || rand()<.21) continue
    const exposed = smooth(10,-9,z)
    const h = Math.min(12.4,bed+.54+exposed*(rand()*1.5+1.5*bank+1))
    const r = .55+rand()*.68
    const base = charcoal.clone().lerp(slate,.17+rand()*.67)
    const moss = smooth(.24,1.2,bank+rand()*.68)
    const cap = base.clone().lerp(slate,.35).lerp(fern,moss)
    const shift = rand()*.61
    const ring = Array.from({length:6},(_,i)=>{
      const a = shift+(i+.5)*Math.PI/3
      let d = r*(.85+.23*rand())
      // A noisy cove can cut into the nominal radius on just one side.
      while (isle.coast(x+d*Math.cos(a),z+d*Math.sin(a))>-.18) d*=.8
      const u = x+d*Math.cos(a), v = z+d*Math.sin(a)
      const y = h+.26*(u-x)+rand()*.3
      return {
        foot:new THREE.Vector3(u,Math.min(bed,isle.height(u,v))-.54,v),
        lip:new THREE.Vector3(u,y-.18,v),
        top:new THREE.Vector3(.92*u+.08*x,y,.92*v+.08*z),
      }
    })
    point.set(x,h+.12,z)
    for (let i=0;i<6;i++) {
      const a=ring[i], b=ring[(i+1)%6], gain=.86+rand()*.25
      put(a.foot,base,.34); put(a.lip,base,gain); put(b.lip,base,gain)
      put(b.lip,base,gain); put(b.foot,base,.34); put(a.foot,base,.34)
      put(a.lip,base,gain); put(a.top,cap,.9); put(b.top,cap,.9)
      put(b.top,cap,.9); put(b.lip,base,gain); put(a.lip,base,gain)
      put(a.top,cap,.89); put(point,cap,1.08); put(b.top,cap,.95)
      if (moss>.4 && rand()<moss) {
        const crown = a.top.clone().lerp(point,.45)
        crown.y+=rand()*.51+.12
        for (let j=0;j<5;j++) {
          const tip=crown.clone()
          tip.x+=rand()*.74-.37
          tip.z+=rand()*.74-.37
          put(a.top,fern,.44); put(tip,lichen,1); put(point,fern,.75)
          put(point,fern,.75); put(tip,fern,1.4); put(a.top,fern,.44)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const rock = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}))
  rock.castShadow = rock.receiveShadow = true
  return rock
}
