import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/urbanist/latin-600.css'
import '@fontsource/urbanist/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-700.css'
import './index.css'
import App from './App.tsx'
import { db } from './db/schema.ts'
import { ensureDefaults } from './db/repo.ts'

void ensureDefaults(db)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
