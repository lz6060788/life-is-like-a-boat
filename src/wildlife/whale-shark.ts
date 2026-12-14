import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos, PI, abs } = Math
type Point = [number,number,number]

// Local +X is the blunt nose. The caudal peduncle is narrow laterally but
// tall in profile, unlike the flattened tail stock of a cetacean.
function sharkShape(rand: () => number) {
  const points: Point[] = [], colors: number[] = [], faces: number[] = []
  const ink = new THREE.Color(0x091c2b), back = new THREE.Color(0x10384c)
  const side = new THREE.Color(0x276078), belly = new THREE.Color(0xd2e4dc)
  const ivory = new THREE.Color(0xfff4ce), line = new THREE.Color(0x639ca3)
  const tint = new THREE.Color()
  function vertex(p: Point, c: THREE.Color) {
    colors.push(c.r,c.g,c.b)
    return points.push(p)-1
  }
  function join(start: number, count: number) {
    for (let i=0;i<count;i++) {
      const a = start+i, b = start+(i+1)%count
      faces.push(a-count,b-count,b,a-count,b,a)
    }
  }
  function fan(center: Point, rim: Point[], c: THREE.Color) {
    const m = vertex(center,c)
    for (const p of rim) {
      const j = vertex(p,c)
      faces.push(m,j,j===m+rim.length ? m+1 : j+1)
    }
  }
  // Axial position, vertical offset, height and beam radii.
  const sections = [
    [-5.93,.01,.06,.053],[-5.48,0,.24,.14],[-4.85,.03,.29,.22],[-4.3,.04,.42,.31],
    [-3.5,.02,.61,.44],[-2.6,.03,.78,.59],[-1.5,.02,.96,.81],[-.42,0,1.09,1],
    [.78,0,1.15,1.12],[1.92,0,1.1,1.19],[2.95,0,.96,1.23],[3.93,-.04,.79,1.29],
    [4.76,-.12,.64,1.32],[5.33,-.16,.51,1.29],[5.73,-.19,.38,1.12],
    [5.95,-.19,.24,.91],[6.03,-.18,.09,.65],[6.05,-.17,.01,.08],
  ]
  function skin(x: number, a: number, raised = 0): Point {
    let i = 1
    while (i<sections.length-1 && sections[i][0]<x) i++
    const s = sections[i-1], e = sections[i]
    const u = (x-s[0])/(e[0]-s[0])
    const h = lerp(s[2],e[2],u), w = lerp(s[3],e[3],u)
    return [x,lerp(s[1],e[1],u)+(h+raised)*cos(a),(w+raised)*sin(a)]
  }
  for (const [x] of sections) {
    const start = points.length
    for (let i=0;i<20;i++) {
      const a = PI*i/10
      tint.copy(back).lerp(side,smooth(.95,0,cos(a))).lerp(belly,smooth(.01,-.64,cos(a)))
      vertex(skin(x,a),tint)
    }
    if (start) join(start,20)
  }
  // The rows of spots and narrow bars are fitted to the same cross-sections
  // as the back. Each shark has its own slightly irregular constellation.
  for (let col=0;col<19;col++) {
    const x = -4.44+.54*col
    const width = skin(x,PI/2)[2]
    const rows = Math.ceil(2.7*width/.39)
    for (let j=0;j<rows;j++) {
      const a = 2.72*((j+.4+.22*rand())/rows-.5)
      const u = x+.13*sin(a*3.1+col*.5)+.1*(rand()-.5)
      const r = (.079+rand()*.054)*Math.min(1,width+.41)
      const rim: Point[] = []
      for (let k=0;k<7;k++) {
        const b = 2*PI*k/7
        rim.push(skin(u+r*cos(b),a+r*sin(b)/width,.021))
      }
      fan(skin(u,a,.022),rim,ivory)
    }
    if (col%2 || x>4.5) continue
    for (let k=-6;k<=6;k++) {
      const a = k*.228, u = x+.255+.108*sin(a*3.1+col*.5)
      const j = vertex(skin(u-.029,a,.02),line)
      vertex(skin(u+.029,a,.02),line)
      if (k>-6) faces.push(j-2,j-1,j,j,j-1,j+1)
    }
  }
  for (const s of [-1,1]) {
    for (let i=0;i<5;i++) {
      const x = 2.1+i*.235
      for (let k=0;k<=6;k++) {
        const a = .95+k*.178, u = x-.11*sin(k*PI/6)
        const j = vertex(skin(u-.04,s*a,.036),ink)
        vertex(skin(u+.04,s*a,.036),ink)
        if (k) faces.push(j-2,j-1,j,j,j-1,j+1)
      }
    }
    const eye: Point[] = []
    for (let i=0;i<9;i++) eye.push(skin(5.19+.119*cos(2*PI*i/9),s*(1.19+.159*sin(2*PI*i/9)),.036))
    fan(skin(5.19,s*1.19,.071),eye,ink)
    // Swept pectoral and pelvic fins with a pale trailing edge.
    for (const [x,y,z,size] of [[1.82,-.24,.92,1],[-2.14,-.37,.26,.45]]) {
      for (const [w,h,front,rear] of [[0,0,.4,-1.44],[.66,-.02,.08,-1.52],
        [1.3,-.1,-.39,-1.66],[1.91,-.15,-1.05,-1.99],[2.47,-.16,-1.99,-2.48],[2.82,-.03,-2.88,-2.91]]) {
        const v = y+h*size, d = s*(z+w*size)
        const j = vertex([x+size*front,v,d],side)
        vertex([x+size*(front+rear)*.5,v+.12*size,d],back)
        vertex([x+size*rear,v,d],line)
        vertex([x+size*(front+rear)*.5,v-.1*size,d],belly)
        if (w) join(j,4)
      }
    }
    // Upright asymmetrical tail and two dorsal fins.
    for (const [x,y,z,outline] of [
      [-5.86,.02,.146,[[-5.34,.2],[-5.9,1.07],[-6.53,1.69],[-7.19,1.97],
        [-6.59,1.15],[-6.21,.35],[-6.12,.03],[-6.43,-.58],[-6.98,-1.28],
        [-6.4,-1.11],[-5.91,-.76],[-5.41,-.15]]],
      [-.75,1.18,.16,[[.33,.99],[-.13,1.49],[-.67,1.87],[-1.32,2.05],
        [-1.1,1.55],[-1.11,1.26],[-1.65,.87]]],
      [-3.98,.52,.075,[[-3.49,.54],[-3.85,.82],[-4.38,.98],[-4.16,.62],[-4.38,.35]]],
    ] as const) {
      fan([x,y,s*z],outline.map(([a,b])=>[a,b,0]),side)
    }
  }
  fan([6.056,-.17,0],[[5.97,-.12,-.94],[6.047,-.105,0],[5.97,-.12,.94],
    [5.96,-.22,.91],[6.05,-.238,0],[5.96,-.22,-.91]],ink)

  // Four small striped pilot fish ride the pressure field beside the fins.
  const fish = [[3.7,.08,1.95],[2.73,.39,-1.81],[1.26,.3,-2.34],[-1.78,.08,1.54]]
  const sharkCount = points.length
  for (const _ of fish) {
    for (const [x,h] of [[-.31,.03],[-.19,.077],[-.09,.105],[.01,.12],[.12,.113],[.24,.081],[.34,.012]]) {
      const start = points.length
      for (let j=0;j<6;j++) {
        vertex([x,h*cos(j*PI/3),h*sin(j*PI/3)],x===-.19 || x===.01 ? side : ivory)
      }
      if (x>-.31) join(start,6)
    }
    fan([-.34,0,0],[[-.28,0,0],[-.48,.13,.097],[-.42,0,0],[-.48,-.13,-.097]],line)
  }
  return { points,colors,faces,fish,sharkCount }
}

