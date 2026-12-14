import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { launch } from '../src/sailing.ts'
import { placesAt } from '../src/places.ts'
import { randomFrom } from '../src/noise.ts'
import { createWildlife, previewAt } from '../src/wildlife/index.ts'
import { depthSampler, whalePass } from '../src/wildlife/habitat.ts'
import { createShoal } from '../src/wildlife/shoal.ts'
import { createFlyingFish } from '../src/wildlife/flying.ts'
import { createDolphins } from '../src/dolphins.ts'
import { createWhale } from '../src/wildlife/whale.ts'
import { createTurtles } from '../src/wildlife/turtles.ts'
import { createMantas } from '../src/wildlife/mantas.ts'
import { createFeeding } from '../src/wildlife/feeding.ts'
import { createJellies } from '../src/wildlife/jellies.ts'
import { createWhaleShark } from '../src/wildlife/whale-shark.ts'
import { createFlamingos } from '../src/wildlife/flamingos.ts'

const deep = () => 13
const area = []
for (let i=-2; i<=2; i++) for (let j=-2; j<=2; j++) area.push(...placesAt(i,j))
const depth = depthSampler(area)
const active = (wildlife,name) => wildlife.swimmers?.getObjectByName(name)
const geometry = e => e.body.children[0].geometry

function highest(e) {
  const p = geometry(e).attributes.position
  let y = -Infinity
  for (let i=0; i<p.count; i++) y = Math.max(y,p.getY(i))
  return y + e.body.position.y
}

test('swimming depth respects the pier, rocks, sea arch, lagoon and open channel', () => {
  const home = placesAt(0,0)[0]
  assert.equal(depth(home.pier.x,home.pier.z + 3),0)
  assert.equal(depth(-10.3,-10.1),0)
  assert.equal(depth(8.7,59),0)
  assert.ok(depth(1.7,59)>0)
  assert.ok(depth(launch().x,launch().z)>2)
  assert.ok(depth(40,41)>10)
  assert.equal(createShoal({x:0,z:0},1,() => .2),null)
})

test('a boat splits a school to both sides, then the school regroups', () => {
  const make = () => createShoal({x:0,z:0},3,deep)
  const disturbed = make(), calm = make()
  const p = geometry(disturbed).attributes.position, q = geometry(calm).attributes.position
  const boat = { ...launch(),x:0,z:14,yaw:0,vz:-7.5 }
  for (let i=1; i<=270; i++) {
    boat.z -= .25
    disturbed.update(1/30,boat,deep)
    calm.update(1/30,{...boat,x:80},deep)
    if (i!==56 && i!==270) continue
    let left = 0, right = 0, gap = 0
    for (let j=0; j<p.count; j++) {
      const dx = p.getX(j)-q.getX(j)
      if (dx > 1.25) right++
      if (dx < -1.25) left++
      gap += Math.hypot(dx,p.getZ(j)-q.getZ(j))
    }
    if (i===56) assert.ok(Math.min(left,right) > .2*p.count)
    else assert.ok(gap/p.count < .7)
  }
})

test('flying fish check the whole glide and finish after their last splash', () => {
  const boat = { ...launch(),x:0,z:0,yaw:0,vz:-9 }
  assert.equal(createFlyingFish(boat,20,(_,z) => z < -17 ? 0 : 13),null)
  const fish = createFlyingFish(boat,20,deep)
  let peaks = 0, alive = true
  for (let i=0; i<7*30 && alive; i++) {
    alive = fish.update(1/30,boat,deep)
    if (highest(fish) > .6) peaks++
  }
  assert.ok(peaks > 30)
  assert.equal(alive,false)
})

test('dolphins escort at speed, circle on stopping and dive early near a reef', () => {
  function track(stop,reef) {
    const boat = { ...launch(),x:0,z:0,yaw:0,vz:-8 }
    const pod = createDolphins(boat,8,18,deep)
    let jumps = 0, exposed = false
    for (let i=0; i<30*30; i++) {
      if (stop && i===150) boat.vz = 0
      boat.z += boat.vz/30
      const alive = pod.update(1/30,boat,reef && i>=150 ? () => 2 : deep)
      const up = highest(pod) > .6
      if (up && !exposed) jumps++
      exposed = up
      if (!alive) return { duration:i/30, jumps }
    }
    assert.fail('pod did not leave')
  }
  const moving = track(false,false), stopped = track(true,false), reef = track(false,true)
  assert.ok(moving.duration>21 && moving.jumps>=3)
  assert.ok(stopped.duration>11 && stopped.duration<moving.duration)
  assert.ok(reef.duration<10 && reef.duration<stopped.duration)
})

