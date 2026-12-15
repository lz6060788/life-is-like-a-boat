import { clamp, lerp, noise, randomFrom, smooth } from './noise.ts'
import { islands, type IslandId, type Zone } from './regions.ts'

export interface Point { x: number; z: number }
export interface Grove extends Point { angle: number; scale: number; palms: number }
export interface Rock extends Point { radius: number; top: number }
export interface Island extends Point {
  key: string
  label: string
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

// The original launch lagoon has a flat landing at its north shore and a
// broad opening to the south. Preserve its random sequence for the groves.
export function makeHome(): Island {
  const seed = 357, rand = randomFrom(seed)
  const length = 20.4, width = 5.25, stretch = 1.235
  const gap = 1.38, halfGap = .54
  const c = Math.cos(gap), s = Math.sin(gap), capCos = Math.cos(halfGap)
  const cap1x = length * Math.cos(gap - halfGap), cap1z = length * Math.sin(gap - halfGap)
  const cap2x = length * Math.cos(gap + halfGap), cap2z = length * Math.sin(gap + halfGap)
  const coast = (x: number, z: number) => {
    const u = x/stretch, r = Math.sqrt(u*u + z*z)
    const distance = u*c + z*s > capCos*r
      ? Math.sqrt(Math.min((u-cap1x)**2 + (z-cap1z)**2, (u-cap2x)**2 + (z-cap2z)**2))
      : Math.abs(r-length)
    const shaped = distance-width + 1.55*noise(x*.17,z*.17) + .48*noise(x*.44,z*.44)
      + .18*noise(x*1.27,z*1.27) + .75*noise(x*.32,z*.13+74)
    const apron = smooth(2.6,6.8,Math.hypot(x-homePier.x,(z-homePier.z)*1.35))
    return lerp(z-homePier.z,shaped,apron)
  }
  const height = (x:number,z:number) => {
    const d = coast(x,z)
    if (d<=0) return beach(d,x,z)
    const r = Math.hypot(x,z)
    const metric = 1 / Math.sqrt(1 - (1 - 1/stretch**2)*x*x/(r*r+.001))
    return -shelfDepth(d*lerp(1,metric,smooth(0,6,d)),x,z,smooth(length*.82,length*1.48,r))
  }
  const sites: Grove[] = []
  rand() // Original bend sample
  for (const [a,scale,palms] of [
    [-2.94,1.13,1],[-2.43,1.14,3],[-1.7,1.17,1],[-1.06,.73,0],[-.74,1.1,2],
    [-.37,.89,1],[.15,1.06,2],[.48,.83,1],[2.38,1.02,2],[2.88,.77,0],
  ]) {
    const r = length+(rand()-.26)*2.6+(a===-1.06 ? 1.3 : 0)
    const x = stretch*r*Math.cos(a), z = r*Math.sin(a)
    if (coast(x,z)<-1.3) sites.push({x,z,angle:a+Math.PI/2,scale,palms})
  }
  const rocks: Rock[] = []
  for (let k=0;k<17;k++) {
    const a = rand()*tau
    const r = length+(rand()<.28 ? -1 : 1)*(width+rand()*3)
    const x = r*stretch*Math.cos(a), z = r*Math.sin(a), d = coast(x,z)
    if (d<.95 || d>6 || (z>10 && Math.abs(x-3)<6)) continue
    if (Math.hypot(x-homePier.x,z-homePier.z)<10) continue
    const radius = .45+rand()*.91
    rocks.push({x,z,radius,top:radius*(.58+rand()*.83)})
  }
  rocks.push({x:-10.3,z:-10.1,radius:.76,top:.83},
    {x:-9.34,z:-9.78,radius:.44,top:.32},{x:14.25,z:23.35,radius:1.05,top:.94})
  return { key:'home',label:'月牙环礁',x:0,z:0,seed,zone:'tropics',radius:56,
    sites,rocks,pier:homePier,coast,height }
}

function beach(d:number,x:number,z:number) {
  const detail = noise(x*.34+52,z*.34)*.16+noise(x*1.21,z*1.21)*.04
  return 1.55*(1-Math.exp(d*.245))+detail*smooth(0,2,-d)
}

// Signed distance to a union of swept discs. Precompute the line projections
// once so collision, depth sampling and the map all follow the same bends.
function shoreline(key:IslandId) {
  const {banks,seed} = islands[key]
  const segments: {x:number;z:number;r:number;dx:number;dz:number;dr:number;slope:number;inv:number}[] = []
  let extent = 0
  for (const bank of banks) for (let i=0;i<bank.length;i++) {
    const [x,z,r] = bank[i]
    extent = Math.max(extent,Math.hypot(x,z)+r)
    const [u,v,w] = bank[i+1] ?? bank[i]
    const dx = u-x, dz = v-z, length2 = dx*dx+dz*dz
    // With a changing radius the nearest disc lies slightly farther toward
    // the wider end than the perpendicular projection onto the centreline.
    const dr = w-r, slope = dr/Math.sqrt(Math.max(.001,length2-dr*dr))
    segments.push({x,z,r,dx,dz,dr,slope,inv:length2 ? 1/length2 : 0})
  }
  const phase = seed%71
  const roughness = key==='ribbon' || key==='wreck' ? .55 : key==='spires' ? 1.28 : 1
  const coast = (x:number,z:number) => {
    let d = Infinity
    for (const s of segments) {
      const u = x-s.x, v = z-s.z
      const t = clamp((u*s.dx+v*s.dz + s.slope*Math.abs(u*s.dz-v*s.dx))*s.inv)
      const a = u-t*s.dx, b = v-t*s.dz
      d = Math.min(d,Math.sqrt(a*a+b*b)-s.r-t*s.dr)
    }
    return d + roughness * (1.28*noise(x*.17+phase,z*.15) + .42*noise(x*.41,z*.47+phase)
      + .13*noise(x*1.15,z*1.15))
  }
  return {coast,radius:Math.ceil(extent)+shelfMargin}
}

export function makeIsland(key:IslandId): Island {
  const {label,x,z,seed,zone,groves} = islands[key]
  const {coast,radius} = shoreline(key)
  const sites = groves.map(([x,z,angle,scale,palms])=>({x,z,angle,scale,palms}))
  const height = (u:number,v:number) => {
    const d = coast(u,v)
    if (d>0) {
      const width = key==='gardens' ? .48 : zone==='coral' || key==='ribbon' ? .71 :
        zone==='stacks' ? 1.26 : 1
      const run = d*lerp(width,1,smooth(8,19,d))
      return -shelfDepth(run,u+seed%71,v,1)
    }
    const shore = beach(d,u,v)
    if (key==='windmill') {
      const hill = 1-smooth(7,18,Math.hypot(u,v))
      return lerp(shore,3.2+.09*noise(u*.21,v*.21),hill*smooth(0,4,-d))
    }
    if (key==='ruins') return lerp(shore,1.65+.04*noise(u,v),smooth(1,5,-d))
    if (key==='caldera') {
      const rim = smooth(0,7,-d)*smooth(16,-11,v)
      const ridge = .7*noise(u*.31,v*.3)+1.45*noise(u*.13,v*.13)
      return shore + rim*(7.4+ridge)
    }
    if (key==='estuary') return .47*shore
    if (key==='gardens') return .42*shore
    if (key==='wreck') return .69*shore
    return shore
  }
  const rocks:Rock[] = []
  const rand = randomFrom(seed)
  const count = zone==='stacks' ? 19 : key==='ribbon' || key==='gardens' ? 4 : 9
  for (let i=0;i<500 && rocks.length<count;i++) {
    const u = rand()*70-35, v = rand()*60-30
    const d = coast(u,v)
    if (d<1.2 || d>5 || (key==='estuary' && Math.abs(u)<18)) continue
    if (key==='caldera' && v>0 && u>0 && u<11) continue
    const r = .43+rand()*(zone==='stacks' ? 1.24 : .68)
    rocks.push({x:u,z:v,radius:r,top:r*(.33+rand()*.85)})
  }
  return {key,label,x,z,seed,zone,radius,sites,rocks,coast,height}
}
