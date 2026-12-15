import { bearingTo, chartScales, drawCurrent, homePort, labelLayout, paintCoast, survey, type Waypoint } from './cartography'
import { createMinimap } from './minimap'
import type { Vessel } from './sailing'

function positionLabels(marks: HTMLElement, plot: HTMLCanvasElement, vessel: HTMLElement) {
  const w = plot.clientWidth, h = plot.clientHeight
  if (!w || !h) return
  const buttons = Array.from(marks.querySelectorAll('button'))
  const offsets = labelLayout(w,h,buttons.map(b => ({
    x:b.offsetLeft, y:b.offsetTop, width:b.offsetWidth, height:b.offsetHeight,
  })), {x:vessel.offsetLeft,y:vessel.offsetTop})
  buttons.forEach((button,i) => {
    button.style.setProperty('--shift', offsets[i].shift + 'px')
    button.style.setProperty('--lift', offsets[i].lift + 'px')
  })
}

export function createChart(clearInput: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#chart')!
  const toggle = document.getElementById('map')!
  const mini = document.querySelector<HTMLButtonElement>('#minimap')!
  const drawMini = createMinimap(mini)
  const plot = dialog.querySelector('canvas')!
  const marks = document.getElementById('marks')!
  const vessel = document.getElementById('vessel')!
  const bearing = document.getElementById('bearing')!
  const distance = document.getElementById('distance')!
  const unmark = document.querySelector<HTMLButtonElement>('#unmark')!
  const local = document.getElementById('local')!
  const regional = document.getElementById('regional')!
  const port = document.getElementById('port')!
  const scaleBar = document.getElementById('scale')!
  let target: Waypoint | undefined
  let current: Vessel
  new ResizeObserver(() => positionLabels(marks, plot, vessel)).observe(plot)

  function mark(point: Waypoint) {
    target = point
    dialog.close()
  }

  function draw(wide: boolean, auto = false) {
    const scale = wide ? chartScales.regional : chartScales.local
    const center = wide ? homePort : current
    const { places,points } = survey(center,plot.width/(2*scale),plot.height/(2*scale),wide)
    if (auto && !points.length) {
      draw(true)
      return
    }
    const ctx = plot.getContext('2d')!
    paintCoast(ctx,center,places,scale)
    drawCurrent(ctx,plot.width/2-center.x*scale,plot.height/2-center.z*scale,scale)
    vessel.style.left = 100*(.5+(current.x-center.x)*scale/plot.width)+'%'
    vessel.style.top = 100*(.5+(current.z-center.z)*scale/plot.height)+'%'
    local.setAttribute('aria-pressed',String(!wide))
    regional.setAttribute('aria-pressed',String(wide))
    scaleBar.textContent = wide ? '100 m' : '25 m'
    const grid = (wide ? 100 : 25)*scale
    scaleBar.style.width = grid/plot.width*100+'%'
    plot.parentElement!.style.setProperty('--grid',grid/plot.width*100+'% '+grid/plot.height*100+'%')
    vessel.style.transform = 'rotate(' + current.yaw + 'rad)'
    marks.replaceChildren()
    for (const point of points) {
      const x = (point.x - center.x) * scale / plot.width
      const z = (point.z - center.z) * scale / plot.height
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = point.label
      button.setAttribute('aria-pressed', String(point.x === target?.x && point.z === target.z))
      button.style.left = 100 * (.5 + x) + '%'
      button.style.top = 100 * (.5 + z) + '%'
      button.onclick = () => mark(point)
      marks.append(button)
    }
    positionLabels(marks,plot,vessel)
  }

  function open() {
    if (dialog.open) return dialog.close()
    clearInput()
    unmark.disabled = !target
    dialog.returnValue = ''
    dialog.showModal()
    draw(false,true)
  }

  port.onclick = () => mark(homePort)
  local.onclick = () => draw(false)
  regional.onclick = () => draw(true)
  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
  dialog.onclose = () => {
    if (dialog.returnValue === 'clear') target = undefined
    toggle.blur()
    mini.blur()
  }
  toggle.onclick = open
  mini.onclick = open
  function update(b: Vessel) {
    current = b
    drawMini(b,target)
    if (!target) {
      if (!distance.hidden) {
        distance.hidden = true
        bearing.setAttribute('visibility','hidden')
      }
      return
    }
    const { metres, angle } = bearingTo(b,target,1)
    const label = target.label + ' · ' + Math.round(metres) + ' m'
    if (distance.textContent !== label) distance.textContent = label
    distance.hidden = false
    bearing.setAttribute('visibility', metres < 1 ? 'hidden' : 'visible')
    bearing.setAttribute('transform', 'rotate(' + angle*180/Math.PI + ' 40 40)')
  }
  return { open, update, get active() { return dialog.open }, get target() { return target },
    clear() { target = undefined }, close() { dialog.close() } }
}
