import { useMemo, useState } from 'react'
import type { AppData } from '../types'
import {
  loadOwnershipTags,
  money,
  qualifiesOwnership,
  saveOwnershipTags,
  type OwnershipTag,
} from '../lib'

type Props = { data: AppData }

const TAG_LABELS: Record<OwnershipTag, string> = {
  unverified: 'Needs verification',
  women: 'Women-owned',
  lgbtq: 'LGBTQ-owned',
  both: 'LGBTQ + women-owned',
}

export function ClientsView({ data }: Props) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState('All')
  const [storeType, setStoreType] = useState('All')
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'qualified' | 'unverified'>(
    'all',
  )
  const [tags, setTags] = useState<Record<string, OwnershipTag>>(() => loadOwnershipTags())
  const [selected, setSelected] = useState(data.retailers[0]?.id ?? '')

  const storeTypes = useMemo(
    () => Array.from(new Set(data.retailers.map((r) => r.storeType))).sort(),
    [data.retailers],
  )

  const setTag = (id: string, tag: OwnershipTag) => {
    const next = { ...tags, [id]: tag }
    setTags(next)
    saveOwnershipTags(next)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.retailers.filter((r) => {
      if (state !== 'All' && r.state !== state) return false
      if (storeType !== 'All' && r.storeType !== storeType) return false
      const tag = tags[r.id] ?? 'unverified'
      if (ownershipFilter === 'qualified' && !qualifiesOwnership(tag)) return false
      if (ownershipFilter === 'unverified' && qualifiesOwnership(tag)) return false
      if (
        q &&
        !`${r.name} ${r.city} ${r.state} ${r.address}`.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [data.retailers, query, state, storeType, ownershipFilter, tags])

  const retailer = data.retailers.find((r) => r.id === selected) ?? filtered[0]
  const activeTag = retailer ? (tags[retailer.id] ?? 'unverified') : 'unverified'

  const counts = useMemo(() => {
    let qualified = 0
    let unverified = 0
    for (const r of data.retailers) {
      if (qualifiesOwnership(tags[r.id])) qualified += 1
      else unverified += 1
    }
    return { qualified, unverified }
  }, [data.retailers, tags])

  const similars = useMemo(() => {
    if (!retailer) return []
    return data.retailers
      .filter((r) => r.id !== retailer.id)
      .filter((r) => r.state === retailer.state || r.themes.some((t) => retailer.themes.includes(t)))
      .map((r) => {
        const themeOverlap = r.themes.filter((t) => retailer.themes.includes(t)).length
        const typeOverlap = r.productTypes.filter((t) => retailer.productTypes.includes(t)).length
        return { r, score: themeOverlap * 2 + typeOverlap + (r.state === retailer.state ? 1 : 0) }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.r)
  }, [data.retailers, retailer])

  return (
    <div className="view clients-view">
      <div className="ownership-banner">
        <strong>Ownership check</strong>
        <span>
          Faire exports do not include ownership status. Tag each client as women-owned,
          LGBTQ-owned, or both. {counts.qualified} verified · {counts.unverified} still need a check.
        </span>
      </div>

      <div className="toolbar">
        <div>
          <h1>Clients</h1>
          <p>Existing buyers — verify LGBTQ / women ownership before using them as lookalike seeds.</p>
        </div>
        <div className="filters">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search store, city, address…"
            aria-label="Search clients"
          />
          <select
            value={ownershipFilter}
            onChange={(e) =>
              setOwnershipFilter(e.target.value as 'all' | 'qualified' | 'unverified')
            }
            aria-label="Ownership filter"
          >
            <option value="all">All ownership statuses</option>
            <option value="qualified">LGBTQ or women-owned only</option>
            <option value="unverified">Needs verification</option>
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
            <option>All</option>
            {data.states.map((s) => (
              <option key={s.state}>{s.state}</option>
            ))}
          </select>
          <select
            value={storeType}
            onChange={(e) => setStoreType(e.target.value)}
            aria-label="Store type"
          >
            <option>All</option>
            {storeTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="split">
        <aside className="panel list-panel">
          <p className="list-count">{filtered.length} clients</p>
          <ul className="scroll-list">
            {filtered.map((r) => {
              const tag = tags[r.id] ?? 'unverified'
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className={r.id === retailer?.id ? 'active' : ''}
                    onClick={() => setSelected(r.id)}
                  >
                    <strong>{r.name}</strong>
                    <span>
                      {r.city}, {r.state} · {TAG_LABELS[tag]} · {money(r.wholesale)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {retailer && (
          <article className="panel detail-panel">
            <header>
              <div className="pill-row">
                <span className="pill">{retailer.storeType}</span>
                <span className={`pill ${qualifiesOwnership(activeTag) ? '' : 'soft'}`}>
                  {TAG_LABELS[activeTag]}
                </span>
                {retailer.themes.slice(0, 3).map((t) => (
                  <span className="pill soft" key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <h2>{retailer.name}</h2>
              <p>
                {[retailer.address, `${retailer.city}, ${retailer.state} ${retailer.zip}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p>
                {retailer.orders} orders · {retailer.qty.toLocaleString()} units ·{' '}
                {money(retailer.wholesale)} wholesale
              </p>
            </header>

            <div className="ownership-tagger">
              <h3>Confirm ownership</h3>
              <p className="hint">
                Mark only if the store is women-owned, LGBTQ-owned, or both. Leave unverified until
                you confirm.
              </p>
              <div className="tagger-row">
                {(Object.keys(TAG_LABELS) as OwnershipTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`btn ${activeTag === tag ? 'primary' : 'ghost'}`}
                    onClick={() => setTag(retailer.id, tag)}
                  >
                    {TAG_LABELS[tag]}
                  </button>
                ))}
              </div>
            </div>

            <div className="detail-grid">
              <div>
                <h3>Top products ordered</h3>
                <ul className="simple-list compact">
                  {retailer.topProducts.map((p) => (
                    <li key={p.name}>
                      <strong>{p.name}</strong>
                      <span>
                        {p.qty} · {money(p.wholesale)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Similar client profiles</h3>
                <ul className="simple-list compact">
                  {similars.map((r) => (
                    <li key={r.id}>
                      <button type="button" className="inline-link" onClick={() => setSelected(r.id)}>
                        <strong>{r.name}</strong>
                      </button>
                      <span>
                        {r.city}, {r.state} · {TAG_LABELS[tags[r.id] ?? 'unverified']}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
