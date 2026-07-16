import type { Retailer } from './types'
import { ownershipPlaceQueries, type OwnershipFocus } from './lib'

export type ProspectCustomer = {
  id: string
  name: string
  zip: string
  address: string
  city: string
  state: string
  lat: number
  lon: number
  /** Raw Places type key, e.g. book_store */
  shopType: string
  /** Friendly label for UI, e.g. Bookstore */
  storeTypeLabel: string
  miles: number
  phone: string
  website: string
  ownershipHint: 'women' | 'lgbtq' | 'either'
  googleMapsUri: string
}

type AddressComponent = {
  longText?: string
  shortText?: string
  types?: string[]
}

type PlaceResult = {
  id?: string
  displayName?: { text?: string }
  formattedAddress?: string
  nationalPhoneNumber?: string
  internationalPhoneNumber?: string
  websiteUri?: string
  googleMapsUri?: string
  types?: string[]
  primaryType?: string
  primaryTypeDisplayName?: { text?: string }
  location?: { latitude?: number; longitude?: number }
  addressComponents?: AddressComponent[]
}

type PlacesTextSearchResponse = {
  places?: PlaceResult[]
  error?: { message?: string; status?: string }
}

function component(parts: AddressComponent[] | undefined, type: string): string {
  const hit = (parts || []).find((c) => c.types?.includes(type))
  return (hit?.longText || hit?.shortText || '').trim()
}

function zipFromPlace(place: PlaceResult): string {
  const fromComponents = component(place.addressComponents, 'postal_code').replace(/\D/g, '').slice(0, 5)
  if (fromComponents) return fromComponents
  const match = (place.formattedAddress || '').match(/\b(\d{5})(?:-\d{4})?\b/)
  return match?.[1] || '—'
}

const TYPE_LABELS: Record<string, string> = {
  book_store: 'Bookstore',
  bookstore: 'Bookstore',
  gift_shop: 'Gift shop',
  clothing_store: 'Clothing / boutique',
  store: 'Retail store',
  shopping_mall: 'Shopping mall retailer',
  supermarket: 'Supermarket',
  convenience_store: 'Convenience store',
  home_goods_store: 'Home goods store',
  furniture_store: 'Furniture store',
  electronics_store: 'Electronics store',
  jewelry_store: 'Jewelry store',
  shoe_store: 'Shoe store',
  pet_store: 'Pet store',
  florist: 'Florist',
  art_gallery: 'Art gallery',
  museum: 'Museum shop',
  cafe: 'Cafe',
  coffee_shop: 'Coffee shop',
  restaurant: 'Restaurant',
  bakery: 'Bakery',
  liquor_store: 'Liquor store',
  pharmacy: 'Pharmacy',
  department_store: 'Department store',
  discount_store: 'Discount store',
  grocery_store: 'Grocery store',
  market: 'Market',
  wholesale_store: 'Wholesale store',
  point_of_interest: 'Local business',
  establishment: 'Local business',
}

