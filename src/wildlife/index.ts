import * as THREE from 'three'
import { createDolphins } from '../dolphins.ts'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import type { Vessel } from '../sailing.ts'
import type { Daylight } from '../daylight.ts'
import { createChase } from './chase.ts'
import { createFeeding } from './feeding.ts'
import { createFlamingos } from './flamingos.ts'
import { createFlyingFish } from './flying.ts'
import { depthSampler, whalePass } from './habitat.ts'
import { createJellies } from './jellies.ts'
import { createMantas } from './mantas.ts'
import { createMigration } from './migration.ts'
import { createReefShark } from './reef-shark.ts'
import { createShoal } from './shoal.ts'
import { createTropical } from './tropical.ts'
import { createTurtles } from './turtles.ts'
import { createWhale } from './whale.ts'
import { createWhaleShark } from './whale-shark.ts'
import type { Encounter, WildlifeSound } from './types.ts'

const offshore = { x:0, z:-63, yaw:-.95, vx:0 }
const lagoon = { x:3, z:7.7 }
const views = {
  migration: { boat: offshore, zoom:.91 },
  chase: { boat: offshore, zoom:.56 },
  tropical: { boat:{ x:1.7,z:1.1,yaw:2.95 }, zoom:.39 },
  fin: { boat: offshore, zoom:.49 },
  shoal: { boat: {}, zoom:.52 },
  turtles: { boat: {}, zoom:.53 },
  mantas: { boat: offshore, zoom:.73 },
  terns: { boat: offshore, zoom:.73 },
  dolphins: { boat:{ ...offshore, yaw:Math.PI/2, vx:6 }, zoom:1 },
  flying: { boat:{ ...offshore, yaw:Math.PI/2, vx:10.4 }, zoom:1 },
  whale: { boat: offshore, zoom:1 },
  jellies: { boat: offshore, zoom:.47 },
  shark: { boat: offshore, zoom:.64 },
  flamingos: { boat:{ x:1.2,z:-5.2,yaw:-.48 }, zoom:.51 },
}
export type Preview = keyof typeof views
type Species = Exclude<Preview,'tropical'>

export function routeZoom(name?: Preview) {
  return name ? views[name].zoom : 1
}

// Only change the starting pose. The usual simulation and controls stay live.
export function previewAt(boat: Vessel, name: string | null): Preview | undefined {
  if (!name || !Object.hasOwn(views,name)) return
  const route = name as Preview
  Object.assign(boat,views[route].boat)
  return route
}

function release(group: THREE.Group) {
  group.removeFromParent()
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    if (o instanceof THREE.InstancedMesh) o.dispose()
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
  })
}

