import type { AppData } from '../types'
import { compact, money } from '../lib'

type Props = {
  data: AppData
  onGo: (tab: 'products' | 'areas' | 'leads' | 'clients') => void
}

export function Overview({ data, onGo }: Props) {
  const { meta, productTypes, themes, states, areas } = data
  const topStates = states.slice(0, 8)
  const hotAreas = areas.slice(0, 6)

  return (
    <div className="view overview">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">LGBTQ & women-owned focus</p>
          <h1>Find nearby stores that match your buyers — and your ownership criteria</h1>
          <p className="lede">
            Every retailer in this export already buys from you. Lead Scout groups
            them by product and area, then ranks nearby ZIP codes so you can
            prospect <strong>LGBTQ-owned or women-owned</strong> shops that might
            want the same SKUs.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn primary" onClick={() => onGo('leads')}>
              Open lead finder
            </button>
            <button type="button" className="btn ghost" onClick={() => onGo('products')}>
              Explore by product
            </button>
          </div>
        </div>
        <div className="hero-stats">
          <Stat label="Client stores" value={compact(meta.retailers)} />
          <Stat label="Products ordered" value={compact(meta.products)} />
          <Stat label="US markets" value={`${meta.cities} cities`} />
          <Stat label="Wholesale in file" value={money(meta.totalWholesale)} />
        </div>
      </section>

      <section className="grid-2">
        <article className="panel">
          <header className="panel-head">
            <h2>What sells</h2>
            <button type="button" className="text-link" onClick={() => onGo('products')}>
              Browse products
            </button>
          </header>
          <ul className="bar-list">
            {productTypes.map((p) => (
              <li key={p.type}>
                <div className="bar-meta">
                  <span>{p.type}</span>
                  <span>
                    {p.retailers} stores · {money(p.wholesale)}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill type"
                    style={{
                      width: `${Math.max(8, (p.wholesale / productTypes[0].wholesale) * 100)}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="panel">
          <header className="panel-head">
            <h2>Themes clients reorder</h2>
            <button type="button" className="text-link" onClick={() => onGo('products')}>
              Match themes
            </button>
          </header>
          <div className="chip-cloud">
            {themes.map((t) => (
              <button
                key={t.theme}
                type="button"
                className="chip"
                onClick={() => onGo('leads')}
                title={`${t.retailers} retailers · ${money(t.wholesale)}`}
              >
                {t.theme}
                <em>{t.retailers}</em>
              </button>
            ))}
          </div>
        </article>
      </section>

      <section className="grid-2">
        <article className="panel">
          <header className="panel-head">
            <h2>Strongest states</h2>
            <button type="button" className="text-link" onClick={() => onGo('areas')}>
              Map areas
            </button>
          </header>
          <ul className="simple-list">
            {topStates.map((s) => (
              <li key={s.state}>
                <strong>{s.state}</strong>
                <span>
                  {s.retailers} clients · {s.cities} cities · {money(s.wholesale)}
                </span>
              </li>
            ))}
          </ul>
        </article>

        <article className="panel">
          <header className="panel-head">
            <h2>Hot cities</h2>
            <button type="button" className="text-link" onClick={() => onGo('leads')}>
              Find gaps nearby
            </button>
          </header>
          <ul className="simple-list">
            {hotAreas.map((a) => (
              <li key={`${a.city}-${a.state}`}>
                <strong>
                  {a.city}, {a.state}
                </strong>
                <span>
                  {a.retailers} clients · top theme {a.themes[0]?.theme ?? '—'}
                </span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <p className="footnote">{meta.note}</p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}
