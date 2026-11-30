import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

/* ------------------------------------------------------------------ */
/* Boutons                                                             */
/* ------------------------------------------------------------------ */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-indigo-egk text-white active:bg-indigo-egk-dark disabled:opacity-50',
  secondary: 'bg-[var(--accent-soft)] text-indigo-egk dark:text-[#c9c5ff] active:opacity-80 disabled:opacity-50',
  ghost: 'text-indigo-egk dark:text-[#c9c5ff] active:bg-[var(--accent-soft)] disabled:opacity-50',
  danger: 'bg-corail text-white active:opacity-90 disabled:opacity-50',
}

export function Button({
  variant = 'primary',
  className = '',
  block,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors ${VARIANT[variant]} ${block ? 'w-full' : ''} ${className}`}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Mise en page                                                        */
/* ------------------------------------------------------------------ */

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 ${className}`}>{children}</section>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex min-h-11 items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'indigo' | 'vert' | 'corail' }) {
  const t = {
    neutral: 'bg-[var(--accent-soft)] text-[var(--muted)]',
    indigo: 'bg-indigo-egk text-white',
    vert: 'bg-vert/15 text-vert',
    corail: 'bg-corail/15 text-corail',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${t}`}>{children}</span>
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-[var(--muted)]">{children}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Champs                                                              */
/* ------------------------------------------------------------------ */

const inputCls =
  'min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-base text-[var(--text)] outline-none focus:border-indigo-egk focus:ring-2 focus:ring-indigo-egk/20'

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string
  error?: string
  hint?: ReactNode
  children: ReactNode
  htmlFor?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-sm font-medium text-[var(--muted)]">
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-corail">{error}</p> : hint ? <p className="text-xs text-[var(--muted)]">{hint}</p> : null}
    </div>
  )
}

export function TextInput({
  label,
  error,
  hint,
  multiline,
  ...rest
}: React.ComponentProps<"input"> & { label: string; error?: string; hint?: ReactNode; multiline?: boolean }) {
  const id = useId()
  return (
    <Field label={label} error={error} hint={hint} htmlFor={id}>
      {multiline ? (
        <textarea
          id={id}
          {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
          rows={3}
          className={`${inputCls} py-2`}
        />
      ) : (
        <input id={id} {...rest} className={inputCls} />
      )}
    </Field>
  )
}

/**
 * Champ numérique avec clavier décimal. Garde le texte saisi pendant l'édition
 * (« 11, » reste « 11, ») et ne transmet qu'un nombre ou null.
 */
export function NumInput({
  label,
  value,
  onChange,
  onBlur,
  suffix,
  error,
  hint,
  integer,
  placeholder,
  name,
}: {
  label: string
  value: number | null | undefined
  onChange: (v: number | null) => void
  onBlur?: () => void
  suffix?: string
  error?: string
  hint?: ReactNode
  integer?: boolean
  placeholder?: string
  name?: string
}) {
  const id = useId()
  const toText = (n: number | null | undefined) =>
    n === null || n === undefined || !Number.isFinite(n) ? '' : String(n).replace('.', ',')
  const [text, setText] = useState(() => toText(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(toText(value))
  }, [value])
  return (
    <Field label={label} error={error} hint={hint} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          name={name}
          inputMode={integer ? 'numeric' : 'decimal'}
          enterKeyHint="next"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onFocus={() => (focused.current = true)}
          onBlur={() => {
            focused.current = false
            setText(toText(value))
            onBlur?.()
          }}
          onChange={(e) => {
            const t = e.target.value
            setText(t)
            const s = t.replace(/[\s  €%]/g, '').replace(',', '.')
            if (s === '') return onChange(null)
            const n = Number(s)
            if (Number.isFinite(n)) onChange(n)
          }}
          className={`${inputCls} num ${suffix ? 'pr-12' : ''}`}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[var(--muted)]">{suffix}</span>
        )}
      </div>
    </Field>
  )
}

export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  error,
  allowEmpty,
}: {
  label: string
  value: T | null
  onChange: (v: T | null) => void
  options: ReadonlyArray<{ value: T; label: string }>
  error?: string
  allowEmpty?: string
}) {
  const id = useId()
  return (
    <Field label={label} error={error} htmlFor={id}>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : (e.target.value as T))}
        className={`${inputCls} appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9`}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364627e' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
      >
        {allowEmpty !== undefined && <option value="">{allowEmpty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** Choix exclusif en boutons (2 à 4 options courtes). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (v: T) => void
  options: ReadonlyArray<{ value: T; label: string }>
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-[var(--muted)]">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-[var(--accent-soft)] p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-medium ${
              o.value === value ? 'bg-[var(--surface)] text-indigo-egk shadow-sm dark:text-[#c9c5ff]' : 'text-[var(--muted)]'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-[var(--muted)]">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-indigo-egk' : 'bg-[var(--border)]'}`}>
        <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Fenêtres                                                            */
/* ------------------------------------------------------------------ */

/** Feuille modale (plein écran sur téléphone, centrée sur ordinateur). */
export function Sheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="pb-safe flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-[var(--surface)] sm:rounded-3xl"
      >
        <header className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2">
          <h2 className="flex-1 text-lg font-bold">{title}</h2>
          <button aria-label="Fermer" onClick={onClose} className="min-h-11 min-w-11 rounded-xl text-2xl text-[var(--muted)]">
            ×
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
        {/* Action principale toujours visible, même si le contenu défile. */}
        {footer && <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 pt-3 pb-3">{footer}</div>}
      </div>
    </div>
  )
}

/** Confirmation intégrée (remplace confirm()). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  danger = true,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  return (
    <Sheet open={open} title={title} onClose={onCancel}>
      <div className="space-y-4">
        <div className="text-sm">{message}</div>
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onCancel}>
            Annuler
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} block onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

/** Petit message éphémère. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(t)
  }, [msg])
  const node = msg ? (
    <div role="status" className="fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4">
      <p className="rounded-xl bg-[#1c1b33] px-4 py-2 text-sm text-white shadow-lg">{msg}</p>
    </div>
  ) : null
  return { toast: setMsg, toastNode: node }
}
