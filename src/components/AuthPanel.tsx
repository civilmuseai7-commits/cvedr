// Auth panel: login / signup (first account = admin) / guest / recovery code.
// Recovery code is shown ONCE at signup; only its SHA-256 hash is stored.
import { useState } from 'react'
import type { Dict, Lang } from '../i18n/index.ts'
import { auth, type Session } from '../auth/auth.ts'

interface Props {
  t: Dict
  lang: Lang
  onSession: (s: Session) => void
}

export default function AuthPanel({ t, onSession }: Props) {
  const [mode, setMode] = useState<'login' | 'signup' | 'recovery'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null)
  const [codeVerified, setCodeVerified] = useState(false)
  const [done, setDone] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setDone('')
    try {
      if (mode === 'signup') {
        const { recoveryCode: rc } = await auth.signup(email, password)
        setRecoveryCode(rc)
        setDone(t.authSignupOk)
        onSession({ accountId: '', email: email.trim().toLowerCase(), isAdmin: true, guest: false })
      } else if (mode === 'login') {
        const acc = await auth.login(email, password)
        onSession({ accountId: acc.id, email: acc.email, isAdmin: acc.isAdmin, guest: false })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      setError(
        msg === 'weak-password' ? t.authWeakPassword
        : msg === 'email-exists' ? t.authEmailExists
        : msg === 'invalid-email' ? t.authInvalidEmail
        : t.authInvalid,
      )
    }
  }

  async function guest() {
    const s = await auth.loginGuest()
    onSession(s)
  }

  async function verifyCode() {
    setError('')
    const ok = await auth.verifyRecoveryCode(email, code)
    if (ok) {
      setCodeVerified(true)
      setDone(t.authRecoveryOk)
    } else {
      setError(t.authRecoveryBad)
    }
  }

  async function resetPassword() {
    setError('')
    try {
      const ok = await auth.resetPasswordWithCode(email, code, newPassword)
      if (ok) {
        setDone(t.authResetOk)
        setMode('login')
        setCodeVerified(false)
        setCode('')
        setNewPassword('')
      } else {
        setError(t.authRecoveryBad)
      }
    } catch (err) {
      setError(err instanceof Error && err.message === 'weak-password' ? t.authWeakPassword : t.authRecoveryBad)
    }
  }

  return (
    <section className="card" style={{ maxWidth: 480, margin: '0 auto' }}>
      <h1>{t.authTitle}</h1>
      <p style={{ color: 'var(--muted)' }}>{t.authSubtitle}</p>

      {mode !== 'recovery' && (
        <form onSubmit={submit}>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            {t.authEmail}
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
              dir="ltr"
            />
          </label>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            {t.authPassword}
            <input
              type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
              dir="ltr"
            />
          </label>
          <button type="submit" className="primary" style={{ width: '100%' }}>
            {mode === 'signup' ? t.authSignup : t.authLoginBtn}
          </button>
        </form>
      )}

      {mode === 'recovery' && (
        <div>
          <p style={{ color: 'var(--muted)' }}>{t.authRecoveryHint}</p>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            {t.authEmail}
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
              dir="ltr"
            />
          </label>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            {t.authRecoveryCode}
            <input
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
              style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
              dir="ltr" placeholder="XXXX-XXXX"
            />
          </label>
          {!codeVerified ? (
            <button type="button" className="primary" style={{ width: '100%' }} onClick={() => void verifyCode()}>
              {t.authRecoveryVerify}
            </button>
          ) : (
            <>
              <label style={{ display: 'block', marginBottom: '0.75rem' }}>
                {t.authNewPassword}
                <input
                  type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                  style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
                  dir="ltr"
                />
              </label>
              <button type="button" className="primary" style={{ width: '100%' }} onClick={() => void resetPassword()}>
                {t.save}
              </button>
            </>
          )}
        </div>
      )}

      {error && <p style={{ color: 'var(--danger)', fontWeight: 700 }} role="alert">{error}</p>}
      {done && <p style={{ color: 'green', fontWeight: 700 }} role="status">{done}</p>}

      {recoveryCode && (
        <div style={{ border: '2px solid var(--gold)', borderRadius: 8, padding: '0.75rem', marginTop: '1rem' }}>
          <p style={{ margin: '0 0 0.25rem' }}><strong>{t.authRecoveryCode}</strong></p>
          <code style={{ fontSize: '1.25rem', letterSpacing: '0.1em' }} dir="ltr">{recoveryCode}</code>
          <p style={{ color: 'var(--danger)', margin: '0.5rem 0 0' }}>{t.authRecoveryShowOnce}</p>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
        {mode === 'login' && (
          <>
            <button type="button" onClick={() => setMode('signup')}>{t.authNoAccount}</button>
            <button type="button" onClick={() => setMode('recovery')}>{t.authForgot}</button>
          </>
        )}
        {mode !== 'login' && (
          <button type="button" onClick={() => setMode('login')}>{t.authHaveAccount}</button>
        )}
      </div>

      <hr style={{ margin: '1rem 0', borderColor: 'var(--border)' }} />
      <button type="button" className="gold" style={{ width: '100%' }} onClick={() => void guest()}>
        {t.authGuestBtn}
      </button>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.authGuestNote}</p>
    </section>
  )
}
