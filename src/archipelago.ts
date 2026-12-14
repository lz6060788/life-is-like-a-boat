import { clamp, lerp, noise, randomFrom, smooth } from './noise.ts'
import { chainAt, type Site, type Zone } from './regions.ts'
export { cellSize } from './regions.ts'

export interface Point { x: number; z: number }
export interface Grove extends Point { angle: number; scale: number; palms: number }
export interface Rock extends Point { radius: number; top: number }
export interface Island extends Point {
  key: string
  seed: number
  zone: Zone
  radius: number
  sites: Grove[]
  rocks: Rock[]
  pier?: Point
  coast: (x: number, z: number) => number
  height: (x: number, z: number) => number
}

// Describe the coast once in island coordinates. Land is negative, open water positive.
// These same continuous fields drive the mesh, dressing, and boat collisions.
const tau = Math.PI * 2
export const homePier = { x: 4.8, z: -14.35 }

// Optical depth reaches the deep ocean colour at 10.3 m. Put the entire
// transition inside the mesh, following the coast rather than the tile bounds.
export const shelfMargin = 24
export function shelfDepth(distance: number, x: number, z: number, outside: number) {
  const variation = noise(x * .083 + 31, z * .083) + .48 * noise(x * .193, z * .193 - 65)
  const run = distance + smooth(2, 10, distance) * variation * 1.58
  const shoal = run * .34 + smooth(0, 3, run) * (
    .17 * noise(x * .34 + 52, z * .34) + .32 * noise(x * .21 + 17, z * .21))
  const ocean = shoal + Math.max(0, run - 4) ** 2 * .024
  const lagoon = Math.min(shoal, 2.96 + .21 * variation)
  return Math.min(13, lerp(lagoon, ocean, outside))
}

export function islandAt(i: number, j: number): Island | null {
  const first = chainAt(i,j)[0]
  return first ? makeIsland(first) : null
}

