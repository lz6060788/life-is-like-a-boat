import * as THREE from 'three'
import { homePier } from './archipelago.ts'
import { lanterns } from './lanterns.ts'
import { homePlaces } from './places.ts'
import { sculpture, V } from './wonders/model.ts'
import { addGarlands, fairyLights } from './christmas-lights.ts'
import { addChristmasVillage } from './christmas-village.ts'
import { createChristmasSleigh } from './christmas-sleigh.ts'

const tau = 2 * Math.PI
const ruby = 0xe52b39, gold = 0xffb437, cream = 0xffedbe

/** The firs, parcels and pier lights share one shadow caster and one lantern batch. */
export function createChristmasHarbor() {
  const group = new THREE.Group()
  const { height } = homePlaces[0]
  const art = sculpture()
  const lamps = lanterns(0xffdf84)
  const fairy = fairyLights()
  const bulb = new THREE.IcosahedronGeometry(1).getAttribute('position')
  function light(p: THREE.Vector3, r: number) {
    for (let i = 0; i < bulb.count; i++) {
      lamps.panes.push(p.x + r * bulb.getX(i), p.y + r * bulb.getY(i), p.z + r * bulb.getZ(i))
    }
    lamps.light(p, 7.5 * r, .93)
  }

  // Face the star towards the raised sailing camera. The folded facets catch
  // sunlight at noon, while its golden rim stays legible against bright snow.
  function star(center: THREE.Vector3, r: number) {
    const tip = (i: number, radius: number) => {
      const a = i * tau / 10, d = radius * (i % 2 ? .46 : 1)
      const h = Math.cos(a) * d
      return center.clone().add(new V(Math.sin(a) * d, .73 * h, -.68 * h))
    }
    const peak = center.clone().add(new V(0, .24 * r, .26 * r))
    const rim: THREE.Vector3[] = []
    for (let i = 0; i < 10; i++) {
      const a = tip(i, .85 * r), b = tip(i + 1, .85 * r)
      const c = tip(i, r), d = tip(i + 1, r)
      rim.push(a, b, c, c, b, d)
      lamps.panes.push(...a.toArray(), ...peak.toArray(), ...b.toArray())
    }
    art.add(new THREE.BufferGeometry().setFromPoints(rim), 0xe58c1d)
    lamps.light(peak, 3.8 * r, 1.48)
    lamps.reflect(center, .69)
  }

  function fir(x: number, z: number, s: number, decorated = false) {
    const y = height(x, z)
    const at = (h: number) => new V(x, y + h * s, z)
    art.rod(at(-.26), at(2), .33 * s, .23 * s, 0x704333)
    for (let tier = 0; tier < 4; tier++) {
      const radius = 3.35 - tier * .67, base = 1.2 + tier * 1.94
      const n = 24 - tier * 4
      const wire: THREE.Vector3[] = []
      const needles: THREE.Vector3[] = [], snow: THREE.Vector3[] = [], lip: THREE.Vector3[] = []
      const top = at(base + 3.05)
      // Stagger the tiers and alternate long drooping boughs with short ones.
      // The snow stops above the tips, leaving dark green scallops between layers.
      function branch(i: number) {
        const a = tau * i / n + tier * .23 + x
        const tip = i % 2 ? 0 : 1
        const point = (r: number, h: number) => at(base + h)
          .add(new V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s * radius * r))
        return {
          end: point(.92 + .12 * tip, .24 - .35 * tip),
          edge: point(.7 + .18 * tip, .94 - .36 * tip + .09 * Math.sin(5 * a)),
          cap: point(.65 + .16 * tip, 1.07 - .3 * tip),
          hook: point(.88 + .12 * tip, .47 + .24 * Math.cos(i * Math.PI / 2)),
        }
      }
      for (let i = 0; i < n; i++) {
        const a = branch(i), b = branch(i + 1)
        needles.push(a.end, a.edge, b.end, b.end, a.edge, b.edge)
        lip.push(a.edge, a.cap, b.edge, b.edge, a.cap, b.cap)
        snow.push(a.cap, top, b.cap)
        if (!decorated) continue
        const p = a.hook
        wire.push(p)
        if (i % 2) {
          fairy.add(p, s * .22, (i - 1) / 2 + tier)
          if (i % 4 === 1) lamps.light(p, 2.1 * s, .32)
        }
        else {
          const r = (.32 - .024 * tier) * s
          art.rod(p, p.clone().add(new V(0, -.1 * s, 0)), .068 * s, .09 * s, gold)
          art.pebble(p.clone().add(new V(0, -r, 0)), r, r, r, i % 6 ? ruby : gold)
        }
      }
      art.add(new THREE.BufferGeometry().setFromPoints(needles), tier % 2 ? 0x217558 : 0x115b48)
      art.add(new THREE.BufferGeometry().setFromPoints(lip), 0xc0d8e9)
      art.add(new THREE.BufferGeometry().setFromPoints(snow), 0xf4fbff)
      if (decorated) {
        const path = new THREE.CatmullRomCurve3(wire, true)
        art.add(new THREE.TubeGeometry(path, 2 * n, .047 * s, 4, true), gold)
      }
    }
    if (decorated) {
      art.rod(at(9.84), at(10.7), .066 * s, .066 * s, gold)
      star(at(10.66), s * 1.25)
      // The lowest lights spill onto the presents and the snow at the foot.
      for (const side of [-1, 1]) {
        lamps.light(at(1.4).add(new V(side * 2.14 * s, 0, 2.51 * s)), 5.1 * s, .32, true)
      }
    }
  }

  function lantern(hook: THREE.Vector3) {
    const at = (down: number) => hook.clone().add(new V(0, -down, 0))
    art.rod(hook, at(.36), .038, .038, 0x4c3224)
    art.rod(at(.26), at(.48), .09, .35, ruby)
    art.rod(at(.89), at(.98), .31, .32, gold)
    light(at(.68), .3)
    lamps.light(at(.68), 3.2, .68)
    lamps.light(at(1.3), 3.8, .42, true)
  }

  function parcel(x: number, z: number, size: number, yaw: number, paper: number, ribbon: number) {
    const y = height(x, z)
    function box(w: number, h: number, d: number, lift: number, color: number) {
      art.add(new THREE.BoxGeometry(w * size, h * size, d * size)
        .rotateY(yaw).translate(x, y + size * lift, z), color)
    }
    box(1, 1.01, 1, .28, paper)
    box(1.07, .21, 1.07, .79, paper)
    box(.19, 1.14, 1.08, .34, ribbon)
    box(1.08, 1.15, .19, .34, ribbon)
    for (const side of [-1, 1]) {
      const bow = new THREE.TorusGeometry(.139, .049, 4, 9)
      art.add(bow.scale(1.24, .65, 1).rotateZ(side * .55).translate(side * .15, 1.02, 0)
        .rotateY(yaw).scale(size, size, size).translate(x, y, z), ribbon)
    }
  }

  // Set the hat back and tip the face up to greet the elevated camera.
  function snowman(x: number, z: number) {
    const snow = 0xf7fcff, coal = 0x1b283a, wood = 0x65392b
    const base = new V(x, height(x, z) - .12, z)
    const body = (a: number, b: number, c: number) => base.clone().add(new V(a, b, c))
    const tilt = new THREE.Euler(-.57, .23, -.12, 'YXZ')
    const face = (a: number, b: number, c: number) => body(0, 3.55, .11)
      .add(new V(a, b, c).applyEuler(tilt))
    for (const [h, z, r] of [[1.05, 0, 1.39], [2.36, .06, 1.08], [3.55, .11, .97]]) {
      const p = body(0, h, z)
      art.add(new THREE.IcosahedronGeometry(r, 2).translate(p.x, p.y, p.z), snow)
    }
    for (const side of [-1, 1]) {
      const wrist = body(side * 1.82 - .12, 2.56 - side * .49, .6)
      art.rod(body(side * .7, 2.22, .3), wrist, .115, .08, wood)
      for (let i = -1; i <= 1; i++) {
        const end = wrist.clone().add(new V(side * (.58 - .18 * i * i), .34 * i - side * .31, .06))
        art.rod(wrist, end, .08, .049, wood)
      }
      if (side > 0) lantern(wrist)
      art.pebble(face(side * .37, .13, .88), .143, .154, .145, coal)
      art.pebble(face(side * .37 - .056, .195, 1), .042, .042, .042, snow)
      art.pebble(face(side * .61, -.08, .74), .142, .111, .099, 0xfb8c75)
    }
    for (let i = -2; i <= 2; i++) {
      art.pebble(face(i * .179, -.38 + .039 * i * i, .88), .067, .067, .067, coal)
    }
    art.rod(face(0, -.015, .9), face(.43, -.14, 1.66), .179, .016, 0xff761b, 9)
    const hat = (h: number) => face(0, h, 0)
    art.rod(hat(.61), hat(.74), 1.13, 1.13, coal, 18)
    art.rod(hat(.72), hat(1.47), .74, .79, coal, 18)
    art.rod(hat(.75), hat(.99), .76, .77, ruby, 18)
    for (const a of [.36, .6]) art.pebble(face(a, .89, .64), .13, .132, .13, gold)

    const scarf = new THREE.TorusGeometry(.91, .25, 6, 16).rotateX(Math.PI / 2)
    art.add(scarf.rotateZ(.11).translate(x, base.y + 2.92, z + .18), ruby)
    for (const [angle, length] of [[-.35, 1.44], [.21, 1.12]]) {
      for (const [a, b, tint] of [[0, .74, ruby], [.74, .84, cream], [.84, 1, ruby]]) {
        const tail = new THREE.BoxGeometry(.39, (b - a) * length, .14)
        art.add(tail.translate(0, -(a + b) * length / 2, 0).rotateZ(angle).rotateX(-.23)
          .translate(x - .55, base.y + 2.92, z + 1.08), tint)
      }
    }
    for (const [h, d] of [[2.37, 1.09], [1.87, 1.12], [1.33, 1.35]]) {
      art.pebble(body(.23, h, d), .13, .13, .13, coal)
    }
  }

  snowman(homePier.x - 4.5, homePier.z - 2.25)
  fir(-11.7, -15.92, 1.09, true)
  fir(-7.2, -16.3, .41)
  fir(10.1, -16.1, .63, true)
  parcel(-14.25, -13.35, 1.22, .17, ruby, gold)
  parcel(-13, -12.65, .88, -.34, gold, ruby)
  parcel(-8.45, -14.87, 1.02, -.24, ruby, cream)
  parcel(11.89, -14.51, .92, .25, ruby, cream)

  // Smaller groups frame the two sides of the lagoon and the southern channel.
  fir(20, -3, .46)
  fir(23.5, -2.5, .61)
  fir(-24.8, 1.4, .55)
  fir(-27.5, .7, .36)
  fir(-12.2, 17.2, .4)
  fir(-8.7, 20, .66, true)
  parcel(-7, 21.4, 1.1, .28, ruby, cream)
  parcel(-6.1, 20.6, .75, -.16, gold, ruby)
  fir(16.6, 16.5, .7, true)
  fir(20, 15.4, .35)
  parcel(14.78, 18.23, .94, -.14, gold, ruby)
  parcel(15.89, 18.95, .75, .23, ruby, cream)
  addChristmasVillage(art, lamps)
  addGarlands(art, lamps, fairy, height)

  // Candy-cane lanterns mark the path through the trees on either shore.
  for (const [x, z] of [[-21.7, -7.6], [-23, 2.7], [-14.9, 16], [16.4, -12.2], [21.9, 5.8]]) {
    const side = Math.sign(x), base = height(x, z)
    const hook = (a: number) => new V(x + side * .64 * (Math.cos(a) - 1), base + 2.91 + .64 * Math.sin(a), z)
    let p = new V(x, base - .15, z)
    for (let i = 1; i <= 16; i++) {
      const q = i < 9 ? new V(x, base + i * 2.91 / 9, z) : hook((i - 9) * Math.PI / 7)
      art.rod(p, q, .14, .14, i % 2 ? ruby : 0xfffbef)
      p = q
    }
    lantern(p)
  }

  // Run the cords above the deck, leaving both lamps at the seaward end intact.
  for (const side of [-1, 1]) {
    const x = homePier.x + side * .72
    const a = new V(x, 3.18, homePier.z - .65), b = new V(x, 2.82, homePier.z + 3.32)
    for (const p of [a, b]) {
      art.rod(new V(x, .43, p.z), p, .06, .05, 0x754733)
      art.pebble(p, .125, .13, .125, ruby)
    }
    const low = a.clone().lerp(b, .5)
    low.y -= 1.23
    const cord = new THREE.QuadraticBezierCurve3(a, low, b)
    art.add(new THREE.TubeGeometry(cord, 16, .027, 5), 0x315847)
    for (let i = 1; i < 9; i++) {
      const socket = cord.getPoint(i / 9)
      const p = socket.clone().add(new V(0, -.16, 0))
      art.rod(socket, p, .03, .05, 0x503629)
      light(p, .105)
      if (i === 4) lamps.reflect(p, .62)
    }
  }

  const mesh = art.mesh()
  mesh.castShadow = true
  // Retain the rich colours of timber, berries and ribbons in the lamplight.
  const warmth = { value: 0 }
  mesh.material.onBeforeCompile = shader => {
    shader.uniforms.warmth = warmth
    shader.fragmentShader = 'uniform float warmth;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += warmth * diffuseColor.rgb * vec3(1.,.55,.25)
        * (.28 + .72 * smoothstep(.05,.54,diffuseColor.r - diffuseColor.b));`)
  }
  group.add(mesh)
  const illuminate = lamps.install(group)
  const twinkle = fairy.install(group)
  const sleigh = createChristmasSleigh()
  group.add(sleigh.group)
  let departure: number | undefined
  function update(time: number, night: number) {
    if (!group.visible) {
      departure = undefined
      return
    }
    // Start each appearance over the channel, also when toggled mid-voyage.
    if (departure === undefined || time < departure) departure = time
    sleigh.update(time - departure + 3.4, night)
    warmth.value = .09 + .32 * night
    twinkle(time, night)
    illuminate(.52 + night * .33 + .045 * Math.sin(1.57 * time))
  }
  return { group, update, sleigh: sleigh.position }
}