export function createWildlife(scene: THREE.Scene, places: Place[], preview?: Preview,
  seed = Math.random()*4294967296, sound?: WildlifeSound) {
  const random = randomFrom(seed)
  const nextSeed = () => Math.floor(4294967296*random())
  const depth = depthSampler(places)
  const swimmers = new THREE.Scene()
  const sun = new THREE.DirectionalLight(0xfff4de,2.67)
  sun.position.set(45,63,-33)
  const sky = new THREE.HemisphereLight(0xd6e4fa,0xacafc8,1.55)
  swimmers.add(sun,sky)
  const active = new Map<Species,Encounter>()
  // A resident school can coexist with a passing visitor. It does not consume
  // the random encounter slot or reset any of its timers.
  let resident: Encounter | null = null
  let reefCheck = 0
  let t = 0, check = 0, quiet = 0, first = true, lastPod = -Infinity
  let due: Record<Species,number>
  function reset(route?: Preview) {
    preview = route
    for (const [name,event] of active) remove(name,event)
    if (resident) leaveReef(resident)
    reefCheck = route ? 22 : 7
    first = true
    t = check = quiet = 0
    lastPod = -Infinity
    due = {
      shoal: 15+random()*15, dolphins: 60+random()*60, whale: 300+random()*300,
      flying: 0, turtles: 0, mantas: 32+random()*41, terns: 35+random()*48,
      jellies: 25+random()*47,
      shark: 96+random()*96,
      flamingos: 35+random()*42,
      fin: 47+random()*49,
      chase: 58+random()*68,
      migration: 480+random()*360,
    }
  }
  reset(preview)

  function add(name: Species, event: Encounter | null) {
    if (!event) return false
    event.body.name = name
    swimmers.add(event.body)
    scene.add(event.effects)
    active.set(name,event)
    due.shoal = t + 15 + random()*15
    if (name === 'flying') due.flying = t + 36
    if (name === 'turtles') due.turtles = t + 43 + random()*28
    if (name === 'mantas') due.mantas = t + 102 + random()*76
    if (name === 'terns') due.terns = t + 90 + random()*69
    if (name === 'jellies') due.jellies = t + 96 + random()*80
    if (name === 'shark') due.shark = t + 155 + random()*105
    if (name === 'flamingos') due.flamingos = t + 99 + random()*72
    if (name === 'fin') due.fin = t + 113 + random()*74
    if (name === 'chase') due.chase = t + 109 + random()*85
    if (name === 'dolphins') {
      lastPod = t
      due.dolphins = t + 60 + random()*60
    }
    if (name === 'whale') {
      due.whale = t + 300 + random()*300
      due.migration = Math.max(due.migration,t+100)
    }
    if (name === 'migration') {
      due.migration = t + 480 + random()*360
      due.whale = Math.max(due.whale,t+100)
    }
    return true
  }

  function remove(name: Species, event: Encounter) {
    release(event.body)
    release(event.effects)
    active.delete(name)
  }

  function leaveReef(school: Encounter) {
    release(school.body)
    release(school.effects)
    resident = null
  }

  function settle(school: Encounter | null) {
    if (!school) return false
    resident = school
    school.body.name = 'tropical'
    swimmers.add(school.body)
    scene.add(school.effects)
    return true
  }

  function visitReef(boat: Vessel) {
    reefCheck = t + 1.5
    for (const place of places) {
      if (place.landmark || Math.hypot(boat.x-place.x,boat.z-place.z)>place.radius+12) continue
      if (place.pier && Math.hypot(boat.x-lagoon.x,boat.z-lagoon.z)<16 &&
        settle(createTropical(lagoon,31,depth))) return
      const patches = place.coral
      if (!patches?.length) continue
      // Use actual generated patches and a stable subset so a return visit
      // brings the player back to the same school, even after streaming a tile.
      for (let i=place.seed%3; i<patches.length; i+=3) {
        const x = place.x+patches[i].x, z = place.z+patches[i].z
        if (Math.hypot(x-boat.x,z-boat.z)<18 && settle(createTropical({x,z},place.seed+i,depth))) return
      }
    }
  }

  // Check the water ahead and to either side. Turtles stay over a visible
  // shelf. A feeding flock should be visible before the bow reaches the fish.
  function nearReef(boat: Vessel, speed: number) {
    for (let i=0; i<10; i++) {
      const angle = boat.yaw + (random()-.5)*(speed>1 ? 1.9 : 6.28)
      const reach = 6+speed*2.2+random()*6
      const x = boat.x+Math.sin(angle)*reach, z = boat.z-Math.cos(angle)*reach
      const d = depth(x,z)
      if (d>=2 && d<=5.2 && add('turtles',createTurtles({x,z},nextSeed(),depth))) return true
    }
    return false
  }

  function feedingGround(boat: Vessel, speed: number) {
    const fx = Math.sin(boat.yaw), fz = -Math.cos(boat.yaw)
    const ahead = 7 + speed*4.2
    const side = random() < .5 ? -1 : 1
    for (const sign of [side,-side]) {
      const offset = sign*(8+random()*5)
      const x = boat.x+fx*ahead-fz*offset, z = boat.z+fz*ahead+fx*offset
      if (add('terns',createFeeding({x,z},nextSeed(),depth,sound))) return true
    }
    return false
  }

  // Cast short rays across the shelf. Prefer the bands just off the beach,
  // leaving enough space for the player to watch before the flock takes off.
  function shallows(boat: Vessel, speed: number) {
    const offset = boat.yaw + random()*.48
    for (let i=0;i<12;i++) {
      const a = offset + (i%2 ? -1 : 1)*Math.ceil(i/2)*Math.PI/6
      const fx = Math.sin(a), fz = -Math.cos(a)
      for (let r=2;r<=18+speed*1.5;r+=1.4) {
        const x = boat.x+r*fx, z = boat.z+r*fz
        const d = depth(x,z)
        if (d<.1) break
        if (r<8.8 || d>1.32) continue
        if (add('flamingos',createFlamingos({x,z},nextSeed(),depth))) return true
        break
      }
    }
    return false
  }

  function schedule(boat: Vessel) {
    const speed = Math.hypot(boat.vx,boat.vz)
    const water = depth(boat.x,boat.z)
    const channel = places.some(p => p.landmark === 'dolphins' && Math.hypot(boat.x-p.x,boat.z-p.z) < p.radius)
    const opening = first
    first = false
    const demo = preview
    preview = undefined
    if (opening && (demo==='shoal' || (!demo && Math.hypot(boat.x,boat.z)<28))) {
      add('shoal',createShoal({ x:-5,z:1.6 },nextSeed(),depth,true))
      return
    }
    if (demo === 'tropical' && settle(createTropical(lagoon,31,depth))) return
    if (demo === 'fin' && add('fin',createReefShark(boat,11,depth))) return
    if (demo === 'chase' && add('chase',createChase(boat,12,depth,sound))) return
    if (demo === 'migration' && add('migration',createMigration(boat,15,depth,sound))) return
    if (demo === 'turtles' && add('turtles',createTurtles({x:-4,z:0},7,depth))) return
    if (demo === 'jellies' && add('jellies',createJellies({x:boat.x-6,z:boat.z-5},28,depth))) return
    if (demo === 'shark' && add('shark',createWhaleShark(boat,2,depth))) return
    if (demo === 'flamingos' && add('flamingos',createFlamingos({x:-3,z:-13.5},17,depth))) return
    if (demo === 'mantas' && add('mantas',createMantas(boat,9,depth))) return
    if (demo === 'terns' && add('terns',createFeeding({x:boat.x-9,z:boat.z-5},26,depth,sound))) return
    if (water>10 && t>=due.migration && speed<4 && Math.abs(boat.spin)<.28) {
      if (add('migration',createMigration(boat,nextSeed(),depth,sound))) return
      // Recheck the full width of the pod's corridor after changing position.
      due.migration = t+8
    }
    if (water > 9.5 && (demo === 'whale' || (t >= due.whale && Math.abs(boat.spin)<.28))) {
      const path = whalePass(boat,depth,demo ? randomFrom(86) : random)
      if (path) {
        add('whale',createWhale(path.start,path.yaw,nextSeed(),sound))
        return
      }
    }
    if (water > 5 && (demo === 'dolphins' || (speed > 1.2 && (t >= due.dolphins || (channel && t-lastPod>50))))) {
      add('dolphins',createDolphins(boat,nextSeed(),15+15*random(),depth,sound))
      return
    }
    if (active.size || (t < due.shoal && !demo)) return
    if (t>=due.flamingos && water<6 && speed<5 && shallows(boat,speed)) return
    if (t>=due.turtles && water<7 && speed<4.5 && nearReef(boat,speed)) return
    // A quiet stretch can make several visitors eligible together. Prefer
    // the longest wait so a stationary sailor sees each kind in turn.
    const visitors = ['shark','mantas','jellies','terns','fin','chase'] as const
    for (const name of [...visitors].sort((a,b)=>due[a]-due[b])) {
      if (t<due[name]) break
      if (name==='shark' && water>7 && speed<5.8 && Math.abs(boat.spin)<.4 &&
          add(name,createWhaleShark(boat,nextSeed(),depth))) return
      if (name==='jellies' && water>=2.2 && speed<4) {
        const a = boat.yaw + (random()-.5)*1.4
        const r = 8+speed*3.65
        const center = { x:boat.x+r*Math.sin(a), z:boat.z-r*Math.cos(a) }
        if (add(name,createJellies(center,nextSeed(),depth))) return
      }
      if (name==='mantas' && water>6 && speed<6.2 && add(name,createMantas(boat,nextSeed(),depth))) return
      if (name==='terns' && water>5 && feedingGround(boat,speed)) return
      if (name==='fin' && water>6 && speed<5.5 && add(name,createReefShark(boat,nextSeed(),depth))) return
      if (name==='chase' && water>6 && speed<5 && Math.abs(boat.spin)<.4 &&
          add(name,createChase(boat,nextSeed(),depth,sound))) return
    }
    if (water > 3 && speed >= 7 && t>=due.flying && (demo || random()<.7)) {
      if (add('flying',createFlyingFish(boat,nextSeed(),depth))) return
    }
    // When anchored offshore allow longer quiet spells between schools.
    if (speed < .8 && water > 6 && random()<.85) return
    const ahead = 10+speed*1.34
    for (let i=0; i<6; i++) {
      const yaw = boat.yaw + (random()-.5)*(speed > 2 ? .78 : 5.9)
      const x = boat.x+Math.sin(yaw)*ahead, z = boat.z-Math.cos(yaw)*ahead
      if (depth(x,z)<2) continue
      if (add('shoal',createShoal({x,z},nextSeed(),depth))) return
    }
  }

  function update(dt: number, boat: Vessel, daylight?: Daylight, reserved=false) {
    daylight?.illuminate(sun,sky)
    if (dt > 0) t += dt
    if (!reserved && dt > 0 && t >= check && t >= quiet) {
      check = t + .48
      // Travelling through a channel should still attract a pod if a school
      // is swimming behind us. Larger encounters always have the sea to themselves.
      if (!active.size || (active.size===1 && active.has('shoal'))) schedule(boat)
    }
    for (const [name,event] of active) {
      event.setNight?.(daylight?.phases.z ?? 0)
      if (dt<=0) continue
      if (event.update(dt,boat,depth,daylight)) continue
      if (name !== 'shoal') quiet = t + 5 + random()*6
      remove(name,event)
    }
    if (dt<=0) return
    if (!reserved && !resident && t>=reefCheck) visitReef(boat)
    if (resident && !resident.update(dt,boat,depth)) leaveReef(resident)
  }
  return { update, reset, depth, get busy(){return active.size>0 || t<quiet},
    get swimmers() { return active.size || resident ? swimmers : null } }
}
