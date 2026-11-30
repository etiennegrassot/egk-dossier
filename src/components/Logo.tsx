import logoUrl from '../../assets-src/logo-egk-small.jpg'

/** Logo EGK, toujours posé sur une pastille blanche (le fichier source a un fond blanc). */
export function Logo({ className = 'size-10' }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ${className}`}>
      <img src={logoUrl} alt="EGK Consulting" className="size-full object-contain" />
    </span>
  )
}