test('the whale crosses under the predicted keel with clearance, surfaces and dives', () => {
  const boat = { ...launch(),x:0,z:0,vx:5 }
  assert.equal(whalePass(boat,(x,z) => Math.hypot(x-25,z)>15 ? 3 : 13,randomFrom(5)),null)
  const { start,yaw } = whalePass(boat,deep,randomFrom(5))
  assert.ok(Math.hypot(start.x+17.5*Math.sin(yaw)-25,start.z-17.5*Math.cos(yaw))<.001)
  const whale = createWhale(start,yaw,42)
  let spray = false, above = false
  for (let i=1; i<=18*30+1; i++) {
    boat.x = i/6
    const alive = whale.update(1/30,boat,deep)
    const y = highest(whale)
    if (i===1 || i===540) assert.ok(y < -9)
    if (i===150) assert.ok(y < -1.2)
    if (i>240 && i<330 && y>.2) above = true
    if (whale.effects.children.some(o => o.isInstancedMesh && o.visible && o.count>0) && i<345) spray = true
    if (i===541) assert.equal(alive,false)
  }
  assert.ok(above && spray)
})

test('the charted dolphin channel works early but cannot continuously retrigger', () => {
  const wildlife = createWildlife(new Scene(),area,undefined,16)
  const boat = launch()
  wildlife.update(.05,boat)
  Object.assign(boat,{x:40,z:41,vx:2,yaw:Math.PI/2})
  for (let i=0; i<25; i++) wildlife.update(.05,boat)
  assert.ok(active(wildlife,'dolphins'))
  for (let i=0; i<44*20; i++) wildlife.update(.05,boat)
  assert.ok(!active(wildlife,'dolphins'))
})

test('open sea scheduling respects cooldowns without preview flags', () => {
  const wildlife = createWildlife(new Scene(),[],undefined,16)
  const boat = { ...launch(),yaw:Math.PI/2,vx:10 }
  const starts = {shoal:[],flying:[],dolphins:[],whale:[],terns:[]}
  const seen = new WeakSet()
  for (let frame=0; frame<660*15; frame++) {
    boat.x += boat.vx/15
    wildlife.update(1/15,boat)
    for (const body of wildlife.swimmers?.children ?? []) {
      if (!body.name || seen.has(body)) continue
      seen.add(body)
      starts[body.name].push(frame/15)
    }
  }
  for (const [name, cooldown] of Object.entries({shoal:15,flying:36,dolphins:60,whale:300,terns:90})) {
    const times = starts[name]
    assert.ok(times.length > 0,name)
    for (let i=1; i<times.length; i++) assert.ok(times[i]-times[i-1] >= cooldown)
  }
  assert.ok(starts.whale[0] >= 300 && starts.whale[0] <= 610)
})

test('preview routes use the real habitat, pause freezes the scene and home releases GPU resources', () => {
  for (const name of ['dolphins','flying','whale','terns','turtles','mantas','jellies','shark','flamingos','fin','tropical','shoal','migration','chase']) {
    const boat = launch(), scene = new Scene()
    const wildlife = createWildlife(scene,area,previewAt(boat,name),31)
    wildlife.update(.06,boat)
    const body = active(wildlife,name)
    assert.ok(body,name)
    const g = body.getObjectByProperty('isMesh',true).geometry
    const version = g.attributes.position.version
    let released = false
    g.addEventListener('dispose',() => { released = true })
    wildlife.update(0,boat)
    assert.equal(g.attributes.position.version,version)
    wildlife.reset()
    assert.ok(released)
    assert.equal(scene.children.length,0)
    assert.equal(wildlife.swimmers,null)
    wildlife.update(.06,launch())
    assert.ok(active(wildlife,'shoal'))
  }
})