/** Turn Google Places types into a readable store type. */
export function formatStoreType(place: {
  primaryTypeDisplayName?: { text?: string }
  primaryType?: string
  types?: string[]
  shopType?: string
}): string {
  const display = place.primaryTypeDisplayName?.text?.trim()
  if (display) return display

  const raw = (place.primaryType || place.types?.[0] || place.shopType || '').trim()
  if (!raw) return 'Specialty retail'

  const key = raw.toLowerCase().replace(/\s+/g, '_')
  if (TYPE_LABELS[key]) return TYPE_LABELS[key]

  // Prefer useful retail types over generic ones
  const preferred = (place.types || []).find(
    (t) =>
      !['point_of_interest', 'establishment', 'geocode', 'political', 'premise'].includes(t),
  )
  if (preferred && TYPE_LABELS[preferred]) return TYPE_LABELS[preferred]
  if (preferred) {
    return preferred
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  }

  return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 3958.7613
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

const PLACES_KEY_STORAGE = 'lead-scout-google-places-api-key'

export function getStoredPlacesApiKey(): string {
  try {
    return (localStorage.getItem(PLACES_KEY_STORAGE) || '').trim()
  } catch {
    return ''
  }
}

export function setStoredPlacesApiKey(key: string) {
  const trimmed = key.trim()
  if (trimmed) localStorage.setItem(PLACES_KEY_STORAGE, trimmed)
  else localStorage.removeItem(PLACES_KEY_STORAGE)
}

function getApiKey(): string {
  const fromEnv = ((import.meta.env.VITE_GOOGLE_PLACES_API_KEY as string | undefined) || '').trim()
  if (fromEnv) return fromEnv
  return getStoredPlacesApiKey()
}

export function hasGooglePlacesKey(): boolean {
  return getApiKey().length > 0
}

async function searchText(opts: {
  textQuery: string
  lat: number
  lon: number
  radiusMeters: number
  ownershipHint: 'women' | 'lgbtq' | 'either'
}): Promise<ProspectCustomer[]> {
  const apiKey = getApiKey()
  if (!apiKey) {
    throw new Error(
      'Missing VITE_GOOGLE_PLACES_API_KEY. Add it to .env.local and restart the dev server.',
    )
  }

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.nationalPhoneNumber',
        'places.internationalPhoneNumber',
        'places.websiteUri',
        'places.googleMapsUri',
        'places.types',
        'places.primaryType',
        'places.primaryTypeDisplayName',
        'places.addressComponents',
      ].join(','),
    },
    body: JSON.stringify({
      textQuery: opts.textQuery,
      maxResultCount: 10,
      locationBias: {
        circle: {
          center: { latitude: opts.lat, longitude: opts.lon },
          radius: opts.radiusMeters,
        },
      },
    }),
  })

  const json = (await res.json()) as PlacesTextSearchResponse
  if (!res.ok) {
    throw new Error(json.error?.message || `Google Places error (${res.status})`)
  }

  const out: ProspectCustomer[] = []
  for (const place of json.places || []) {
    const name = place.displayName?.text?.trim()
    const lat = place.location?.latitude
    const lon = place.location?.longitude
    if (!name || lat == null || lon == null) continue

    const shopType = place.primaryType || place.types?.[0] || 'retail'
    out.push({
      id: place.id || `${name}-${lat}-${lon}`,
      name,
      zip: zipFromPlace(place),
      address: place.formattedAddress || '',
      city: component(place.addressComponents, 'locality'),
      state: component(place.addressComponents, 'administrative_area_level_1'),
      lat,
      lon,
      shopType,
      storeTypeLabel: formatStoreType(place),
      miles: haversineMiles(opts.lat, opts.lon, lat, lon),
      phone: place.nationalPhoneNumber || place.internationalPhoneNumber || '',
      website: place.websiteUri || '',
      ownershipHint: opts.ownershipHint,
      googleMapsUri: place.googleMapsUri || '',
    })
  }
  return out
}

/** Potential leads via Google Places API — names, addresses, phone, website. */
export async function fetchProspectCustomers(opts: {
  lat: number
  lon: number
  city: string
  state: string
  radiusMiles: number
  ownershipFocus: OwnershipFocus
  clients: Retailer[]
  clientZips: Set<string>
}): Promise<ProspectCustomer[]> {
  const radiusMeters = Math.round(Math.min(Math.max(opts.radiusMiles, 3), 40) * 1609.34)
  const queries = ownershipPlaceQueries(opts.city, opts.state, opts.ownershipFocus)

  const batches = await Promise.all(
    queries.map(async (q) => {
      try {
        return await searchText({
          textQuery: q.query,
          lat: opts.lat,
          lon: opts.lon,
          radiusMeters,
          ownershipHint: q.ownership,
        })
      } catch (err) {
        // If the first query fails with auth/billing, bubble up; otherwise continue.
        if (queries.indexOf(q) === 0) throw err
        console.warn('Places query failed', q.query, err)
        return [] as ProspectCustomer[]
      }
    }),
  )

  const clientNames = new Set(opts.clients.map((c) => normalizeName(c.name)).filter(Boolean))
  const clientAddresses = new Set(
    opts.clients
      .map((c) => normalizeName([c.address, c.city, c.state, c.zip].filter(Boolean).join(' ')))
      .filter(Boolean),
  )

  const seen = new Set<string>()
  const results: ProspectCustomer[] = []

  for (const shop of batches.flat()) {
    if (clientNames.has(normalizeName(shop.name))) continue
    if (clientAddresses.has(normalizeName(shop.address))) continue
    if ([...clientNames].some((cn) => cn && normalizeName(shop.name).includes(cn) && cn.length > 4)) {
      continue
    }

    const key = shop.id || `${normalizeName(shop.name)}|${shop.zip}`
    if (seen.has(key)) continue
    seen.add(key)

    results.push(shop)
  }

  return results
    .filter((s) => s.miles <= opts.radiusMiles + 5)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, 40)
}
