import type { AppData } from './types'

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`Failed to load ${path}`)
  return res.json() as Promise<T>
}

export async function loadAppData(): Promise<AppData> {
  const [
    meta,
    products,
    retailers,
    areas,
    states,
    leads,
    affinity,
    productTypes,
    themes,
  ] = await Promise.all([
    fetchJson('/data/meta.json'),
    fetchJson('/data/products.json'),
    fetchJson('/data/retailers.json'),
    fetchJson('/data/areas.json'),
    fetchJson('/data/states.json'),
    fetchJson('/data/leads.json'),
    fetchJson('/data/affinity.json'),
    fetchJson('/data/productTypes.json'),
    fetchJson('/data/themes.json'),
  ])

  return {
    meta,
    products,
    retailers,
    areas,
    states,
    leads,
    affinity,
    productTypes,
    themes,
  } as AppData
}

export function money(n: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

export function compact(n: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export type OwnershipFocus = 'either' | 'women' | 'lgbtq'

export type OwnershipSearch = {
  label: string
  query: string
  ownership: 'women' | 'lgbtq' | 'either'
}

/** Place text-search queries for LGBTQ-owned / women-owned retailers. */
export function ownershipPlaceQueries(
  city: string,
  state: string,
  focus: OwnershipFocus = 'either',
): OwnershipSearch[] {
  const place = `${city}, ${state}`
  const women: OwnershipSearch[] = [
    {
      label: 'Women-owned gift shop',
      query: `women owned gift shop near ${place}`,
      ownership: 'women',
    },
    {
      label: 'Women-owned bookstore',
      query: `women owned bookstore near ${place}`,
      ownership: 'women',
    },
    {
      label: 'Women-owned boutique',
      query: `women owned boutique near ${place}`,
      ownership: 'women',
    },
  ]
  const lgbtq: OwnershipSearch[] = [
    {
      label: 'LGBTQ-owned gift shop',
      query: `LGBTQ owned gift shop near ${place}`,
      ownership: 'lgbtq',
    },
    {
      label: 'LGBTQ-owned bookstore',
      query: `LGBTQ owned bookstore near ${place}`,
      ownership: 'lgbtq',
    },
    {
      label: 'Queer-owned boutique',
      query: `queer owned boutique near ${place}`,
      ownership: 'lgbtq',
    },
  ]

  if (focus === 'women') return women
  if (focus === 'lgbtq') return lgbtq
  return [...women.slice(0, 2), ...lgbtq.slice(0, 2)]
}

/** @deprecated Use ownershipPlaceQueries — kept for any leftover Maps helpers */
export function ownershipSearches(
  city: string,
  state: string,
  focus: OwnershipFocus = 'either',
): (OwnershipSearch & { kind: 'places' })[] {
  return ownershipPlaceQueries(city, state, focus).map((q) => ({ ...q, kind: 'places' as const }))
}

export function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function webSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}

export type OwnershipTag = 'unverified' | 'women' | 'lgbtq' | 'both'

const OWNERSHIP_KEY = 'lead-scout-ownership-tags'

export function loadOwnershipTags(): Record<string, OwnershipTag> {
  try {
    const raw = localStorage.getItem(OWNERSHIP_KEY)
    return raw ? (JSON.parse(raw) as Record<string, OwnershipTag>) : {}
  } catch {
    return {}
  }
}

export function saveOwnershipTags(tags: Record<string, OwnershipTag>) {
  localStorage.setItem(OWNERSHIP_KEY, JSON.stringify(tags))
}

export function qualifiesOwnership(tag: OwnershipTag | undefined): boolean {
  return tag === 'women' || tag === 'lgbtq' || tag === 'both'
}

export function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 3958.7613
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}
