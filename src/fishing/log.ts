export interface Catch {
  id: string
  grams: number
  at: number        // real time, milliseconds since epoch
  hour: number      // in-game hour
  x: number
  z: number
  region: string
}
export type Summary = { count: number; best: Catch; latest: Catch }
type StoragePort = Pick<Storage,'getItem'|'setItem'>

function valid(value: unknown, id: string): value is Catch {
  if (!value || typeof value !== 'object') return false
  const c = value as Catch
  return c.id === id && Number.isSafeInteger(c.grams) && c.grams > 0 &&
    [c.at,c.x,c.z,c.hour].every(Number.isFinite) && typeof c.region === 'string'
}

// One small log per species. Read only that log when the player lands a
// catch, keeping earlier catches intact even across several sailing tabs.
export function catchLog(storage?: StoragePort) {
  const key = (id:string) => 'fuzhou.catches.v1.' + id
  const unsaved = new Map<string,Catch[]>()
  const cache = new Map<string,Summary>()
  function read(id:string) {
    const held = unsaved.get(id)
    if (held) return held
    try {
      const entries: unknown = JSON.parse(storage?.getItem(key(id)) ?? '[]')
      if (Array.isArray(entries)) return entries.filter(c => valid(c,id))
    } catch {
      // Leave an unreadable save intact. Further catches live in memory.
    }
    const temporary: Catch[] = []
    unsaved.set(id,temporary)
    return temporary
  }
  function summarize(list:Catch[]) {
    if (!list.length) return
    const latest = list[list.length-1]
    const best = list.reduce((a,b) => b.grams > a.grams ? b : a)
    const summary = { latest, best, count: list.length }
    cache.set(latest.id,summary)
    return summary
  }
  function add(c:Catch) {
    const list = read(c.id)
    const previous = summarize(list)?.best.grams
    list.push(c)
    summarize(list)
    if (storage && !unsaved.has(c.id)) {
      try { storage.setItem(key(c.id),JSON.stringify(list)) }
      catch { unsaved.set(c.id,list) }
    } else unsaved.set(c.id,list)
    return { first: previous === undefined, record: previous !== undefined && c.grams > previous,
      previous, saved: !unsaved.has(c.id) }
  }
  return { add, summary: (id:string) => cache.get(id) ?? summarize(read(id)),
    refresh: () => cache.clear() }
}
export type CatchLog = ReturnType<typeof catchLog>
