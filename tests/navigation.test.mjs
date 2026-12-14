import test from 'node:test'
import assert from 'node:assert/strict'
import { bearingTo, chartScales, homePort, labelLayout, mapRange, soundings, survey } from '../src/cartography.ts'
import { placesAt } from '../src/places.ts'
import { launch } from '../src/sailing.ts'
import { approaches, zones } from '../src/regions.ts'

const boat = launch()
function chart(center,wide) {
  const scale = wide ? chartScales.regional : chartScales.local
  return survey(center,224/scale,180/scale,wide)
}

test('the local chart plots launch landmarks, while the regional chart groups each chain once', () => {
  const local = chart(boat,false), regional = chart(boat,true)
  assert.equal(local.points.length,5)
  assert.deepEqual(local.points[0],homePort)
  for (const p of placesAt(0,0)) {
    assert.ok(local.points.some(q=>q.x===p.x && q.z===p.z))
  }
  const cells = new Set()
  for (const p of regional.points) {
    const site = regional.places.find(q=>q.x===p.x && q.z===p.z)
    const cell = site.key.split('/').slice(0,2).join('/')
    assert.ok(!cells.has(cell))
    cells.add(cell)
  }
  for (const [zone,cell] of Object.entries(approaches)) {
    const {x,z} = placesAt(...cell)[0]
    assert.ok(regional.points.some(p=>p.label===zones[zone] && p.x===x && p.z===z))
  }
})

test('chart depths match local terrain and overlapping shelves at the cell edges', () => {
  const area = []
  for (let j=-3; j<=3; j++) for (let i=-3; i<=3; i++) area.push(...placesAt(i,j))
  for (const center of [boat,{x:-210,z:198},{x:209,z:-211}]) {
    const {places} = chart(center,true)
    const depths = soundings(center,places,448,360,1/3)
    for (let i=0; i<448; i+=5) for (let j=0; j<360; j+=5) {
      const x = center.x+(i-224)*3, z = center.z+(j-180)*3
      let depth = -20
      for (const p of area) {
        if (p.landmark==='dolphins' || Math.abs(x-p.x)>=p.radius || Math.abs(z-p.z)>=p.radius) continue
        depth = Math.max(depth,p.height(x-p.x,z-p.z))
      }
      assert.ok(Math.abs(Math.max(depths[j*448+i],-7)-Math.max(depth,-7))<.001)
    }
  }
})

test('automatic zoom reveals land on the open passage and stays continuous across refreshes', () => {
  const {places} = survey(boat,930,930)
  assert.equal(mapRange(boat,places),100)
  assert.equal(mapRange(boat,[]),640)
  const offshore = {x:2,z:210}
  const visible = places.filter(p=>Math.hypot(p.x-offshore.x,p.z-offshore.z)<mapRange(offshore,places))
  assert.ok(visible.some(p=>p.pier) && visible.some(p=>p.zone==='coral'))
  assert.equal(chart(offshore,false).points.length,0)
  assert.ok(chart(offshore,true).points.length>2)
  let previous = 100
  for (let z=0; z<=420; z++) {
    const b = {x:2,z}
    const range = mapRange(b,places)
    if (!(z%120)) assert.equal(range,mapRange(b,survey(b,930,930).places))
    assert.ok(Math.abs(range-previous)<=2.26)
    previous = range
  }
})

test('pins clamp to the correct compass bearing without distorting distances', () => {
  assert.deepEqual(bearingTo(homePort,{x:0,z:-50},100),{x:0,z:-.5,metres:50,angle:0})
  const far = bearingTo({x:30,z:90},{x:330,z:490},100)
  assert.equal(far.metres,500)
  assert.equal(far.x,.6)
  assert.equal(far.z,.8)
  assert.equal(bearingTo(boat,boat,100).metres,0)
  assert.equal(bearingTo(homePort,{x:-900,z:0},100).angle,-Math.PI/2)
})

test('launch and offshore labels clear the boat and each other on narrow and wide charts', () => {
  for (const b of [boat,{x:-10,z:186}]) for (const wide of [true,false]) for (const w of [264,320,552]) {
    const h = 360*w/448
    const scale = w/448 * (wide ? chartScales.regional : chartScales.local)
    const labels = chart(b,wide).points.map(p=>({
      x:Math.round(w/2+(p.x-b.x)*scale),y:Math.round(h/2+(p.z-b.z)*scale),
      width:p.label.length*(w>400?14:11.5)+14,height:w>400?28:24,
    }))
    const placed = [{left:w/2-10,right:w/2+10,top:h/2-12,bottom:h/2+12}]
    for (const [i,{shift,lift}] of labelLayout(w,h,labels).entries()) {
      const {x,y,width,height} = labels[i]
      const left=x+shift-width/2, top=y+lift, right=left+width, bottom=top+height
      assert.ok(left>=0 && right<=w && top>=0 && bottom<=h)
      assert.ok(placed.every(r=>left>=r.right || right<=r.left || bottom<=r.top || top>=r.bottom))
      placed.push({left,right,top,bottom})
    }
  }
})
