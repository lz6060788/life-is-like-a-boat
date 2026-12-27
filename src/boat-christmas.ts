import * as THREE from 'three'
import { lanterns } from './lanterns.ts'
import { sculpture, V } from './wonders/model.ts'

const red = 0xed1934, gold = 0xffbd42, ivory = 0xfff9e7

// Fold the six arms into one sector. Broad stitches and a single fork
// per arm keep the snowflake legible at the normal sailing distance.
function motif(u: number, v: number) {
  const x = (u - .28) / .223, y = (v - .357) / .226
  const r = Math.hypot(x, y)
  if (r < .147) return gold
  if (r < 1) {
    const angle = Math.atan2(x, y), sector = Math.PI / 3
    const a = angle - Math.round(angle / sector) * sector
    const along = r * Math.cos(a), across = r * Math.abs(Math.sin(a))
    if (across < .102 || (across < .34 && Math.abs(along - across - .43) < .13)) return ivory
  }
  if (Math.abs(u - .121) + Math.abs(v - .717) < .053 ||
      Math.abs(u - .682) + Math.abs(v - .175) < .049) return gold
  return red
}

function sail(main: boolean) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + .5) / size, v = (j + .5) / size
    const trim = v < .027 || u < .018 || u + .98 * v > .965
    const stripe = v > .053 && v < .099
    const color = trim ? gold : main ? (stripe ? ivory : motif(u, v)) : (stripe ? red : ivory)
    const k = (j * size + i) * 4
    pixels[k] = color >> 16
    pixels[k + 1] = color >> 8
    pixels[k + 2] = color
    pixels[k + 3] = 255
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return new THREE.MeshLambertMaterial({
    map, vertexColors: true, side: THREE.DoubleSide,
    emissive: 0xffede0, emissiveMap: map, emissiveIntensity: .36,
  })
}

// Lay the wreath around the stern lantern. The open centre lets the light
// reach the deck and the ribbon sits forward of the glass, clear of the tiller.
function wreath(art: ReturnType<typeof sculpture>) {
  const center = new V(0, .7, 1.79)
  art.add(new THREE.TorusGeometry(.34, .096, 5, 18).rotateX(Math.PI / 2)
    .translate(center.x, center.y, center.z), 0x084837)
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9
    const sprig = center.clone().add(new V(.35 * Math.sin(a), .045, .35 * Math.cos(a)))
    art.add(new THREE.IcosahedronGeometry(1).scale(.169, .099, .108)
      .rotateY(a + .44).translate(sprig.x, sprig.y, sprig.z), i % 2 ? 0x128450 : 0x086247)
    if (i % 4 === 0) art.pebble(sprig.add(new V(0, .098, 0)), .059, .059, .059, red)
  }
  const knot = new V(0, .85, 1.44)
  for (const side of [-1, 1]) {
    const loop = new THREE.TorusGeometry(.093, .053, 5, 10)
    art.add(loop.scale(1.25, .92, 1).rotateZ(side * .36).rotateX(-1.18)
      .translate(side * .153, knot.y, knot.z), red)
    art.rod(knot, new V(side * .14, .733, 1.22), .04, .075, 0xbc1129, 4)
  }
  art.pebble(knot, .087, .083, .086, gold)
}

export function christmasRig(stations: [number, number, number][], mastZ: number) {
  const main = sail(true), jib = sail(false)
  const pennant = new THREE.MeshLambertMaterial({
    color: 0x00865b, emissive: 0x00442c, side: THREE.DoubleSide,
  })
  const lights = new THREE.Group()
  const bulbs = lanterns(0xffce5b)
  const art = sculpture()
  const bead = new THREE.IcosahedronGeometry(1).getAttribute('position')
  function bulb(at: THREE.Vector3, radius: number) {
    for (let i = 0; i < bead.count; i++) {
      bulbs.panes.push(at.x + radius * bead.getX(i), at.y + radius * bead.getY(i), at.z + radius * bead.getZ(i))
    }
    bulbs.light(at, 5.4 * radius, 1.16)
  }
  // Fit the bulbs to the actual gunwales, leaving the fishing rod clear.
  for (const [z, beam, rim] of stations.slice(1, -1)) {
    for (const side of [-1, 1]) bulb(new V(side * beam, rim + .047, z), .073)
  }

  // Raised end posts keep the sagging strings outside the sweep of both
  // sails, even when the boom swings out and the cloth fills with wind.
  const hook = new V(.081, 4.23, mastZ)
  art.rod(new V(0, 4.23, mastZ), hook, .029, .027, gold)
  function garland(base: THREE.Vector3, top: THREE.Vector3, bend: THREE.Vector3) {
    art.rod(base, top, .036, .028, 0x883524)
    art.pebble(top, .07, .07, .07, gold)
    const wire = new THREE.QuadraticBezierCurve3(hook, bend, top)
    art.add(new THREE.TubeGeometry(wire, 16, .019, 5), 0x135536)
    for (let i = 1; i <= 7; i++) {
      const socket = wire.getPointAt(i / 8)
      const glass = socket.clone().add(new V(0, -.121, 0))
      art.rod(socket, glass, .026, .047, 0xb87021, 5)
      bulb(glass, i % 2 ? .102 : .088)
    }
  }
  garland(new V(0, .71, -2.17), new V(0, 1.16, -2.34), new V(.13, 2.46, -1.47))
  garland(new V(.26, .59, 2.04), new V(.26, 1.62, 2.04), new V(.14, 2.52, .84))
  wreath(art)
  lights.add(art.mesh())

  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5, radius = i % 2 ? .136 : .31
    const x = Math.sin(angle) * radius, y = Math.cos(angle) * radius
    if (i) star.lineTo(x, y)
    else star.moveTo(x, y)
  }
  star.closePath()
  const crown = new THREE.ExtrudeGeometry(star, {
    depth: .07, bevelSegments: 1, bevelSize: .014, bevelThickness: .022,
  })
  crown.rotateY(-Math.PI / 2).translate(.035, 4.39, mastZ)
  bulbs.panes.push(...crown.getAttribute('position').array)
  bulbs.light(new THREE.Vector3(0, 4.39, mastZ), .93, 1.6)
  const glow = bulbs.install(lights)
  function illuminate(night: number) {
    glow(.45 + .55 * night)
    main.emissiveIntensity = jib.emissiveIntensity = .36 - .1 * night
  }
  illuminate(0)
  return { main, jib, pennant, lights, illuminate }
}
