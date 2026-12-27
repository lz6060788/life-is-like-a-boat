import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  Mesh, MeshDepthMaterial, MeshLambertMaterial, OctahedronGeometry, RGBADepthPacking, Vector3,
} from 'three'
import type { Grove } from './archipelago.ts'
import { randomFrom } from './noise.ts'
import { fairyLights } from './christmas-lights.ts'

type Random = (min?: number, max?: number) => number
const tau = 2 * Math.PI
const { sin, cos, sqrt } = Math
const radial = (a: number, r: number, h = 0) => new Vector3(r * cos(a), h, r * sin(a))

// Each grove has its own seed so editing one beach doesn't rearrange the others.
function randomFor(site: Grove): Random {
  const random = randomFrom(Math.round(site.x * 7919 + site.z * 104729))
  return (min = 0, max = 1) => min + random() * (max - min)
}

// Bake the tiny shapes into vertex-coloured meshes. The brightness at each corner
// gives the foliage a dark interior, even where sunlight reaches through a gap.
class Batch {
  positions: number[] = []
  colors: number[] = []

  private put(v: Vector3, c: Color, light: number) {
    this.positions.push(v.x, v.y, v.z)
    this.colors.push(c.r * light, c.g * light, c.b * light)
  }

  triangle(a: Vector3, b: Vector3, c: Vector3, tint: Color, l = 1, m = l, n = l) {
    this.put(a, tint, l)
    this.put(b, tint, m)
    this.put(c, tint, n)
  }

  mesh() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }))
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

const ico = new IcosahedronGeometry(1).getAttribute('position')
const oct = new OctahedronGeometry(1).getAttribute('position')

function clump(batch: Batch, center: Vector3, radius: number, h: number, tint: Color, angle: number) {
  const shape = radius < 0.155 ? oct : ico
  const dx = cos(angle) * radius, dz = sin(angle) * radius
  function point(i: number) {
    const x = shape.getX(i), z = shape.getZ(i)
    return new Vector3(center.x + dx * x - dz * z, center.y + h * shape.getY(i), center.z + dz * x + dx * z)
  }
  for (let i = 0; i < shape.count; i += 3) {
    batch.triangle(point(i), point(i + 1), point(i + 2), tint,
      0.73 + 0.4 * shape.getY(i), 0.73 + 0.4 * shape.getY(i + 1), 0.73 + 0.4 * shape.getY(i + 2))
  }
}

// Two staggered tiers of fronds. Each leaflet shares the arched midrib and
// peels away from its neighbours towards the edge of the blade.
function frond(batch: Batch, top: Vector3, angle: number, scale: number, upper: boolean, rnd: Random) {
  const length = scale * (upper ? rnd(1.48, 2) : rnd(1.96, 2.48))
  const width = length * rnd(0.145, 0.194)
  const rise = scale * (upper ? rnd(0.65, 1.04) : rnd(0.35, 0.66))
  const end = scale * (upper ? rnd(-0.15, 0.65) : rnd(-1.55, -0.65))
  const curl = rnd(-0.2, 0.2) * length
  const tilt = rnd(-0.44, 0.44)
  const color = upper
    ? new Color(0x77aa48).lerp(new Color(0xb3cb5d), rnd())
    : new Color(0x386f40).lerp(new Color(0x75a941), rnd())
  const along = radial(angle, 1), across = radial(angle + Math.PI / 2, 1)
  const spine = (t: number) => top.clone()
    .addScaledVector(along, length * (t + 0.065 * sin(Math.PI * t)))
    .addScaledVector(across, curl * t * t)
    .add(new Vector3(0, rise * sin(Math.PI * t) + end * t * t, 0))

  for (const side of [-1, 1]) {
    const steps = upper ? 10 : 13
    const edge = (t: number) => {
      const w = width * Math.pow(sin(Math.PI * t), 0.63) * rnd(0.92, 1.04)
      const p = spine(t + 0.066 * sin(Math.PI * t)).addScaledVector(across, w * side)
      p.y -= w * (0.39 + tilt * side)
      return p
    }
    for (let i = 0; i < steps; i++) {
      const t = i / steps, u = (i + 1) / steps
      const gap = rnd() < 0.22 ? 0.145 : 0.045
      const a = spine(t), b = spine(u)
      const l = rnd(0.89, 1.08) * (1 - t * 0.2)
      const e0 = i === 0 ? a : edge(t + gap / steps)
      const e1 = i === steps - 1 ? b : edge(u - gap / steps)
      if (i < steps - 1) batch.triangle(a, b, e1, color, l * 1.22, l * 1.16, l * 0.81)
      if (i > 0) batch.triangle(a, e1, e0, color, l * 1.22, l * 0.81, l * 0.88)
    }
  }
}

