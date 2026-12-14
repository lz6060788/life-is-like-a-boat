import * as THREE from 'three'
import { lerp, randomFrom, smooth } from './noise.ts'

const V = THREE.Vector3
const tau = Math.PI * 2

// Cross-sections follow the sandstone from the west footing, over the
// opening and back down into the sea. Each gives two points in elevation
// (outer rim, inner rim), then the offset and half-depth along Z.
const profile = [
  [-9.96,-1.65, -4.02,-1.65,  .00,2.97],
  [-9.75,  .08, -4.24, -.09,  .02,2.77],
  [-9.29,  .56, -4.77,  .50,  .08,2.40],
  [-9.75, 1.04, -4.63,  .86,  .12,2.69],
  [-9.54, 2.11, -4.56, 1.81,  .07,2.67],
  [-9.66, 3.22, -4.96, 2.87,  .14,2.40],
  [-9.23, 3.48, -4.78, 3.03,  .10,2.31],
  [-9.34, 5.85, -4.65, 4.90,  .27,2.54],
  [-8.96, 7.06, -4.29, 5.61,  .33,2.31],
  [-9.05, 8.49, -3.89, 6.25,  .32,2.07],
  [-8.02, 9.36, -3.48, 6.91,  .46,2.11],
  [-7.29,10.64, -2.41, 7.26,  .40,2.20],
  [-5.29,11.03, -1.74, 7.88,  .16,2.34],
  [-4.69,10.68, -1.60, 8.03,  .14,2.13],
  [-2.81,10.44,  -.75, 8.08, -.23,2.25],
  [ -.89,10.80,   .16, 8.33, -.31,1.82],
  [  .58,10.14,   .88, 7.95, -.44,1.98],
  [ 1.68,10.00,  1.38, 7.77, -.39,1.79],
  [ 2.20,10.23,  1.75, 7.69, -.36,1.88],
  [ 4.40, 9.91,  2.84, 7.20, -.25,2.11],
  [ 5.48, 9.68,  3.28, 6.85,  .00,2.57],
  [ 6.79, 9.96,  3.74, 6.06,  .11,2.50],
  [ 8.44, 9.32,  4.03, 5.07,  .12,2.48],
  [ 8.72, 8.50,  4.13, 4.86,  .02,2.40],
  [ 8.77, 6.98,  4.77, 3.50, -.04,2.26],
  [ 9.58, 6.44,  4.64, 3.22,  .00,2.54],
  [ 9.74, 3.73,  4.95, 2.10,  .00,2.77],
  [ 9.50, 1.95,  4.45, 1.50, -.07,2.65],
  [ 9.76, 1.03,  4.32,  .88, -.12,2.82],
  [ 9.31,  .52,  4.66,  .54, -.12,2.52],
  [ 9.79,  .07,  4.24,  .05, -.01,2.72],
  [ 9.96,-1.65,  4.09,-1.65,  .00,2.92],
]
const contour = [
  [1,-.38], [1,.34], [.87,.81], [.63,.98], [.27,1], [.08,.72],
  [0,.33], [0,-.33], [.12,-.82], [.38,-1], [.71,-.94], [.90,-.72],
]

