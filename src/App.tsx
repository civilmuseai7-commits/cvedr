import { useEffect, useState, type ReactNode } from 'react'
import { getDict, LANGS, type Lang } from './i18n/index.ts'
import { modules } from './registry.ts'
import { auth, type Session } from './auth/auth.ts'
import { onStoreChange, store, type StoreSnapshot } from './data/store.ts'
import { registerSupabaseAdapter } from './data/supabaseAdapter.ts'
import { getOutbox, onSyncChange } from './data/sync.ts'
import type { Project, Report, WorkRow } from './data/types.ts'
import { todayISO, uid } from './data/types.ts'
import { HabitCard, markHabitDay } from './modules/units/habit.tsx'
import type { WorkRow as CalcWorkRow } from './modules/calculators/types.ts'
import AuthPanel from './components/AuthPanel.tsx'
import SyncPanel, { SyncBadge } from './components/SyncPanel.tsx'
import ProjectForm from './components/ProjectForm.tsx'
import ReportForm from './components/ReportForm.tsx'
import ReportView from './components/ReportView.tsx'
import StockPage from './components/StockPage.tsx'
import QuotesPage from './components/QuotesPage.tsx'
import SettingsPanel from './components/SettingsPanel.tsx'
import { ThemeMenu } from './components/theme-ui.tsx'

// State-based views (no router). Guest mode starts EMPTY by design:
// no seeded/demo projects or reports, ever.
type View =
  | 'home' | 'projects' | 'projectForm' | 'reports' | 'reportForm' | 'reportView'
  | 'calculators' | 'units' | 'stock' | 'quotes' | 'templates' | 'about' | 'settings' | 'auth'

const LANG_KEY = 'cvedr:lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'ar' || saved === 'en' || saved === 'es' || saved === 'fr' || saved === 'hi') return saved
  } catch {
    // ignore
  }
  return 'ar'
}

function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