function palm(batch: Batch, bend: number[], base: Vector3, lean: number, h: number, scale: number, rnd: Random) {
  const start = batch.positions.length
  const offset = radial(lean, h * rnd(0.12, 0.35))
  const curve = radial(lean + 1.5, h * rnd(-0.071, 0.071))
  const center = (t: number) => base.clone().addScaledVector(offset, t * (1.6 - 0.6 * t))
    .addScaledVector(curve, sin(t * Math.PI)).add(new Vector3(0, h * t - 0.08, 0))
  const bark = new Color(0x875a3c), band = new Color(0xc19a6a)
  const rings = Math.ceil(h / (0.31 * scale))
  let last: Vector3[] = []
  for (let i = 0; i <= rings * 2; i++) {
    const raised = i % 2 === 1
    const t = (i + (raised ? 0.54 : 0)) / (rings * 2)
    const radius = scale * (0.104 + 0.056 * (1 - t) + 0.086 * (1 - t) ** 10 + (raised ? 0.016 : 0))
    const mid = center(t)
    const ring = Array.from({ length: 7 }, (_, j) => radial(tau * j / 7, radius).add(mid))
    if (i > 0) {
      const color = raised ? bark : band
      const light = rnd(0.86, 1.1) * (0.59 + 0.41 * sin(t * 2.6))
      for (let j = 0; j < 7; j++) {
        const k = (j + 1) % 7
        batch.triangle(last[j], ring[j], ring[k], color, light)
        batch.triangle(last[j], ring[k], last[k], color, light)
      }
    }
    last = ring
  }
  const top = center(1)
  for (let i = 0; i < 5; i++) {
    const p = radial(i * tau / 5, 0.16 * scale, rnd(-0.23, -0.06) * scale).add(top)
    clump(batch, p, 0.126 * scale, 0.16 * scale, new Color(i % 2 ? 0xd59b3b : 0xa38234), i)
  }
  const phase = rnd(0, tau)
  for (let i = 0; i < 7; i++) frond(batch, top, phase + i * tau / 7 + rnd(-0.17, 0.17), scale, false, rnd)
  for (let i = 0; i < 4; i++) frond(batch, top, phase + 0.4 + i * tau / 4 + rnd(-0.26, 0.26), scale, true, rnd)

  for (let i = start; i < batch.positions.length; i += 3) {
    const t = Math.min(1, Math.max(0, (batch.positions[i + 1] - base.y) / h))
    const r = Math.hypot(batch.positions[i] - top.x, batch.positions[i + 2] - top.z)
    bend.push(t * t * (1 + r * r * 0.27))
  }
}

function boulder(batch: Batch, base: Vector3, radius: number, rnd: Random) {
  const tint = new Color(0xa49889).lerp(new Color(0xd3bd9a), rnd())
  const moss = new Color(0x99aa52).lerp(new Color(0xb5bf69), rnd())
  const h = radius * rnd(1.28, 2.02)
  const n = Math.floor(rnd(6, 9)), angle = rnd(0, tau)
  const cut = radial(angle, 1)
  const axis = radial(angle + 0.7, rnd(0.04, 0.35) * radius)
  const mossLine = rnd(-0.34, 0.76)
  const sides = Array.from({ length: n }, (_, i) => radial(angle + (i + rnd(-0.18, 0.18)) * tau / n, rnd(0.81, 1.13)))
  let last: Vector3[] = []
  for (const [t, width] of [[-0.24, 0.85], [0.27, 1], [0.72, 0.89], [0.97, 0.51]]) {
    const ring = sides.map(dir => {
      const p = base.clone().addScaledVector(axis, t).addScaledVector(dir, width * radius * rnd(0.9, 1.07))
      p.y += h * (t + dir.dot(cut) * 0.09 + rnd(-0.082, 0.082))
      return p
    })
    if (last.length) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const l = t > 0.5 ? 0.86 : 0.49
        const color = t > 0.9 && sides[i].dot(cut) > mossLine + 0.24 ? moss : tint
        batch.triangle(last[i], ring[i], ring[j], color, l, 1, 1)
        batch.triangle(last[i], ring[j], last[j], tint, l, 1, l)
        if (t > 0.9) {
          const peak = base.clone().add(axis)
          peak.y += h * 1.055
          batch.triangle(ring[i], peak, ring[j], sides[i].dot(cut) > mossLine ? moss : tint)
        }
      }
    }
    last = ring
  }
}

