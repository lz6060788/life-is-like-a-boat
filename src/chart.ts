import { cellSize, type Point } from './archipelago'
import { names, placesAt, type Place } from './places'
import type { Vessel } from './sailing'

interface Waypoint extends Point { label: string }
const scale = 2 // chart pixels per metre

// Sample terrain only when the chart is opened. No second render loop or world
// geometry. Where two reefs overlap, chart the uppermost seabed.
function drawChart(canvas: HTMLCanvasElement, boat: Vessel) {
  const cx = Math.round(boat.x / cellSize), cz = Math.round(boat.z / cellSize)
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const soundings = new Float32Array(width * height).fill(-20)
  const points: Waypoint[] = []
  for (let j=cz-2; j<=cz+2; j++) for (let i=cx-2; i<=cx+2; i++) {
    for (const place of placesAt(i,j)) {
      const px = width/2 + (place.x - boat.x) * scale
      const py = height/2 + (place.z - boat.z) * scale
      const r = place.radius * scale
      if (px+r < 0 || py+r < 0 || px-r > width || py-r > height) continue
      if (px > 0 && px < width && py > 0 && py < height) {
        points.push({ x: place.x, z: place.z, label: labelFor(place) })
      }
      if (place.landmark === 'dolphins') continue
      for (let y=Math.max(0, Math.floor(py-r)); y<Math.min(height,py+r); y++) {
        for (let x=Math.max(0, Math.floor(px-r)); x<Math.min(width,px+r); x++) {
          const k = y * width + x
          soundings[k] = Math.max(soundings[k], place.height((x-px)/scale, (y-py)/scale))
        }
      }
    }
  }
  for (let i=0; i<soundings.length; i++) {
    const h = soundings[i]
    const color = h > .55 ? 0x8cb390 : h>=0 ? 0xefd7a1 : h>-.45 ? 0x9ed6c5 :
      h>-2 ? 0x459398 : h>-4 ? 0x247482 : h>-6.5 ? 0x205d71 : 0x144961
    image.data[4*i] = color >> 16
    image.data[4*i+1] = (color >> 8) & 255
    image.data[4*i+2] = color & 255
    image.data[4*i+3] = 255
  }
  ctx.putImageData(image,0,0)
  return points
}

function labelFor(place: Place) {
  if (place.pier) return '月牙环礁'
  if (place.landmark) return names[place.landmark]
  return place.sites.length > 0 ? '椰林岛' : '浅滩'
}

// Keep pins geographically accurate while moving the labels clear of the boat,
// the paper edges, and one another, including after an orientation change.
function positionLabels(marks: HTMLElement, plot: HTMLCanvasElement) {
  const w = plot.clientWidth, h = plot.clientHeight
  if (!w || !h) return
  const occupied = [
    { left: w/2-15, right: w/2+15, top: h/2-15, bottom: h/2+15 },
    { left: w-45, right: w, top: 0, bottom: 27 },
  ]
  for (const button of marks.children as HTMLCollectionOf<HTMLButtonElement>) {
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = button
    const left = Math.max(3, Math.min(w-width-3, x-width/2))
    const right = left + width
    let top = y+7
    for (const candidate of [y+7, y-7-height, h/2+18, h/2-18-height, y+height+12, y-2*height-12]) {
      if (candidate < 3 || candidate+height > h-3 || Math.abs(candidate-y) > height*2+14) continue
      if (occupied.some(r => left < r.right+3 && right > r.left-3 &&
        candidate < r.bottom+3 && candidate+height > r.top-3)) continue
      top = candidate
      break
    }
    top = Math.max(3, Math.min(h-height-3, top))
    occupied.push({ left, right, top, bottom: top+height })
    button.style.setProperty('--shift', left + width/2 - x + 'px')
    button.style.setProperty('--lift', top - y + 'px')
  }
}

export function createChart(clearInput: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#chart')!
  const toggle = document.getElementById('map')!
  const plot = dialog.querySelector('canvas')!
  const marks = document.getElementById('marks')!
  const vessel = document.getElementById('vessel')!
  const bearing = document.getElementById('bearing')!
  const distance = document.getElementById('distance')!
  const unmark = document.querySelector<HTMLButtonElement>('#unmark')!
  let target: Waypoint | undefined
  let current: Vessel
  new ResizeObserver(() => positionLabels(marks, plot)).observe(plot)

  function open() {
    if (dialog.open) return dialog.close()
    clearInput()
    const places = drawChart(plot, current)
    vessel.style.transform = 'rotate(' + current.yaw + 'rad)'
    marks.replaceChildren()
    for (const point of places) {
      const x = (point.x - current.x) * scale / plot.width
      const z = (point.z - current.z) * scale / plot.height
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = point.label
      button.setAttribute('aria-pressed', String(point.x === target?.x && point.z === target.z))
      button.style.left = 100 * (.5 + x) + '%'
      button.style.top = 100 * (.5 + z) + '%'
      button.onclick = () => {
        target = point
        dialog.close()
      }
      marks.append(button)
    }
    unmark.disabled = !target
    dialog.returnValue = ''
    dialog.showModal()
    positionLabels(marks,plot)
  }

  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
  dialog.onclose = () => {
    if (dialog.returnValue === 'clear') target = undefined
    toggle.blur()
  }
  toggle.onclick = open
  function update(b: Vessel) {
    current = b
    if (!target) {
      if (!distance.hidden) {
        distance.hidden = true
        bearing.setAttribute('visibility','hidden')
      }
      return
    }
    const dx = target.x - b.x, dz = target.z - b.z
    const metres = Math.hypot(dx,dz)
    const label = target.label + ' · ' + Math.round(metres) + ' m'
    if (distance.textContent !== label) distance.textContent = label
    distance.hidden = false
    bearing.setAttribute('visibility', metres < 1 ? 'hidden' : 'visible')
    bearing.setAttribute('transform', 'rotate(' + Math.atan2(dx,-dz)*180/Math.PI + ' 40 40)')
  }
  return { open, update, get active() { return dialog.open }, clear() { target = undefined } }
}
