// Keep browser sharing independent of the WeChat JS-SDK. Only share the
// public landing page, never a player's current query, fragment or local path.
export function createShare(page:Window, clear:()=>void) {
  const doc = page.document
  const button = doc.querySelector<HTMLButtonElement>('#share')!
  const dialog = doc.querySelector<HTMLDialogElement>('#share-panel')!
  const address = doc.querySelector<HTMLTextAreaElement>('#share-url')!
  const copy = doc.querySelector<HTMLButtonElement>('#share-copy')!
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!
  const url = doc.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content
    || new URL('./',page.location.href).href
  const data = {title:doc.title,url}
  const nav = page.navigator
  let pending = false

  if (!/^https?:\/\//.test(url)) button.hidden = true
  address.value = url
  dialog.querySelector('strong')!.textContent = data.title
  button.onclick = async () => {
    if (pending || dialog.open) return
    clear()
    pending = true
    try {
      // Invoke immediately while the tap still grants transient activation.
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare(data))) {
        await nav.share(data)
        return
      }
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return
    } finally {
      pending = false
    }
    status.textContent = ''
    dialog.showModal()
  }
  address.onclick = () => address.select()
  copy.onclick = async () => {
    try {
      await nav.clipboard.writeText(url)
      status.textContent = '游戏链接已复制'
    } catch {
      address.focus()
      address.select()
      status.textContent = '请长按或右键复制已选中的链接'
    }
  }
  dialog.onclick = event => { if (event.target === dialog) dialog.close() }
  return {get active(){return pending || dialog.open}}
}
