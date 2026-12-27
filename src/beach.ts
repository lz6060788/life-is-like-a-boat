import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createCampfire } from './campfire.ts'
import { lanterns } from './lanterns.ts'

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const up = point(0, 1, 0)
const tau = Math.PI * 2

/** Local shore at z=0. Place this whole group with the pier pointing out to sea. */
export function createBeach(height: (x: number, z: number) => number): THREE.Group {
  const parts: THREE.BufferGeometry[] = []
  const lamps = lanterns(0xffdfae)
  const sand = (x: number, z: number, lift = 0) => point(x, height(x, z) + lift, z)
  const timber = 0x79503b
  const linen = 0xfff3d9
  const coral = 0xe25d54

  function add(shape: THREE.BufferGeometry, tint: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape
    geometry.deleteAttribute('uv')
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    const color = new THREE.Color(tint)
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geometry)
  }

  function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, tint: number) {
    const dir = b.clone().sub(a)
    const bar = new THREE.CylinderGeometry(radius, radius, dir.length(), 8)
    bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()))
    const mid = a.clone().lerp(b, 0.5)
    add(bar.translate(mid.x, mid.y, mid.z), tint)
  }

  function cloth(tint: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d?: THREE.Vector3) {
    const panel = new THREE.BufferGeometry().setFromPoints(d ? [a, b, c, a, c, d] : [a, b, c])
    panel.computeVertexNormals()
    add(panel, tint)
  }

  // The deck planks are uneven at their ends, with occasional sun-bleached boards.
  const boards = [0xba8963, 0xc39573, 0xd1a17d, 0xc08c6a, 0xb78362, 0xd2a582, 0xc09071]
  const step = 4.75 / 22
  const pierEnd = 3.73
  for (let i = 0; i < 22; i++) {
    const z = -0.85 + (i + 0.5) * step
    const board = new THREE.BoxGeometry(1.55 + 0.045 * Math.sin(i * 12), 0.088, step - 0.014)
    add(board.rotateY(0.006 * Math.sin(i * 5)).translate(0.019 * Math.sin(i * 8), 0.386, z), boards[i % 7])
    if (i % 3 !== 0) {
      const grain = new THREE.BoxGeometry(0.24 + 0.2 * Math.cos(i), 0.003, 0.01)
      add(grain.translate(0.38 * Math.sin(i * 16), 0.431, z + 0.04), 0x9e7357)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 0.722
    add(new THREE.BoxGeometry(0.14, 0.21, 4.72).translate(side * 0.58, 0.24, 1.525), timber)
    let last: THREE.Vector3 | undefined
    for (const z of [-0.65, 1.49, pierEnd]) {
      const top = 0.87 + Math.sin(4 * z + x) * 0.085
      rod(point(x, Math.min(-1.1, height(x, z) - 0.1), z), point(x, top, z), 0.082, 0x5e4336)
      rod(point(x, top, z), point(x, top + 0.009, z), 0.077, 0xbf9771)
      if (z === pierEnd) {
        const center = point(x,top+.19,z)
        rod(point(x,top,z),point(x,top+.055,z),.143,0x49332a)
        const glass = new THREE.CylinderGeometry(.099,.109,.27,8,1,true).toNonIndexed()
        lamps.panes.push(...glass.translate(center.x,center.y,center.z).getAttribute('position').array)
        rod(point(x,top+.33,z),point(x,top+.39,z),.139,0x49332a)
        lamps.light(center,1.55,.78)
        lamps.light(point(x*.83,.445,z-.13),1.32,.37,true)
        lamps.reflect(center,.86)
      }
      const knot = point(x, top - 0.13, z)
      for (const dy of [-0.02, 0.02]) {
        add(new THREE.TorusGeometry(0.083, 0.021, 4, 10).rotateX(Math.PI / 2)
          .translate(x, knot.y + dy, z), 0xe5c791)
      }
      // Leave the boat side clear for boarding.
      if (side > 0 && last) {
        const low = knot.clone().lerp(last, 0.5)
        low.y -= 0.37
        const cord = new THREE.QuadraticBezierCurve3(last, low, knot)
        add(new THREE.TubeGeometry(cord, 9, 0.018, 5), 0xc69963)
      }
      last = knot
    }
  }

  // Ten curved panels with a scalloped hem and exposed wooden finial.
  const summerStart = parts.length
  const pole = sand(-3.33, -2.17)
  rod(pole, pole.clone().addScaledVector(up, 2.42), 0.042, timber)
  add(new THREE.SphereGeometry(0.087, 8, 5).translate(pole.x, pole.y + 2.41, pole.z), 0xf1b455)
  function canopy(panel: number, u: number, r: number, hem = 0) {
    const angle = (panel + u + 0.2) * tau / 10
    const bulge = Math.sin(u * Math.PI)
    const radius = r * (1.38 - 0.043 * bulge)
    const y = 2.35 - 0.29 * r - 0.22 * r * r + bulge * (0.08 * r - hem)
    return point(pole.x + Math.cos(angle) * radius, pole.y + y - hem, pole.z + Math.sin(angle) * radius)
  }
  for (let i = 0; i < 10; i++) {
    const tint = i % 2 === 0 ? coral : linen
    for (let j = 0; j < 4; j++) {
      const a = (r: number, h = 0) => canopy(i, j / 4, r, h)
      const b = (r: number, h = 0) => canopy(i, (j + 1) / 4, r, h)
      cloth(tint, a(0), b(0.5), a(0.5))
      cloth(tint, a(0.5), b(0.5), b(1), a(1))
      cloth(tint, a(1), b(1), b(1, 0.079), a(1, 0.079))
    }
  }

  function chair(x: number, z: number, yaw: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const local = (u: number, y: number, v: number) => {
      const p = point(x + u * c + v * s, height(x, z) + y, z + v * c - u * s)
      if (y === 0) p.y = height(p.x, p.z) - 0.04
      return p
    }
    const profile = [[1.06, -0.58], [0.46, -0.21], [0.32, -0.06], [0.29, 0.12], [0.41, 0.6]]
    for (let i = 0; i < 7; i++) {
      const u = -0.35 + i * 0.1
      const edge = (offset: number, j: number) => local(u + offset, profile[j][0], profile[j][1])
      for (let j = 1; j < profile.length; j++) {
        cloth(i % 2 ? linen : 0x28758a, edge(0, j - 1), edge(0, j), edge(0.1, j), edge(0.1, j - 1))
      }
    }
    for (const side of [-1, 1]) {
      const u = side * 0.38
      rod(local(u, 1.1, -0.62), local(u, 0, 0.39), 0.032, timber)
      rod(local(u, 0, -0.56), local(u, 0.4, 0.62), 0.033, timber)
      rod(local(u, 0, -0.56), local(u, 0.56, -0.1), 0.028, timber)
    }
    rod(local(-0.41, 1.06, -0.58), local(0.41, 1.06, -0.58), 0.035, timber)
    rod(local(-0.41, 0.4, 0.6), local(0.41, 0.4, 0.6), 0.035, timber)
  }
  chair(-0.42, -3.52, 0.28)
  chair(2.55, -3.45, -0.36)

  // Drape the beach towel over the sand. A straw hat lies on the upper end.
  const towel = (u: number, v: number) => sand(-1.57 + u + v * 0.22, -1.91 + v - u * 0.22, 0.024)
  const bands = [-0.81, -0.71, -0.66, -0.56, -0.42, 0, 0.42, 0.56, 0.66, 0.71, 0.81]
  for (let i = 1; i < bands.length; i++) {
    const a = bands[i - 1], b = bands[i]
    const tint = Math.abs((a + b) / 2) > 0.56 && i !== 2 && i !== 9 ? coral : linen
    cloth(tint, towel(-0.36, a), towel(-0.36, b), towel(0.36, b), towel(0.36, a))
  }
  const hat = towel(-0.02, -0.4)
  rod(hat, hat.clone().addScaledVector(up, 0.035), 0.24, 0xefbc73)
  rod(hat, hat.clone().addScaledVector(up, 0.14), 0.132, 0xe7ae5c)
  rod(hat.clone().addScaledVector(up, 0.04), hat.clone().addScaledVector(up, 0.08), 0.136, 0x9b493e)

  const summer = parts.splice(summerStart)
  // Stone ring, ash and crossed pieces of charred driftwood.
  const pit = sand(1.05, -2.93)
  for (let i = 0; i < 12; i++) {
    const t = tau * i / 12
    const p = sand(pit.x + Math.cos(t) * 0.39, pit.z + Math.sin(t) * 0.39, 0.044)
    const stone = new THREE.DodecahedronGeometry(0.107 + 0.019 * Math.sin(i * 4))
    add(stone.scale(1.19, 0.85, 1).rotateY(t).translate(p.x, p.y, p.z), i % 2 ? 0x897669 : 0x675952)
  }
  rod(pit.clone().addScaledVector(up, -0.07), pit.clone().addScaledVector(up, 0.041), 0.33, 0x706056)
  for (let i = 0; i < 4; i++) {
    const x = Math.cos(i * 1.21) * 0.32, z = Math.sin(i * 1.21) * 0.32
    rod(pit.clone().add(point(x, 0.093, z)), pit.clone().add(point(-x, 0.12 + 0.08 * i, -z)),
      0.058, i % 2 ? 0x45302c : 0x352c2d)
  }

  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? -1 : 1
    const p = sand(i * 0.122 + 0.106 * side, -0.94 - 0.23 * i, 0.009)
    const print = new THREE.SphereGeometry(1, 7, 4).scale(0.052, 0.009, 0.109)
    add(print.rotateY(-0.46 - side * 0.12).translate(p.x, p.y, p.z), 0xc49e78)
  }

  const group = new THREE.Group()
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(mergeGeometries(parts), material)
  mesh.castShadow = mesh.receiveShadow = true
  const lounging = new THREE.Mesh(mergeGeometries(summer), material)
  lounging.castShadow = lounging.receiveShadow = true
  group.userData.setChristmas = (enabled: boolean) => { lounging.visible = !enabled }
  const fire = createCampfire(pit,height)
  group.add(mesh,lounging,fire)
  const illuminate = lamps.install(group)
  group.userData.update = (time:number,night=0) => {
    fire.userData.update(time,night)
    illuminate(night)
  }
  group.userData.update(0)
  return group
}
