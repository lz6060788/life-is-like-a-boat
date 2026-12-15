import * as THREE from 'three'
import type { Point } from './archipelago.ts'
import { randomFrom } from './noise.ts'

const tau = Math.PI * 2
const palette = (...colors: number[]) => colors.map(hex => new THREE.Color(hex))
const grass = palette(0x166957, 0x238575, 0x327b57, 0x21635e, 0x43996d)
const stone = palette(0x8b9395, 0xa9a891, 0x828b85, 0xc3af91, 0x6b838c)
const coral = palette(0xe9796b, 0xce6096, 0xa25993, 0xff9363, 0x9f679f)
const ochre = new THREE.Color(0xe86e35)
const plates = palette(0xff866d,0xf45574,0xf89357,0xd9629c,0xbf77bf)
const rim = new THREE.Color(0xffe6b9)

/** One indexed mesh per island. Only the submerged shelf is colonised. */
export function createReef(
  seed: number, radius: number, height: (x: number, z: number) => number,
  patches: Point[], coralBank = false,
): THREE.Group {
  const group = new THREE.Group()
  const random = randomFrom(seed ^ 0x4b28bd15)
  const pick = (colors: THREE.Color[]) => colors[Math.floor(random() * colors.length)]
  const count = Math.min(28, Math.round(radius * (0.37 + 0.005 * radius))) + (coralBank ? 12 : 0)
  // The largest patch has 75 tufts × 5 blades × 5 vertices, two rocks with
  // corals and a starfish. Avoid growing large JS arrays while sailing.
  const positions = new Float32Array(count * (coralBank ? 3000 : 2000) * 3)
  const colors = new Float32Array(positions.length)
  const faces: number[] = []
  let cursor = 0
  function vertex(x: number, y: number, z: number, tint: THREE.Color, light: number) {
    positions[cursor] = x
    positions[cursor + 1] = y
    positions[cursor + 2] = z
    colors[cursor] = tint.r * light
    colors[cursor + 1] = tint.g * light
    colors[cursor + 2] = tint.b * light
    cursor += 3
    return cursor / 3 - 1
  }
  const submerged = (y: number) => y < -0.65 && y > -4

  function tuft(x: number, y: number, z: number, size: number) {
    const tint = pick(grass), n = 3 + Math.floor(random() * 3)
    const current = 0.24 + Math.sin(x * 0.8 + z * 0.6) * 0.13
    for (let i = 0; i < n; i++) {
      const a = (i + random()) * tau / n
      const h = size * (0.55 + random() * 0.45)
      const dx = Math.cos(a), dz = Math.sin(a), w = h * 0.11
      const bend = 0.18 + random() * 0.52
      const mx = x + h * (bend * dx * 0.56 + 0.15 * current)
      const mz = z + h * bend * dz * 0.56
      const k = vertex(x - dz * w, y - 0.06, z + dx * w, tint, 0.25)
      vertex(x + dz * w, y - 0.06, z - dx * w, tint, 0.25)
      vertex(mx - dz * w, y + h * 0.57, mz + dx * w, tint, 0.83)
      vertex(mx + dz * w, y + h * 0.57, mz - dx * w, tint, 0.83)
      vertex(x + h * (dx * bend + current), y + h, z + h * dz * bend, tint, 1.7)
      faces.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4)
    }
  }

  function rock(x: number, y: number, z: number, r: number) {
    const tint = pick(stone), start = random() * tau, n = 6
    const top = vertex(x + 0.1 * r, y + 0.59 * r, z - 0.1 * r, tint, 1.08)
    for (let i = 0; i < n; i++) {
      const a = start + (i + 0.22 * random()) * tau / n
      const length = r * (0.78 + 0.35 * random())
      const dx = Math.cos(a) * length, dz = Math.sin(a) * length * 0.78
      const k = vertex(x + dx, y - 0.32 * r, z + dz, tint, 0.24)
      vertex(x + 0.73 * dx, y + r * (0.27 + 0.25 * random()), z + 0.73 * dz, tint, 0.86)
      const j = top + 1 + 2 * ((i + 1) % n)
      faces.push(k, k + 1, j, j, k + 1, j + 1, k + 1, top, j + 1)
    }
  }

  // Triangular stems with forked, pale tips form little fans of staghorn coral.
  function antlers(x: number, y: number, z: number, h: number, tint: THREE.Color) {
    const a = random() * tau, dx = Math.cos(a), dz = Math.sin(a)
    function ring(u: number, v: number, w: number, r: number) {
      const px = x + h * (dx * u - dz * w), pz = z + h * (dz * u + dx * w)
      const py = y + h * v, light = 0.48 + v * 1.25
      const k = vertex(px + r * h, py, pz, tint, light)
      vertex(px - r * h * 0.5, py, pz + r * h * 0.87, tint, light)
      vertex(px - r * h * 0.5, py, pz - r * h * 0.87, tint, light)
      return k
    }
    function stem(lo: number, hi: number) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3
        faces.push(lo + i, hi + i, lo + j, lo + j, hi + i, hi + j)
      }
    }
    const base = ring(0, 0.24, 0, 0.11)
    stem(ring(0, -0.12, 0, 0.17), base)
    for (let i = -1; i <= 1; i++) {
      const u = i * 0.32, v = 0.53 + random() * 0.17, w = random() * 0.4 - 0.2
      const fork = ring(u, v, w, 0.075)
      stem(base, fork)
      for (const sign of [-1, 1]) {
        const tip = ring(u + sign * 0.13, v + 0.16 + random() * 0.14, w * 1.35, 0.049)
        stem(fork, tip)
        faces.push(tip, tip + 2, tip + 1)
      }
    }
  }

  function starfish(x: number, y: number, z: number) {
    const center = vertex(x, y + 0.085, z, ochre, 1.24)
    const start = random() * tau
    for (let i = 0; i < 10; i++) {
      const a = start + i * tau / 10, r = i % 2 ? 0.086 : 0.22 + 0.06 * random()
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      const k = vertex(px, Math.min(-0.32, height(px, pz) + 0.038), pz, ochre, 0.68)
      faces.push(center, center + 1 + ((i + 1) % 10), k)
    }
  }

  // Layers of scalloped table corals on the pink bank. The pale growing
  // edge and darker underside separate each plate through refracted water.
  function table(x:number,y:number,z:number,r:number,tint:THREE.Color) {
    const edge = tint.clone().lerp(rim,.58)
    const start = random()*tau
    const center = vertex(x,y,z,tint,.67)
    const n = 12
    for (let i=0;i<n;i++) {
      const a = start+tau*i/n, d = r*(.81+.27*random())
      const u = Math.cos(a)*d, v = Math.sin(a)*d
      const rise = d*(.26+.12*random())
      const k = vertex(x+u*.86,y+rise-.03,z+v*.86,tint,1.18)
      vertex(x+u,y+rise,z+v,edge,1.17)
      const j = i===n-1 ? center+1 : k+2
      faces.push(center,j,k,k,j,j+1,k,j+1,k+1)
    }
  }

  const centers: { x: number, z: number }[] = []
  for (let tries = 0; tries < count * 24 && centers.length < count; tries++) {
    const x = (2 * random() - 1) * radius, z = (2 * random() - 1) * radius
    const y = height(x, z)
    if (!submerged(y) || centers.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 16)) continue
    // Follow contours along the reef slope and leave the deeper, level
    // centre of a lagoon clear.
    const gx = height(x + 0.4, z) - y, gz = height(x, z + 0.4) - y
    if (y < -2.45 && gx * gx + gz * gz < 0.12 ** 2) continue
    centers.push({ x, z })
    if (y < -1.35 && y > -4.2) patches.push({ x, z })
    const angle = Math.atan2(gx, -gz) + random() - 0.5
    const dx = Math.cos(angle), dz = Math.sin(angle)
    const length = 2.3 + random() * 2.7, width = 0.9 + random() * 1.2
    const rocky = random() < 0.42, tufts = rocky ? 33 : 75
    for (let i = 0; i < tufts; i++) {
      const t = random() * 2 - 1, u = length * t
      const v = (random() + random() - 1) * width * (1 - 0.67 * t * t) + 0.5 * Math.sin(u)
      const px = x + dx * u - dz * v, pz = z + dz * u + dx * v, py = height(px, pz)
      if (submerged(py)) tuft(px, py, pz, Math.min(-py - 0.24, 0.34 + random() * 0.45))
    }
    if (coralBank) {
      const hue = pick(plates)
      for (let i=0;i<15;i++) {
        const a = i*2.4, r = Math.sqrt(i)*.55
        const px = x+Math.cos(a)*r, pz = z+Math.sin(a)*r
        const floor = height(px,pz)
        if (floor>-.91 || floor<-3.1) continue
        const h = Math.min(-.72,floor+.65-.16*r)
        const size = .44+random()*.42
        rock(px,floor,pz,Math.max(size*.7,(h-floor)*1.8))
        table(px,h,pz,size,hue)
        table(px+.16,h+.16,pz-.13,size*.6,i%3 ? hue : pick(plates))
      }
    }
    const tint = pick(coral), stones = rocky ? 6 : 2
    for (let i = 0; i < stones; i++) {
      const r = (rocky ? 1.1 : 0.56) / (1 + i * 0.45)
      const a = i * 2.4 + angle, d = (rocky ? 0.5 : 0.9) * Math.sqrt(i)
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = height(px, pz)
      if (submerged(py)) rock(px, py, pz, Math.min(r, (-py - 0.25) * 1.6))
      const cx = px + Math.cos(a) * r, cz = pz + Math.sin(a) * r, cy = height(cx, cz)
      if (submerged(cy) && random() < (rocky ? 0.78 : 0.25)) {
        antlers(cx, cy, cz, Math.min(-cy - 0.25, 0.46 + random() * 0.58), tint)
      }
    }
    const sx = x - dz * 1.9, sz = z + dx * 1.9, sy = height(sx, sz)
    if (submerged(sy) && sy > -1.6) starfish(sx, sy, sz)
  }

  if (cursor) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, cursor), 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors.slice(0, cursor), 3))
    // Flat lighting derives normals in the fragment shader. Bias the shadow
    // lookup upwards as for the sandy seabed underneath.
    const up = new Int8Array(cursor)
    for (let i = 1; i < cursor; i += 3) up[i] = 1
    geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3))
    geometry.setIndex(faces)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide, flatShading: true,
    }))
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
