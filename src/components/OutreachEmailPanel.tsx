import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lead, Meta, Product } from '../types'
import type { ProspectCustomer } from '../prospectShops'
import { buildOutreachEmail, FAIRE_CATALOG_URL } from '../emailDraft'

type Props = {
  lead: ProspectCustomer
  market: Lead
  suggestedProducts: string[]
  products: Product[]
  meta: Meta
  nearbyClientCount: number
  autoFocus?: boolean
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function OutreachEmailPanel({
  lead,
  market,
  suggestedProducts,
  products,
  meta,
  nearbyClientCount,
  autoFocus = false,
}: Props) {
  const [copied, setCopied] = useState<'all' | 'subject' | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)

  const email = useMemo(
    () =>
      buildOutreachEmail({
        lead,
        market,
        suggestedProducts,
        products,
        meta,
        nearbyClientCount,
      }),
    [lead, market, suggestedProducts, products, meta, nearbyClientCount],
  )

  useEffect(() => {
    if (!autoFocus || !rootRef.current) return
    rootRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [autoFocus, lead.id])

  const fullEmail = `Subject: ${email.subject}\n\n${email.body}`

  const copy = async (which: 'all' | 'subject') => {
    setCopyError(null)
    const text = which === 'subject' ? email.subject : fullEmail
    const ok = await copyText(text)
    if (!ok) {
      setCopyError('Could not copy automatically — select the text below and copy manually (Ctrl+C).')
      return
    }
    setCopied(which)
    window.setTimeout(() => setCopied(null), 2000)
  }

  /** mailto: has a short URL limit; copy full body first, then open a short compose window. */
  const openMailApp = async () => {
    setCopyError(null)
    const ok = await copyText(fullEmail)
    const shortBody = ok
      ? `Hi!\n\n(The full personalized email was copied to your clipboard — paste it here with Ctrl+V / Cmd+V.)\n\n— Deanna`
      : email.body.slice(0, 1200)
    const href = `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(shortBody)}`
    window.location.href = href
    if (ok) {
      setCopied('all')
      window.setTimeout(() => setCopied(null), 2500)
    }
  }

  return (
    <section className="outreach-email panel" id="outreach-email" ref={rootRef}>
      <header className="panel-head">
        <div>
          <h3>Wholesale outreach email</h3>
          <p className="hint">
            Personalized for <strong>{lead.name}</strong>
            {lead.storeTypeLabel ? (
              <>
                {' '}
                (<strong>{lead.storeTypeLabel}</strong>)
              </>
            ) : null}
            . Summer Market email with your catalog link. Use <strong>Copy email</strong> (most
            reliable), or <strong>Open in email app</strong>.
          </p>
        </div>
      </header>

      <label className="email-field">
        <span>Subject</span>
        <input readOnly value={email.subject} onFocus={(e) => e.currentTarget.select()} />
      </label>

      <label className="email-field">
        <span>Body</span>
        <textarea
          readOnly
          rows={18}
          value={email.body}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>

      {copyError && <p className="hint email-error">{copyError}</p>}

      <div className="lead-actions">
        <button type="button" className="btn primary" onClick={() => void copy('all')}>
          {copied === 'all' ? 'Copied!' : 'Copy email'}
        </button>
        <button type="button" className="btn ghost" onClick={() => void copy('subject')}>
          {copied === 'subject' ? 'Copied!' : 'Copy subject'}
        </button>
        <button type="button" className="btn ghost" onClick={() => void openMailApp()}>
          Open in email app
        </button>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>
        Faire link used in email:{' '}
        <a href={FAIRE_CATALOG_URL} target="_blank" rel="noreferrer">
          {FAIRE_CATALOG_URL}
        </a>
      </p>
    </section>
  )
}
