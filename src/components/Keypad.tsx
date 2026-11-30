import { useEffect, useState } from 'react'

/** Pavé numérique à 4 chiffres (gros boutons, utilisable d'une main). */
export function Keypad({ onComplete, error, dark }: { onComplete: (code: string) => void; error?: string | null; dark?: boolean }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    if (code.length === 4) {
      onComplete(code)
      setCode('')
    }
  }, [code, onComplete])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setCode((c) => (c.length < 4 ? c + e.key : c))
      if (e.key === 'Backspace') setCode((c) => c.slice(0, -1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  const key = `flex size-18 items-center justify-center rounded-full text-2xl font-medium ${dark ? 'bg-white/15 text-white active:bg-white/30' : 'bg-[var(--accent-soft)] active:bg-[var(--border)]'}`
  return (
    <div className="flex flex-col items-center">
      <div className="mb-3 flex gap-4" aria-label={`${code.length} chiffre(s) saisi(s)`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-4 rounded-full border-2 ${dark ? 'border-white' : 'border-indigo-egk'} ${i < code.length ? (dark ? 'bg-white' : 'bg-indigo-egk') : ''}`} />
        ))}
      </div>
      <p className={`mb-3 h-5 text-sm ${dark ? 'text-[#ffd2c2]' : 'text-corail'}`} role="alert">
        {error ?? ''}
      </p>
      <div className="grid grid-cols-3 gap-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} className={key} onClick={() => setCode((c) => (c.length < 4 ? c + d : c))}>
            {d}
          </button>
        ))}
        <span />
        <button className={key} onClick={() => setCode((c) => (c.length < 4 ? c + '0' : c))}>
          0
        </button>
        <button className={`${key} text-lg`} aria-label="Effacer" onClick={() => setCode((c) => c.slice(0, -1))}>
          ⌫
        </button>
      </div>
    </div>
  )
}
