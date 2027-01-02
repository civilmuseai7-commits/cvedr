// Theme picker UI — ported from the Lovable design (swatch preview + grid + menu).
// A swatch is a mini preview drawn in the colors of the theme it names:
// data-theme on the element scopes that theme's tokens to its children.
import { useEffect, useRef, useState } from 'react'
import { THEMES, setTheme, useTheme, type ThemeId } from '../theme.ts'
import type { Dict } from '../i18n/index.ts'

export function Swatch({ id, className }: { id: ThemeId; className?: string }) {
  return (
    <span data-theme={id} className={`swatch ${className ?? ''}`} aria-hidden="true">
      <span className="sw-side" />
      <span className="sw-dots">
        <span className="sw-dot" style={{ background: 'var(--brand)' }} />
        <span className="sw-dot" style={{ background: 'var(--primary)' }} />
      </span>
    </span>
  )
}

function PaletteIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="8.5" cy="10" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10" r="1" fill="currentColor" stroke="none" />
      <path d="M12 21a9 9 0 0 0 9-9c0-1.5-1-2.5-2.5-2.5H16a2 2 0 0 1-2-2c0-1-.5-2-1.5-2" />
    </svg>
  )
}

/** Small dropdown for the top bar: palette button + theme list with swatches. */
export function ThemeMenu({ t }: { t: Dict }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open ])

  return (
    <div className="menu-wrap" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        aria-label={t.themeChange}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <PaletteIcon />
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          <p style={{ margin: '0.25rem 0.5rem 0.5rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--muted)' }}>
            {t.themeTitle}
          </p>
          {THEMES.map((th) => (
            <button
              key={th.id}
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setTheme(th.id)
                setOpen(false)
              }}
            >
              <Swatch id={th.id} className="swatch-sm" />
              <span style={{ flex: 1 }}>{t[th.nameKey] ?? th.id}</span>
              {theme === th.id ? <span aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Full theme grid for the Settings page. */
export function ThemeGrid({ t }: { t: Dict }) {
  const theme = useTheme()
  return (
    <div className="theme-grid">
      {THEMES.map((th) => {
        const active = theme === th.id
        return (
          <button
            key={th.id}
            type="button"
            onClick={() => setTheme(th.id)}
            aria-pressed={active}
            className="theme-cell"
            data-active={active}
          >
            <Swatch id={th.id} className="swatch-lg" />
            <span style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', paddingInline: '0.25rem' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{t[th.nameKey] ?? th.id}</span>
              {active ? <span aria-hidden="true">✓</span> : null}
            </span>
            <span style={{ display: 'block', paddingInline: '0.25rem', fontSize: '0.75rem', color: 'var(--muted)' }}>
              {t[th.noteKey] ?? ''}
            </span>
          </button>
        )
      })}
    </div>
  )
}
