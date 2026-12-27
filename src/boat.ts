import * as THREE from 'three'
import { christmasRig } from './boat-christmas.ts'
import { lanterns } from './lanterns.ts'

type Point = [number, number, number]
const up = new THREE.Vector3(0, 1, 0)
const mastZ = -0.46
const walnut = 0x49291d
const teak = 0xb86936
const honey = 0xe4a25a
const brass = 0xffc266
const rope = 0x563827

// Build one flat-shaded mesh for all fixed fittings, including the hull strakes.
export class Joinery {
  private vertices: number[] = []
  private colors: number[] = []

  private paint(hex: number) {
    const { r, g, b } = new THREE.Color(hex)
    while (this.colors.length < this.vertices.length) this.colors.push(r, g, b)
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    this.vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.paint(color)
  }

  private add(geometry: THREE.BufferGeometry, color: number) {
    const positions = geometry.getAttribute('position')
    const index = geometry.getIndex()
    for (let i = 0; i < (index?.count ?? positions.count); i++) {
      const j = index ? index.getX(i) : i
      this.vertices.push(positions.getX(j), positions.getY(j), positions.getZ(j))
    }
    this.paint(color)
  }

  block(center: Point, size: Point, color: number) {
    this.add(new THREE.BoxGeometry(...size).translate(...center), color)
  }

  rod(a: Point, b: Point, radius: number, color: number, tip = radius) {
    const start = new THREE.Vector3(...a)
    const axis = new THREE.Vector3(...b).sub(start)
    const middle = start.addScaledVector(axis, 0.5)
    const tube = new THREE.CylinderGeometry(tip, radius, axis.length(), radius < 0.02 ? 5 : 9)
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()))
    this.add(tube.translate(middle.x, middle.y, middle.z), color)
  }

  coil(center: Point, radius: number) {
    const loop = new THREE.TorusGeometry(radius, 0.019, 5, 18)
    this.add(loop.rotateX(Math.PI / 2).translate(...center), 0xe9c88e)
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

// Loft a clinker-built shell along the keel. Each station is [z, half-beam, rim height].
const stations: Point[] = [
  [-2.18, 0.016, 0.73], [-2, 0.18, 0.65], [-1.72, 0.36, 0.58],
  [-1.34, 0.56, 0.535], [-0.94, 0.69, 0.5], [mastZ, 0.79, 0.48],
  [0.05, 0.83, 0.47], [0.56, 0.81, 0.48], [0.98, 0.76, 0.49],
  [1.37, 0.66, 0.51], [1.73, 0.52, 0.55], [2.04, 0.31, 0.6],
]

function buildHull(boat: Joinery) {
  // Depth, fraction of beam, and paint on the strip leading to the next chine.
  const profile: Point[] = [
    [0, 0.92, honey], [0, 1.02, walnut], [0.08, 1.02, honey],
    [0.105, 0.986, 0xad5a2b], [0.225, 0.953, walnut],
    [0.24, 0.964, 0xd48a43], [0.36, 0.91, walnut],
    [0.375, 0.92, 0x99502a], [0.47, 0.85, 0x26373a],
    [0.7, 0.69, 0x42271e], [0.89, 0.37, walnut], [1, 0, 0],
  ]
  function point([z, width, rim]: Point, [depth, beam]: Point, side: number): Point {
    return [side * width * beam, rim - depth * (rim + 0.38), z * (1 - 0.16 * depth)]
  }
  for (let j = 1; j < profile.length; j++) {
    const a = profile[j - 1], b = profile[j]
    if (j > 1) {
      for (const end of [stations[0], stations[stations.length - 1]]) {
        boat.quad(point(end, a, -1), point(end, a, 1), point(end, b, 1), point(end, b, -1), a[2])
      }
    }
    for (let i = 1; i < stations.length; i++) {
      const s = stations[i - 1], t = stations[i]
      for (const side of [-1, 1]) {
        boat.quad(point(s, a, side), point(t, a, side), point(t, b, side), point(s, b, side), a[2])
      }
    }
  }

  const planks = [0xd48b49, 0xc37c42, 0xdf9c5c, 0xe9ad6b, 0xcc8446]
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i]
    const cockpit = a[0] >= mastZ && b[0] <= 1.37
    const deck = ([z, w, h]: Point, f: number): Point =>
      [w * 0.92 * f, cockpit ? 0.245 : h - 0.05, z]
    for (let j = 0; j < 10; j++) {
      const l = j * 0.2 - 1, r = l + 0.2
      const color = cockpit && (j === 0 || j === 9) ? 0x805033 : planks[j % planks.length]
      boat.quad(deck(a, l), deck(a, r), deck(b, r), deck(b, l), color)
    }
    for (const side of [-1, 1]) {
      boat.quad(point(a, profile[0], side), point(b, profile[0], side), deck(b, side), deck(a, side), walnut)
    }
  }
  for (const [z, w, h] of stations) {
    if (z === mastZ || z === 1.37) {
      const beam = w * 0.92
      boat.quad([-beam, h - 0.05, z], [beam, h - 0.05, z], [beam, 0.245, z], [-beam, 0.245, z], walnut)
    }
  }
  boat.rod([0, 0.72, -2.17], [0, -0.33, -1.86], 0.041, walnut)
  boat.rod([-0.3, 0.59, 2.04], [0.3, 0.59, 2.04], 0.05, walnut)
  for (const z of [-0.39, 0.91]) {
    boat.block([0, 0.399, z], [1.43, 0.079, 0.25], walnut)
    boat.block([0, 0.44, z], [1.44, 0.035, 0.24], honey)
  }
  // Hatch, rope laid on the foredeck and a wooden tiller.
  boat.block([0, 0.493, -0.9], [0.64, 0.087, 0.48], walnut)
  boat.block([0, 0.54, -0.9], [0.54, 0.033, 0.39], teak)
  boat.block([0, 0.564, -0.77], [0.1, 0.023, 0.04], brass)
  for (const r of [0.08, 0.12, 0.16]) boat.coil([0, 0.535, -1.43], r)
  boat.rod([0, 0.62, 2.05], [0.24, 0.565, 1.09], 0.046, walnut, 0.032)
}

