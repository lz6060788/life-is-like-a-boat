import * as THREE from 'three'
import './style.css'
import { createWorld } from './island'
import { createBoat } from './boat'
import { createOcean } from './ocean'
import { createWake } from './wake'
import { createWildlife, previewAt, routeZoom } from './wildlife'
import { launch, sail } from './sailing'
import { controls } from './controls'
import { SeaAudio } from './audio'
import { fitSun } from './sun'
import { Daylight } from './daylight'
import { regionAt, regionalStart, worldPlaces } from './places'
import { clamp, lerp, smooth } from './noise'
import { createAtlas } from './atlas'
import { cameraFocus, cameraPose, followPose } from './atlas-view'
import { banks, wonders } from './wonders/banks'
import { createEvents, eventFocus, events, eventIds } from './events'
import { createPageant } from './wildlife/pageant'
import { createFishing } from './fishing'
import { themeSwitch } from './theme'

const canvas = document.querySelector<HTMLCanvasElement>('#sea')!
const loading = document.getElementById('loading')!
const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
if (!context) {
  loading.textContent = '需要支持 WebGL 2 的浏览器，请开启硬件加速后重试。'
  throw new Error('WebGL 2 unavailable')
}
const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false })
renderer.setClearColor(0, 1)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
const camera = new THREE.PerspectiveCamera(29, 1, 1, 800)
const worldScene = new THREE.Scene()
const sun = new THREE.DirectionalLight(0xfff4de, 2.67)
sun.castShadow = true
const mobile = matchMedia('(pointer: coarse)').matches
sun.shadow.mapSize.setScalar(mobile ? 1536 : 3072)
const sky = new THREE.HemisphereLight()
worldScene.add(sun, sun.target, sky)
const query = new URLSearchParams(location.search)
const demoId=eventIds.find(id=>id===query.get('event') && !query.has('encounter') && !query.has('wonder'))
const daylight = new Daylight(query.get('time') ?? (demoId && events[demoId].light==='moon'?'night':null))
const mapLight = new Daylight('day')

const boat = createBoat()
boat.root.scale.setScalar(1.16)
const ocean = createOcean(renderer,camera)
const wake = createWake(ocean.map)
worldScene.add(boat.root, wake.mesh)
const world = createWorld(worldScene)
let b = launch()
const preview = previewAt(b,query.get('encounter'))
const wonder = !preview && wonders.find(w=>w.key===query.get('wonder'))
const departure = wonder ? {...wonder.boat,yaw:0}
  : demoId ? {x:events[demoId].x,z:events[demoId].z+events[demoId].span*.15,yaw:0}
  : !preview && regionalStart(query.get('region'))
if (departure) Object.assign(b,departure)
const audio = new SeaAudio()
const wildlife = createWildlife(worldScene,[...worldPlaces,...banks],preview,undefined,
  (cue,x,z) => audio.cue(cue,x-b.x,z-b.z))
const fishing = createFishing(()=>b,wildlife.depth,daylight,audio)
worldScene.add(fishing.root)
const encounters=createEvents(wildlife.depth)
const pageant=createPageant()
encounters.reset(demoId)
let zoom = wonder ? clamp(wonder.span/58,39/58,1.68) : demoId ? events[demoId].span/58 : departure ? 1.34 : routeZoom(preview)
let sailing = !!(preview || departure), refresh = true
const themeButton = document.querySelector<HTMLButtonElement>('#christmas')!
const toggleTheme = themeSwitch(window, query.get('theme'), enabled => {
  daylight.christmas = mapLight.christmas = enabled
  boat.setChristmas(enabled)
  world.setChristmas(enabled)
  ocean.setChristmas(enabled)
  if (!enabled) audio.clearCues('bells')
  document.body.classList.toggle('christmas', enabled)
  themeButton.setAttribute('aria-pressed', String(enabled))
  refresh = true
})
themeButton.onclick = e => {
  if (e.detail) themeButton.blur()
  toggleTheme()
}
let overview = wonder || (demoId && eventFocus(demoId))
let focusX = overview?.x ?? (sailing ? b.x : 0), focusZ = overview?.z ?? (sailing ? b.z : 3.6)
const ui = controls(canvas, audio, zoom, daylight, fishing, () => { refresh = true }, name => {
  fishing.reset()
  overview=undefined
  b = launch()
  const route = previewAt(b,name ?? null)
  sailing = !!route
  focusX = route ? b.x : 0
  focusZ = route ? b.z : 3.6
  zoom = routeZoom(route)
  wake.reset()
  audio.clearCues()
  wildlife.reset(route)
  encounters.reset()
  refresh = true
  return zoom
})
const atlas = createAtlas(()=>b,()=>ui.target,ui.explore,()=>{ refresh=true })

function resize() {
  const w = innerWidth, h = innerHeight
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.6 : 1.75, Math.sqrt(3100000 / (w*h))))
  renderer.setSize(w,h,false)
  camera.aspect = w/h
  camera.updateProjectionMatrix()
  ocean.resize()
  refresh = true
}
window.addEventListener('resize',resize)
resize()