function route(boat: Vessel, depth: WaterDepth, rand: () => number, speed: number, duration: number) {
  const moving = Math.hypot(boat.vx,boat.vz)>1
  const course = moving ? Math.atan2(boat.vx,-boat.vz) : rand()*2*PI
  const sign = rand()<.5 ? -1 : 1
  for (let i=0;i<12;i++) {
    const a = course + Math.floor((i+1)/2)*.54*(i%2 ? 1 : -1)
    const fx = sin(a), fz = -cos(a)
    const lane = sign*(i%2 ? -6.8 : 6.8)
    const cx = boat.x+boat.vx*6-fz*lane, cz = boat.z+boat.vz*6+fx*lane
    let floor = depth(cx,cz)
    for (let u=-speed*8-9;u<speed*(duration-8)+9 && floor>6.5;u+=1.7) {
      for (let v=-6;v<=6;v+=1.5) {
        floor = Math.min(floor,depth(cx+fx*u-fz*v,cz+fz*u+fx*v))
        if (floor<=6.5) break
      }
    }
    if (floor>6.5) return { cx,cz,fx,fz,floor }
  }
  return null
}

export function createWhaleShark(boat: Vessel, seed: number, depth: WaterDepth): Encounter | null {
  const rand = randomFrom(seed)
  const speed = 1.64+.42*rand(), duration = 22+4*rand()
  const path = route(boat,depth,rand,speed,duration)
  if (!path) return null
  const { cx,cz,fx,fz,floor } = path
  const { points,colors,faces,fish,sharkCount } = sharkShape(rand)
  const body = new THREE.Group(), effects = new THREE.Group()
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(points.length*3),3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  const material = new THREE.MeshLambertMaterial({
    flatShading:true, vertexColors:true, side:THREE.DoubleSide, transparent:true, forceSinglePass:true,
  })
  const mesh = new THREE.Mesh(geometry,material)
  mesh.frustumCulled = false
  body.add(mesh)
  const phase = rand()*2*PI
  const stride = (points.length-sharkCount)/fish.length
  // Cache each vertex's phase delay. The skin, gills and all individual
  // markings can then ride one continuous lateral wave without extra draws.
  const flex = points.map(([x,,z]) => {
    const tail = Math.max(0,-x/7)**2
    return { tail, c:cos(.54*x), s:sin(.54*x), fin:smooth(1.33,3.82,abs(z)) }
  })
  let time = 0, dive = 0
  function update(dt: number, boat: Vessel) {
    const t = time += dt
    const along = (t-8)*speed
    const curve = 1.46*sin(.124*along)
    const x = cx+fx*along-fz*curve, z = cz+fz*along+fx*curve
    const yaw = Math.atan(.181*cos(.124*along))
    const dx = fx*cos(yaw)-fz*sin(yaw), dz = fz*cos(yaw)+fx*sin(yaw)
    const rx = boat.x-x, rz = boat.z-z
    const vx = boat.vx-dx*speed, vz = boat.vz-dz*speed
    const ahead = clamp(-(rx*vx+rz*vz)/(.1+vx*vx+vz*vz),0,1.45)
    const u = rx+vx*ahead, v = rz+vz*ahead
    const gap = Math.hypot(Math.max(0,abs(u*dx+v*dz)-6),u*dz-v*dx)
    const alert = smooth(5.1,1.7,gap)
    dive = lerp(dive,alert,1-Math.exp(-dt*(alert>dive ? 3.5 : .77)))
    const enter = smooth(0,5,t), leave = smooth(duration-6,duration,t)
    const y = -Math.min(floor-2.5,2.39+.095*sin(t*.73)+8.4*(1-enter+leave)
      +dive*(2.34+2.1*smooth(1,8,Math.hypot(boat.vx,boat.vz))))
    material.opacity = smooth(0,2.8,t)*smooth(duration,duration-3,t)
    const beat = phase+1.57*t, pitch = .095*(1-enter-leave)+.018*sin(beat)
    const roll = .055*sin(beat-.51), wave = sin(beat), shift = cos(beat)
    const fin = .13*sin(beat+.44)
    for (let i=0;i<points.length;i++) {
      const p = points[i]
      let a = p[0], h = p[1], w = p[2]
      if (i<sharkCount) {
        const part = flex[i], bend = part.c*wave+part.s*shift
        w += (1.46*part.tail+.068)*bend
        a += .32*part.tail*bend*bend
        h += fin*part.fin
      } else {
        const j = Math.floor((i-sharkCount)/stride)
        const [f,b,s] = fish[j]
        w += s+.17*cos(1.38*t+j)+.08*sin(15*t+j)*smooth(.01,-.47,a)
        h += b+.124*sin(2*t+j)
        a += f+.42*sin(1.56*t+j)
      }
      pos.setXYZ(i,x+dx*a-dz*w,y+h+pitch*a+roll*w,z+dz*a+dx*w)
    }
    pos.needsUpdate = true
    return t<duration
  }
  update(0,boat)
  geometry.computeVertexNormals()
  return { body,effects,update }
}
