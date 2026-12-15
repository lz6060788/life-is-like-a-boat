import test from 'node:test'
import assert from 'node:assert/strict'
import { bearingTo, chartScales, homePort, labelLayout, mapRange, soundings, survey } from '../src/cartography.ts'
import { worldPlaces, homePlaces } from '../src/places.ts'
import { launch } from '../src/sailing.ts'

const boat = launch()
function chart(center,wide) {
  const scale = wide ? chartScales.regional : chartScales.local
  return survey(wide ? homePort : center,224/scale,180/scale,wide)
}

test('the local chart plots launch landmarks, while the full chart labels every island once from any boat position', () => {
  const local = chart(boat,false), regional = chart(boat,true)
  assert.equal(local.points.length,5)
  assert.deepEqual(local.points[0],homePort)
  for (const p of homePlaces) {
    assert.ok(local.points.some(q=>q.x===p.x && q.z===p.z))
  }
  assert.deepEqual(regional.points,worldPlaces.filter(p=>!p.landmark).map(({x,z,label})=>({x,z,label})))
  assert.deepEqual(chart({x:430,z:0},true).points,regional.points)
})

test('chart depths match local terrain and overlapping shelves', () => {
  for (const center of [boat,{x:-210,z:198},{x:209,z:-211}]) {
    const {places} = survey(center,672,540,true)
    const depths = soundings(center,places,448,360,1/3)
    for (let i=0; i<448; i+=5) for (let j=0; j<360; j+=5) {
      const x = center.x+(i-224)*3, z = center.z+(j-180)*3
      let depth = -20
      for (const p of worldPlaces) {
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
  const offshore = {x:20,z:195}
  const visible = places.filter(p=>Math.hypot(p.x-offshore.x,p.z-offshore.z)<mapRange(offshore,places))
  assert.ok(visible.some(p=>p.pier) && visible.some(p=>p.zone==='coral'))
  assert.equal(chart(offshore,false).points.length,0)
  assert.ok(chart(offshore,true).points.length>2)
  let previous = 100
  for (let z=0; z<=300; z++) {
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
      x:Math.round(w/2+(p.x-(wide ? 0 : b.x))*scale),y:Math.round(h/2+(p.z-(wide ? 0 : b.z))*scale),
      width:p.label.length*(w>400?14:11.5)+14,height:w>400?28:24,
    }))
    const x=w/2+(wide ? b.x*scale : 0), y=h/2+(wide ? b.z*scale : 0)
    const placed = [{left:x-10,right:x+10,top:y-12,bottom:y+12}]
    for (const [i,{shift,lift}] of labelLayout(w,h,labels,{x,y}).entries()) {
      const {x,y,width,height} = labels[i]
      const left=x+shift-width/2, top=y+lift, right=left+width, bottom=top+height
      assert.ok(left>=0 && right<=w && top>=0 && bottom<=h)
      assert.ok(placed.every(r=>left>=r.right || right<=r.left || bottom<=r.top || top>=r.bottom))
      placed.push({left,right,top,bottom})
    }
  }
})