test('a resident reef school coexists with passing wildlife and releases after sailing away', () => {
  const wildlife = createWildlife(new Scene(),area,undefined,13)
  const boat = launch()
  for(let i=0;i<160;i++) wildlife.update(.05,boat)
  const school = active(wildlife,'tropical')
  assert.ok(school && active(wildlife,'shoal'))
  let other = false
  for(let i=0;i<1000;i++) {
    wildlife.update(.05,boat)
    if (active(wildlife,'turtles')) other = true
  }
  assert.ok(other)
  assert.equal(active(wildlife,'tropical'),school)
  boat.z = -70
  for(let i=0;i<100;i++) wildlife.update(.05,boat)
  assert.ok(!active(wildlife,'tropical'))
})

test('slow sailing lets turtles surface, while an approaching hull makes them dive', () => {
  const center = {x:-4,z:0}
  const slow = createTurtles(center,7,depth)
  const fast = createTurtles(center,7,depth)
  assert.equal(createTurtles(center,7,() => 1),null)
  const adult = slow.body.children[0]
  for (let frame=1; frame<=144; frame++) {
    slow.update(1/30,launch(),depth)
    fast.update(1/30,{...launch(),x:adult.position.x,z:adult.position.z+6*(4.8-frame/30),vz:-6},depth)
  }
  assert.ok(slow.body.children.length>=2)
  assert.ok(slow.effects.children.some(ring=>ring.visible))
  assert.ok(fast.body.children[0].position.y < adult.position.y-.5)
})

test('mantas require deep lanes, stay submerged, and disappear after crossing', () => {
  const boat = launch()
  previewAt(boat,'mantas')
  assert.equal(createMantas(boat,9,() => 4),null)
  const rays = createMantas(boat,9,depth)
  let visible = 0
  for (let i=0; i<22*20; i++) {
    if (!rays.update(.05,boat,depth)) break
    const y = highest(rays)
    assert.ok(y<0)
    if (y> -2) visible++
  }
  assert.ok(visible>8*20)
  assert.equal(rays.update(.05,boat,depth),false)
})

test('the flock dives into the shoal unless the boat scatters it', () => {
  const center = {x:-9,z:-68}
  const boat = launch()
  previewAt(boat,'terns')
  assert.equal(createFeeding(center,26,() => 3),null)
  function watch(approach) {
    const sounds = []
    const flock = createFeeding(center,26,depth,(kind,x,z)=>sounds.push({kind,x,z}))
    for (let frame=0; frame<23*20; frame++) {
      const vessel = approach && frame>=120 ? {...boat,...center} : boat
      if (!flock.update(.05,vessel,depth)) return { end:frame/20, sounds }
    }
    assert.fail('birds should have flown away')
  }
  const watching = watch(false), sailing = watch(true)
  const dives = watching.sounds.filter(s=>s.kind==='dive')
  assert.ok(dives.length>=9 && dives.every(s=>Math.hypot(s.x-center.x,s.z-center.z)<2.1))
  assert.ok(watching.sounds.some(s=>s.kind==='tern'))
  assert.ok(sailing.end<13 && watching.end>19)
  assert.ok(sailing.sounds.length<watching.sounds.length/2)
})

test('habitat and speed select turtles and mantas without starting a preview', () => {
  for (const [name,x,z] of [['turtles',1.7,-4.35],['mantas',0,-63]]) {
    const wildlife = createWildlife(new Scene(),area,undefined,13)
    const boat = launch()
    wildlife.update(.05,boat)
    Object.assign(boat,{x,z})
    for (let frame=0; frame<90*20 && !active(wildlife,name); frame++) wildlife.update(.05,boat)
    assert.ok(active(wildlife,name))
    assert.ok(!active(wildlife,name==='turtles'?'mantas':'turtles'))
  }
})

test('switching observation routes releases the previous flock and its splashes', () => {
  const scene = new Scene(), sounds = []
  const wildlife = createWildlife(scene,area,undefined,7,(kind)=>sounds.push(kind))
  for (const name of ['terns','turtles','mantas','dolphins','whale']) {
    const boat = launch()
    wildlife.reset(previewAt(boat,name))
    assert.equal(scene.children.length,0)
    for (let i=0;i<(name==='whale'?300:120);i++) wildlife.update(.05,boat)
    assert.ok(active(wildlife,name))
    assert.equal(scene.children.length,1)
  }
  for (const sound of ['tern','dive','splash','breath','fluke']) assert.ok(sounds.includes(sound),sound)
})

