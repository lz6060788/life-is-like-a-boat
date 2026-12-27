import * as THREE from 'three'
import { createGroves } from './groves'
import { createBeach } from './beach'
import { createReef } from './reef'
import { createGulls } from './gulls'
import { noise, randomFrom, smooth } from './noise'
import { type Island, type Point } from './archipelago'
import { worldPlaces, type Place } from './places'
import { createLighthouse } from './lighthouse'
import { createSeaArch } from './sea-arch'
import { createStilts } from './stilts'
import { createMangroves } from './mangroves'
import { createStacks } from './stacks'
import { createWindmill } from './windmill'
import { createRuins } from './ruins'
import { createShipwreck } from './shipwreck'
import { createBasalt } from './basalt'
import { banks, channel, submergedY } from './wonders/banks'
import { buildReefArt } from './wonders/reef-art'
import { waterfall } from './wonders/falls'
import { ventBed } from './wonders/vent-bed'
import { snowCover } from './snow'
import { createChristmasHarbor } from './christmas'

const soil = new THREE.Color('#fbe8c4')
const damp = new THREE.Color('#d3bd99')
const coarse = new THREE.Color('#e7cc99')
const grass = new THREE.Color('#88ab52')
const moss = new THREE.Color('#506f38')
const sand = new THREE.Color('#f3e5c0')
const silt = new THREE.Color('#aa976d')
const limestone = new THREE.Color('#beb7a0')
const spring = new THREE.Color('#94b452')
const fern = new THREE.Color('#75914a')
const basalt = new THREE.Color('#635862')
const cinder = new THREE.Color('#9d826e')
const shell = new THREE.Color('#ffd1ba')
const chalk = new THREE.Color('#fff4d7')

const scenery = [...worldPlaces,...banks]

