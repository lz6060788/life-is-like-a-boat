import * as THREE from 'three'
import { lanterns } from './lanterns.ts'
import { seasonalLights } from './christmas-lights.ts'

// Decks and the connecting walkways share a waterline layout with the collision hulls.
const decks = [
  { x: -5.58, z: .49, w: 4.3, d: 4.52 },
  { x: 0, z: -1.04, w: 4.58, d: 4.98 },
  { x: 5.58, z: .06, w: 4.3, d: 4.56 },
]
const bridges = [
  { x: -2.86, z: .45, w: 1.14, d: 1.3 },
  { x: 2.86, z: .16, w: 1.14, d: 1.3 },
  { x: -.27, z: 2.52, w: 1.56, d: 2.14 },
]

export const stiltFootprints: { x: number; z: number; radius: number }[] =
  [...decks, ...bridges].flatMap(({ x, z, w, d }) => {
    const cols = Math.ceil(w / 2.5), rows = Math.ceil(d / 2.5)
    const radius = Math.hypot(w / cols, d / rows) * .45
    return Array.from({ length: cols * rows }, (_, i) => ({
      x: x + ((i % cols + .5) / cols - .5) * w,
      z: z + ((Math.floor(i / cols) + .5) / rows - .5) * d,
      radius,
    }))
  })

type Vec = [number, number, number]
const cream = 0xfff1d1, timber = 0x704535, beam = 0x55392e
const cord = 0xd9b27c, glass = 0x1f414c, waterline = 0x4b3936
const boards = [0xbd855a, 0xb17c56, 0xca9367, 0xbf8c69, 0xbd895e, 0xcf9f75]
const tau = Math.PI * 2

