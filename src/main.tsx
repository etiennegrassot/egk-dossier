import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/urbanist/latin-600.css'
import '@fontsource/urbanist/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-700.css'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { db } from './db/schema.ts'
import { ensureDefaults } from './db/repo.ts'
import { installGlobalErrorHandlers, showFatal } from './fatal.ts'

installGlobalErrorHandlers()

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Ouvre la base locale avant d'afficher l'application. Sur iPhone, la toute première ouverture
 * depuis l'icône échoue parfois (« Connection to Indexed Database server lost ») : on réessaie.
 */
async function openDatabase() {
  let last: unknown
  for (let i = 0; i < 4; i++) {
    try {
      if (!db.isOpen()) await db.open()
      await ensureDefaults(db)
      return
    } catch (e) {
      last = e
      db.close()
      await wait(400 * (i + 1))
    }
  }
  throw last
}

openDatabase()
  .then(() => {
    // Demande au navigateur de ne pas effacer les données en cas de manque d'espace.
    void navigator.storage?.persist?.().catch(() => false)
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  })
  .catch((e) =>
    showFatal(
      e,
      'ouverture du stockage local',
      'Le stockage de l’iPhone est inaccessible. Vérifiez que la navigation privée est désactivée et qu’il reste de l’espace libre, puis réessayez. Si le problème persiste, envoyez une capture de cette page.',
    ),
  )
