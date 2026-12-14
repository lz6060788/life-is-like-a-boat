import * as THREE from 'three'
import { createGroves } from './groves'
import { createBeach } from './beach'
import { createReef } from './reef'
import { createGulls } from './gulls'
import { noise, randomFrom, smooth } from './noise'
import { cellSize, type Island, type Point } from './archipelago'
import { placesAt, type Place } from './places'
import { createLighthouse } from './lighthouse'
import { createSeaArch } from './sea-arch'
import { createStilts } from './stilts'
import { createMangroves } from './mangroves'
import { createStacks } from './stacks'

const soil = new THREE.Color('#fbe8c4')
const damp = new THREE.Color('#d3bd99')
const coarse = new THREE.Color('#e7cc99')
const grass = new THREE.Color('#88ab52')
const moss = new THREE.Color('#506f38')
const sand = new THREE.Color('#f3e5c0')
const silt = new THREE.Color('#aa976d')
const limestone = new THREE.Color('#beb7a0')

// Compress the submerged portion of the geometry as seen through the water.
// This keeps steep underwater slopes from occluding the colour gradient.
const submergedY = (y: number) => y > -.72 ? y : -.72 + (y + .72) * .28

function* terrain(isle: Place) {
  const { radius, height } = isle
  const grid = Math.ceil(radius * (isle.landmark ? 4.6 : 6.4))
  const step = 2 * radius / grid
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, grid, grid)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  const color = new THREE.Color()
  const patches = isle.sites.map(p => ({ ...p, c: Math.cos(p.angle), s: Math.sin(p.angle) }))
  const rand = randomFrom(isle.seed + 73)
  for (let i = 0; i < pos.count; i++) {
    if (i > 0 && i % 9000 === 0) yield
    const x = pos.getX(i) + step * (rand() - .5) * .46
    const z = pos.getZ(i) + step * (rand() - .5) * .46
    const y = height(x, z)
    pos.setXYZ(i, x, submergedY(y), z)
    const n = noise(x * .66, z * .66)
    const fleck = rand() - .5
    if (y < 0) {
      color.copy(damp).lerp(sand, smooth(-.05, -.72, y))
      color.multiplyScalar(1 + .13 * n + .05 * fleck + noise(x * .2, z * .2) * .09)
    } else {
      const dune = .5 + .5 * noise(.24 * x + .26 * n, .24 * z)
      color.copy(soil).lerp(coarse, dune * .39).lerp(damp, 1 - smooth(.03, .24 + .076 * n, y))
      if (isle.zone === 'mangroves') {
        color.lerp(silt,.4 + .43*dune).lerp(moss,smooth(.06,.73,y)*(.69+.35*n))
      }
      if (isle.zone === 'stacks') color.lerp(limestone,smooth(.04,.55,y)*(.6+.45*dune))
      let mask = 99
      for (const p of patches) {
        const dx = x - p.x, dz = z - p.z
        const a = (dx * p.c + dz * p.s) / 4.45, b = (dz * p.c - dx * p.s) / 2.56
        mask = Math.min(mask, (a*a + b*b) / (p.scale*p.scale))
      }
      mask += .36 * n + .38 * fleck
      const green = smooth(1.39, .84, mask) * smooth(.07, .39, y)
      color.lerp(grass, green).lerp(moss, green * (.3 + .55 * (1 - smooth(.3, 1.2, mask))))
      color.multiplyScalar(1 + n * .046 + fleck * (.052 + green * .38))
    }
    for (const rock of isle.rocks) {
      const d = (x - rock.x)**2 + (z - rock.z)**2
      if (d < rock.radius**2 * 5) color.multiplyScalar(.44 + .56 * smooth(.5, 4, d / rock.radius**2))
    }
    color.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }))
  mesh.receiveShadow = true
  return mesh
}