function renderView(x:number, z:number, pitch:number, distance:number, near:number, far:number, t:number, light:Daylight) {
  light.illuminate(sun,sky)
  camera.position.set(x,Math.sin(pitch)*distance,z+Math.cos(pitch)*distance)
  camera.lookAt(x,0,z)
  camera.near=near
  camera.far=far
  camera.updateProjectionMatrix()
  const reach = fitSun(sun,camera,light.light.axis)
  world.stream({x,z},reach,refresh)
  world.animate(t,light.phases.z)
}

let last = performance.now(), time = 3.4, browseTime=time, browsing=false
if (query.has('atlas')) {
  boat.root.position.set(b.x,.038,b.z)
  boat.root.rotation.y=-b.yaw
  atlas.browse(query.get('atlas'))
}
function loop(now: number) {
  const elapsed = clamp((now-last)*.001,0,.075)
  last = now
  if (atlas.active) {
    if (document.hidden) return
    if (!browsing) browseTime=time
    browsing=true
    fishing.root.visible=false
    atlas.frame(elapsed)
    if (atlas.detail) {
      const {x,z}=atlas.view
      const {pitch,distance,near,far}=cameraPose(atlas.view,innerWidth,innerHeight)
      if (!atlas.demo) browseTime+=elapsed
      const frameTime=atlas.demo?.age ?? browseTime
      const light=atlas.demo ? mapLight : daylight
      if(atlas.demo) mapLight.hold(events[atlas.demo.id].light==='moon'?22:12)
      renderView(x,z,pitch,distance,near,far,frameTime,light)
      const cast=pageant(atlas.demo,b,light)
      ocean.render(worldScene,frameTime,boat.root,atlas.demo ? cast : wildlife.swimmers,light.phases,atlas.demo)
      refresh=false
    }
    return
  }
  // Restore the sailing frame before advancing time after a map visit.
  const dt = ui.paused || browsing ? 0 : elapsed
  browsing=false
  if (!dt && !refresh) return
  time += dt
  daylight.advance(dt)
  const input = ui.read(b.yaw)
  const moving = !!(input.thrust || input.turn)
  const fishingNow = fishing.update(dt,moving)
  if (fishingNow) input.brake=true
  if (moving || fishingNow) {
    sailing = true
    overview = undefined
  }
  sail(b, input, worldPlaces, dt)
  const speed = Math.hypot(b.vx,b.vz)
  const forwardSpeed = b.vx * Math.sin(b.yaw) - b.vz * Math.cos(b.yaw)
  const lean = b.spin * Math.min(1,speed*.135)
  boat.root.position.set(b.x, .038 + Math.sin(time*2.51)*.043 + Math.cos(time*1.45)*.023, b.z)
  boat.root.rotation.set(.019*Math.sin(time*2.23) + .005*forwardSpeed,-b.yaw,
    .031*Math.cos(time*1.83) - lean * .14, 'YXZ')
  boat.animate(time, speed, b.spin * .6, daylight.phases.z)
  wake.update(b,time,daylight.phases.z)

  if (overview && ui.zoom!==zoom) overview=undefined
  zoom = lerp(zoom,ui.zoom,1-Math.exp(-dt*6.5))
  const track = sailing ? 1 : smooth(1,.52,zoom)
  const follow = 1 - Math.exp(-dt * (sailing ? 2.2 : 4.6))
  focusX = lerp(focusX, overview?.x ?? track * (b.x + .65*b.vx), follow)
  focusZ = lerp(focusZ, overview?.z ?? lerp(3.6, b.z + .65*b.vz, track), follow)
  const {pitch,distance} = followPose(zoom,camera.aspect)
  const center = cameraFocus({x:focusX,z:focusZ},camera.aspect,pitch,distance)
  renderView(center.x,center.z,pitch,distance,distance*.3,distance*2.4+40,time,daylight)
  // Only jingle on a pass across the listener, never during map previews.
  const sleigh = world.sleigh
  if (dt && sleigh && Math.abs(sleigh.x-b.x)<9 && Math.abs(sleigh.z-b.z)<45) {
    audio.cue('bells',sleigh.x-b.x,sleigh.z-b.z)
  }
  fishing.draw(boat.root,camera,time,zoom)
  encounters.update(dt,b,daylight.phases.z,wildlife.busy)
  if (demoId && !encounters.current) overview=undefined
  wildlife.update(dt,b,daylight,encounters.reserved)
  ui.show(b, speed, regionAt(b.x, b.z))
  const cast=pageant(encounters.current,b,daylight)
  ocean.render(worldScene,time,boat.root,cast ?? wildlife.swimmers,daylight.phases,encounters.current)
  if (refresh) {
    refresh = false
    loading.style.opacity = '0'
    loading.setAttribute('aria-hidden','true')
  }
}
renderer.setAnimationLoop(loop)
