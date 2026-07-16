import { useEffect, useState } from 'react'
import { loadAppData } from './lib'
import type { AppData, TabId } from './types'
import { Overview } from './components/Overview'
import { ProductsView } from './components/ProductsView'
import { AreasView } from './components/AreasView'
import { LeadsView } from './components/LeadsView'
import { ClientsView } from './components/ClientsView'
import './App.css'

type LeadSeed = {
  productType?: string
  theme?: string
  state?: string
  city?: string
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'products', label: 'Products' },
  { id: 'areas', label: 'Areas' },
  { id: 'leads', label: 'Lead Finder' },
  { id: 'clients', label: 'Clients' },
]

function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>('overview')
  const [leadSeed, setLeadSeed] = useState<LeadSeed>({})
  const [leadKey, setLeadKey] = useState(0)

  useEffect(() => {
    loadAppData()
      .then(setData)
      .catch((err: Error) => setError(err.message))
  }, [])

  const goLeads = (seed: LeadSeed) => {
    setLeadSeed(seed)
    setLeadKey((k) => k + 1)
    setTab('leads')
  }

  if (error) {
    return (
      <div className="boot-error">
        <h1>Couldn&apos;t load order data</h1>
        <p>{error}</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="boot-loading">
        <div className="spinner" />
        <p>Loading your Faire order map…</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <div>
            <strong>Lead Scout</strong>
            <span>Faire order → nearby prospects</span>
          </div>
        </div>
        <nav className="tabs" aria-label="Primary">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {tab === 'overview' && (
          <Overview data={data} onGo={(id) => setTab(id)} />
        )}
        {tab === 'products' && (
          <ProductsView
            data={data}
            onFindLeads={(productType, theme) =>
              goLeads({ productType, theme: theme ?? 'All' })
            }
          />
        )}
        {tab === 'areas' && (
          <AreasView
            data={data}
            onFindLeadsNear={(state, city) => goLeads({ state, city })}
          />
        )}
        {tab === 'leads' && (
          <LeadsView
            key={leadKey}
            data={data}
            initialProductType={leadSeed.productType ?? 'All'}
            initialTheme={leadSeed.theme ?? 'All'}
            initialState={leadSeed.state ?? 'All'}
            initialCity={leadSeed.city ?? ''}
          />
        )}
        {tab === 'clients' && <ClientsView data={data} />}
      </main>
    </div>
  )
}

export default App
