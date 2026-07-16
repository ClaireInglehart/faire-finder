export type Meta = {
  generatedFrom: string
  lineItems: number
  retailers: number
  products: number
  states: number
  cities: number
  orders: number
  totalWholesale: number
  totalQty: number
  dateRange: { min: string; max: string }
  note: string
}

export type ProductStore = {
  id: string
  name: string
  city: string
  state: string
  zip: string
  address: string
  storeType: string
  qty: number
  wholesale: number
}

export type Product = {
  name: string
  type: string
  themes: string[]
  orders: number
  qty: number
  wholesale: number
  retailers: number
  topStates: { state: string; qty: number }[]
  topCities: { city: string; state: string; qty: number }[]
  stores: ProductStore[]
}

export type Retailer = {
  id: string
  name: string
  address: string
  city: string
  state: string
  zip: string
  lat: number | null
  lon: number | null
  storeType: string
  orders: number
  qty: number
  wholesale: number
  productTypes: string[]
  themes: string[]
  topProducts: { name: string; qty: number; wholesale: number }[]
}

export type Area = {
  city: string
  state: string
  zip: string
  lat: number | null
  lon: number | null
  retailers: number
  orders: number
  qty: number
  wholesale: number
  productTypes: { type: string; count: number }[]
  themes: { theme: string; count: number }[]
  storeTypes: { type: string; count: number }[]
  retailerIds: string[]
}

export type StateRollup = {
  state: string
  retailers: number
  orders: number
  qty: number
  wholesale: number
  cities: number
  topProducts: { name: string; qty: number }[]
}

export type Lead = {
  zip: string
  city: string
  state: string
  county: string
  lat: number
  lon: number
  score: number
  nearbyWholesale: number
  nearbyRetailers: number
  nearestBuyerMiles: number
  suggestedProducts: string[]
  searchHints: string[]
}

export type Affinity = {
  productType: string
  city: string
  state: string
  retailers: number
  qty: number
  wholesale: number
}

export type ProductTypeStat = {
  type: string
  products: number
  retailers: number
  qty: number
  wholesale: number
}

export type ThemeStat = {
  theme: string
  retailers: number
  qty: number
  wholesale: number
}

export type AppData = {
  meta: Meta
  products: Product[]
  retailers: Retailer[]
  areas: Area[]
  states: StateRollup[]
  leads: Lead[]
  affinity: Affinity[]
  productTypes: ProductTypeStat[]
  themes: ThemeStat[]
}

export type TabId = 'overview' | 'products' | 'areas' | 'leads' | 'clients'
