import { useEffect, useState } from 'react'

/** Routes de l'application (navigation par hash : fonctionne sur tout hébergement statique, hors ligne). */
export type Route =
  | { name: 'clients' }
  | { name: 'client'; id: string; mission?: string }
  | { name: 'bien'; id: string }
  | { name: 'honoraires' }
  | { name: 'reglages' }

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  const q = new URLSearchParams(query)
  switch (parts[0]) {
    case 'clients':
      return parts[1] ? { name: 'client', id: parts[1], mission: q.get('mission') ?? undefined } : { name: 'clients' }
    case 'biens':
      return parts[1] ? { name: 'bien', id: parts[1] } : { name: 'clients' }
    case 'honoraires':
      return { name: 'honoraires' }
    case 'reglages':
      return { name: 'reglages' }
    default:
      return { name: 'clients' }
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'clients':
      return '#/clients'
    case 'client':
      return '#/clients/' + r.id + (r.mission ? '?mission=' + r.mission : '')
    case 'bien':
      return '#/biens/' + r.id
    case 'honoraires':
      return '#/honoraires'
    case 'reglages':
      return '#/reglages'
  }
}

export function navigate(r: Route, replace = false) {
  const h = href(r)
  if (replace) {
    history.replaceState(null, '', h)
    dispatchEvent(new HashChangeEvent('hashchange'))
  } else {
    location.hash = h
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(location.hash))
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}