function scatter(isle: Island) {
  const random = randomFrom(isle.seed + 26)
  const template = new THREE.DodecahedronGeometry(1)
  const pos = template.getAttribute('position')
  const vertices: number[] = [], colors: number[] = []
  const tint = new THREE.Color()
  function stone(x: number, z: number, r: number, y: number, top: number, color: number) {
    const base = new THREE.Color(color)
    const spin = random() * Math.PI * 2
    const c = Math.cos(spin) * r, s = Math.sin(spin) * r
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) + .15 * pos.getY(i), b = pos.getZ(i) * .79
      const v = pos.getY(i)
      vertices.push(x + c*a - s*b, y + top * v, z + c*b + s*a)
      tint.copy(base).multiplyScalar(.85 + .23 * v)
      if (v > .55 && r > .48) tint.lerp(grass, .51)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  for (const rock of isle.rocks) {
    const { x, z, radius: r, top } = rock
    stone(x, z, r, -.21, top + .23, 0xb7a58c)
    stone(x + r * .61, z + r * .35, r * .59, -.29, top * .7, 0x9d988b)
  }
  for (let i = 0; i < isle.radius * 26; i++) {
    const x = (random() * 2 - 1) * isle.radius, z = (random() * 2 - 1) * isle.radius
    const y = isle.height(x, z)
    if (y < -.24 || y > 1.4) continue
    const r = .044 + random() ** 3 * .17
    for (let j = 0; j < 3; j++) {
      const a = x + random() * .38, b = z + random() * .38
      const k = r * (1 - j * .3)
      stone(a, b, k, isle.height(a, b), k * .66, random() < .5 ? 0xad9278 : 0xe5ceac)
    }
  }
  template.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function* build(isle: Place, root: THREE.Group) {
  const floor = yield* terrain(isle)
  root.add(floor)
  yield
  if (isle.landmark === 'lighthouse') root.add(createLighthouse())
  else if (isle.landmark === 'arch') root.add(createSeaArch())
  else if (isle.landmark === 'village') root.add(createStilts())
  else {
    root.add(scatter(isle))
    yield
    if (isle.zone === 'stacks') root.add(createStacks(isle))
    if (isle.zone === 'mangroves') root.add(createMangroves(isle))
  }
  if (isle.pier) {
    const p = isle.pier
    const beach = createBeach((x, z) => isle.height(p.x + x, p.z + z))
    beach.position.set(p.x, 0, p.z)
    root.add(beach)
  }
  yield
  for (const site of isle.sites) {
    root.add(createGroves([site], isle.height))
    yield
  }
  isle.coral = []
  const reef = createReef(isle.seed, isle.radius, isle.height, isle.coral, isle.zone === 'coral')
  reef.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return
    const points = part.geometry.getAttribute('position')
    for (let k = 0; k < points.count; k++) points.setY(k, submergedY(points.getY(k)))
  })
  root.add(reef)
  if (isle.pier || (!isle.landmark && isle.seed % 3 === 1)) root.add(createGulls(isle))
}

function free(group: THREE.Group) {
  group.removeFromParent()
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    o.customDepthMaterial?.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
  })
}

// Keep only nearby cells. Build the next coastline a little at a time, well outside
// the visible area, so sailing past a cell boundary doesn't replace the scene.
export function createWorld(scene: THREE.Scene) {
  const loaded = new Map<string, { island: Place; root: THREE.Group; work?: Generator }>()
  const cells = new Map<string, Place[]>()
  const near: Place[] = []
  const habitat: Place[] = []

  function stream(p: Point, range: number, immediate = false) {
    const cx = Math.round(p.x / cellSize), cz = Math.round(p.z / cellSize)
    const inRange = new Set<string>()
    near.length = 0
    habitat.length = 0
    // A chain may reach the edge of its cell. Include the widest shelf and
    // the wildlife approach even at maximum zoom-in.
    const radius = Math.ceil((Math.max(range+40,140) + 60) / cellSize)
    for (let j = cz - radius; j <= cz + radius; j++) for (let i = cx - radius; i <= cx + radius; i++) {
      const key = i + '/' + j
      inRange.add(key)
      const places = cells.get(key) ?? placesAt(i,j)
      cells.set(key, places)
      for (const island of places) {
        const d = Math.hypot(island.x - p.x, island.z - p.z) - island.radius
        if (d < 12) near.push(island)
        // Include the full approach and exit of an offshore pod, even at close zoom.
        if (d < 140) habitat.push(island)
        if (island.landmark === 'dolphins') continue
        if (d > range + 22 || loaded.has(island.key)) continue
        const root = new THREE.Group()
        root.position.set(island.x, 0, island.z)
        loaded.set(island.key, { island, root, work: build(island, root) })
      }
    }
    for (const key of cells.keys()) if (!inRange.has(key)) cells.delete(key)
    const until = performance.now() + 4
    for (const [key, entry] of loaded) {
      const { island, root } = entry
      const d = Math.hypot(island.x - p.x, island.z - p.z) - island.radius
      if (d > range + 40) {
        free(root)
        loaded.delete(key)
      } else if (entry.work) {
        const urgent = (immediate && d < range) || d < 12
        while (urgent || performance.now() < until) {
          if (entry.work.next().done) {
            entry.work = undefined
            scene.add(root)
            break
          }
        }
      }
    }
  }

  function animate(t: number, night: number) {
    for (const { root, island, work } of loaded.values()) {
      if (work) continue
      const time = island.landmark ? t + island.seed % 117 : t
      for (const part of root.children) part.userData.update?.(time,night)
    }
  }
  return { stream, near, habitat, animate }
}
