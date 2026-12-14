import * as THREE from 'three'
import { shelfMargin, type Island } from './archipelago.ts'
import { noise, randomFrom, smooth } from './noise.ts'

const { sin, cos, PI } = Math
const tau = 2*PI
const radial = (a:number, r:number, h:number) => new THREE.Vector3(r*cos(a),h,r*sin(a))
const bark = new THREE.Color(0xa66440), roots = new THREE.Color(0x81452d)
const leaves = [0x245d40,0x347443,0x528d40,0x72a539,0x9fbb4f].map(c => new THREE.Color(c))

export function createMangroves(isle: Island): THREE.Group {
  const { coast, height } = isle
  const rand = randomFrom(isle.seed+3403)
  const pos: number[] = [], colors: number[] = [], faces: number[] = []
  function vertex(p: THREE.Vector3, c: THREE.Color, light: number) {
    pos.push(p.x,p.y,p.z)
    colors.push(c.r*light,c.g*light,c.b*light)
    return pos.length/3-1
  }

  // Tapered limbs and aerial roots, darkening towards the mud.
  function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, end: number, wood = bark) {
    const axis = b.clone().sub(a).normalize()
    const side = new THREE.Vector3(-axis.z,0,axis.x).normalize()
    const across = axis.clone().cross(side)
    for (let i=0; i<5; i++) {
      const v = side.clone().multiplyScalar(cos(i*tau/5)).addScaledVector(across,sin(i*tau/5))
      const k = vertex(a.clone().addScaledVector(v,r),wood,1)
      vertex(b.clone().addScaledVector(v,end),wood,wood===roots ? .48 : .78)
      const j = i===4 ? k-8 : k+2
      faces.push(k,j,k+1,k+1,j,j+1)
    }
  }

  // Overlapping cushions of leaves, with a shaded skirt and folded new shoots.
  function crown(p: THREE.Vector3, r: number, a: number, level: number) {
    const green = leaves[level], h = r*(.46+.25*rand())
    const bottom = vertex(p.clone().setY(p.y-h*.84),leaves[0],.55)
    const top = vertex(p.clone().setY(p.y+h),green,1.08)
    const ring = []
    for (let i=0; i<7; i++) {
      const angle = a+i*tau/7
      const w = r*(.84+.28*rand())
      ring.push(vertex(radial(angle,w,-h*.27*rand()).add(p),green,.51+rand()*.2))
      const tip = radial(angle+.28,w*.69,h*(.53+.33*rand())).add(p)
      vertex(tip,green,.82+rand()*.28)
      for (const s of [-1,1]) {
        const dir = angle+s*.71
        const mid = radial(dir,r*.19,r*.12).add(tip)
        const edge = radial(dir+PI/2,r*.124,-r*.052)
        const tint = leaves[level+1]
        const m = vertex(tip,tint,.53)
        vertex(mid.clone().add(edge),tint,.8)
        vertex(radial(dir,r*(.29+.21*rand()),r*(.12+.19*rand())).add(tip),tint,1.2)
        vertex(mid.sub(edge),tint,.64)
        faces.push(m,m+1,m+2,m,m+2,m+3)
      }
    }
    for (const [i,k] of ring.entries()) {
      const j = ring[(i+1)%ring.length]
      faces.push(bottom,k,j,k,k+1,j,j,k+1,j+1,k+1,top,j+1)
    }
  }

  // Prefer the shoreline, but leave irregular openings between thickets.
  const candidates = []
  const extent = isle.radius-shelfMargin+1
  for (let u=-extent; u<extent; u+=1.3) for (let v=-extent; v<extent; v+=1.3) {
    const x = u+rand()*1.3, z = v+rand()*1.3, d = -coast(x,z)
    if (d<.32 || noise(x*.135+isle.seed%71,z*.135)<-.32) continue
    const inland = smooth(.35,2.6,d)
    candidates.push({ x,z,inland, scale:.65+rand()*.46+inland*.29, rank:rand()-.26*inland })
  }
  const trees: typeof candidates = []
  for (const site of candidates.sort((a,b)=>b.rank-a.rank)) {
    const { x,z,inland,scale:s } = site
    if (trees.some(t => (x-t.x)**2+(z-t.z)**2 < (1.23*(s+t.scale))**2)) continue
    trees.push(site)
    const inward = Math.atan2(coast(x,z-.44)-coast(x,z+.44),coast(x-.44,z)-coast(x+.44,z))
    const base = new THREE.Vector3(x,height(x,z),z)
    const knee = radial(inward,.085*s,.97*s).add(base)
    const fork = radial(inward,(.5-.34*inland)*s,(1.55+.37*rand())*s).add(base)
    limb(knee,fork,.19*s,.13*s)

    // Walk each stilt outwards. Bound both signed coast distance and actual
    // overhang on stretched islands where the coast field is not metric.
    function foot(angle: number, reach: number) {
      let dry = 0, r = 0
      for (let i=1; i<=7; i++) {
        const step = reach*i/7, d = coast(x+cos(angle)*step,z+sin(angle)*step)
        if (d<=0) dry = step
        if (d>.32 || step-dry>.4) break
        r = step
      }
      const p = radial(angle,r,0).add(base)
      return p.setY(height(p.x,p.z)-.1)
    }
    for (let i=0; i<6; i++) {
      const a = inward+tau*(i+rand()*.35)/6, length = (1.04+.45*rand())*s
      const toe = foot(a,length)
      const bend = knee.clone().lerp(toe,.61)
      bend.y += .35*s
      limb(knee,bend,.113*s,.083*s)
      limb(bend,toe,.091*s,.049*s,roots)
      if (i%2===0) limb(bend,foot(a+.39,length*.86),.064*s,.032*s,roots)
    }
    const angle = rand()*tau, tint = rand()<.42 ? 1 : 2
    for (let i=0; i<5; i++) {
      const a = angle+tau*i/5
      const exposed = (1-inland)*Math.max(0,-cos(a-inward))
      const tip = radial(a,(.64+.38*rand()-.32*exposed)*s,(.24+.42*rand())*s).add(fork)
      if (coast(tip.x,tip.z)>0) tip.lerp(fork,.68)
      limb(fork,tip,.096*s,.05*s)
      crown(tip,(.74+.24*rand()-.19*exposed)*s,a,i%2 ? 1 : tint)
    }
    crown(radial(angle,.19*s,.86*s).add(fork),1.06*s,angle,tint+1)
  }
  const group = new THREE.Group()
  if (!trees.length) return group
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({
    vertexColors:true,flatShading:true,side:THREE.DoubleSide,
  }))
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return group
}