// The luff stays fixed. Vary camber across the cloth and keep the sewn seams
// on the same moving surface so they never flicker at a distance.
const sailWidth = (v: number) => 1 - v * 0.98

function cloth(material: THREE.Material, columns: number, rows: [number, number][]) {
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(rows.length * (columns + 1) * 3), 3)
  positions.setUsage(THREE.DynamicDrawUsage)
  const colors: number[] = [], indices: number[] = [], uvs: number[] = []
  rows.forEach(([v, hex], j) => {
    const color = new THREE.Color(hex)
    for (let i = 0; i <= columns; i++) {
      colors.push(color.r, color.g, color.b)
      // Map the cut of the cloth before it billows, keeping the embroidery
      // the same size towards the narrow head of the sail.
      uvs.push(i / columns * sailWidth(v), v)
      if (j && i) {
        const p = j * (columns + 1) + i
        indices.push(p - columns - 2, p - columns - 1, p, p, p - 1, p - columns - 2)
      }
    }
  })
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  const point = new THREE.Vector3()
  function shape(sample: (p: THREE.Vector3, u: number, v: number) => void) {
    let n = 0
    for (const [v] of rows) {
      for (let i = 0; i <= columns; i++) {
        sample(point, i / columns, v)
        positions.setXYZ(n++, point.x, point.y, point.z)
      }
    }
    positions.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, shape }
}

