import { clamp } from './noise'
import type { Helm, Vessel } from './sailing'
import type { SeaAudio } from './audio'
import type { Fishing } from './fishing'
import { createChart } from './chart'
import { createShare } from './share'
import { times, type Daylight, type TimeOfDay } from './daylight'

const byId = (id: string) => document.getElementById(id)!

export function controls(canvas: HTMLCanvasElement, audio: SeaAudio, initialZoom: number,
  daylight: Daylight, fishing: Fishing, redraw: () => void, reset: (route?: string) => number) {
  const help = byId('guide-title').closest('dialog')!
  const stick = byId('stick'), handle = stick.firstElementChild as HTMLElement
  const sound = byId('sound'), full = byId('full')
  const keys = new Set<string>()
  const touches = new Map<number, PointerEvent>()
  let ox = 0, oy = 0, dx = 0, dy = 0, pinch = 0
  let zoom = initialZoom

  function clear() {
    keys.clear()
    touches.clear()
    dx = dy = pinch = 0
    stick.hidden = true
  }
  function home(route?: string) {
    clear()
    chart.clear()
    zoom = reset(route)
  }
  const chart = createChart(clear)
  const share = createShare(window,clear)
  const clock = document.querySelector<HTMLDialogElement>('#clock')!
  const hour = document.querySelector<HTMLInputElement>('#hour')!
  const automatic = document.querySelector<HTMLInputElement>('#cycle')!
  const presets = clock.querySelectorAll<HTMLButtonElement>('[data-time]')
  function showTime() {
    const mins = Math.min(1439,Math.floor(daylight.hour*60+1e-8))
    const two = (n:number) => String(n).padStart(2,'0')
    const text = two(Math.floor(mins/60))+':'+two(mins%60)
    byId('clock-face').textContent = text
    hour.value = String(mins)
    hour.setAttribute('aria-valuetext',text)
    automatic.checked = daylight.automatic
    for (const p of presets) p.setAttribute('aria-pressed',String(
      mins===Math.round(times[p.dataset.time as TimeOfDay]*60)))
  }
  function selectTime(h: number) {
    daylight.hold(h)
    showTime()
    redraw()
  }
  for (const p of presets) p.onclick = () => selectTime(times[p.dataset.time as TimeOfDay])
  hour.oninput = () => selectTime(hour.valueAsNumber/60)
  automatic.onchange = () => { daylight.automatic = automatic.checked }
  function openClock() {
    if (clock.open) return clock.close()
    clear()
    showTime()
    clock.showModal()
  }
  byId('time').onclick = openClock
  clock.onclick = e => { if (e.target===clock) clock.close() }
  clock.onclose = () => byId('time').blur()
  function fish() {
    clear()
    byId('touch-tip').style.opacity = '0'
    byId('cast').blur()
    fishing.press()
  }
  function toggleCollection() {
    clear()
    if(fishing.book.active) fishing.book.close()
    else fishing.book.open()
  }
  byId('cast').onclick=fish
  byId('collection-open').onclick=toggleCollection
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || help.open || share.active || !byId('atlas').hidden) return
    if (e.code==='KeyB' && !e.repeat && !clock.open && !chart.active) return toggleCollection()
    if (fishing.book.active) return
    if (e.code==='KeyT' && !e.repeat && !chart.active) openClock()
    if (clock.open) return
    if (e.code === 'KeyM' && !e.repeat) chart.open()
    if (chart.active) return
    if (e.code === 'KeyC' && !e.repeat) byId('christmas').click()
    if (e.code === 'KeyR' && !e.repeat) home()
    if(e.code==='Space') {
      if(e.target instanceof HTMLButtonElement && e.target.id!=='cast') return
      e.preventDefault()
      if(!e.repeat) fish()
      return
    }
    if (/^(Arrow(Left|Right|Up|Down)|Key[WASD]|ShiftLeft|ShiftRight)$/.test(e.code)) {
      e.preventDefault()
      if(!e.repeat) keys.add(e.code)
    }
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(.001 * e.deltaY * (e.deltaMode ? 18 : 1)), .29, 1.68)
  }, { passive: false })
  function distance() {
    const [a,b] = Array.from(touches.values())
    return Math.max(1, Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY))
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    touches.set(e.pointerId, e)
    canvas.setPointerCapture(e.pointerId)
    byId('touch-tip').style.opacity = '0'
    if (touches.size === 1) {
      ox = e.clientX
      oy = e.clientY
      stick.style.left = ox + 'px'
      stick.style.top = oy + 'px'
      handle.style.transform = 'none'
      stick.hidden = false
    } else {
      dx = dy = 0
      stick.hidden = true
      pinch = distance()
    }
  })
  canvas.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return
    touches.set(e.pointerId, e)
    if (touches.size >= 2) {
      const next = distance()
      zoom = clamp(zoom * pinch / next, .29, 1.68)
      pinch = next
    } else if (!pinch) {
      dx = e.clientX - ox
      dy = e.clientY - oy
      const s = Math.min(1, 44 / Math.hypot(dx,dy))
      handle.style.transform = 'translate(' + dx*s + 'px,' + dy*s + 'px)'
    }
  })
  canvas.addEventListener('lostpointercapture', e => {
    touches.delete(e.pointerId)
    if (!touches.size) {
      dx = dy = pinch = 0
      stick.hidden = true
    }
  })

  function showRoutes(visible: boolean) {
    byId('guide-title').textContent = visible ? '动物观赏航线' : '航行指南'
    byId('guide-controls').hidden = visible
    byId('routes').hidden = !visible
    help.scrollTop = 0
  }
  byId('watch').onclick = () => {
    showRoutes(true)
    help.querySelector<HTMLButtonElement>('.route-list button')!.focus()
  }
  byId('guide-back').onclick = () => {
    showRoutes(false)
    byId('watch').focus()
  }
  byId('help').onclick = () => {
    clear()
    showRoutes(false)
    help.returnValue = ''
    help.showModal()
  }
  help.onclose = () => {
    byId('help').blur()
    if (help.returnValue) home(help.returnValue)
  }
  help.onclick = e => { if (e.target === help) help.close() }
  sound.onclick = async () => {
    sound.blur()
    const on = await audio.toggle()
    sound.setAttribute('aria-pressed', String(on))
    sound.title = on ? '关闭环境音效' : '开启环境音效'
    sound.setAttribute('aria-label',sound.title)
  }
  if (!document.fullscreenEnabled) full.style.display = 'none'
  full.onclick = () => {
    full.blur()
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen()
  }
  document.addEventListener('fullscreenchange', () => {
    full.title = document.fullscreenElement ? '退出全屏' : '全屏'
    full.setAttribute('aria-label', full.title)
  })
  const key = (a: string,b: string) => Number(keys.has(a) || keys.has(b))
  function read(yaw: number): Helm {
    const brake = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const reach = Math.hypot(dx,dy)
    if (reach > 6) {
      const delta = Math.atan2(dx, -dy / .75) - yaw
      const error = Math.atan2(Math.sin(delta), Math.cos(delta))
      return {
        turn: clamp(2.2 * error,-1,1),
        thrust: clamp((reach-6)/52) * clamp(Math.cos(delta) + .24, .08, 1), brake,
      }
    }
    return {
      thrust: key('KeyW','ArrowUp') - key('KeyS','ArrowDown'),
      turn: key('KeyD','ArrowRight') - key('KeyA','ArrowLeft'), brake,
    }
  }
  const needle = byId('needle'), dial = byId('speed'), coords = byId('coords'), region = byId('region')
  const clockButton = byId('time')
  function show(b: Vessel, speed: number, label: string) {
    clockButton.classList.toggle('moon',daylight.phases.z>.5)
    chart.update(b)
    needle.setAttribute('transform', 'rotate(' + b.yaw * 180/Math.PI + ' 40 40)')
    const kn = (speed * 1.944).toFixed(1)
    if (dial.textContent !== kn) dial.textContent = kn
    if (region.textContent !== label) region.textContent = label
    const pos = Math.round(Math.abs(b.x)) + (b.x < 0 ? ' W' : ' E') + '　' + Math.round(Math.abs(b.z)) + (b.z < 0 ? ' N' : ' S')
    if (coords.textContent !== pos) coords.textContent = pos
    audio.update(speed)
  }
  function explore() {
    clear()
    if (chart.active) chart.close()
    audio.update(0)
  }
  return { read, show, explore, get target() { return chart.target }, get zoom() { return zoom },
    get paused() { return help.open || share.active || chart.active || clock.open || fishing.book.active || document.hidden } }
}
