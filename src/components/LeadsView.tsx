import { useEffect, useMemo, useState } from 'react'
import type { AppData, Lead, Retailer } from '../types'
import {
  haversineMiles,
  money,
  ownershipPlaceQueries,
  type OwnershipFocus,
} from '../lib'
import { GeoMap } from './GeoMap'
import {
  fetchProspectCustomers,
  getStoredPlacesApiKey,
  hasGooglePlacesKey,
  setStoredPlacesApiKey,
  type ProspectCustomer,
} from '../prospectShops'
import { OutreachEmailPanel } from './OutreachEmailPanel'

type Props = {
  data: AppData
  initialProductType?: string
  initialTheme?: string
  initialState?: string
  initialCity?: string
}

type NearbyClient = Retailer & { miles: number }

export function LeadsView({
  data,
  initialProductType = 'All',
  initialTheme = 'All',
  initialState = 'All',
  initialCity = '',
}: Props) {
  const [productType, setProductType] = useState(initialProductType)
  const [theme, setTheme] = useState(initialTheme)
  const [state, setState] = useState(initialState)
  const [maxMiles, setMaxMiles] = useState(25)
  const [ownershipFocus, setOwnershipFocus] = useState<OwnershipFocus>('either')
  const [selected, setSelected] = useState<Lead | null>(null)
  const [cityHint] = useState(initialCity)
  const [prospectCustomers, setProspectCustomers] = useState<ProspectCustomer[]>([])
  const [prospectStatus, setProspectStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  )
  const [prospectError, setProspectError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [apiKeyInput, setApiKeyInput] = useState(() => getStoredPlacesApiKey())
  const [keySaved, setKeySaved] = useState(() => hasGooglePlacesKey())
  const [emailLeadId, setEmailLeadId] = useState<string | null>(null)
  const [emailFocusTick, setEmailFocusTick] = useState(0)

  const selectForEmail = (id: string) => {
    setEmailLeadId(id)
    setEmailFocusTick((n) => n + 1)
  }

  const seedCities = useMemo(() => {
    let affinity = data.affinity
    if (productType !== 'All') affinity = affinity.filter((a) => a.productType === productType)
    if (state !== 'All') affinity = affinity.filter((a) => a.state === state)
    if (cityHint) {
      const q = cityHint.toLowerCase()
      const exact = affinity.filter((a) => a.city.toLowerCase() === q)
      if (exact.length) affinity = exact
    }
    return affinity.slice(0, 40)
  }, [data.affinity, productType, state, cityHint])

  const relevantProducts = useMemo(() => {
    return data.products
      .filter((p) => (productType === 'All' ? true : p.type === productType))
      .filter((p) => (theme === 'All' ? true : p.themes.includes(theme)))
      .slice(0, 8)
      .map((p) => p.name)
  }, [data.products, productType, theme])

  const clientZips = useMemo(() => {
    const zips = new Set<string>()
    for (const r of data.retailers) {
      if (r.zip) zips.add(r.zip)
    }
    return zips
  }, [data.retailers])

  const isNonClientLead = (lead: Lead) => Boolean(lead.zip) && !clientZips.has(lead.zip)

  const filteredLeads = useMemo(() => {
    let leads = data.leads
      .filter(isNonClientLead)
      .filter((l) => l.nearestBuyerMiles <= maxMiles)
      .filter((l) => l.nearestBuyerMiles > 0)
    if (state !== 'All') leads = leads.filter((l) => l.state === state)

    if (productType !== 'All' || theme !== 'All') {
      const wanted = new Set(relevantProducts)
      leads = [...leads].sort((a, b) => {
        const as = a.suggestedProducts.filter((p) => wanted.has(p)).length
        const bs = b.suggestedProducts.filter((p) => wanted.has(p)).length
        if (bs !== as) return bs - as
        return b.score - a.score
      })
    } else {
      leads = [...leads].sort((a, b) => b.score - a.score)
    }
    return leads.slice(0, 120)
  }, [data.leads, maxMiles, state, productType, theme, relevantProducts, clientZips])

  const mapRetailers = useMemo(() => {
    let list = data.retailers.filter((r) => r.lat != null && r.lon != null)
    if (state !== 'All') list = list.filter((r) => r.state === state)
    if (productType !== 'All') {
      list = list.filter((r) => r.productTypes.includes(productType))
    }
    if (theme !== 'All') {
      list = list.filter((r) => r.themes.includes(theme))
    }
    return list.slice(0, 250)
  }, [data.retailers, state, productType, theme])

  const active =
    selected && isNonClientLead(selected) ? selected : (filteredLeads[0] ?? null)

  const nearbyClients = useMemo(() => {
    if (!active) return [] as NearbyClient[]
    return data.retailers
      .filter((r): r is Retailer & { lat: number; lon: number } => r.lat != null && r.lon != null)
      .map((r) => ({
        ...r,
        miles: haversineMiles(active.lat, active.lon, r.lat, r.lon),
      }))
      .filter((r) => r.miles <= maxMiles)
      .sort((a, b) => a.miles - b.miles)
  }, [active, data.retailers, maxMiles])

  const emailLead =
    prospectCustomers.find((p) => p.id === emailLeadId) ?? prospectCustomers[0] ?? null

  const placeQueries = useMemo(() => {
    if (!active) return []
    return ownershipPlaceQueries(active.city, active.state, ownershipFocus)
  }, [active, ownershipFocus])

  useEffect(() => {
    if (!active) {
      setProspectCustomers([])
      setProspectStatus('idle')
      return
    }

    let cancelled = false
    setProspectStatus('loading')
    setProspectError(null)

    fetchProspectCustomers({
      lat: active.lat,
      lon: active.lon,
      city: active.city,
      state: active.state,
      radiusMiles: maxMiles,
      ownershipFocus,
      clients: data.retailers,
      clientZips,
    })
      .then((shops) => {
        if (cancelled) return
        setProspectCustomers(shops)
        setProspectStatus('ready')
        setEmailLeadId((prev) => {
          if (prev && shops.some((s) => s.id === prev)) return prev
          return shops[0]?.id ?? null
        })
      })
      .catch((err: Error) => {
        if (cancelled) return
        setProspectCustomers([])
        setProspectStatus('error')
        const msg = err.message || 'Google Places lookup failed'
        setProspectError(
          msg.includes('VITE_GOOGLE_PLACES_API_KEY') || msg.includes('Missing')
            ? 'Paste your Google Places API key in the yellow box above, then click Save & load leads.'
            : msg,
        )
      })

    return () => {
      cancelled = true
    }
  }, [
    active?.zip,
    active?.lat,
    active?.lon,
    active?.city,
    active?.state,
    maxMiles,
    ownershipFocus,
    data.retailers,
    clientZips,
    refreshTick,
  ])

  const copyBrief = async (lead: Lead) => {
    const focusLabel =
      ownershipFocus === 'women'
        ? 'Women-owned only'
        : ownershipFocus === 'lgbtq'
          ? 'LGBTQ-owned only'
          : 'LGBTQ-owned OR women-owned'
    const lines = [
      `Lead prospect area: ${lead.city}, ${lead.state} ${lead.zip}`,
      `Ownership requirement: ${focusLabel}`,
      `Source: Google Places API (existing clients excluded)`,
      `Potential leads & contacts (${prospectCustomers.length}):`,
      ...prospectCustomers.map((p) => {
        const bits = [
          p.name,
          `ZIP ${p.zip}`,
          p.address,
          p.phone ? `phone ${p.phone}` : '',
          p.website ? `web ${p.website}` : '',
        ].filter(Boolean)
        return `  - ${bits.join(' · ')}`
      }),
      `Pitch products nearby clients buy:`,
      ...lead.suggestedProducts.map((p) => `  - ${p}`),
      `Places queries used:`,
      ...placeQueries.map((q) => `  - [${q.ownership}] ${q.query}`),
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
  }

  return (
    <div className="view leads-view">
      <div className="ownership-banner">
        <strong>Google Places</strong>
        <span>
          Potential leads are loaded from the <em>Google Places API</em> (not Maps search links):
          name, full address, phone, and website for LGBTQ-owned / women-owned style retailers.
          Existing clients are excluded.
        </span>
      </div>

      {!keySaved && (
        <div className="ownership-banner places-missing">
          <strong>Paste Google Places API key</strong>
          <span>
            No key found in <code>.env.local</code>. Paste your key below — it’s saved only in this
            browser (localStorage), then click Save &amp; load leads.
          </span>
          <form
            className="api-key-form"
            onSubmit={(e) => {
              e.preventDefault()
              setStoredPlacesApiKey(apiKeyInput)
              const ok = apiKeyInput.trim().length > 0
              setKeySaved(ok)
              if (ok) setRefreshTick((n) => n + 1)
            }}
          >
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIza… Google Places API key"
              aria-label="Google Places API key"
              autoComplete="off"
            />
            <button type="submit" className="btn primary">
              Save &amp; load leads
            </button>
          </form>
        </div>
      )}

      {keySaved && (
        <div className="api-key-row">
          <span>Google Places key saved in this browser.</span>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setStoredPlacesApiKey('')
              setApiKeyInput('')
              setKeySaved(false)
              setProspectCustomers([])
              setProspectStatus('idle')
            }}
          >
            Change / remove key
          </button>
        </div>
      )}

      <div className="toolbar">
        <div>
          <h1>Lead finder</h1>
          <p>
            Click an amber pin to pull Places contacts for that market: store name, address, ZIP,
            phone, and website.
          </p>
        </div>
        <div className="filters wrap">
          <select
            value={ownershipFocus}
            onChange={(e) => setOwnershipFocus(e.target.value as OwnershipFocus)}
            aria-label="Ownership focus"
          >
            <option value="either">LGBTQ or women-owned</option>
            <option value="women">Women-owned only</option>
            <option value="lgbtq">LGBTQ-owned only</option>
          </select>
          <select
            value={productType}
            onChange={(e) => setProductType(e.target.value)}
            aria-label="Product type"
          >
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
          <select value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
            <option>All</option>
            {data.states.map((s) => (
              <option key={s.state}>{s.state}</option>
            ))}
          </select>
          <label className="range-label">
            Within {maxMiles} mi of a client
            <input
              type="range"
              min={5}
              max={50}
              value={maxMiles}
              onChange={(e) => setMaxMiles(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <GeoMap
        retailers={mapRetailers}
        leads={filteredLeads}
        height={380}
        focus={active ? { lat: active.lat, lon: active.lon } : null}
        selectedLeadZip={active?.zip ?? null}
        onSelectLead={setSelected}
      />

      <div className="split" style={{ marginTop: 18 }}>
        <aside className="panel list-panel">
          <p className="list-count">{filteredLeads.length} prospect ZIPs</p>
          <ul className="scroll-list">
            {filteredLeads.map((lead) => (
              <li key={lead.zip}>
                <button
                  type="button"
                  className={active?.zip === lead.zip ? 'active' : ''}
                  onClick={() => setSelected(lead)}
                >
                  <strong>
                    {lead.city}, {lead.state} {lead.zip}
                  </strong>
                  <span>
                    {lead.nearestBuyerMiles} mi away · score {lead.score} ·{' '}
                    {lead.nearbyRetailers} nearby clients
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {active && (
          <article className="panel detail-panel lead-detail" id="lead-detail">
            <header>
              <div className="pill-row">
                <span className="pill amber">Prospect market</span>
                <span className="pill">Google Places contacts</span>
              </div>
              <h2>
                {active.city}, {active.state} {active.zip}
              </h2>
              <p>
                {active.county && `${active.county} County · `}
                {active.nearestBuyerMiles} miles from nearest existing buyer ·{' '}
                {money(active.nearbyWholesale)} wholesale demand within range
              </p>
            </header>

            <div className="lead-actions">
              <button type="button" className="btn primary" onClick={() => copyBrief(active)}>
                Copy leads & contacts
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setRefreshTick((n) => n + 1)}
                disabled={prospectStatus === 'loading'}
              >
                {prospectStatus === 'loading' ? 'Loading Places…' : 'Refresh Places results'}
              </button>
            </div>

            <section className="named-lists">
              <div>
                <h3>Existing clients nearby ({nearbyClients.length})</h3>
                <p className="hint">
                  Current buyers only — excluded from the Places potential-lead list.
                </p>
                {nearbyClients.length === 0 ? (
                  <p className="hint">No geocoded clients found in this radius.</p>
                ) : (
                  <ul className="named-store-list boxed">
                    {nearbyClients.map((c) => (
                      <li key={c.id}>
                        <div>
                          <strong>{c.name}</strong>
                          <span>
                            {[c.address, `${c.city}, ${c.state} ${c.zip}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                        <em>{c.miles.toFixed(1)} mi</em>
                      </li>
                    ))}
                  </ul>
                )}
                <h3 style={{ marginTop: 16 }}>Client market context</h3>
                <ul className="simple-list compact">
                  {seedCities.slice(0, 6).map((a) => (
                    <li key={`${a.city}-${a.state}-${a.productType}`}>
                      <strong>
                        {a.city}, {a.state}
                      </strong>
                      <span>
                        {a.productType} · {a.retailers} clients
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3>Potential leads from Google Places ({prospectCustomers.length})</h3>
                <p className="hint">
                  Name, store type, address, ZIP, phone, and website from Places text search.
                  Existing clients removed.
                  {prospectStatus === 'loading' ? ' Loading…' : ''}
                  {prospectStatus === 'error' ? ` Error: ${prospectError}` : ''}
                  {prospectStatus === 'ready' && prospectCustomers.length === 0
                    ? ' No Places matches for this ownership filter / radius.'
                    : ''}
                </p>
                <ul className="named-store-list boxed prospect-customer-list">
                  {prospectCustomers.map((row) => (
                    <li
                      key={row.id}
                      className={emailLead?.id === row.id ? 'current-prospect' : ''}
                    >
                      <div>
                        <strong className="prospect-name">{row.name}</strong>
                        <span className="pill store-type-pill">
                          {row.storeTypeLabel || row.shopType || 'Specialty retail'}
                        </span>
                        <span className="prospect-zip">ZIP {row.zip}</span>
                        <span>{row.address || [row.city, row.state].filter(Boolean).join(', ')}</span>
                        <span className="contact-line">
                          {[
                            `Store type: ${row.storeTypeLabel || row.shopType || 'Specialty retail'}`,
                            row.phone ? `Phone: ${row.phone}` : null,
                            row.website ? `Web: ${row.website}` : null,
                            row.ownershipHint === 'women'
                              ? 'Query: women-owned'
                              : row.ownershipHint === 'lgbtq'
                                ? 'Query: LGBTQ-owned'
                                : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <span className="contact-actions">
                          <button
                            type="button"
                            className="btn primary btn-compact"
                            onClick={() => selectForEmail(row.id)}
                          >
                            Write email
                          </button>
                          {row.phone && (
                            <a href={`tel:${row.phone.replace(/[^\d+]/g, '')}`}>Call</a>
                          )}
                          {row.website && (
                            <a href={row.website} target="_blank" rel="noreferrer">
                              Website
                            </a>
                          )}
                          {row.googleMapsUri && (
                            <a href={row.googleMapsUri} target="_blank" rel="noreferrer">
                              Place details
                            </a>
                          )}
                        </span>
                      </div>
                      <em>{row.miles.toFixed(1)} mi</em>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {!emailLead && prospectStatus !== 'loading' && (
              <div className="panel" style={{ marginTop: 18 }}>
                <h3>Wholesale outreach email</h3>
                <p className="hint">
                  Load Google Places leads above, then click <strong>Write email</strong> on a store.
                  If Places failed, you can still draft a market-level email:
                </p>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const fallback: ProspectCustomer = {
                      id: `market-${active.zip}`,
                      name: `${active.city} shop`,
                      zip: active.zip,
                      address: `${active.city}, ${active.state} ${active.zip}`,
                      city: active.city,
                      state: active.state,
                      lat: active.lat,
                      lon: active.lon,
                      shopType: 'gift_shop',
                      storeTypeLabel: 'Gift shop',
                      miles: 0,
                      phone: '',
                      website: '',
                      ownershipHint: 'either',
                      googleMapsUri: '',
                    }
                    setProspectCustomers((prev) =>
                      prev.some((p) => p.id === fallback.id) ? prev : [fallback, ...prev],
                    )
                    selectForEmail(fallback.id)
                  }}
                >
                  Draft email for this market
                </button>
              </div>
            )}

            {emailLead && (
              <OutreachEmailPanel
                key={`${emailLead.id}-${emailFocusTick}`}
                lead={emailLead}
                market={active}
                suggestedProducts={active.suggestedProducts}
                products={data.products}
                meta={data.meta}
                nearbyClientCount={nearbyClients.length}
                autoFocus
              />
            )}

            <div className="detail-grid">
              <div>
                <h3>Products nearby clients buy</h3>
                <ul className="simple-list compact">
                  {active.suggestedProducts.map((p) => (
                    <li key={p}>
                      <strong>{p}</strong>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Places queries used</h3>
                <p className="hint">
                  These text searches are sent to the Google Places API (not opened as Maps links).
                </p>
                <ul className="simple-list compact">
                  {placeQueries.map((q) => (
                    <li key={q.query}>
                      <strong>{q.label}</strong>
                      <span>{q.query}</span>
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