function shrub(batch: Batch, base: Vector3, r: number, rnd: Random) {
  const color = new Color(0x397743).lerp(new Color(0x88b344), rnd())
  const h = r * rnd(0.87, 1.65)
  const count = r > 0.34 ? 14 : 6
  const core = base.clone().add(new Vector3(0, h * 0.42, 0))
  clump(batch, core, r, h * 0.67, color.clone().multiplyScalar(0.54), rnd(0, tau))
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, d = sqrt(i / count)
    const p = radial(a, d * r * 0.83, h * (1.06 - 0.63 * d * d)).add(base)
    const tint = color.clone().multiplyScalar((1.22 - 0.52 * d * d) * rnd(0.72, 1.25))
    const size = r * rnd(0.26, 0.48)
    clump(batch, p, size, size * rnd(0.93, 1.4), tint, a)
    for (let j = 0; j < 6; j++) {
      const dir = a + j * tau / 6
      const tip = radial(dir, size * rnd(0.62, 1.18), size * rnd(0.6, 1.22)).add(p)
      const wing = radial(dir + 1.57, size * 0.36)
      const mid = p.clone().lerp(tip, 0.57)
      batch.triangle(mid.clone().add(wing), tip, mid.sub(wing), tint, 0.75, 1.38, 0.75)
    }
  }
}

function grass(batch: Batch, base: Vector3, r: number, flower: boolean, rnd: Random) {
  const tint = new Color(0x54883c).lerp(new Color(0xa5bc4a), rnd())
  for (let j = 0; j < 6; j++) {
    const a = (j + rnd(-0.3, 0.3)) * tau / 6
    const tip = radial(a, r * rnd(0.45, 1.12), r * rnd(0.54, 1.64)).add(base)
    const mid = base.clone().lerp(tip, 0.59)
    mid.y += 0.1 * r
    const wing = radial(a + 1.57, r * 0.23)
    batch.triangle(base, mid.clone().add(wing), tip, tint, 0.3, 0.9, 1.24)
    batch.triangle(base, tip, mid.sub(wing), tint, 0.3, 1.24, 0.69)
  }
  if (flower) {
    const cream = new Color(0xfff2bb)
    for (let j = 0; j < 3; j++) {
      const p = radial(j * 2.1, r * 0.6, r * rnd(1, 1.36)).add(base)
      clump(batch, p, 0.38 * r, 0.29 * r, cream, j)
    }
  }
}

// Reuse each palm's footprint so the winter canopy follows the same rocks
// and clearings, without consuming any of the island's random sequence.
function spruce(batch: Batch, base: Vector3, h: number, bulbs?: ReturnType<typeof fairyLights>) {
  const green = new Color(0x13604e), snow = new Color(0xe3f5ff), bark = new Color(0x684239)
  const point = (a: number, r: number, y: number) => radial(a, r * h, y * h).add(base)
  for (let tier = 0; tier < 5; tier++) {
    const r = .31 - .048 * tier, y = .105 + .17 * tier
    const n = 20 - 2 * tier
    const top = point(0, 0, y + .326)
    const limb = (i: number) => {
      const a = i * tau / n + tier * 2.2 + base.x
      const long = i % 2 === 0
      return [point(a, r * (long ? 1 : .78), y + (long ? 0 : .062)),
        point(a, r * (long ? .82 : .57), y + (long ? .092 : .15) + .018 * sin(3 * a))]
    }
    let [end, cap] = limb(0)
    for (let i = 1; i <= n; i++) {
      const [b, c] = limb(i)
      if (bulbs && tier>0 && i%2===0) bulbs.add(b,.145,i/2+tier*3)
      batch.triangle(end, cap, b, green, .67, 1.1, .91)
      batch.triangle(b, cap, c, green, .91, 1.1, .86)
      batch.triangle(cap, top, c, snow, .82, 1, .96)
      end = b
      cap = c
    }
  }
  clump(batch, point(0,0,.083), h * .044, h * .23, bark, 0)
  bulbs?.add(point(0,0,1.12),.24,2)
}

