import { useEffect, useMemo } from 'react'
import type { Photo } from '../../db/schema'

/** Crée des URL d'objet pour des photos et les libère au démontage. */
export function usePhotoUrls(photos: Photo[] | undefined): Map<string, string> {
  const urls = useMemo(() => {
    const m = new Map<string, string>()
    photos?.forEach((p) => m.set(p.id, URL.createObjectURL(p.blob)))
    return m
  }, [photos])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])
  return urls
}
