/**
 * Affichage d'une erreur bloquante, indépendant de React et de la feuille de style :
 * fonctionne même si l'application n'a pas pu démarrer. Jamais d'écran blanc.
 */
const ID = 'egk-fatal'

function describe(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message)
  return String(err)
}

export function showFatal(err: unknown, where: string, hint?: string) {
  if (document.getElementById(ID)) return
  const ios = navigator.userAgent.match(/OS (\d+)_(\d+)/)
  const box = document.createElement('div')
  box.id = ID
  box.setAttribute('role', 'alert')
  box.style.cssText =
    'position:fixed;inset:0;z-index:99999;overflow:auto;background:#3F3A96;color:#fff;padding:calc(env(safe-area-inset-top) + 24px) 20px 32px;font:16px -apple-system,system-ui,sans-serif'
  const detail = [
    `Étape : ${where}`,
    `Erreur : ${describe(err)}`,
    `iOS : ${ios ? `${ios[1]}.${ios[2]}` : 'non iOS'} · ${(navigator as Navigator & { standalone?: boolean }).standalone ? 'icône' : 'navigateur'}`,
    `Version : ${document.querySelector('script[type=module][src*="assets/index-"]')?.getAttribute('src')?.match(/index-([^.]+)/)?.[1] ?? '?'}`,
  ].join('\n')
  box.innerHTML = `
    <div style="font-size:22px;font-weight:700;margin-bottom:8px">L’application n’a pas pu s’ouvrir</div>
    <div style="opacity:.85;margin-bottom:16px">${hint ?? 'Faites une capture d’écran de cette page et envoyez-la à votre développeur.'}</div>
    <pre style="white-space:pre-wrap;word-break:break-word;background:rgba(255,255,255,.12);border-radius:12px;padding:12px;font:13px ui-monospace,Menlo,monospace;margin:0 0 16px"></pre>
    <button data-a="reload" style="display:block;width:100%;min-height:48px;border:0;border-radius:12px;background:#fff;color:#3F3A96;font-weight:600;font-size:16px;margin-bottom:10px">Réessayer</button>
    <button data-a="reset" style="display:block;width:100%;min-height:48px;border:1px solid rgba(255,255,255,.5);border-radius:12px;background:transparent;color:#fff;font-weight:600;font-size:16px">Réinitialiser (les clients sont conservés)</button>`
  ;(box.querySelector('pre') as HTMLElement).textContent = detail
  box.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).getAttribute('data-a')
    if (a === 'reload') location.reload()
    if (a === 'reset') {
      const reset = (window as Window & { egkReset?: () => void }).egkReset
      if (reset) reset()
      else location.reload()
    }
  })
  document.body.appendChild(box)
}

export function installGlobalErrorHandlers() {
  addEventListener('error', (e) => showFatal(e.error ?? e.message, 'exécution'))
  addEventListener('unhandledrejection', (e) => {
    // Les erreurs réseau isolées (photo, mise à jour) ne bloquent pas l'application.
    const msg = describe(e.reason)
    if (/Failed to fetch|Load failed|NetworkError|sw\.js|ServiceWorker/i.test(msg)) return
    showFatal(e.reason, 'traitement')
  })
}
