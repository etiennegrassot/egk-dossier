import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { LockScreen, useLock } from './components/LockScreen'
import { db } from './db/schema'
import { Logo } from './components/Logo'
import { TabBar, type Tab } from './components/TabBar'
import { UpdatePrompt } from './components/UpdatePrompt'
import { ClientPage } from './features/clients/ClientPage'
import { ClientsPage } from './features/clients/ClientsPage'
import { EngineCheck } from './features/demo/EngineCheck'
import { PropertyPage } from './features/property/PropertyPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { navigate, useRoute, type Route } from './router/hashRouter'

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    addEventListener('online', up)
    addEventListener('offline', down)
    return () => {
      removeEventListener('online', up)
      removeEventListener('offline', down)
    }
  }, [])
  return online
}

const tabOf = (r: Route): Tab => (r.name === 'honoraires' ? 'honoraires' : r.name === 'reglages' ? 'reglages' : 'clients')

const TITLE: Record<Route['name'], string> = {
  clients: 'Clients',
  client: 'Fiche client',
  bien: 'Fiche bien',
  honoraires: 'Honoraires',
  reglages: 'Réglages',
}

export default function App() {
  const route = useRoute()
  const online = useOnline()
  const settings = useLiveQuery(() => db.settings.get('main'))
  const { locked, unlock } = useLock(settings)
  if (settings === undefined) return null
  if (locked && settings?.lock) return <LockScreen lock={settings.lock} onUnlock={unlock} />

  return (
    <div className="min-h-full">
      <header className="pt-safe sticky top-0 z-30 bg-indigo-egk text-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <Logo />
          <h1 className="flex-1 truncate text-xl font-bold">{TITLE[route.name]}</h1>
          {!online && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">Hors ligne</span>}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 pb-[calc(88px+env(safe-area-inset-bottom))]">
        {route.name === 'clients' && <ClientsPage />}
        {route.name === 'client' && <ClientPage id={route.id} missionId={route.mission} />}
        {route.name === 'bien' && <PropertyPage id={route.id} />}
        {route.name === 'honoraires' && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--muted)]">Le simulateur comparant les modèles A/B/C arrive au lot 5. En attendant, contrôle du moteur :</p>
            <EngineCheck />
          </div>
        )}
        {route.name === 'reglages' && <SettingsPage />}
      </main>

      <UpdatePrompt />
      <TabBar active={tabOf(route)} onChange={(t) => navigate({ name: t })} />
    </div>
  )
}