export function makeIsland({ x,z,key,seed,zone,angle,primary }: Site): Island {
  const home = key === '0/0'
  const rand = randomFrom(seed)
  const kind = home ? 0 : rand()
  const coral = zone === 'coral', stacks = zone === 'stacks', mangroves = zone === 'mangroves'
  const ring = home || (!stacks && (primary ? (coral || mangroves || kind < .56) : kind < .12))
  const reef = !primary && coral && kind > .53
  const ridge = !ring && (reef || (stacks ? kind < .62 : kind > .78))
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const length = home ? 20.4 : ring ? 13 + rand() * 5 : primary ? 17 + rand()*4 :
    ridge ? 10 + rand() * 9 : (stacks || mangroves ? 7 : 4) + rand() * 9
  const width = home ? 5.25 : ring ? (coral ? 2.75 : 4) + rand() * 1.65 :
    ridge ? (stacks ? 4.4 : 2.8) + rand()*2.7 : length * (.55 + rand() * .33)
  const stretch = home ? 1.235 : 1 + rand() * .21
  const radius = Math.ceil((ring ? (length + width) * stretch :
    ridge ? length * .8 + width * 1.75 : length) + shelfMargin)
  const gap = home ? 1.38 : 1.1 + rand() * .9
  const halfGap = home ? .54 : (mangroves ? 1 : .53) + rand() * .73
  const phase = home ? 0 : rand() * 95
  const c1 = Math.cos(gap), s1 = Math.sin(gap)
  const capCos = Math.cos(halfGap)
  const cap1x = length * Math.cos(gap - halfGap), cap1z = length * Math.sin(gap - halfGap)
  const cap2x = length * Math.cos(gap + halfGap), cap2z = length * Math.sin(gap + halfGap)
  const bend = rand() * .92 - .46
  const localPoint = (u: number, v: number) => ({ x: u * cos - v * sin, z: v * cos + u * sin })
  const coast = (px: number, pz: number) => {
    const a = px * cos + pz * sin, v = pz * cos - px * sin
    const u = a / stretch
    let d: number
    if (ring) {
      const r = Math.sqrt(u * u + v * v)
      if (u * c1 + v * s1 > capCos * r) {
        d = Math.sqrt(Math.min((u-cap1x)**2 + (v-cap1z)**2, (u-cap2x)**2 + (v-cap2z)**2)) - width
      } else d = Math.abs(r - length) - width
    } else if (ridge) {
      const t = clamp(a / length, -1, 1)
      d = Math.hypot(a - length * .73 * t, v - bend * length * (t*t - .4)) - width
      if (reef) d += width + .8
      else d += Math.cos(t * 5 + phase) * width * .69
    } else {
      d = Math.sqrt((a * width / length)**2 + v * v) - width
    }
    const crinkle = 1.55 * noise(px * .17 + phase, pz * .17) +
      .48 * noise(px * .44, pz * .44 + phase) + .18 * noise(px * 1.27, pz * 1.27)
    const shaped = d + crinkle + .75 * noise(px * .32, pz * .13 + 74)
    if (!home) return shaped
    // A calm, even strip of beach beneath the pier.
    const apron = smooth(2.6, 6.8, Math.hypot(px - homePier.x, (pz - homePier.z) * 1.35))
    return shaped * apron + (pz - homePier.z) * (1 - apron)
  }
  const height = (px: number, pz: number) => {
    const d = coast(px, pz)
    if (d <= 0) {
      const detail = noise(px * .34 + 52, pz * .34) * .16 + noise(px * 1.21, pz * 1.21) * .04
      return 1.55 * (1 - Math.exp(d * .245)) + detail * smooth(0, 2, -d)
    }
    // The elliptical field measures distance in its short-axis units. Recover
    // metre-scale spacing offshore so narrow cays don't have long rectangular shelves.
    const r = Math.hypot(px, pz)
    const eccentricity = ring ? stretch : ridge ? 1 : length / width
    const u = px * cos + pz * sin
    const metric = 1 / Math.sqrt(1 - (1 - 1 / (eccentricity ** 2)) * u*u / (r*r + .001))
    const run = d * lerp(1, metric, smooth(0, 6, d))
    const outside = ring ? smooth(length * .82, length * 1.48, r) : 1
    // Broaden the turquoise banks without altering the waterline or mesh edges.
    const bank = coral ? run * lerp(.67,1,smooth(9,18,run)) : run
    return -shelfDepth(bank, px + phase, pz, outside)
  }
  const sites: Grove[] = []
  function grove(p: Point, tangent: number, scale: number, palms: number) {
    if (coast(p.x, p.z) < -1.3) sites.push({ ...p, angle: tangent + angle, scale, palms })
  }
  if (home) {
    // Leave alternating areas of uninterrupted sand and taller palm groves.
    for (const [a, scale, palms] of [
      [-2.94, 1.13, 1], [-2.43, 1.14, 3], [-1.7, 1.17, 1],
      [-1.06, .73, 0], [-.74, 1.1, 2], [-.37, .89, 1],
      [.15, 1.06, 2], [.48, .83, 1], [2.38, 1.02, 2], [2.88, .77, 0],
    ]) {
      const r = length + (rand() - .26) * 2.6 + (a === -1.06 ? 1.3 : 0)
      grove({ x: stretch * r * Math.cos(a), z: r * Math.sin(a) }, a + Math.PI / 2, scale, palms)
    }
  } else if (ring && !mangroves) {
    for (let a = gap + halfGap; a < gap + tau - halfGap; a += .4 + rand() * .38) {
      grove(localPoint(length * stretch * Math.cos(a), length * Math.sin(a)), a + Math.PI/2, .68 + rand() * .47, Math.floor(rand() * 4))
    }
  } else if (!reef && !stacks && !mangroves) {
    for (let u = -.7; u <= .8; u += 7.3 / length) {
      grove(localPoint(u * length, ridge ? bend * length * (u*u - .4) : (rand() - .5) * width),
        rand() - .5, .7 + rand() * .45, 1 + Math.floor(rand() * 3))
    }
    // A tiny sand cay may have just enough room for one tree, at its centre.
    if (sites.length === 0 && (seed & 3) !== 0) grove(localPoint(0, 0), 0, .75, 1)
  }
  const rocks: Rock[] = []
  for (let k = 0; k < (ring ? 17 : reef ? 19 : 7); k++) {
    const a = rand() * tau
    const r = length + (ring && rand() < .28 ? -1 : 1) * (width + rand() * 3)
    const p = ring ? localPoint(r * stretch * Math.cos(a), r * Math.sin(a)) :
      localPoint((rand() - .5) * length * 2, (rand() - .5) * width * 3)
    const d = coast(p.x, p.z)
    if (d < .95 || d > 6 || (home && p.z > 10 && Math.abs(p.x - 3) < 6)) continue
    if (home && Math.hypot(p.x - homePier.x, p.z - homePier.z) < 10) continue
    const size = .45 + rand() * .91
    rocks.push({ ...p, radius: size, top: size * (.58 + rand() * .83) })
  }
  if (home) {
    rocks.push({ x: -10.3, z: -10.1, radius: .76, top: .83 },
      { x: -9.34, z: -9.78, radius: .44, top: .32 },
      { x: 14.25, z: 23.35, radius: 1.05, top: .94 })
  }

  return { key, x, z, seed, zone, radius, sites, rocks, pier: home ? homePier : undefined, coast, height }
}
