import { makeIsland, shelfDepth, shelfMargin, type Island, type Point } from './archipelago.ts'
import { approaches, chainAt, zones, type Zone } from './regions.ts'
import { hash, noise } from './noise.ts'
import { stiltFootprints } from './stilts.ts'

export const names = {
  lighthouse: '礁岩灯塔',
  arch: '潮门石拱',
  village: '水上渔村',
  dolphins: '海豚水道',
}
export type Landmark = keyof typeof names

export interface Place extends Island {
  landmark?: Landmark
  coral?: Point[]
}

// Local reefs have their own depth fields, independent of the regular island
// generator. Decks and rock pillars obstruct hulls but never dam the passage.
function pointOfInterest(landmark: Landmark, x: number, z: number, key: string, zone: Zone = 'tropics'): Place {
  const seed = hash(Math.round(x), Math.round(z))
  const size = { lighthouse: 4, village: 8, arch: 10, dolphins: 18 }[landmark]
  const radius = landmark === 'dolphins' ? size : size + shelfMargin
  const coast = (u: number, v: number) => {
    switch (landmark) {
      case 'lighthouse': return Math.hypot(u,v) - 3.91
      case 'arch': return Math.hypot(Math.abs(u) - 7,v) - 2.85
      case 'dolphins': return 30
      case 'village': {
        let d = Infinity
        for (const p of stiltFootprints) d = Math.min(d, Math.hypot(u-p.x, v-p.z) - p.radius)
        return d
      }
    }
  }
  const height = (u: number, v: number) => {
    if (landmark === 'dolphins') return -13
    const village = landmark === 'village'
    const d = village ? Math.hypot(Math.max(0, Math.abs(u)-5), v) - 3 : coast(u,v)
    const shoal = Math.max(0, d + 1.18 * noise(u*.31,v*.22) + .65 * noise(u*.13,v*.24))
    return -(village ? .94 : .27) - shelfDepth(shoal, u+x, v+z, 1)
  }
  return { key, seed, x, z, zone, radius, coast, height, landmark, sites: [], rocks: [] }
}

const outposts: Record<Zone, Landmark> = {
  tropics:'lighthouse', mangroves:'village', stacks:'arch', coral:'dolphins',
}

export function placesAt(i: number, j: number): Place[] {
  const chain = chainAt(i,j)
  if (i === 0 && j === 0) return [
    makeIsland(chain[0]),
    pointOfInterest('lighthouse', -42, -11, 'home/light'),
    pointOfInterest('arch', 1.7, 59, 'home/arch'),
    pointOfInterest('village', 70, -15, 'home/village'),
    pointOfInterest('dolphins', 40, 41, 'home/pod'),
  ]
  const outpost = chain.length >= 3 && hash(i+271,j-41) % 5 < 3
  return chain.map((site,k) => outpost && k===chain.length-1
    ? pointOfInterest(outposts[site.zone],site.x,site.z,site.key,site.zone)
    : makeIsland(site))
}

export function regionAt(x: number, z: number, nearby: Place[]) {
  let label = '深蓝外洋', closest = 115
  for (const place of nearby) {
    const d = Math.hypot(x-place.x, z-place.z)
    if (place.landmark && d < 23) return names[place.landmark]
    if (d < closest) {
      label = place.pier && d < 42 ? '月牙环礁' : zones[place.zone]
      closest = d
    }
  }
  return label
}

// Approach from the south in clear water, at the actual world location.
export function regionalStart(name: string | null) {
  if (!name || !Object.hasOwn(approaches,name)) return
  const [i,j] = approaches[name as Zone]
  const first = chainAt(i,j)[0]
  return { x:first.x, z:first.z+30, yaw:0 }
}