export function createBoat() {
  const root = new THREE.Group()
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const boat = new Joinery()
  buildHull(boat)
  boat.rod([0, 0.42, mastZ], [0, 4.2, mastZ], 0.062, walnut, 0.028)
  boat.rod([0, 0.46, mastZ], [0, 0.57, mastZ], 0.087, brass)
  boat.rod([0, 4.18, mastZ], [0, 4.25, mastZ], 0.049, brass)
  boat.rod([0, 0.7, -2.17], [0, 3.68, mastZ], 0.014, rope)
  boat.rod([-0.245, 0.97, -0.868], [-0.79, 0.48, -0.25], 0.012, rope)
  for (const side of [-1, 1]) {
    boat.rod([side * 0.8, 0.48, 0.16], [0, 3.54, mastZ], 0.011, rope)
    boat.rod([side * 0.7, 0.475, 1.09], [side * 0.7, 0.55, 1.09], 0.038, brass)
  }
  // Brass-capped stern light. Both the glass and its pool on the deck
  // follow the same heave, heel and yaw as the transom.
  const lamp = lanterns(0xffdea0)
  boat.rod([0,.53,1.93],[0,.73,1.93],.055,walnut)
  boat.rod([0,.73,1.93],[0,.77,1.93],.116,brass)
  boat.rod([0,.98,1.93],[0,1.06,1.93],.128,walnut,.038)
  const glass = new THREE.CylinderGeometry(.087,.087,.21,8).translate(0,.875,1.93).toNonIndexed()
  lamp.panes.push(...glass.getAttribute('position').array)
  const stern = new THREE.Vector3(0,.875,1.93)
  lamp.light(stern,1.15,1.64)
  lamp.reflect(stern,.86)
  lamp.light(new THREE.Vector3(0,.56,1.68),1.07,.52,true)
  const lightStern = lamp.install(root)
  root.add(boat.mesh(material))

  const rig = new THREE.Group()
  rig.position.z = mastZ
  root.add(rig)
  const boom = new Joinery()
  boom.rod([0, 1.01, 0], [0, 1.23, 2.22], 0.04, walnut, 0.032)
  boom.rod([0, 1.217, 2.1], [0, 1.23, 2.22], 0.04, brass)
  rig.add(boom.mesh(material))

  const canvas = 0xfff4dd, hem = 0xe4c79a
  const rows: [number, number][] = [[0, 0xc98d53], [0.019, canvas]]
  for (let i = 1; i <= 4; i++) {
    const v = i / 5
    rows.push([v - 0.011, canvas], [v, hem], [v + 0.011, canvas])
  }
  rows.push([0.94, canvas], [1, hem])
  // Linen transmits some light even when viewed from its shaded side.
  const linen = material.clone()
  linen.emissive.set(0xffdfb9)
  linen.emissiveIntensity = 0.35
  const mainsail = cloth(linen, 12, rows)
  const jib = cloth(linen, 8, rows)
  const pennant = cloth(material, 12, [[0, 0xdc3521], [0.5, 0xff5931], [1, 0xff673f]])
  rig.add(mainsail.mesh, pennant.mesh)
  root.add(jib.mesh)

  let festive: ReturnType<typeof christmasRig> | undefined
  function setChristmas(enabled: boolean) {
    if (enabled && !festive) {
      festive = christmasRig(stations, mastZ)
      root.add(festive.lights)
    }
    if (!festive) return
    festive.lights.visible = enabled
    mainsail.mesh.material = enabled ? festive.main : linen
    jib.mesh.material = enabled ? festive.jib : linen
    pennant.mesh.material = enabled ? festive.pennant : material
  }

  function animate(time: number, speed: number, turn: number, night = 0) {
    lightStern(night)
    if (festive?.lights.visible) festive.illuminate(night)
    linen.emissiveIntensity = .35-.15*night
    const wind = THREE.MathUtils.clamp(Math.abs(speed) / 10, 0, 1)
    const swell = 0.22 + 0.17 * wind + 0.04 * Math.sin(time * 2.3)
    rig.rotation.y = -0.48 + 0.115 * turn + 0.035 * Math.sin(time * 1.25)
    mainsail.shape((p, u, v) => {
      const width = sailWidth(v)
      const belly = Math.sin(Math.PI * u) * width
      const flutter = Math.sin(4 * time + 8 * v) * u * Math.sin(Math.PI * v)
      p.set(swell * belly * (1 + v) + 0.041 * flutter,
        1.065 + 2.77 * v + 0.21 * u * width + 0.052 * belly,
        0.038 + 2.09 * u * width)
    })
    jib.shape((p, u, v) => {
      const w = u * sailWidth(v)
      const arc = Math.sin(Math.PI * u) * (1 - v)
      p.set(-0.245 * w + 0.6 * swell * arc, 0.79 + 2.73 * v + 0.18 * w + 0.08 * arc,
        -2.118 + 1.566 * v + 1.25 * w)
    })
    pennant.shape((p, u, v) => {
      const wave = 10 * u - 7 * time
      p.set(0.09 * u * Math.sin(wave), 4.015 + (v - 0.5) * 0.32 * (1 - 0.99 * u)
        + u * (0.06 * Math.cos(wave) - 0.1 * (1 - wind)), 0.98 * u)
    })
  }
  animate(0, 0, 0)
  return { root, animate, setChristmas }
}
