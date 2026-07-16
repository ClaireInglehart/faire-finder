import { useMemo, useState } from 'react'
import type { AppData, ProductStore } from '../types'
import { money } from '../lib'

type Props = { data: AppData; onFindLeads: (productType: string, theme?: string) => void }

type LocationGroup = {
  key: string
  city: string
  state: string
  stores: ProductStore[]
  qty: number
}

export function ProductsView({ data, onFindLeads }: Props) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('Sticker')
  const [theme, setTheme] = useState('All')
  const [selected, setSelected] = useState(() => {
    const stickers = data.products.filter((p) => p.type === 'Sticker')
    return stickers[0]?.name ?? data.products[0]?.name ?? ''
  })
  const [locationQuery, setLocationQuery] = useState('')
  const [stateFilter, setStateFilter] = useState('All')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.products.filter((p) => {
      if (type !== 'All' && p.type !== type) return false
      if (theme !== 'All' && !p.themes.includes(theme)) return false
      if (q && !p.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [data.products, query, type, theme])

  const product = data.products.find((p) => p.name === selected) ?? filtered[0]

  const locationGroups = useMemo(() => {
    if (!product?.stores?.length) return [] as LocationGroup[]
    const lq = locationQuery.trim().toLowerCase()
    const map = new Map<string, LocationGroup>()

    for (const store of product.stores) {
      if (stateFilter !== 'All' && store.state !== stateFilter) continue
      if (
        lq &&
        !`${store.name} ${store.city} ${store.state} ${store.address}`.toLowerCase().includes(lq)
      ) {
        continue
      }
      const key = `${store.city}|${store.state}`
      const existing = map.get(key)
      if (existing) {
        existing.stores.push(store)
        existing.qty += store.qty
      } else {
        map.set(key, {
          key,
          city: store.city,
          state: store.state,
          stores: [store],
          qty: store.qty,
        })
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.state !== b.state) return a.state.localeCompare(b.state)
      if (b.stores.length !== a.stores.length) return b.stores.length - a.stores.length
      return a.city.localeCompare(b.city)
    })
  }, [product, locationQuery, stateFilter])

  const productStates = useMemo(() => {
    if (!product?.stores?.length) return [] as string[]
    return Array.from(new Set(product.stores.map((s) => s.state))).sort()
  }, [product])

  const totalStoresShown = locationGroups.reduce((n, g) => n + g.stores.length, 0)

  return (
    <div className="view products-view">
      <div className="toolbar">
        <div>
          <h1>Products</h1>
          <p>
            Pick a sticker (or any SKU) to see every store that sells it, listed by name under each
            location.
          </p>
        </div>
        <div className="filters">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products…"
            aria-label="Search products"
          />
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Product type">
            <option>All</option>
            {data.productTypes.map((p) => (
              <option key={p.type}>{p.type}</option>
            ))}
          </select>
          <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Theme">
            <option>All</option>
            {data.themes.map((t) => (
              <option key={t.theme}>{t.theme}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="split">
        <aside className="panel list-panel">
          <p className="list-count">{filtered.length} products</p>
          <ul className="scroll-list">
            {filtered.map((p) => (
              <li key={p.name}>
                <button
                  type="button"
                  className={p.name === product?.name ? 'active' : ''}
                  onClick={() => {
                    setSelected(p.name)
                    setStateFilter('All')
                    setLocationQuery('')
                  }}
                >
                  <strong>{p.name}</strong>
                  <span>
                    {p.type} · {p.retailers} stores · {money(p.wholesale)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {product && (
          <article className="panel detail-panel">
            <header>
              <div className="pill-row">
                <span className="pill">{product.type}</span>
                {product.themes.map((t) => (
                  <span className="pill soft" key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <h2>{product.name}</h2>
              <p>
                Sold by <strong>{product.retailers}</strong> stores · {product.qty.toLocaleString()}{' '}
                units · {money(product.wholesale)} wholesale
              </p>
              <button
                type="button"
                className="btn primary"
                onClick={() => onFindLeads(product.type, product.themes[0])}
              >
                Find nearby LGBTQ / women-owned leads
              </button>
            </header>

            <div className="stores-by-location">
              <div className="stores-head">
                <div>
                  <h3>Stores that sell this — by location</h3>
                  <p className="hint">
                    Showing {totalStoresShown} of {(product.stores ?? []).length} stores
                    {locationGroups.length ? ` across ${locationGroups.length} cities` : ''}.
                  </p>
                </div>
                <div className="filters">
                  <input
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder="Filter store name or city…"
                    aria-label="Filter stores by name or city"
                  />
                  <select
                    value={stateFilter}
                    onChange={(e) => setStateFilter(e.target.value)}
                    aria-label="Filter by state"
                  >
                    <option>All</option>
                    {productStates.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {locationGroups.length === 0 ? (
                <p className="hint">No stores match these filters.</p>
              ) : (
                <div className="location-groups">
                  {locationGroups.map((group) => (
                    <section key={group.key} className="location-card">
                      <header className="location-card-head">
                        <h4>
                          {group.city}, {group.state}
                        </h4>
                        <span>
                          {group.stores.length} store{group.stores.length === 1 ? '' : 's'} ·{' '}
                          {group.qty.toLocaleString()} units
                        </span>
                      </header>
                      <ul className="named-store-list">
                        {[...group.stores]
                          .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name))
                          .map((store) => (
                            <li key={store.id}>
                              <div>
                                <strong>{store.name}</strong>
                                <span>
                                  {[store.address, store.zip ? `ZIP ${store.zip}` : '', store.storeType]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </div>
                              <em>
                                {store.qty.toLocaleString()} units · {money(store.wholesale)}
                              </em>
                            </li>
                          ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