/** Inline SVG geometry only (SPEC: no drawings of living beings). */
const I = {
  home: (<Svg><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></Svg>),
  building: (<Svg><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M9 21v-4h6v4" /><path d="M8 7h2M14 7h2M8 11h2M14 11h2" /></Svg>),
  clipboard: (<Svg><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4a2 2 0 0 1 6 0" /><path d="M9 11h6M9 15h4" /></Svg>),
  plus: (<Svg><path d="M12 5v14M5 12h14" /></Svg>),
  menu: (<Svg><path d="M4 6h16M4 12h16M4 18h16" /></Svg>),
  calculator: (<Svg><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" /></Svg>),
  table: (<Svg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10M15 10v10" /></Svg>),
  boxes: (<Svg><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></Svg>),
  file: (<Svg><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /></Svg>),
  template: (<Svg><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></Svg>),
  ruler: (<Svg><rect x="2" y="9" width="20" height="6" rx="1" /><path d="M6 9v3M10 9v3M14 9v3M18 9v3" /></Svg>),
  info: (<Svg><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Svg>),
  settings: (<Svg><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></Svg>),
  x: (<Svg><path d="M6 6l12 12M18 6L6 18" /></Svg>),
}

const LOCALES: Record<Lang, string> = { ar: 'ar-EG', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN' }

export default function App() {
  const [lang, setLang] = useState<Lang>(initialLang)
  const [view, setView] = useState<View>('home')
  const [session, setSession] = useState<Session | null>(null)
  const [snap, setSnap] = useState<StoreSnapshot>({ projects: [], reports: [], stock: [], boq: [], certificates: [], quotes: [] })
  const [ready, setReady] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [editingReport, setEditingReport] = useState<Report | null>(null)
  const [viewingReport, setViewingReport] = useState<Report | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const [rejectedNotice, setRejectedNotice] = useState<string | null>(null)
  const [dismissedRejected, setDismissedRejected] = useState<Set<string>>(new Set())
  // Calculator attach flow: a result waiting for the user to pick a report.
  const [pendingAttach, setPendingAttach] = useState<CalcWorkRow | null>(null)
  const [attachMsg, setAttachMsg] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)

  const t = getDict(lang)

  // Full section list for the desktop sidebar and the phone "More" sheet.
  const NAV: { view: View; label: string; icon: ReactNode }[] = [
    { view: 'home', label: t.navHome, icon: I.home },
    { view: 'projects', label: t.navProjects, icon: I.building },
    { view: 'reports', label: t.navReports, icon: I.clipboard },
    { view: 'stock', label: t.navBoq, icon: I.table },
    { view: 'stock', label: t.navStock, icon: I.boxes },
    { view: 'quotes', label: t.navQuotes, icon: I.file },
    { view: 'templates', label: t.navTemplates, icon: I.template },
    { view: 'calculators', label: t.navCalculators, icon: I.calculator },
    { view: 'units', label: t.navUnits, icon: I.ruler },
    { view: 'about', label: t.navAbout, icon: I.info },
    { view: 'settings', label: t.navSettings, icon: I.settings },
  ]

  useEffect(() => {
    const meta = LANGS.find((l) => l.code === lang)
    document.documentElement.lang = lang
    document.documentElement.dir = meta?.dir ?? 'rtl'
    document.documentElement.classList.remove('lang-pending')
    try { localStorage.setItem(LANG_KEY, lang) } catch { /* ignore */ }
  }, [lang])

  useEffect(() => {
    let alive = true
    // Supabase sync adapter: no-ops when Supabase is not configured.
    void registerSupabaseAdapter()
    auth.restore().then((s) => {
      if (!alive) return
      setSession(s)
      setSnap({ ...store.snapshot })
      setReady(true)
    })
    const off = onStoreChange((next) => setSnap({ ...next }))
    return () => { alive = false; off() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // One notice only for a rejected item, then the panel explains (SPEC sync lesson).
  useEffect(() => {
    if (!session) return
    const check = () => {
      void getOutbox(session.accountId).then((items) => {
        const rejected = items.find((i) => i.state === 'rejected' && !dismissedRejected.has(i.id))
        setRejectedNotice(rejected ? rejected.id : null)
      })
    }
    check()
    const off = onSyncChange(check)
    return off
  }, [session, dismissedRejected])

  if (!ready || !session) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p>CVEDR…</p>
      </div>
    )
  }

  const todaysReports = snap.reports.filter((r) => r.date === todayISO())
  const heroDate = new Date().toLocaleDateString(LOCALES[lang] ?? 'ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  const workersToday = todaysReports.reduce((s, r) => s + r.labour.reduce((a, l) => a + (l.count || 0), 0), 0)
  const latestReports = [...snap.reports].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5)
  const latestProjects = snap.projects.slice(0, 5)

  /** Append a calculator result as a work row on a report. */
  function attachRowToReport(row: CalcWorkRow, target: Report) {
    const workRow: WorkRow = {
      id: uid(),
      specialty: 'civil',
      activity: row.notes ? `${row.activity} — ${row.notes}` : row.activity,
      location: '',
      quantity: row.qty,
      unit: row.unit,
      cumulative: row.qty,
      percent: 0,
      planned: 0,
    }
    const updated: Report = { ...target, work: [...target.work, workRow] }
    void store.saveReport(updated).then((saved) => {
      setSnap({ ...store.snapshot })
      if (viewingReport?.id === saved.id) setViewingReport(saved)
      if (editingReport?.id === saved.id) setEditingReport(saved)
      setPendingAttach(null)
      setAttachMsg(t.attachDone)
    })
  }

  /** Calculator "attach to report": open report wins; otherwise the user picks one. */
  function handleAttachToReport(row: CalcWorkRow) {
    setAttachMsg(null)
    const open = viewingReport ?? editingReport
    if (open) {
      attachRowToReport(row, open)
      return
    }
    if (snap.reports.length === 0) {
      setAttachMsg(t.attachNoReport)
      return
    }
    setPendingAttach(row)
    setView('reports')
  }

  function goHome() {
    setView('home')
    setEditingProject(null)
    setEditingReport(null)
    setViewingReport(null)
  }

  function handleLogout() {
    void auth.logout().then(() => {
      setSession({ accountId: 'guest', email: null, isAdmin: false, guest: true })
      setSnap({ ...store.snapshot })
      goHome()
    })
  }

  function moduleFor(viewId: string) {
    return modules.find((m) => m.id === viewId)
  }

  function renderModuleSlot(viewId: string) {
    const mod = moduleFor(viewId)
    if (!mod) {
      return (
        <section className="card">
          <h1>{t.modMissing}</h1>
          <p style={{ color: 'var(--muted)' }}>{t.modMissingText}</p>
        </section>
      )
    }
    const Comp = mod.component
    // Module props wired to the real store (SPEC module contracts):
    // calculators get onAttachToReport, templates get the guest flag.
    // The quotes view is the store-wired QuotesPage (BOQ import, save,
    // create-certificate all live there), not the self-contained module.
    const extra: Record<string, unknown> = { t, lang, store, session, guest: session?.guest ?? true }
    if (viewId === 'calculators') extra.onAttachToReport = handleAttachToReport
    return <Comp {...extra} />
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Desktop sidebar */}
      <aside className="side-nav" aria-label={t.navHome}>
        <button
          type="button" onClick={goHome}
          style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'none', border: 'none', color: 'var(--sidebar-foreground)', padding: '1.25rem', textAlign: 'start' }}
          aria-label={t.appName}
        >
          <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="6" fill="#d4a017" />
            <path d="M10 26 V14 L18 8 L26 14 V26 H21 V19 H15 V26 Z" fill="#0b1f3a" />
          </svg>
          <span>
            <span style={{ display: 'block', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.125rem', lineHeight: 1.1 }}>{t.appName}</span>
            <span style={{ display: 'block', fontSize: '0.75rem', opacity: 0.7 }}>{t.tagline}</span>
          </span>
        </button>
        <nav style={{ flex: 1, overflowY: 'auto', padding: '0.5rem 0.75rem', display: 'flex', flexDirection: 'column', gap: 2 }} aria-label="main">
          {NAV.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setView(item.view)}
              aria-current={view === item.view ? 'page' : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: 8, padding: '0.625rem 0.75rem',
                fontSize: '0.875rem', fontWeight: view === item.view ? 700 : 400,
                background: view === item.view ? 'var(--sidebar-accent)' : 'transparent', border: 'none',
                color: 'var(--sidebar-foreground)', opacity: view === item.view ? 1 : 0.8, textAlign: 'start',
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
        <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ borderRadius: 8, background: 'var(--sidebar-accent)', padding: '0.75rem', fontSize: '0.85rem' }}>
            {session.guest ? (
              <button type="button" className="gold" onClick={() => setView('auth')} style={{ width: '100%' }}>{t.login}</button>
            ) : (
              <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session.email ?? ''}</span>
            )}
            <span className="badge-trial" style={{ display: 'inline-block', marginTop: '0.5rem' }}>{t.trialBadge}</span>
            {!session.guest && (
              <button type="button" onClick={handleLogout} style={{ display: 'block', marginTop: '0.5rem', background: 'none', border: 'none', color: 'var(--sidebar-foreground)', padding: 0, textDecoration: 'underline' }}>{t.logout}</button>
            )}
          </div>
          <button type="button" className="gold" onClick={() => { setEditingReport(null); setView('reportForm') }} style={{ width: '100%', padding: '0.625rem' }}>
            + {t.homeCtaNewReport}
          </button>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="top-bar">
        <button
          type="button" onClick={goHome}
          style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', background: 'none', border: 'none', color: 'var(--foreground)', padding: 0 }}
          aria-label={t.appName}
        >
          <svg width="32" height="32" viewBox="0 0 36 36" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="6" fill="#d4a017" />
            <path d="M10 26 V14 L18 8 L26 14 V26 H21 V19 H15 V26 Z" fill="#0b1f3a" />
          </svg>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem' }}>{t.appName}</span>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
          <SyncBadge t={t} accountId={session.accountId} onOpen={() => setSyncOpen(true)} />
          <label style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{t.language}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              style={{ font: 'inherit', padding: '0.3rem 0.4rem', borderRadius: 6, maxWidth: 104 }}
              aria-label={t.language}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </label>
          <ThemeMenu t={t} />
        </div>
      </header>

      <div className="shell-main">
      {rejectedNotice && (
        <div
          role="alert"
          style={{ background: 'var(--gold)', color: 'var(--navy-deep)', padding: '0.5rem 1rem', display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <span>{t.syncNoticeRejected}</span>
          <button type="button" onClick={() => setSyncOpen(true)}>{t.syncPanelTitle}</button>
          <button type="button" aria-label={t.close} onClick={() => setDismissedRejected((prev) => new Set(prev).add(rejectedNotice))}>✕</button>
        </div>
      )}

      <main style={{ flex: 1, maxWidth: 1024, width: '100%', margin: '0 auto', padding: '1rem' }}>
        {attachMsg && !pendingAttach && (
          <p role="status" style={{ background: 'var(--gold)', color: 'var(--navy-deep)', padding: '0.5rem 0.75rem', borderRadius: 8, marginTop: 0 }}>
            {attachMsg}
            {' '}
            <button type="button" onClick={() => setAttachMsg(null)}>✕</button>
          </p>
        )}
        {view === 'home' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <section className="surface-hero" style={{ overflow: 'hidden', borderRadius: 24, padding: '1.75rem 1.25rem' }}>
              <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.75 }}>{heroDate}</p>
              <h1 style={{ margin: '0.5rem 0 0', maxWidth: 560, fontSize: '1.7rem', lineHeight: 1.3 }}>
                {t.homeHeroMain} <span style={{ color: 'var(--brand)' }}>{t.homeHeroGold}</span>
              </h1>
              <p style={{ margin: '0.75rem 0 0', maxWidth: 560, fontSize: '0.95rem', opacity: 0.85 }}>{t.homeIntro}</p>
              <div style={{ marginTop: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                <button type="button" className="gold" style={{ height: 48, padding: '0 1.25rem', fontSize: '1rem' }} onClick={() => { setEditingReport(null); setView('reportForm') }}>
                  + {t.homeCtaNewReport}
                </button>
                <button
                  type="button"
                  onClick={() => { setEditingProject(null); setView('projectForm') }}
                  style={{ height: 48, padding: '0 1.25rem', fontSize: '1rem', background: 'transparent', color: 'var(--sidebar-foreground)', border: '1px solid color-mix(in oklab, var(--sidebar-foreground) 30%, transparent)' }}
                >
                  {t.homeCtaNewProject}
                </button>
              </div>
            </section>

            <section className="stats-grid" aria-label={t.homeProjects}>
              {[
                { label: t.homeProjects, value: snap.projects.length },
                { label: t.homeAllReports, value: snap.reports.length },
                { label: t.homeReportsToday, value: todaysReports.length },
                { label: t.homeWorkersToday, value: workersToday },
              ].map((s) => (
                <div key={s.label} className="panel" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--muted)' }}>{s.label}</div>
                  <div style={{ marginTop: '0.5rem', fontFamily: 'var(--font-display)', fontSize: '1.875rem', fontWeight: 700 }} dir="ltr">{s.value}</div>
                </div>
              ))}
            </section>

            {snap.projects.length === 0 && (
              <section className="panel" style={{ padding: '1.25rem' }}>
                <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.125rem' }}>{t.homeStepsTitle}</h2>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>{t.homeStartNote}</p>
                <ol className="steps-grid" style={{ listStyle: 'none', padding: 0 }}>
                  {[
                    { n: 1, title: t.homeStep1Title, text: t.homeStep1Text },
                    { n: 2, title: t.homeStep2Title, text: t.homeStep2Text },
                    { n: 3, title: t.homeStep3Title, text: t.homeStep3Text },
                  ].map((s) => (
                    <li key={s.n} style={{ border: '1px solid var(--border)', borderRadius: 12, background: 'var(--background)', padding: '1rem' }}>
                      <span style={{ display: 'inline-flex', width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 999, background: 'var(--brand)', color: 'var(--brand-foreground)', fontWeight: 700, fontSize: '0.875rem' }}>{s.n}</span>
                      <h3 style={{ margin: '0.75rem 0 0.25rem', fontSize: '1rem' }}>{s.title}</h3>
                      <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>{s.text}</p>
                    </li>
                  ))}
                </ol>
                <button type="button" className="gold" style={{ marginTop: '1.25rem', height: 44 }} onClick={() => { setEditingProject(null); setView('projectForm') }}>
                  + {t.homeFirstProject}
                </button>
              </section>
            )}

            <HabitCard lang={lang} onWriteReport={() => { setEditingReport(null); setView('reportForm') }} />

            <div className="home-two-col">
              <section className="panel" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.125rem' }}>{t.homeLatestReports}</h2>
                  <button type="button" onClick={() => setView('reports')} style={{ background: 'none', border: 'none', color: 'var(--muted)', padding: 0 }}>{t.homeAll}</button>
                </div>
                {latestReports.length === 0 ? (
                  <p style={{ margin: 0, padding: '1.5rem 0', textAlign: 'center', fontSize: '0.875rem', color: 'var(--muted)' }}>{t.repEmpty}</p>
                ) : (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                    {latestReports.map((r) => (
                      <li key={r.id} style={{ borderTop: '1px solid var(--border)', padding: '0.75rem 0' }}>
                        <button
                          type="button"
                          onClick={() => { setViewingReport(r); setView('reportView') }}
                          style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', background: 'none', border: 'none', padding: 0, textAlign: 'start' }}
                        >
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                              {snap.projects.find((p) => p.id === r.projectId)?.name ?? ''}
                            </span>
                            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--muted)' }}>{r.date}</span>
                          </span>
                          <span style={{ flexShrink: 0, fontSize: '0.75rem', color: 'var(--muted)' }}>#{r.number}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="panel" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.125rem' }}>{t.homeProjects}</h2>
                  <button type="button" onClick={() => setView('projects')} style={{ background: 'none', border: 'none', color: 'var(--muted)', padding: 0 }}>{t.homeAll}</button>
                </div>
                {latestProjects.length === 0 ? (
                  <p style={{ margin: 0, padding: '1.5rem 0', textAlign: 'center', fontSize: '0.875rem', color: 'var(--muted)' }}>{t.homeEmpty}</p>
                ) : (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                    {latestProjects.map((p) => (
                      <li key={p.id} style={{ borderTop: '1px solid var(--border)', padding: '0.75rem 0' }}>
                        <button
                          type="button"
                          onClick={() => { setSelectedProjectId(p.id); setView('reports') }}
                          style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', background: 'none', border: 'none', padding: 0, textAlign: 'start' }}
                        >
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{p.name}</span>
                            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'var(--muted)' }}>{p.location || t.homeNoLocation}</span>
                          </span>
                          <span style={{ flexShrink: 0, fontSize: '0.75rem', color: 'var(--muted)' }}>
                            {store.reportsFor(p.id).length} {t.projReports}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="shortcut-grid">
              <button
                type="button" className="panel"
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem', textAlign: 'start' }}
                onClick={() => setView('calculators')}
              >
                <span style={{ display: 'flex', width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: 'color-mix(in oklab, var(--brand) 15%, transparent)' }}>
                  {I.calculator}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 700 }}>{t.homeCalcTitle}</span>
                  <span style={{ display: 'block', fontSize: '0.875rem', color: 'var(--muted)' }}>{t.homeCalcSub}</span>
                </span>
              </button>
              <button
                type="button" className="panel"
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem', textAlign: 'start' }}
                onClick={() => setView('stock')}
              >
                <span style={{ display: 'flex', width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: 'color-mix(in oklab, var(--brand) 15%, transparent)' }}>
                  {I.table}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 700 }}>{t.homeBoqTitle}</span>
                  <span style={{ display: 'block', fontSize: '0.875rem', color: 'var(--muted)' }}>{t.homeBoqSub}</span>
                </span>
              </button>
            </section>
          </section>
        )}

        {view === 'auth' && (
          <AuthPanel
            t={t} lang={lang}
            onSession={(s) => {
              setSession(s)
              setSnap({ ...store.snapshot })
              setView('home')
            }}
          />
        )}

        {view === 'projects' && (
          <section>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, flex: 1 }}>{t.projTitle}</h1>
              <button type="button" className="primary" onClick={() => { setEditingProject(null); setView('projectForm') }}>{t.projNew}</button>
            </div>
            {snap.projects.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.projEmpty}</p>}
            {snap.projects.map((p) => (
              <div key={p.id} className="card" style={{ marginTop: '0.75rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ flex: 1 }}>{p.name}</strong>
                  <span style={{ color: 'var(--muted)' }}>{p.location}</span>
                </div>
                <p style={{ color: 'var(--muted)', margin: '0.25rem 0' }}>
                  {p.soil.reportRef ? `${t.projSoilReport}: ${p.soil.reportRef}` : t.projNoSoilReport}
                </p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => { setSelectedProjectId(p.id); setView('reports') }}>{t.projReports}</button>
                  <button type="button" onClick={() => { setSelectedProjectId(p.id); setView('stock') }}>{t.navStock}</button>
                  <button type="button" onClick={() => { setEditingProject(p); setView('projectForm') }}>{t.edit}</button>
                  <button type="button" onClick={() => {
                    if (window.confirm(t.projDeleteConfirm)) {
                      void store.deleteProject(p.id).then(() => setSnap({ ...store.snapshot }))
                    }
                  }}>{t.delete}</button>
                </div>
              </div>
            ))}
          </section>
        )}

        {view === 'projectForm' && (
          <ProjectForm
            t={t} accountId={session.accountId} existing={editingProject}
            onSaved={(p) => { setSnap({ ...store.snapshot }); setSelectedProjectId(p.id); setView('projects') }}
            onCancel={() => setView('projects')}
          />
        )}

        {view === 'reports' && (
          <section>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, flex: 1 }}>{t.repTitle}</h1>
              <button type="button" className="primary" onClick={() => { setEditingReport(null); setView('reportForm') }}>{t.repNew}</button>
            </div>
            {pendingAttach && (
              <p role="status" style={{ background: 'var(--gold)', color: 'var(--navy-deep)', padding: '0.5rem 0.75rem', borderRadius: 8 }}>
                {t.attachPickReport} — {pendingAttach.activity}: {pendingAttach.qty} {pendingAttach.unit}
                {' '}
                <button type="button" onClick={() => setPendingAttach(null)}>{t.cancel}</button>
              </p>
            )}
            {snap.projects.length > 0 && (
              <label style={{ display: 'block', margin: '0.75rem 0' }}>
                {t.repProject}
                <select
                  value={selectedProjectId ?? ''}
                  onChange={(e) => setSelectedProjectId(e.target.value || null)}
                  style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
                >
                  <option value="">—</option>
                  {snap.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            {(() => {
              const list = selectedProjectId
                ? store.reportsFor(selectedProjectId)
                : [...snap.reports].sort((a, b) => (a.date < b.date ? 1 : -1))
              if (list.length === 0) return <p style={{ color: 'var(--muted)' }}>{t.repEmpty}</p>
              return list.map((r) => (
                <div key={r.id} className="card" style={{ marginTop: '0.75rem' }}>
                  <strong>#{r.number}</strong> — {snap.projects.find((p) => p.id === r.projectId)?.name ?? ''} — {r.date} · {t[r.status === 'draft' ? 'repDraft' : r.status === 'submitted' ? 'repSubmitted' : r.status === 'approved' ? 'repApproved' : 'repRejected']}
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <button type="button" onClick={() => { setViewingReport(r); setView('reportView') }}>{t.repView}</button>
                    <button type="button" onClick={() => { setEditingReport(r); setView('reportForm') }}>{t.repEdit}</button>
                    {pendingAttach && (
                      <button type="button" className="gold" onClick={() => attachRowToReport(pendingAttach, r)}>{t.attachHere}</button>
                    )}
                    <button type="button" onClick={() => {
                      if (window.confirm(t.repDeleteConfirm)) {
                        void store.remove('reports', r.id).then(() => setSnap({ ...store.snapshot }))
                      }
                    }}>{t.delete}</button>
                  </div>
                </div>
              ))
            })()}
          </section>
        )}

        {view === 'reportForm' && (
          <ReportForm
            t={t} accountId={session.accountId} projects={snap.projects}
            existing={editingReport} initialProjectId={selectedProjectId ?? undefined}
            onSaved={(r) => { markHabitDay(); setSnap({ ...store.snapshot }); setViewingReport(r); setView('reportView') }}
            onCancel={() => setView('reports')}
            onView={(r) => { setViewingReport(r); setView('reportView') }}
          />
        )}

        {view === 'reportView' && viewingReport && (
          <ReportView
            t={t} lang={lang} report={viewingReport}
            project={snap.projects.find((p) => p.id === viewingReport.projectId) ?? null}
            onBack={() => setView('reports')}
            onEdit={() => { setEditingReport(viewingReport); setView('reportForm') }}
          />
        )}

        {view === 'stock' && (
          <section>
            <h1>{t.navStock}</h1>
            {snap.projects.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.projEmpty}</p>}
            {snap.projects.length > 0 && (
              <label style={{ display: 'block', marginBottom: '0.75rem' }}>
                {t.repProject}
                <select
                  value={selectedProjectId ?? snap.projects[0].id}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  style={{ display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }}
                >
                  {snap.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            {(() => {
              const p = snap.projects.find((x) => x.id === (selectedProjectId ?? snap.projects[0]?.id))
              return p ? <StockPage t={t} accountId={session.accountId} project={p} /> : null
            })()}
          </section>
        )}

        {view === 'quotes' && (
          <section>
            <QuotesPage t={t} lang={lang} accountId={session.accountId} projects={snap.projects} />
          </section>
        )}

        {view === 'calculators' && renderModuleSlot('calculators')}
        {view === 'units' && renderModuleSlot('units')}
        {view === 'templates' && renderModuleSlot('templates')}
        {view === 'about' && renderModuleSlot('about')}
        {view === 'settings' && <SettingsPanel t={t} session={session} />}
      </main>

      <footer style={{ background: 'var(--navy-deep)', color: '#c9d4e3', padding: '1rem', textAlign: 'center', fontSize: '0.9rem' }}>
        <button
          type="button"
          onClick={() => setView('about')}
          style={{ background: 'none', border: 'none', color: 'var(--gold-light)', textDecoration: 'underline', padding: 0 }}
        >
          {t.footerAbout}
        </button>
        {' · '}
        <span>{t.appName}</span>
        <p style={{ margin: '0.5rem auto 0', maxWidth: 720, fontSize: '0.8rem' }}>{t.disclaimer}</p>
      </footer>
      </div>

      {/* Phone bottom tabs */}
      <nav className="bottom-nav" aria-label={t.navHome}>
        <button type="button" className="tab" data-active={view === 'home'} onClick={goHome}>
          {I.home}
          <span>{t.navHome}</span>
        </button>
        <button type="button" className="tab" data-active={view === 'projects'} onClick={() => setView('projects')}>
          {I.building}
          <span>{t.navProjects}</span>
        </button>
        <div style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
          <button
            type="button" className="fab-plus" aria-label={t.homeCtaNewReport}
            onClick={() => { setEditingReport(null); setView('reportForm') }}
          >
            {I.plus}
          </button>
        </div>
        <button type="button" className="tab" data-active={view === 'reports'} onClick={() => setView('reports')}>
          {I.clipboard}
          <span>{t.navReportsShort}</span>
        </button>
        <button type="button" className="tab" data-active={false} onClick={() => setMoreOpen(true)}>
          {I.menu}
          <span>{t.navMore}</span>
        </button>
      </nav>

      {moreOpen && (
        <>
          <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div className="more-sheet" role="dialog" aria-label={t.navAllSections}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>{t.navAllSections}</h2>
              <button type="button" className="icon-btn" aria-label={t.close} onClick={() => setMoreOpen(false)}>
                {I.x}
              </button>
            </div>
            <div style={{ paddingBottom: '0.75rem' }}>
              {session.guest ? (
                <button type="button" className="gold" style={{ width: '100%' }} onClick={() => { setMoreOpen(false); setView('auth') }}>
                  {t.login}
                </button>
              ) : (
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
                  {session.email ?? ''}
                  {' · '}
                  <button type="button" onClick={handleLogout} style={{ background: 'none', border: 'none', padding: 0, textDecoration: 'underline', color: 'var(--muted)' }}>
                    {t.logout}
                  </button>
                </p>
              )}
            </div>
            <div className="grid">
              {NAV.filter((item) => item.view !== 'home' && item.view !== 'projects' && item.view !== 'reports').map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="cell"
                  data-active={view === item.view}
                  onClick={() => { setMoreOpen(false); setView(item.view) }}
                >
                  {item.icon}
                  <span style={{ minWidth: 0 }}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <SyncPanel t={t} accountId={session.accountId} open={syncOpen} onClose={() => setSyncOpen(false)} />
    </div>
  )
}