export function createSeaArch(): THREE.Group {
  const group = new THREE.Group()
  const random = randomFrom(83214)
  const jitter = (amount: number) => amount * (2*random()-1)
  const coords: number[] = [], colors: number[] = []
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3,
    tint: THREE.Color, l = 1, m = l, n = l) {
    coords.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z)
    for (const k of [l,m,n]) colors.push(k*tint.r,k*tint.g,k*tint.b)
  }

  const wet = new THREE.Color(0x4d6269), clay = new THREE.Color(0xb18d74)
  const sun = new THREE.Color(0xead0a2), gap = new THREE.Color(0x6a5144)
  const rings = profile.map(([x,y,u,v,z,depth]) =>
    contour.map(([t,r]) => {
      const h = lerp(v,y,t)
      const d = h < 1.1 ? .035 : .13
      return new V(lerp(u,x,t) + jitter(d), h + jitter(d), z + r * depth + jitter(d))
    }))
  for (let i = 1; i < rings.length; i++) {
    const tint = clay.clone().lerp(sun, random()*.32)
    for (let j = 0; j < contour.length; j++) {
      const next = (j+1) % contour.length
      const a = rings[i-1][j], b = rings[i][j], c = rings[i][next], d = rings[i-1][next]
      const y = (a.y+b.y+c.y+d.y) * .25
      const outer = (contour[j][0]+contour[next][0])*.5
      const stone = tint.clone().lerp(sun, smooth(.38,1,outer) * smooth(4,10,y))
        .lerp(wet, 1-smooth(.18,1.72,y))
      const shade = (.63 + .37 * outer) * (1 + jitter(.13))
      face(a,b,c,stone,shade)
      face(c,d,a,stone,shade * (1+jitter(.08)))
      // Small tapered recesses along selected joints, never a continuous stripe.
      if (y > 1 && random() < .14) {
        const normal = c.clone().sub(a).cross(b.clone().sub(a)).setLength(.009)
        const p = b.clone().add(normal)
        face(p, c.clone().lerp(b,.22).add(normal), p.clone().lerp(a,.069), gap, .70)
      }
    }
  }

  // Broken upright buttresses and fallen blocks interrupt the eroded faces.
  function block(x: number,y: number,z: number,w: number,h: number,d: number) {
    const sides = 7, start = random()*tau
    const points = Array.from({length:sides},(_,i) => {
      const a = start + (i+jitter(.13))*tau/sides
      return new V(Math.cos(a)*w,jitter(.06)*h,Math.sin(a)*d)
    })
    const peak = new V(x+w*.14,y+h,z)
    const color = clay.clone().lerp(sun,.17+random()*.43).lerp(wet,1-smooth(.4,2,y+h))
    let prev: THREE.Vector3[] = []
    for (const [t,r] of [[0,.92],[.68,1],[.92,.76]]) {
      const ring = points.map(p => new V(x+p.x*r+t*w*.12,y+p.y+t*h,z+p.z*r))
      if (prev.length) for (let j=0;j<sides;j++) {
        const k = (j+1)%sides
        const shade = (t < .8 ? .72 : .95) + jitter(.1)
        face(prev[j],ring[j],ring[k],color,.57*shade,shade,shade)
        face(prev[j],ring[k],prev[k],color,.57*shade,shade,.57*shade)
        if (t > .8) face(ring[j],peak,ring[k],color,1+jitter(.06))
      }
      prev = ring
    }
  }
  block(-8.78,1.04,1.01,1.23,5.75,1.01)
  block(-7.48,3.86,1.86,1.42,4.77,.94)
  block(-8.02,5.26,1.67,1.47,3.22,.95)
  block(-5.67,7.74,1.34,1.69,2.63,1.26)
  block(8.94,1.49,1.12,1.23,4.84,1.44)
  block(8.26,1.50,2.10,1.02,3.22,1.03)
  block(6.37,6.67,1.50,1.50,2.61,1.33)
  block(6.95,8.70,.43,1.07,1.55,.94)
  for (const s of [-1,1]) {
    for (let i=0; i<13; i++) {
      const a = random()*tau, r = .32 + random()*.52
      block(s*7 + (2.87-r)*Math.cos(a),-.85,(2.87-r)*Math.sin(a),r,.99+random()*1.12,.94*r)
    }
  }

  const sphere = new THREE.IcosahedronGeometry(1).getAttribute('position')
  const bud = new THREE.OctahedronGeometry(1).getAttribute('position')
  function clump(p: THREE.Vector3, x: number,y: number,z: number, tint: THREE.Color) {
    const ico = x < .22 ? bud : sphere
    const at = (k: number) => new V(p.x+ico.getX(k)*x,p.y+ico.getY(k)*y,p.z+ico.getZ(k)*z)
    for (let i = 0; i < ico.count; i+=3) {
      face(at(i),at(i+1),at(i+2),tint,.88 + .3*ico.getY(i),.88 + .3*ico.getY(i+1),.88 + .3*ico.getY(i+2))
    }
  }
  // Grow within the actual cap triangles, so clumps stay seated on the rock.
  const pine = new THREE.Color(0x457540), lime = new THREE.Color(0xa1b74c)
  for (const i of [10,11,12,13,14,15,18,19,20]) {
    const a = rings[i][0], b = rings[i+1][0], c = rings[i+1][1], d = rings[i][1]
    for (let j = 0; j < 13; j++) {
      const side = random() < .5 ? b : d
      const p = a.clone().lerp(c,random()).lerp(side,random())
      const r = (.2+random()*.43)*(i===15 ? .56 : 1)
      const color = pine.clone().lerp(lime,random()*.89)
      clump(p, r, r*.70, r*.92, color)
      for(let k=0;k<7;k++){
        const t = k*2.4, x = Math.cos(t), z = Math.sin(t)
        const q = new V(p.x+r*x*.64,p.y+r*.39,p.z+r*z*.64)
        clump(q, r*.34, r*.31, r*.34, color)
        face(q.clone().add(new V(-.1*z,0,.1*x)), q.clone().add(new V(.1*z,0,-.1*x)),
          q.clone().add(new V(r*x*.43,.34+jitter(.13),r*z*.43)),color,.70,.83,1.42)
      }
    }
  }

  const plumage = new THREE.Color(0xfffdf1), wing = new THREE.Color(0x9eabae)
  for(const i of [16,17,22]){
    const p = rings[i][0].clone().lerp(rings[i][1],.66)
    const at = (x:number,y:number,z:number) => new V(p.x+x,p.y+y,p.z+z)
    clump(at(0,.16,0),.29,.16,.15,plumage)
    clump(at(.19,.30,.01),.13,.13,.125,plumage)
    clump(at(.32,.275,.01),.105,.032,.05,sun)
    for(const s of [-1,1]) face(at(-.42,.22,0),at(.11,.23,s*.14),at(-.09,.10,s*.14),wing)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return group
}
