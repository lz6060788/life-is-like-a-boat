const key = 'fuzhou.theme'

// A URL can preview a theme without replacing the player's preference.
export function themeSwitch(host: Pick<Window, 'localStorage'>, preset: string | null,
  apply: (christmas: boolean) => void) {
  let enabled = preset === 'christmas'
  if (!enabled && preset !== 'classic') {
    try { enabled = host.localStorage.getItem(key) === 'christmas' }
    catch { /* Storage may be unavailable for the offline edition. */ }
  }
  apply(enabled)
  return () => {
    enabled = !enabled
    apply(enabled)
    try { host.localStorage.setItem(key, enabled ? 'christmas' : 'classic') }
    catch { /* Keep the choice for the current voyage. */ }
  }
}
