import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Bandeau « Nouvelle version disponible » quand un nouveau service worker est prêt. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()

  // Le message « prête hors connexion » est informatif : il disparaît tout seul.
  useEffect(() => {
    if (!offlineReady) return
    const t = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(t)
  }, [offlineReady, setOfflineReady])

  if (!needRefresh && !offlineReady) return null
  return (
    <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[45] flex items-center gap-3 rounded-2xl bg-indigo-egk p-3 pl-4 text-white shadow-lg">
      <p className="flex-1 text-sm">
        {needRefresh ? 'Nouvelle version disponible.' : 'Application prête hors connexion.'}
      </p>
      {needRefresh && (
        <button
          className="min-h-11 rounded-xl bg-white px-4 text-sm font-medium text-indigo-egk"
          onClick={() => void updateServiceWorker(true)}
        >
          Mettre à jour
        </button>
      )}
      <button
        aria-label="Fermer"
        className="min-h-11 min-w-11 rounded-xl text-lg"
        onClick={() => {
          setNeedRefresh(false)
          setOfflineReady(false)
        }}
      >
        ×
      </button>
    </div>
  )
}