function* terrain(isle: Place) {
  const { radius, height } = isle
  const grid = Math.ceil(radius * (isle.key==='atlantis' ? 3.2 : isle.landmark ? 4.6 : 6.4))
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
    // Keep the fallen architecture and its floor in the same metre scale.
    pos.setXYZ(i, x, isle.key==='atlantis' ? y : submergedY(y), z)
    const n = noise(x * .66, z * .66)
    const fleck = rand() - .5
    if (y < 0) {
      color.copy(damp).lerp(sand, smooth(-.05, -.72, y))
      if (isle.key==='whalefall') {
        const r=Math.hypot(Math.max(0,Math.abs(x)-17),1.6*(z-.32*x))
        const basin=smooth(22,11,r+2*n)
        color.lerp(limestone,.7).multiplyScalar(1-basin*(.38+.12*n))
      }
      if (isle.key==='atlantis') {
        color.lerp(basalt,.49+.14*n+.23*noise(.076*x,.08*z)).multiplyScalar(smooth(-12,-8,y))
      }
      if (isle.key==='sandfall') {
        const edge=channel(x,z)
        const chute=smooth(-6,-1,edge)*smooth(4,1,edge)*smooth(12,7,Math.abs(x))
        color.lerp(limestone,.62).lerp(chalk,chute).multiplyScalar(.69+.51*chute)
      }
      color.multiplyScalar(1 + .13 * n + .05 * fleck + noise(x * .2, z * .2) * .09)
    } else {
      const dune = .5 + .5 * noise(.24 * x + .26 * n, .24 * z)
      color.copy(soil).lerp(coarse, dune * .39).lerp(damp, 1 - smooth(.03, .24 + .076 * n, y))
      if (isle.zone === 'mangroves') {
        color.lerp(silt,.4 + .43*dune).lerp(moss,smooth(.06,.73,y)*(.69+.35*n))
      }
      if (isle.key === 'spires') color.lerp(limestone,smooth(.04,.55,y)*(.6+.45*dune))
      if (isle.key === 'caldera') {
        color.lerp(cinder,.72).lerp(basalt,smooth(.32,2.5,y)*(.85+.15*n))
        color.lerp(fern,smooth(.5,1.6,y)*smooth(6,3,y)*smooth(.31,.8,dune+.24*n))
      }
      if (isle.key === 'windmill' || isle.key === 'ruins') {
        const path = Math.abs(x - 1.7*Math.sin(.42*z) + .33*n)
        const turf = smooth(.4,1.23,y+.13*n)*(.82+.18*dune)
        const trail = smooth(-1,3,z)*smooth(1.08,.49,path)
        color.lerp(isle.key==='windmill' ? spring : fern,turf*(1-.91*trail))
        color.lerp(moss,.38*turf*(1-trail)*dune)
        color.multiplyScalar(1 + turf*(1-trail)*(.17*n+.24*fleck))
      }
      if (isle.key === 'ribbon') color.lerp(chalk,.75*smooth(.02,.22,y))
      if (isle.key === 'gardens') color.lerp(shell,(.65+.35*dune)*smooth(.01,.13,y))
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
  mesh.castShadow = isle.key==='caldera' || isle.key==='windmill'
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
    if (isle.key==='caldera') base.lerp(basalt,.8)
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
  // Wildflowers collect on grassy contours, leaving the mill and the
  // approach to the observatory clear. Reuse the pebble batch for the small heads.
  if (isle.key==='windmill' || isle.key==='ruins') {
    for (let i=0;i<1800;i++) {
      const x=random()*40-20, z=random()*32-16
      if (x*x+z*z<56 || (z>0 && Math.abs(x-1.7*Math.sin(.42*z))<1.3)) continue
      const patch=noise(.54*x,.54*z)+.47*noise(.16*x,.16*z)
      const y=isle.height(x,z)
      if (patch<.08 || y<.83) continue
      const size=.12+.24*random()
      stone(x,z,size,y-.05,size*.75,patch>.5 ? 0x78943c : 0x99b84b)
      if (patch>.34 && random()<.48) {
        stone(x,z,.077,y+size*.66,.084,random()<.45 ? 0xffbf35 : 0xfff6d8)
      }
    }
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

function* build(isle: Place, root: THREE.Group, winter: THREE.IUniform<boolean>) {
  const floor = yield* terrain(isle)
  root.add(floor)
  yield
  if (banks.includes(isle)) {
    root.add(yield* buildReefArt(isle))
  } else if (isle.landmark === 'lighthouse') root.add(createLighthouse())
  else if (isle.landmark === 'arch') root.add(createSeaArch())
  else if (isle.landmark === 'village') root.add(createStilts())
  else {
    root.add(scatter(isle))
    yield
    if (isle.key === 'spires') root.add(createStacks(isle),waterfall(isle))
    if (isle.key === 'caldera') root.add(createBasalt(isle),ventBed(isle))
    if (isle.key === 'windmill') root.add(createWindmill(isle))
    if (isle.key === 'ruins') root.add(createRuins(isle))
    if (isle.key === 'wreck') root.add(createShipwreck(isle))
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
    root.add(createGroves([site], isle.height, isle.key !== 'home'))
    yield
  }
  if (!banks.includes(isle)) snowCover(root, floor, winter)
  if (isle.key === 'home') {
    let harbor: ReturnType<typeof createChristmasHarbor> | undefined
    root.userData.setChristmas = (enabled: boolean) => {
      if (enabled && !harbor) {
        harbor = createChristmasHarbor()
        root.userData.sleigh = harbor.sleigh
        harbor.group.userData.update = harbor.update
        root.add(harbor.group)
      }
      if (harbor) harbor.group.visible = enabled
    }
  }
  isle.coral = []
  // These sculptures include their own coral gardens and clearings.
  if (banks.includes(isle) && isle.key!=='bluehole') return
  const reef = createReef(isle.seed, isle.radius, isle.height, isle.coral, isle.key === 'gardens')
  reef.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return
    const points = part.geometry.getAttribute('position')
    for (let k = 0; k < points.count; k++) points.setY(k, submergedY(points.getY(k)))
  })
  root.add(reef)
  if (!banks.includes(isle) && (isle.pier || (!isle.landmark && isle.seed % 3 === 1))) root.add(createGulls(isle))
}

function free(group: THREE.Group) {
  group.removeFromParent()
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    if (o instanceof THREE.InstancedMesh) o.dispose()
    o.geometry.dispose()
    o.customDepthMaterial?.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
  })
}

export function createWorld(scene: THREE.Scene) {
  const loaded = new Map<string, { island: Place; root: THREE.Group; work?: Generator }>()
  const winter = { value: false }
  function dress(root: THREE.Group) {
    root.userData.setChristmas?.(winter.value)
    for (const part of root.children) part.userData.setChristmas?.(winter.value)
  }
  function setChristmas(enabled: boolean) {
    winter.value = enabled
    for (const { root, work } of loaded.values()) if (!work) dress(root)
  }

  function stream(p: Point, range: number, immediate = false) {
    for (const island of scenery) {
      const d = Math.hypot(island.x-p.x,island.z-p.z) - island.radius
      if (island.landmark === 'dolphins' || d > range+22 || loaded.has(island.key)) continue
      const root = new THREE.Group()
      root.position.set(island.x,0,island.z)
      loaded.set(island.key,{island,root,work:build(island,root,winter)})
    }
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
            dress(root)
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
  return {
    stream, animate, setChristmas,
    get sleigh(): Point | undefined {
      if (winter.value) return loaded.get('home')?.root.userData.sleigh
    },
  }
}