export function createGroves(sites: Grove[], height: (x: number, z: number) => number, decorate = false): Group {
  const group = new Group()
  const palms = new Batch(), bend: number[] = []
  const trees: {base: Vector3, h: number}[] = []
  for (const site of sites) {
    const terrain = new Batch()
    const rnd = randomFor(site)
    const { angle, scale } = site
    const point = (u: number, v: number) => {
      const x = site.x + scale * (u * cos(angle) - v * sin(angle))
      const z = site.z + scale * (u * sin(angle) + v * cos(angle))
      return new Vector3(x, height(x, z), z)
    }

    const side = rnd() > 0.5 ? 1 : -1
    const rockX = side * rnd(1.1, 2.57), rockZ = rnd(-0.72, 0.72)
    const size = rnd() < 0.7 ? rnd(0.92, 1.48) : rnd(0.35, 0.68)
    const rocks: { x: number; z: number; r: number }[] = []
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + angle, d = i ? size * rnd(0.9, 1.81) : 0
      const x = rockX + d * cos(a), z = rockZ + d * sin(a)
      const r = i ? size * rnd(0.18, 0.62) : size
      const p = point(x, z)
      if (p.y < 0.12 || Math.abs(z) > 2.1) continue
      boulder(terrain, p, r * scale, rnd)
      rocks.push({ x, z, r })
    }
    const clear = (u: number, v: number, margin: number) =>
      rocks.every(({ x, z, r }) => Math.hypot(x - u, z - v) > 0.81 * r + margin)

    for (let i = 0; i < site.palms; i++) {
      const u = site.palms === 1 ? -side * rnd(0.53, 2.3)
        : (i / (site.palms - 1) - 0.5) * 4.84 + rnd(-0.36, 0.36)
      let v = (i % 2 ? -1 : 1) * rnd(0.46, 1.14)
      if (!clear(u, v, 0.24)) v = rockZ > 0 ? -1.38 : 1.38
      const lean = angle + Math.atan2(v, u) + rnd(-0.42, 0.42)
      const h = scale * (i === 2 ? rnd(3.57, 4.3) : rnd(4.45, 5.9))
      // On narrow spits the outer trunk would otherwise grow in the surf.
      const base = point(u, v)
      if (base.y < 0.2) base.copy(point(u * 0.52, v * 0.42))
      if (base.y > 0.1) {
        trees.push({base, h})
        palm(palms, bend, base, lean, h, scale * (i === 2 ? 0.8 : 1), rnd)
      }
    }

    // Leave the rock gardens intact in summer. In winter, a single lit tree
    // breaks up the bare stretches of coast on the outlying islands.
    if (decorate && !site.palms) {
      const base = point(-side * .94, 0)
      if (base.y > .2) trees.push({base, h: 5.35 * scale})
    }

    for (let i = 0; i < 42; i++) {
      const a = rnd(0, tau), d = sqrt(rnd())
      const u = 3.94 * d * cos(a), v = 1.99 * d * sin(a)
      const r = i < 20 ? rnd(0.38, 0.74) : rnd(0.12, 0.34)
      const p = point(u, v)
      if (p.y > 0.17 && clear(u, v, 0)) shrub(terrain, p, r * scale, rnd)
    }
    for (let i = 0; i < 93; i++) {
      const a = rnd(0, tau), d = sqrt(rnd(0.1, 1.26))
      const u = 4.2 * d * cos(a), v = 2.19 * d * sin(a)
      const flowers = rnd() < 0.058
      for (let j = 0; j < 4; j++) {
        const p = point(u + rnd(-0.29, 0.29), v + rnd(-0.25, 0.25))
        if (p.y > 0.13) grass(terrain, p, rnd(0.077, 0.206) * scale, flowers, rnd)
      }
    }
    if (terrain.positions.length) group.add(terrain.mesh())
  }

  const canopy = bend.length ? palms.mesh() : undefined
  const clock = { value: 0 }
  if (canopy) {
    canopy.geometry.setAttribute('bend', new Float32BufferAttribute(bend, 1))
    canopy.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide })
    // Use the same displacement in the sun's shadow pass as in the colour pass.
    canopy.material.onBeforeCompile = canopy.customDepthMaterial.onBeforeCompile = shader => {
      shader.uniforms.groveTime = clock
      shader.vertexShader = 'attribute float bend; uniform float groveTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float phase = groveTime * 1.32 + position.x * 0.54 - position.z * 0.29;
        transformed.x += bend * (sin(phase) * 0.055 + sin(phase * 1.72) * 0.019);
        transformed.y += max(bend - 1.0, 0.0) * cos(phase * 2.15) * 0.068;
        transformed.z += bend * cos(phase * 0.79) * 0.04;`,
      )
    }
    group.add(canopy)
  }
  if (trees.length) {
    let winter: Group | undefined
    let twinkle: ((time: number, night: number) => void) | undefined
    group.userData.update = (time: number, night = 0) => {
      if (winter?.visible) twinkle?.(time,night)
      else clock.value = time
    }
    group.userData.setChristmas = (enabled: boolean) => {
      if (enabled && !winter) {
        winter = new Group()
        const pines = new Batch()
        const bulbs = decorate ? fairyLights() : undefined
        const tallest = trees.reduce((a,b) => a.h > b.h ? a : b)
        for (const tree of trees) spruce(pines, tree.base, tree.h, tree===tallest ? bulbs : undefined)
        winter.add(pines.mesh())
        twinkle = bulbs?.install(winter)
        group.add(winter)
      }
      if (canopy) canopy.visible = !enabled
      if (winter) winter.visible = enabled
    }
  }
  return group
}
