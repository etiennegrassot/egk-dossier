import { useEffect, useState } from 'react'
import { Logo } from './components/Logo'
import { TabBar, type Tab } from './components/TabBar'
import { UpdatePrompt } from './components/UpdatePrompt'
import { EngineCheck } from './features/demo/EngineCheck'

const TITLES: Record<Tab, string> = { clients: 'Clients', honoraires: 'Honoraires', reglages: 'Réglages' }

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

export default function App() {
  const [tab, setTab] = useState<Tab>('clients')
  const online = useOnline()

  return (
    <div className="min-h-full">
      <header className="pt-safe sticky top-0 z-30 bg-indigo-egk text-white">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <Logo />
          <h1 className="flex-1 text-xl font-bold">{TITLES[tab]}</h1>
          {!online && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">Hors ligne</span>}
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 pt-4 pb-[calc(88px+env(safe-area-inset-bottom))]">
        {tab === 'clients' && <EngineCheck />}
        {tab !== 'clients' && <p className="text-[var(--muted)]">Écran prévu au lot suivant.</p>}
      </main>

      <UpdatePrompt />
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
