// Settings: country-adaptive defaults (country switch updates code,
// currency, tax), AI send mode (direct primary / n8n fallback), recovery
// code management (new code cancels the old one), guest-data wipe.
// Settings are stored locally per account; no payment UI exists by design.
import { useEffect, useState } from 'react'
import type { Dict } from '../i18n/index.ts'
import type { CountryCode } from '../data/types.ts'
import { COUNTRIES, countryDefaults } from '../data/countries.ts'
import { kv } from '../data/idb.ts'
import { auth, type Session } from '../auth/auth.ts'
import { store } from '../data/store.ts'
import { ThemeGrid } from './theme-ui.tsx'

export interface Settings {
  country: CountryCode
  aiSendMode: 'direct' | 'n8n'
  webhookUrl: string
}

const DEFAULT_SETTINGS: Settings = { country: 'EG', aiSendMode: 'direct', webhookUrl: '' }

async function loadSettings(accountId: string): Promise<Settings> {
  return (await kv.get<Settings>(`${accountId}:settings`)) ?? { ...DEFAULT_SETTINGS }
}

export default function SettingsPanel({ t, session }: { t: Dict; session: Session }) {
  const [s, setS] = useState<Settings>(DEFAULT_SETTINGS)
  const [saved, setSaved] = useState(false)
  const [newCode, setNewCode] = useState<string | null>(null)
  const [guestWiped, setGuestWiped] = useState(false)

  useEffect(() => {
    let alive = true
    void loadSettings(session.accountId).then((loaded) => { if (alive) setS(loaded) })
    return () => { alive = false }
  }, [session.accountId])

  const defaults = countryDefaults(s.country)

  async function save() {
    await kv.set(`${session.accountId}:settings`, s)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function makeNewCode() {
    const code = await auth.newRecoveryCode(session.accountId)
    setNewCode(code)
  }

  return (
    <section className="card">
      <h1>{t.setTitle}</h1>
      <p>
        <strong>{t.setAccount}:</strong>{' '}
        {session.guest ? t.guestMode : session.email}
        {session.isAdmin ? ` · ${t.authAdminBadge}` : ''}
      </p>
      {session.guest && <p style={{ color: 'var(--muted)' }}>{t.setGuestData}</p>}

      <h2 style={{ marginTop: '1.25rem' }}>{t.themeTitle}</h2>
      <p style={{ color: 'var(--muted)', marginTop: 0 }}>{t.themeHint}</p>
      <ThemeGrid t={t} />

      <label style={{ display: 'block', marginBottom: '0.75rem' }}>
        {t.setCountry}
        <select
          value={s.country}
          onChange={(e) => setS({ ...s, country: e.target.value as CountryCode })}
          style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.nameAr} / {c.nameEn}</option>
          ))}
        </select>
      </label>
      <p style={{ color: 'var(--muted)' }}>
        {t.setCurrency}: {defaults.currency} ({defaults.currencyAr}) · {t.setTax}: {defaults.taxLabel}
      </p>

      <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
        <legend style={{ fontWeight: 700 }}>{t.setAiMode}</legend>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.5rem' }}>
          <input type="radio" name="aiMode" checked={s.aiSendMode === 'direct'} onChange={() => setS({ ...s, aiSendMode: 'direct' })} />
          {t.setAiDirect}
        </label>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <input type="radio" name="aiMode" checked={s.aiSendMode === 'n8n'} onChange={() => setS({ ...s, aiSendMode: 'n8n' })} />
          {t.setAiN8n}
        </label>
        {s.aiSendMode === 'n8n' && (
          <label style={{ display: 'block', marginTop: '0.75rem' }}>
            {t.setWebhook}
            <input
              value={s.webhookUrl} onChange={(e) => setS({ ...s, webhookUrl: e.target.value })}
              style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
              dir="ltr" placeholder="https://…/webhook/…"
            />
          </label>
        )}
      </fieldset>

      {!session.guest && (
        <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
          <legend style={{ fontWeight: 700 }}>{t.setRecovery}</legend>
          <button type="button" onClick={() => void makeNewCode()}>{t.setNewRecoveryCode}</button>
          {newCode && (
            <div style={{ border: '2px solid var(--gold)', borderRadius: 8, padding: '0.75rem', marginTop: '0.75rem' }}>
              <code style={{ fontSize: '1.25rem', letterSpacing: '0.1em' }} dir="ltr">{newCode}</code>
              <p style={{ color: 'var(--danger)', margin: '0.5rem 0 0' }}>{t.authRecoveryShowOnce}</p>
            </div>
          )}
        </fieldset>
      )}

      {session.guest && (
        <button type="button" onClick={() => { void store.wipeAccount(session.accountId).then(() => setGuestWiped(true)) }}>
          {t.setWipeGuest}
        </button>
      )}
      {guestWiped && <p style={{ color: 'green' }}>{t.syncPanelEmpty}</p>}

      <div style={{ marginTop: '1rem' }}>
        <button type="button" className="primary" onClick={() => void save()}>{t.setSave}</button>
        {saved && <p style={{ color: 'green' }} role="status">{t.setSaved}</p>}
      </div>
    </section>
  )
}