test('drifting jellyfish keep open water between neighbouring bells', () => {
  const boat = launch()
  previewAt(boat,'jellies')
  const swarm = createJellies({x:boat.x-6,z:boat.z-5},28,depth)
  const { disc, position } = geometry(swarm).attributes
  // Each bell has one contiguous run of vertices at the centre of its disc.
  const centers = []
  const atCenter = i => disc.getX(i)===0 && disc.getY(i)===0
  for (let i=1; i<disc.count; i++) if (atCenter(i) && !atCenter(i-1)) centers.push(i)
  assert.ok(centers.length>=13)
  for (let frame=1; frame<=300; frame++) {
    swarm.update(.05,boat,depth)
    if (frame%100) continue
    const nearest = centers.map(i => Math.min(...centers.filter(j=>j!==i).map(j=>
      Math.hypot(position.getX(i)-position.getX(j),position.getZ(i)-position.getZ(j)))))
    assert.ok(Math.min(...nearest)>2)
    assert.ok(nearest.reduce((sum,d)=>sum+d,0)/centers.length>2.8)
  }
})

test('jellyfish pulse underwater and drift away from the passage of the boat', () => {
  const center = {x:-6,z:-68}
  assert.equal(createJellies(center,28,()=>1.9),null)
  const calm = createJellies(center,28,depth)
  const disturbed = createJellies(center,28,depth)
  const idle = {...launch(),x:30,z:-63}
  for (let i=0;i<160;i++) {
    calm.update(.05,idle,depth)
    disturbed.update(.05,{...idle,x:-6,z:-12-.35*i,vz:-7,yaw:0},depth)
    assert.ok(highest(disturbed)<0)
  }
  const p = geometry(calm).attributes.position, q = geometry(disturbed).attributes.position
  let delta = 0
  for (let i=0;i<p.count;i++) delta+=Math.hypot(p.getX(i)-q.getX(i),p.getY(i)-q.getY(i),p.getZ(i)-q.getZ(i))
  assert.ok(delta/p.count>.3)
  for (let i=0;i<370;i++) if (!calm.update(.05,idle,depth)) return
  assert.fail('jellyfish should finish drifting away')
})

test('a whale shark requires a deep lane and its dorsal fin stays submerged', () => {
  const boat=launch()
  previewAt(boat,'shark')
  assert.equal(createWhaleShark(boat,2,()=>6),null)
  const shark = createWhaleShark(boat,2,depth)
  let cruising = 0
  for(let i=0;i<540;i++) {
    const alive = shark.update(.05,boat,depth)
    const top = highest(shark)
    assert.ok(top<0)
    if(top> -2.1) cruising++
    if(!alive) {
      assert.ok(cruising>110 && i>420)
      return
    }
  }
  assert.fail('shark should have left the area')
})

test('shallow shelves host small flocks of four to seven flamingos', () => {
  const sizes = new Set()
  const verticesPerBird = 300
  for (let seed=1; seed<=24; seed++) {
    const birds = createFlamingos({x:0,z:0},seed,()=>.6)
    sizes.add(geometry(birds).attributes.position.count/verticesPerBird)
  }
  assert.deepEqual(sizes,new Set([4,5,6,7]))
})

test('wading flamingos need a shallow shelf and take off sooner when approached', () => {
  const center = {x:-3,z:-13.5}
  assert.equal(createFlamingos(center,17,deep),null)
  assert.equal(createFlamingos(center,17,()=>0),null)
  const boat = launch()
  previewAt(boat,'flamingos')
  function watch(approach) {
    const birds = createFlamingos(center,17,depth)
    for(let i=0;i<620;i++) {
      const near = approach && i>60
      const alive = birds.update(.05,near ? {...boat,...center} : boat,depth)
      if(i===0) {
        const g = geometry(birds)
        assert.equal(Math.max(...g.index.array)+1,g.attributes.position.count)
      }
      if(i===120) assert.equal(highest(birds)>4,approach)
      if(!alive) return i/20
    }
    assert.fail('flock did not fly away')
  }
  assert.ok(watch(true)<14)
  assert.ok(watch(false)>24)
})
