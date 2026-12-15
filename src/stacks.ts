import * as THREE from 'three'
import { shelfMargin, type Island, type Point } from './archipelago.ts'
import { randomFrom } from './noise.ts'

const { sin, cos, hypot, PI } = Math
const tau = 2*PI
const V = THREE.Vector3

// The coast function is not a metric distance on stretched islands. Sample
// each footprint outwards so even the talus stays inside the dry shoreline.
function footprints(isle:Island, random:()=>number) {
  const span = isle.radius > shelfMargin ? isle.radius-shelfMargin : isle.radius
  const candidates: (Point & { inland:number })[] = []
  const offset = tau*random()
  for (let i=0; i<450; i++) {
    const r = span*Math.sqrt(i/450), a = offset+i*2.399963
    const x = r*cos(a), z = r*sin(a)
    const inland = -isle.coast(x,z)
    if (inland>1.5) candidates.push({x,z,inland})
  }
  const sites: (Point & { radius:number })[] = []
  const count = 3+Math.floor(2*random())
  while (sites.length<count && candidates.length) {
    let best = -1, score = 0
    for (const [i,p] of candidates.entries()) {
      let gap = 13
      for (const s of sites) gap = Math.min(gap,hypot(p.x-s.x,p.z-s.z)-s.radius)
      const value = Math.min(5,p.inland)+.33*gap
      if (gap>2.45 && value>score) { best=i; score=value }
    }
    if (best<0) break
    const {x,z} = candidates.splice(best,1)[0]
    let radius = 0
    rings: for (let d=.55; d<=4.5; d+=.45) {
      for (const s of sites) if (d+s.radius+.68>hypot(x-s.x,z-s.z)) break rings
      for (let i=0; i<18; i++) {
        const a = tau*i/18
        if (isle.coast(x+d*cos(a),z+d*sin(a))>-.34) break rings
      }
      radius = d
    }
    if (radius>=1.4) sites.push({x,z,radius})
  }
  return sites
}

