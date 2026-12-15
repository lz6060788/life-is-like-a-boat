import type { CatchLog, Catch } from './log.ts'
import { mass, type Species } from './species.ts'

export const portrait = (s:Species) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.icon)
const el = (id:string) => document.getElementById(id)!
function where(c:Catch) {
  const mins = Math.floor(c.hour*60)
  const two = (n:number) => String(n).padStart(2,'0')
  return c.region+' · '+two(Math.floor(mins/60))+':'+two(mins%60)
}

export function collection(pool:Species[], log:CatchLog) {
  const page = el('collection') as HTMLDialogElement
  const grid = el('portraits'), tip = el('specimen'), launcher = el('collection-open')
  const tiles = new Map<Species,HTMLButtonElement>()
  let selected: HTMLElement | undefined
  function hide() {
    selected?.removeAttribute('aria-describedby')
    selected = undefined
    tip.hidden = true
  }
  function show(s:Species, tile:HTMLElement) {
    hide()
    selected = tile
    const entry = log.summary(s.id)
    tip.querySelector('strong')!.textContent = s.name
    tip.querySelector('small')!.textContent = s.group
    tip.querySelector('p')!.textContent = s.description
    const stats = tip.querySelector('dl')!
    stats.replaceChildren()
    function row(label:string,value:string) {
      const pair=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd')
      dt.textContent=label
      dd.textContent=value
      pair.append(dt,dd)
      stats.append(pair)
    }
    row('体重范围',mass(s.min)+' – '+mass(s.max))
    if (entry) {
      row('捕获次数',entry.count+' 次')
      row('最重纪录',mass(entry.best.grams))
      row('上次捕获',mass(entry.latest.grams))
      row('上次钓点',where(entry.latest))
    } else row('捕获记录','尚未捕获')
    tile.setAttribute('aria-describedby',tip.id)
    tip.hidden = false
    const rect=tile.getBoundingClientRect(), book=page.getBoundingClientRect()
    const w=tip.offsetWidth, h=tip.offsetHeight
    // Fit the tooltip inside the sheet even on its last row and at the corners.
    let left=rect.left-book.left+(rect.width-w)/2, top=rect.bottom-book.top+5
    if (top+h>book.height-8) {
      top=rect.top-book.top-h-5
      if (top<8) {
        left=rect.left-book.left < book.width/2 ? rect.right-book.left+6 : rect.left-book.left-w-6
        top=(book.height-h)/2
      }
    }
    tip.style.left=Math.max(6,Math.min(left,book.width-w-8))+'px'
    tip.style.top=Math.max(6,top)+'px'
  }
  function open() {
    hide()
    log.refresh()
    let count=0, total=0
    for(const s of pool) {
      let tile=tiles.get(s)
      if(!tile) {
        const button=document.createElement('button'), image=new Image()
        button.type='button'
        image.alt=''
        image.src=portrait(s)
        button.append(image)
        button.onpointerenter=e=>{ if(e.pointerType==='mouse') show(s,button) }
        button.onpointerleave=e=>{ if(e.pointerType==='mouse' && selected===button) hide() }
        button.onfocus=()=>show(s,button)
        button.onblur=()=>{ if(selected===button) hide() }
        button.onclick=()=>show(s,button)
        grid.append(button)
        tiles.set(s,button)
        tile=button
      }
      const entry=log.summary(s.id)
      if(entry) { count++; total+=entry.count }
      tile.classList.toggle('landed',!!entry)
      tile.setAttribute('aria-label',s.name+(entry?'，已捕获 '+entry.count+' 次':'，未捕获'))
    }
    el('found').textContent=count+' / '+pool.length
    el('caught').textContent='共捕获 '+total+' 次'
    page.showModal()
  }
  grid.onscroll=hide
  window.addEventListener('resize',hide)
  page.querySelector('button')!.onclick=()=>page.close()
  page.onclick=e=>{
    if ((e.target as HTMLElement).closest('button')) return
    const r=page.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) page.close()
    else hide()
  }
  page.onclose=()=>{ hide(); launcher.blur() }
  return { open, close:()=>page.close(), get active(){return page.open} }
}
