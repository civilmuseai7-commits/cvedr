// CVEDR daily habit card — streak counter + end-of-day reminder.
// Local only. Default OFF, default 19:00, checks every 60 s, in-page banner
// only. Calls Notification only if permission is already granted.
// localStorage keys: cvedr-reminder-enabled / cvedr-reminder-time /
// cvedr-reminder-dismissed / cvedr-habit-days.
// Exported for the CORE agent to render on home.
import { useEffect, useState } from 'react'
import { STRINGS } from './strings.ts'

type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

function resolveLang(p?: string): Lang {
  const l = (p ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'ar')) as Lang
  return ['ar', 'en', 'es', 'fr', 'hi'].includes(l) ? l : 'ar'
}

const LOCALES: Record<Lang, string> = { ar: 'ar-EG', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN' }

const K_ENABLED = 'cvedr-reminder-enabled'
const K_TIME = 'cvedr-reminder-time'
const K_DISMISSED = 'cvedr-reminder-dismissed'
const K_DAYS = 'cvedr-habit-days'

function todayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10)
}

function loadDays(): string[] {
  try {
    const raw = localStorage.getItem(K_DAYS)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Consecutive-day streak ending today (or yesterday if today not yet logged). */
export function habitStreak(days: string[]): number {
  const set = new Set(days)
  let streak = 0
  const d = new Date()
  if (!set.has(todayKey(d))) d.setDate(d.getDate() - 1)
  while (set.has(todayKey(d))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return streak
}

/** Record that the user opened/wrote a report today (call from the report flow). */
export function markHabitDay(dateKey: string = todayKey()): void {
  try {
    const days = loadDays()
    if (!days.includes(dateKey)) {
      days.push(dateKey)
      localStorage.setItem(K_DAYS, JSON.stringify(days.slice(-365)))
    }
  } catch {
    /* storage unavailable — ignore */
  }
}

export interface HabitCardProps {
  lang?: string
  /** Called when the user taps "write the report" in the reminder banner. */
  onWriteReport?: () => void
}

export function HabitCard(props: HabitCardProps) {
  const lang = resolveLang(props.lang)
  const t = STRINGS[lang]
  const [enabled, setEnabled] = useState(false)
  const [time, setTime] = useState('19:00')
  const [showBanner, setShowBanner] = useState(false)
  const [days, setDays] = useState<string[]>(() => loadDays())

  // Load saved settings (default OFF, default 19:00) and mark today as visited.
  useEffect(() => {
    try {
      setEnabled(localStorage.getItem(K_ENABLED) === '1')
      setTime(localStorage.getItem(K_TIME) ?? '19:00')
    } catch {
      /* storage unavailable — keep defaults */
    }
    markHabitDay()
    setDays(loadDays())
  }, [])

  // Check every 60 s whether the reminder time has been reached today.
  useEffect(() => {
    if (!enabled) return
    const check = () => {
      try {
        const dismissed = localStorage.getItem(K_DISMISSED)
        if (dismissed === todayKey()) return
        const now = new Date()
        const [h, m] = time.split(':').map(Number)
        const target = new Date(now)
        target.setHours(h, m, 0, 0)
        if (now >= target) {
          setShowBanner(true)
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('CVEDR', { body: t.habitBanner })
          }
        }
      } catch {
        /* ignore */
      }
    }
    check()
    const id = window.setInterval(check, 60000)
    return () => window.clearInterval(id)
  }, [enabled, time, t.habitBanner])

  const toggle = (on: boolean) => {
    setEnabled(on)
    try {
      localStorage.setItem(K_ENABLED, on ? '1' : '0')
    } catch {
      /* ignore */
    }
    if (!on) setShowBanner(false)
  }

  const changeTime = (v: string) => {
    setTime(v)
    try {
      localStorage.setItem(K_TIME, v)
    } catch {
      /* ignore */
    }
  }

  const dismiss = () => {
    setShowBanner(false)
    try {
      localStorage.setItem(K_DISMISSED, todayKey())
    } catch {
      /* ignore */
    }
  }

  const streak = habitStreak(days)
  const loggedToday = days.includes(todayKey())
  const statusText = loggedToday ? t.habitToday : streak > 0 ? t.habitKeep : t.habitStart

  // Last 7 days ending today, for the week strip.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    const key = todayKey(d)
    return {
      key,
      dayNum: d.getDate(),
      weekday: new Intl.DateTimeFormat(LOCALES[lang] ?? 'ar-EG', { weekday: 'short' }).format(d),
      done: days.includes(key),
      isToday: key === todayKey(),
    }
  })

  return (
    <div className="card">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>{t.habitTitle}</h3>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: 'var(--muted)' }}>{statusText}</p>
        </div>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: '0.5rem', borderRadius: 16, background: 'var(--muted)', padding: '0.5rem 1rem' }}>
          <span aria-hidden="true" style={{ fontSize: '1.5rem', color: streak > 0 ? 'var(--brand)' : 'var(--muted)' }}>🔥</span>
          <div style={{ textAlign: 'center', lineHeight: 1.2 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 700 }} dir="ltr">{streak}</div>
            <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{t.habitStreakDays}</div>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '1rem', display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {week.map((d) => (
          <div key={d.key} style={{ textAlign: 'center' }}>
            <div
              style={{
                margin: '0 auto', display: 'flex', height: 36, alignItems: 'center', justifyContent: 'center',
                borderRadius: 8, border: d.done ? '1px solid var(--brand)' : d.isToday ? '1px dashed var(--foreground)' : '1px solid var(--border)',
                background: d.done ? 'var(--brand)' : 'var(--card)',
                color: d.done ? 'var(--brand-foreground)' : 'var(--muted)',
                fontSize: '0.75rem', fontWeight: 700,
              }}
            >
              {d.done ? '✓' : d.dayNum}
            </div>
            <div style={{ marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 10, color: 'var(--muted)' }}>{d.weekday}</div>
          </div>
        ))}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1rem', marginBottom: '0.5rem' }}>
        <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
        {t.habitReminder} — {enabled ? t.habitOn : t.habitOff}
      </label>
      {enabled && (
        <label style={{ display: 'block', marginBottom: '0.5rem' }}>
          {t.habitTime}
          <input
            type="time"
            value={time}
            onChange={(e) => changeTime(e.target.value)}
            style={{
              font: 'inherit',
              padding: '0.45rem 0.6rem',
              borderRadius: 8,
              border: '1px solid var(--border)',
              marginInlineStart: '0.5rem',
            }}
          />
        </label>
      )}
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0 0 0.75rem' }}>{t.habitReminderHint}</p>
      <button type="button" onClick={() => setShowBanner(true)}>
        {t.habitTest}
      </button>
      {showBanner && (
        <div
          role="alert"
          style={{
            marginTop: '0.75rem',
            background: '#fdf3d7',
            border: '1px solid var(--gold)',
            borderRadius: 8,
            padding: '0.75rem 1rem',
          }}
        >
          <p style={{ margin: '0 0 0.5rem' }}>{t.habitBanner}</p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {props.onWriteReport && (
              <button type="button" className="gold" onClick={() => { dismiss(); props.onWriteReport!() }}>
                {t.habitOpen}
              </button>
            )}
            <button type="button" onClick={dismiss}>{t.habitDismiss}</button>
          </div>
        </div>
      )}
    </div>
  )
}