// The spring uses the same beds, caprock and shrubs as the offshore stacks.
export function limestoneBatch(random:()=>number,ground:Island['height']) {
  const jitter = (r:number) => r*(random()*2-1)
  const positions:number[] = [], colors:number[] = []
  const limestone = new THREE.Color(0xe0c6a1), shale = new THREE.Color(0x91867d)
  const seam = new THREE.Color(0x967865), grass = new THREE.Color(0xa6b955)
  const leaf = new THREE.Color(0x377248)
  function face(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,tint:THREE.Color,
    l=1,m=l,n=l) {
    positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    for (const v of [l,m,n]) colors.push(tint.r*v,tint.g*v,tint.b*v)
  }

  // Cushion shrubs and split fans of grass rooted in the summit triangles.
  function tuft(p:THREE.Vector3,r:number) {
    const tint = leaf.clone().lerp(grass,.12+random()*.8)
    const top = new V(p.x,p.y+r*.89,p.z)
    const bottom = new V(p.x,p.y-r*.26,p.z)
    const rim = Array.from({length:6},(_,i) => {
      const a = tau*i/6
      return new V(p.x+r*cos(a),p.y+r*(.31+jitter(.18)),p.z+r*.86*sin(a))
    })
    for (const [i,u] of rim.entries()) {
      const v = rim[(i+1)%rim.length]
      face(u,top,v,tint,.76,1.4,.76)
      face(v,bottom,u,tint,.76,.37,.76)
      if (i%2) {
        const tip = u.clone().lerp(v,.5)
        tip.y += r*(.7+jitter(.32))
        face(p.clone().lerp(u,.51),tip,p.clone().lerp(v,.51),grass,.57,1.16,.57)
      }
    }
  }

  function spire(x:number,z:number,r:number,height:number,main:boolean) {
    const base = ground(x,z)
    height = Math.min(height,13.35-base)
    const n = main ? 10 : 7
    const offset = tau*random(), stretch = .76+.2*random()
    const driftX = jitter(.22), driftZ = jitter(.22)
    const facets = Array.from({length:n},(_,i) => {
      const a = offset+tau*(i+jitter(.17))/n
      const radius = .87+jitter(.13)
      return { x:cos(a)*radius,z:sin(a)*stretch*radius,
        tilt:Math.min(.54,height*.09)*cos(a+offset)+jitter(.09),shade:.95+jitter(.09) }
    })
    let prev:THREE.Vector3[] = []
    function layer(y:number,width:number,tint:THREE.Color,shade:number,shift=0) {
      const lean = Math.max(0,y)
      const ring = facets.map(f => {
        const w = width+jitter(.069)
        return new V(x+r*(w*f.x+driftX*lean+shift),base+height*y+f.tilt,
          z+r*(w*f.z+driftZ*lean-shift*.5))
      })
      if (prev.length) for (let i=0; i<n; i++) {
        const j = (i+1)%n
        const k = shade*facets[i].shade
        face(prev[i],ring[i],ring[j],tint,.85*k,k,k)
        face(prev[i],ring[j],prev[j],tint,.88*k,k,.88*k)
      }
      prev = ring
    }
    // A broad fractured foot, an undercut, then offset beds of cap rock.
    layer(-1.4/height,1,shale,1)
    layer(.16,1.06,shale,.78)
    layer(.27,.74,shale,.96)
    const split = .51+jitter(.13)
    const levels = main && random()>.38 ? [split,.8+jitter(.04)] : [split]
    for (const h of levels) {
      const shift = jitter(.11)
      layer(h-.026,.8,shale.clone().lerp(limestone,.25+random()*.35),.98,shift)
      layer(h,.71,seam,.91,shift)
      layer(h+.021,.84,shale,.85,shift)
    }
    layer(.933,.79,shale.clone().lerp(limestone,.64),.99)
    layer(1,.58+jitter(.16),limestone,1)
    const peak = new V(x+driftX*r,base+height+.08,z+driftZ*r)
    for (let j=0;j<n;j++) {
      const a = prev[j], b = prev[(j+1)%n]
      const moss = random()<(main ? .47 : .22)
      const tint = moss ? limestone.clone().lerp(grass,.65) : limestone
      face(a,peak,b,tint,.92,1.05,.92)
      if (moss) for (let k=0;k<3;k++) {
        const p = a.clone().lerp(b,random()).lerp(peak,.16+random()*.49)
        tuft(p,Math.min(.42,r*(.09+.096*random())))
      }
    }
  }

  // Broken limestone at the foot of each formation, with pockets of scrub.
  const talus = new THREE.DodecahedronGeometry(1)
  const pos = talus.getAttribute('position')
  function boulder(x:number,z:number,r:number,y=ground(x,z)) {
    const base = y-.16*r
    const a = random()*tau, h = .42+random()*.83
    const tint = shale.clone().lerp(limestone,.25+random()*.7)
    for (let i=0; i<pos.count; i++) {
      const u=pos.getX(i)+.27*pos.getY(i), v=pos.getZ(i)*.78
      const shade=.87+pos.getY(i)*.44
      positions.push(x+r*(cos(a)*u-sin(a)*v),base+pos.getY(i)*h*r,z+r*(sin(a)*u+cos(a)*v))
      colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
    }
  }
  function mesh() {
    talus.dispose()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geometry.computeVertexNormals()
    const m = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({
      vertexColors:true,side:THREE.DoubleSide,
    }))
    m.castShadow = m.receiveShadow = true
    return m
  }
  return {jitter,face,tuft,spire,boulder,mesh}
}

export function createStacks(isle:Island):THREE.Group {
  const group = new THREE.Group()
  const random = randomFrom(isle.seed^0x1f06c5a3)
  const sites = footprints(isle,random)
  if (!sites.length) return group
  const {jitter,tuft,spire,boulder,mesh} = limestoneBatch(random,isle.height)
  for (const [i,site] of sites.entries()) {
    // The largest footprint is carved into the two spring basins in falls.ts.
    if (i===0 && isle.key==='spires') continue
    const {x,z,radius} = site
    const height = i===0 ? 8.6+random()*2.2 : 3.4+random()*4.9
    spire(x,z,radius*.79,height,true)
    // Lower splinters break the outline on one side of each column.
    const angle = random()*tau
    for (let j=0;j<5;j++) {
      const a = angle+j*1.29, d = radius*(.55+random()*.06)
      const h = j<2 ? height*(.42+random()*.32) : .69+random()*1.45
      spire(x+cos(a)*d,z+sin(a)*d,radius*(.21+.102*random()),h,false)
    }
    for (let j=0; j<17; j++) {
      const a = angle+random()*tau, d = radius*(.65+random()*.78)
      const u = x+cos(a)*d, v = z+sin(a)*d
      const r = .41+random()*1.4
      if (isle.coast(u,v)>-r*1.2) continue
      boulder(u,v,r)
      for (let k=0; k<12; k++) {
        const dx=u+jitter(r*1.7), dz=v+jitter(r*1.7)
        const inset=-isle.coast(dx,dz)
        if (inset>.6) tuft(new V(dx,isle.height(dx,dz),dz),Math.min(.25+random()*.58,.7*inset))
      }
    }
  }
  group.add(mesh())
  return group
}
