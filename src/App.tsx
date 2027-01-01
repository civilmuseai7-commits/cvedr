import { useEffect, useState } from 'react'
import { getDict, LANGS, type Lang } from './i18n/index.ts'
import { modules, modulesBySection } from './registry.ts'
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

  const t = getDict(lang)

  useEffect(() => {
    const meta = LANGS.find((l) => l.code === lang)
    document.documentElement.lang = lang
    document.documentElement.dir = meta?.dir ?? 'rtl'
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

  // Nav buttons already hard-coded above: calculators, quotes, templates,
  // about. Only registry tools NOT in that list get an extra nav button.
  const HARDCODED_NAV = ['home', 'projects', 'reports', 'calculators', 'stock', 'quotes', 'templates', 'about']
  const navMain = modulesBySection('main').filter((m) => !HARDCODED_NAV.includes(m.id))
  const navTools = modulesBySection('tools').filter((m) => !HARDCODED_NAV.includes(m.id))

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: 'var(--navy)', color: '#fff', padding: '0.75rem 1rem' }}>
        <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button" onClick={goHome}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'none', border: 'none', color: '#fff', padding: 0 }}
            aria-label={t.appName}
          >
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <rect x="2" y="2" width="32" height="32" rx="6" fill="#d4a017" />
              <path d="M10 26 V14 L18 8 L26 14 V26 H21 V19 H15 V26 Z" fill="#0b1f3a" />
            </svg>
            <span style={{ textAlign: 'start' }}>
              <span style={{ display: 'block', fontWeight: 800, fontSize: '1.25rem', lineHeight: 1.1 }}>{t.appName}</span>
              <span style={{ display: 'block', fontSize: '0.75rem', color: '#c9d4e3' }}>{t.tagline}</span>
            </span>
          </button>
          <span className="badge-trial" style={{ marginInlineStart: 'auto' }}>{t.trialBadge}</span>
          <SyncBadge t={t} accountId={session.accountId} onOpen={() => setSyncOpen(true)} />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
            {t.language}
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              style={{ font: 'inherit', padding: '0.3rem 0.5rem', borderRadius: 6 }}
              aria-label={t.language}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </label>
          {session.guest ? (
            <button type="button" className="gold" onClick={() => setView('auth')}>{t.login}</button>
          ) : (
            <button type="button" onClick={handleLogout} title={session.email ?? ''}>{t.logout}</button>
          )}
          <button type="button" className="gold" onClick={() => setView('settings')} aria-label={t.navSettings}>
            ⚙
          </button>
        </div>
        <nav style={{ maxWidth: 960, margin: '0.5rem auto 0', display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }} aria-label="main">
          {([
            ['home', t.navHome],
            ['projects', t.navProjects],
            ['reports', t.navReports],
            ['calculators', t.navCalculators],
            ['stock', t.navStock],
            ['quotes', t.navQuotes],
            ['templates', t.navTemplates],
            ['about', t.navAbout],
          ] as [View, string][]).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-current={view === v ? 'page' : undefined}
              style={{
                background: view === v ? 'var(--gold)' : 'transparent',
                color: view === v ? 'var(--navy-deep)' : '#fff',
                border: 'none',
                fontWeight: view === v ? 700 : 400,
              }}
            >
              {label}
            </button>
          ))}
          {navMain.map((m) => (
            <button key={m.id} type="button" onClick={() => setView(m.id as View)} style={{ background: 'transparent', color: '#fff', border: 'none' }}>
              {t[m.titleKey] ?? m.id}
            </button>
          ))}
          {navTools.map((m) => (
            <button key={m.id} type="button" onClick={() => setView(m.id as View)} style={{ background: 'transparent', color: '#fff', border: 'none' }}>
              {t[m.titleKey] ?? m.id}
            </button>
          ))}
        </nav>
      </header>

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

      <main style={{ flex: 1, maxWidth: 960, width: '100%', margin: '0 auto', padding: '1rem' }}>
        {attachMsg && !pendingAttach && (
          <p role="status" style={{ background: 'var(--gold)', color: 'var(--navy-deep)', padding: '0.5rem 0.75rem', borderRadius: 8, marginTop: 0 }}>
            {attachMsg}
            {' '}
            <button type="button" onClick={() => setAttachMsg(null)}>✕</button>
          </p>
        )}
        {view === 'home' && (
          <section>
            <h1>{t.homeTitle}</h1>
            <p>{t.homeIntro}</p>
            {session.guest && <p style={{ color: 'var(--muted)' }}>{t.authGuestEmpty}</p>}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="primary" onClick={() => { setEditingProject(null); setView('projectForm') }}>{t.homeCtaNewProject}</button>
              <button type="button" className="gold" onClick={() => { setEditingReport(null); setView('reportForm') }}>{t.homeCtaNewReport}</button>
            </div>

            <div className="card" style={{ marginTop: '1rem' }}>
              <h2 style={{ marginTop: 0 }}>{t.homeHabitTitle}</h2>
              <p style={{ margin: 0 }}>{t.homeHabitText}</p>
              <div id="habit-slot" style={{ marginTop: '0.5rem' }}>
                <HabitCard lang={lang} onWriteReport={() => { setEditingReport(null); setView('reportForm') }} />
              </div>
            </div>

            <div className="card" style={{ marginTop: '1rem' }}>
              <h2 style={{ marginTop: 0 }}>{t.homeProjects} ({snap.projects.length})</h2>
              {snap.projects.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--muted)' }}>{t.homeEmpty}</p>
              ) : (
                snap.projects.map((p) => (
                  <div key={p.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', padding: '0.4rem 0', borderTop: '1px solid var(--border)' }}>
                    <strong>{p.name}</strong>
                    <span style={{ color: 'var(--muted)' }}>{p.location}</span>
                    <span style={{ color: 'var(--muted)' }}>
                      {store.reportsFor(p.id).length} {t.projReports}
                    </span>
                    <button type="button" onClick={() => { setSelectedProjectId(p.id); setView('reports') }}>{t.projOpen}</button>
                  </div>
                ))
              )}
            </div>

            <div className="card" style={{ marginTop: '1rem' }}>
              <h2 style={{ marginTop: 0 }}>{t.homeReportsToday} ({todaysReports.length})</h2>
              {todaysReports.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--muted)' }}>{t.repEmpty}</p>
              ) : (
                todaysReports.map((r) => (
                  <div key={r.id} style={{ padding: '0.4rem 0', borderTop: '1px solid var(--border)' }}>
                    #{r.number} — {snap.projects.find((p) => p.id === r.projectId)?.name ?? ''} — {r.date} · {t[r.status === 'draft' ? 'repDraft' : r.status === 'submitted' ? 'repSubmitted' : r.status === 'approved' ? 'repApproved' : 'repRejected']}
                    {' '}
                    <button type="button" onClick={() => { setViewingReport(r); setView('reportView') }}>{t.repView}</button>
                  </div>
                ))
              )}
            </div>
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

      <SyncPanel t={t} accountId={session.accountId} open={syncOpen} onClose={() => setSyncOpen(false)} />
    </div>
  )
}
