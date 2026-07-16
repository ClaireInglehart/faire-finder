import { useMemo, useState } from 'react'
import type { AppData } from '../types'
import { money } from '../lib'
import { GeoMap } from './GeoMap'

type Props = {
  data: AppData
  onFindLeadsNear: (state: string, city?: string) => void
}

export function AreasView({ data, onFindLeadsNear }: Props) {
  const [state, setState] = useState('All')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState(
    data.areas[0] ? `${data.areas[0].city}|${data.areas[0].state}` : '',
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.areas.filter((a) => {
      if (state !== 'All' && a.state !== state) return false
      if (q && !`${a.city} ${a.state}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [data.areas, state, query])

  const area =
    data.areas.find((a) => `${a.city}|${a.state}` === selectedKey) ?? filtered[0]

  const areaRetailers = useMemo(() => {
    if (!area) return []
    const idSet = new Set(area.retailerIds)
    return data.retailers.filter((r) => idSet.has(r.id) || (r.city === area.city && r.state === area.state))
  }, [area, data.retailers])

  const nearbyLeads = useMemo(() => {
    if (!area?.lat || !area?.lon) return []
    return data.leads
      .filter((l) => l.state === area.state)
      .filter((l) => {
        const dlat = l.lat - area.lat!
        const dlon = l.lon - area.lon!
        return dlat * dlat + dlon * dlon < 2.5
      })
      .slice(0, 40)
  }, [area, data.leads])

  return (
    <div className="view areas-view">
      <div className="toolbar">
        <div>
          <h1>Areas</h1>
          <p>Where your clients cluster — and which product mixes define each market.</p>
        </div>
        <div className="filters">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city…"
            aria-label="Search city"
          />
          <select value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
            <option>All</option>
            {data.states.map((s) => (
              <option key={s.state}>{s.state}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="split">
        <aside className="panel list-panel">
          <p className="list-count">{filtered.length} markets</p>
          <ul className="scroll-list">
            {filtered.map((a) => (
              <li key={`${a.city}|${a.state}`}>
                <button
                  type="button"
                  className={`${a.city}|${a.state}` === `${area?.city}|${area?.state}` ? 'active' : ''}
                  onClick={() => setSelectedKey(`${a.city}|${a.state}`)}
                >
                  <strong>
                    {a.city}, {a.state}
                  </strong>
                  <span>
                    {a.retailers} clients · {money(a.wholesale)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {area && (
          <article className="panel detail-panel">
            <header>
              <h2>
                {area.city}, {area.state}
              </h2>
              <p>
                {area.retailers} client stores · {area.orders} orders · {money(area.wholesale)}{' '}
                wholesale
              </p>
              <button
                type="button"
                className="btn primary"
                onClick={() => onFindLeadsNear(area.state, area.city)}
              >
                    Find LGBTQ / women-owned ZIPs near here
              </button>
            </header>

            <GeoMap
              retailers={areaRetailers}
              leads={nearbyLeads}
              height={320}
              focus={area.lat && area.lon ? { lat: area.lat, lon: area.lon } : null}
            />

            <div className="detail-grid">
              <div>
                <h3>Product mix</h3>
                <ul className="simple-list compact">
                  {area.productTypes.map((p) => (
                    <li key={p.type}>
                      <strong>{p.type}</strong>
                      <span>{p.count} line items</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Themes & store types</h3>
                <div className="pill-row wrap">
                  {area.themes.map((t) => (
                    <span className="pill soft" key={t.theme}>
                      {t.theme}
                    </span>
                  ))}
                </div>
                <ul className="simple-list compact" style={{ marginTop: 12 }}>
                  {area.storeTypes.map((s) => (
                    <li key={s.type}>
                      <strong>{s.type}</strong>
                      <span>{s.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div>
              <h3>Clients in this market</h3>
              <ul className="store-grid">
                {areaRetailers.slice(0, 16).map((r) => (
                  <li key={r.id}>
                    <strong>{r.name}</strong>
                    <span>
                      {r.address || `${r.city}, ${r.state}`} · {r.storeType}
                    </span>
                    <em>{money(r.wholesale)}</em>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