export function createStilts(): THREE.Group {
  const vertices: number[] = [], colors: number[] = []
  const lights = lanterns(glass)
  const tint = new THREE.Color()
  const pose = new THREE.Matrix4()
  const position = new THREE.Vector3()
  function light(x: number, y: number, z: number, r: number, power: number, pool = false) {
    lights.light(position.set(x,y,z).applyMatrix4(pose),r,power,pool)
  }
  function vertex(p: Vec, target: number[]) {
    position.set(p[0],p[1],p[2]).applyMatrix4(pose)
    target.push(position.x, position.y, position.z)
    if (target===vertices) colors.push(tint.r, tint.g, tint.b)
  }
  function face(color: number, a: Vec, b: Vec, c: Vec, d?: Vec) {
    tint.setHex(color)
    const target = color===glass ? lights.panes : vertices
    vertex(a,target); vertex(b,target); vertex(c,target)
    if (d) { vertex(a,target); vertex(c,target); vertex(d,target) }
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const left = x - w / 2, right = x + w / 2, front = z + d / 2, back = z - d / 2
    const hi = y + h / 2, lo = y - h / 2
    const a: Vec = [left, hi, back], b: Vec = [left, hi, front]
    const c: Vec = [right, hi, front], e: Vec = [right, hi, back]
    const f: Vec = [left, lo, back], g: Vec = [left, lo, front]
    const j: Vec = [right, lo, front], k: Vec = [right, lo, back]
    face(color, a,b,c,e); face(color, f,k,j,g)
    face(color, b,g,j,c); face(color, a,f,g,b)
    face(color, e,k,f,a); face(color, c,j,k,e)
  }
  function rod(a: Vec, b: Vec, r: number, color: number, end = r, n = 6) {
    const t = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(t.y) > .98) u.set(1,0,0)
    u.cross(t).normalize()
    const v = t.clone().cross(u)
    const edge = (p: Vec, scale: number, i: number): Vec => {
      const x = Math.cos(i*tau/n)*scale, z = Math.sin(i*tau/n)*scale
      return [p[0]+u.x*x+v.x*z, p[1]+u.y*x+v.y*z, p[2]+u.z*x+v.z*z]
    }
    for (let i=0; i<n; i++) {
      const p = edge(a,r,i), q = edge(a,r,i+1), s = edge(b,end,i), w = edge(b,end,i+1)
      face(color, p,q,w,s)
      if (i>0 && i<n-1) {
        face(color, edge(a,r,0),q,p)
        face(color, edge(b,end,0),s,w)
      }
    }
  }

  function post(x: number, z: number, top: number) {
    rod([x,-1.4,z], [x,.24,z], .113, waterline)
    rod([x,.24,z], [x,top,z], .113, timber, .094)
    rod([x,top,z], [x,top+.022,z], .095, 0xe7b27e)
    if (top > 1.1) rod([x,top-.18,z], [x,top-.095,z], .108, cord)
  }
  function pierLamp(x: number, z: number, top: number) {
    rod([x,top+.02,z],[x,top+.08,z],.149,beam)
    rod([x,top+.08,z],[x,top+.38,z],.116,glass,.128,8)
    rod([x,top+.38,z],[x,top+.48,z],.168,beam,.059,8)
    const center = new THREE.Vector3(x,top+.23,z).applyMatrix4(pose)
    lights.light(center,1.28,.61)
    lights.reflect(center,.85)
    light(x,.85,z,1.38,.28,true)
  }
  for (const { x, z, w, d } of [...decks, ...bridges]) {
    const longWay = d > w
    const length = longWay ? d : w
    const count = Math.ceil(length / .235)
    for (let k=0; k<count; k++) {
      const f = (k+.5)/count-.5, plank = length / count - .013
      const c = boards[(k*5+Math.floor(w*5))%boards.length]
      if (longWay) box(x,.781,z+d*f,w,.118,plank,c)
      else box(x+w*f,.781,z,plank,.118,d,c)
    }
    for (const side of [-1, 1]) {
      const px = x + side * (w/2-.145)
      if (longWay) box(px,.62,z,.175,.218,d-.06,beam)
      else box(x,.62,z+side*(d/2-.17),w-.06,.218,.18,beam)
      if (w < 2) {
        if (d>2) {
          post(px,z+d/2-.12,1.22)
          pierLamp(px,z+d/2-.12,1.22)
        }
        continue
      }
      for (const sign of [-1, 1]) {
        const pz = z + sign * (d/2-.14)
        post(px,pz,sign > 0 ? 1.24 : 1)
        if (sign>0 && Math.abs(px)>7) pierLamp(px,pz,1.24)
        rod([px,-.18,pz],[px-side*.88,.63,pz],.074,timber)
      }
      post(px,z,.68)
      box(x,.62,z+side*(d/2-.145),w,.2,.165,timber)
      // Leave a gap at the side of each footbridge.
      box(px,1.35,z-d*.31,.073,.092,d*.34,timber)
      box(px,1.05,z-d*.31,.054,.065,d*.34,cord)
      for (let i=0; i<3; i++) box(px,1.09,z-d*(.48-i*.17),.081,.66,.081,timber)
    }
  }

  function windowPane(x: number, z: number, side: boolean, shutters: number) {
    const trim = (u: number, y: number, f: number, w: number, h: number, d: number, c: number) => {
      if (side) box(x+Math.sign(x)*f,y,z+u,d,h,w,c)
      else box(x+u,y,z+f,w,h,d,c)
    }
    trim(0,2.04,.027,.74,.74,.042,glass)
    for (const s of [-1,1]) {
      trim(s*.384,2.04,.068,.074,.81,.08,cream)
      trim(0,2.04+s*.38,.074,.9,.085,.115,cream)
      trim(s*.559,2.04,.052,.25,.74,.052,shutters)
      for (const y of [1.81,2.26]) trim(s*.56,y,.088,.245,.038,.03,beam)
    }
    trim(0,2.04,.056,.042,.74,.04,cream)
    trim(0,2.04,.058,.74,.04,.04,cream)
  }
  function cabin(w: number, d: number, h: number, paint: number, shutters: number) {
    const end = w/2, front = d/2
    box(0,(h+.84)/2,0,w,h-.84,d,paint)
    for (let i=0; i<9; i++) {
      const y = .93 + i*(h-.84)/9
      box(0,y,front+.008,w,.019,.021,timber)
    }
    for (const s of [-1,1]) {
      for (const sign of [-1,1]) box(s*end,(h+.84)/2,sign*front,.115,h-.8,.115,timber)
      box(0,h-.076,s*front,w+.21,.17,.15,timber)
      windowPane(s*end,0,true,shutters)
    }
    const doorX = -end*.45
    box(doorX,1.68,front+.052,.78,1.68,.08,shutters)
    for (const s of [-1,1]) box(doorX+s*.425,1.69,front+.094,.076,1.71,.1,cream)
    box(doorX,2.57,front+.092,.94,.106,.108,cream)
    box(doorX,2.15,front+.096,.49,.48,.057,glass)
    box(doorX,2.15,front+.13,.04,.48,.045,cream)
    box(doorX,2.15,front+.13,.49,.04,.045,cream)
    box(doorX+.26,1.55,front+.13,.067,.065,.096,0xfcd85e)
    windowPane(end*.4,front,false,shutters)
    light(doorX,2.15,front+.15,1.15,.25)
    light(end*.4,2.04,front+.1,1.49,.37)
    light(doorX,.85,front+.26,1.39,.15,true)
    light(end*.4,.85,front+.28,1.57,.21,true)
  }

  const eaves: {frame: THREE.Matrix4, peak: number, run: number, depth: number}[] = []
  function gable(w: number, d: number, peak: number, tiles: number[], paint: number) {
    const run = w/2+.32, depth = d/2+.33
    eaves.push({frame:pose.clone(), peak, run, depth})
    const shoulder = peak + (2.88-peak)*w/(2*run)
    box(0,(shoulder+2.98)/2,0,w,shoulder-2.98,d,paint)
    for (const s of [-1,1]) {
      const z = d/2*s
      face(paint,[-w/2,shoulder,z],[w/2,shoulder,z],[0,peak,z])
      face(glass,[-.26,3.33,z*1.01],[.26,3.33,z*1.01],[0,3.78,z*1.01])
      for (const sign of [-1,1]) {
        rod([0,peak,depth*s],[run*sign,2.88,depth*s],.083,cream)
      }
      // Slightly overlapping courses keep the eaves dark against the lighter walls.
      for (let row=0; row<6; row++) {
        const edge = (f: number, v: number, y: number): Vec => [run*s*f,peak+(2.88-peak)*f+y,v]
        const a = row/6, b = (row+1)/6
        face(tiles[row%tiles.length],edge(a,-depth,0),edge(b,-depth,.061),
          edge(b,depth,.061),edge(a,depth,0))
        face(tiles[0],edge(b,-depth,.061),edge(b,-depth,-.016),
          edge(b,depth,-.016),edge(b,depth,.061))
      }
      rod([s*run,2.87,-depth],[s*run,2.87,depth],.084,timber)
    }
    rod([0,peak,-depth-.11],[0,peak,depth+.11],.099,tiles[1])
  }

  const [left, middle, right] = decks
  pose.makeRotationY(.205).setPosition(left.x,.0,left.z-.42)
  cabin(2.83,2.53,3,0xf0b365,0x237374)
  gable(2.83,2.53,4.66,[0x266771,0x378c92,0x329399,0x39a6a6],0xf7cc84)
  pose.makeRotationY(-.235).setPosition(right.x,0,right.z-.46)
  cabin(2.64,2.39,3,0x78b6ad,0xb4533d)
  gable(2.64,2.39,4.33,[0x943f32,0xd76343,0xc05639,0xe77b51],0xf6e2b4)

  // The central house has a layered palm-thatch hip roof with a short ridge.
  pose.makeRotationY(-.045).setPosition(middle.x,0,middle.z-.47)
  cabin(3.55,2.86,3.16,0xc7925f,0x296570)
  box(0,3.43,0,3.52,.56,2.84,timber)
  for (const z of [-1.43,1.43]) {
    box(0,3.34,z,3.43,.21,.06,beam)
    for (let i=-7; i<=7; i++) box(i*.22,3.34,z,.039,.23,.084,cord)
  }
  const straw = [0xd48b42,0xe2a556,0xeab360,0xe6a65a,0xf4bd69]
  for (const s of [-1,1]) {
    for (let i=0; i<6; i++) {
      const t = i/6, u = (i+1)/6
      const rim = (f: number, x: number, z: number, lift: number): Vec =>
        [x*(.79+1.49*f),5.45-2.58*f+.21*f*f+lift,z*f*1.94]
      const a = rim(t,-1,s,0), b = rim(t,1,s,0), c = rim(u,1,s,.1), d = rim(u,-1,s,.1)
      face(straw[i%5],a,b,c,d)
      face(0x956332,d,c,rim(u,1,s,-.02),rim(u,-1,s,-.02))
      const side = rim(u,s,-1,.1), end = rim(u,s,1,.1)
      if (i) face(straw[(i+1)%5],rim(t,s,-1,0),rim(t,s,1,0),end,side)
      else face(straw[1],rim(t,s,1,0),end,side)
      face(0x91633f,side,end,rim(u,s,1,-.02),rim(u,s,-1,-.02))
      for (let n=0; n<27; n++) {
        const v = (n+.35)/27*2-1
        const tip = rim(u,v,s,.096)
        tip[1] -= .052+.098*Math.abs(Math.sin(n*5+i))
        face(straw[(i+n)%5],rim(u,v-.033,s,.101),rim(u,v+.031,s,.101),tip)
      }
    }
  }
  rod([-.92,5.45,0],[.92,5.45,0],.113,0xb57b3f)
  pose.identity()

  // Bunting along the pier and a pair of floats at the base of the drying rack.
  const flags = [0xf16a48,0xffcf54,cream,0x2b939e,cream]
  for (const s of [-1,1]) rod([2.08*s,.84,1.29],[2.08*s,3.59,1.29],.048,timber)
  const line = (f: number): Vec => [(f-.5)*4.16,3.49-1.64*f*(1-f),1.29]
  for (let i=0; i<10; i++) {
    const top = line((i+.5)/10)
    rod(line(i/10),line((i+1)/10),.018,beam,.018,4)
    face(flags[i%5],line((i+.08)/10),line((i+.92)/10),[top[0]+.056,top[1]-.39,1.41])
  }
  for (const x of [-7.42,-5.5]) rod([x,.84,2.56],[x,2.12,2.56],.048,timber)
  const rack = (x: number, y: number): Vec => [-7.42+1.92*x,2.03-.69*x*(1-x)-y,2.56+.17*y]
  rod(rack(0,0),rack(1,0),.035,timber)
  for(let i=0; i<=10; i++) {
    const f = i/10
    const side = Math.min(.42,1-f)
    if (side>0) rod(rack(f,0),rack(f+side,side*2),.014,cord,.014,4)
    if (i>0) {
      const run = Math.min(.42,f)
      rod(rack(f,0),rack(f-run,run*2),.014,cord,.014,4)
      rod(rack(f-.1,0),rack(f,0),.021,timber,.021,4)
    }
  }
  for (const x of [-7.17,-6.89]) {
    rod([x,.84,2.39],[x,1.22,2.39],.123,0xef7046,.106)
    rod([x,.98,2.39],[x,1.07,2.39],.13,cream)
  }
  function creel(x: number, z: number, size: number) {
    const y = .84, r = .31*size
    rod([x,y,z],[x,y+r,z],.78*r,0xb47434,r,10)
    rod([x,y+r,z],[x,y+1.82*r,z],r,0xe3aa64,.72*r,10)
    for (const [t,k] of [[.41,.91],[1.04,1.04],[1.58,.855],[1.84,.76]]) {
      rod([x,y+r*t,z],[x,y+r*(t+.094),z],k*r,0x88532e,k*r,10)
    }
    rod([x,y+r*1.94,z],[x,y+r*1.96,z],r*.52,beam,r*.52,10)
  }
  for (const [x,z,s] of [[-3.91,2.17,1.1],[-4.46,2.36,.78],[1.61,.88,1.18],[1.04,1,.74],
    [4.22,1.69,.88],[4.8,1.9,.72],[7.2,1.63,1.13],[.17,1.96,.76]]) creel(x,z,s)
  for (const x of [-.62,.08]) rod([x,-.4,3.6],[x,.98,3.6],.049,timber)
  for (let i=0; i<5; i++) rod([-.62,.73-i*.22,3.64],[.08,.73-i*.22,3.64],.043,cord)

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.castShadow = mesh.receiveShadow = true
  const group = new THREE.Group()
  group.add(mesh)
  const illuminate = lights.install(group)
  const garland = seasonalLights(group, bulbs => {
    // Trace the two gables in their local frames, then follow the pier bunting.
    for (const {frame, peak, run, depth} of eaves) {
      for (let i=-5; i<=5; i++) {
        const t = i/5
        const p = new THREE.Vector3(run*t,peak+(2.88-peak)*Math.abs(t),depth+.12)
        bulbs.add(p.applyMatrix4(frame), i===0 ? .195 : .135, i+6)
      }
    }
    for (let i=0; i<=10; i++) {
      const [x,y,z] = line(i/10)
      bulbs.add(new THREE.Vector3(x,y+.04,z+.06),.132,i)
    }
  })
  group.userData.setChristmas = garland.setChristmas
  group.userData.update = (time: number, night = 0) => {
    illuminate(night)
    garland.update(time,night)
  }
  group.userData.update(0)
  return group
}
