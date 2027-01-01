// CVEDR — About module: "نبذه عن كيف تم بناء الموقع".
// Footer link, visible to everyone including guests. Self-contained: it
// imports nothing from src/data/*; it only needs the current language,
// which the integration phase passes as a prop (falls back to
// document.documentElement.lang, then Arabic).
// Inspiration only: competitor sites are listed for study, never copied.

import { STRINGS } from './strings.ts'

export type AboutLang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

export const MODULE = {
  id: 'about',
  navSection: 'settings' as const,
  order: 90,
  titleKey: 'navAbout',
  component: AboutPage,
}

interface SiteLink {
  name: string
  url: string
  note?: string
}

const AI_TOOLS: string[] = [
  'Muse',
  'n8n',
  'Gemini (Google AI Studio)',
  'Groq',
  'OpenRouter + DeepSeek + Gemma (early corrector, replaced)',
  'Claude',
  'ChatGPT',
  'Kimi',
  'Instinct',
  'Lovable',
  'Meta AI',
  'Grok (optional reviewer)',
  'Google Sheets + Gmail (optional, disabled)',
  'Facebook — Daily Site Report page',
]

const SITES_AR: SiteLink[] = [
  { name: 'ConstructINS', url: 'https://constructins.com/solutions/daily-site-report-app' },
  { name: 'Arkan (أركان)', url: 'https://arkancs.com/ar/platform/daily-logs' },
  { name: 'Structa — EA Tech', url: 'https://eatechsoftware.com/ar/project.php?id=structa' },
  { name: 'Al-Bunyan Al-Marsous (البنيان المرصوص)', url: 'https://albunyan.app/' },
  { name: 'Muqawil (مقاول)', url: 'https://muqawil.pro/ar' },
  { name: 'Ta3mir (تعمير)', url: 'https://ta3mir.com/en' },
  { name: 'Shfrah — Mitmar (شفرة / مِطمار)', url: 'https://shfrah.com/engineering-construction-systems/' },
  { name: 'O AI', url: 'https://oai.sa/ar/sectors/construction' },
  { name: 'Construction Buddy — Joyboy', url: 'https://www.joyboy.ae/ar/products/construction-management-software-uae' },
  { name: 'Idareh (إدارة)', url: 'https://pm.idareh.com/' },
]

const SITES_EN: SiteLink[] = [
  { name: 'Raken', url: 'https://www.rakenapp.com/features/daily-reports' },
  { name: 'Procore (Daily Log)', url: 'https://www.procore.com/fr-ca/qualite-et-securite/rapport-journalier', note: 'procore.com' },
  { name: 'Fieldwire (Hilti)', url: 'https://www.fieldwire.com' },
  { name: 'Autodesk Forma Build', url: 'https://construction.autodesk.com' },
  { name: 'Sitemate Dashpivot', url: 'https://sitemate.com' },
  { name: 'HCSS HeavyJob', url: 'https://www.hcss.com/products/construction-project-management-software/' },
  { name: 'CompanyCam', url: 'https://www.constructionplacements.com/best-construction-daily-report-software/', note: 'companycam.com (listed in comparison)' },
  { name: 'Contractor Foreman', url: 'https://contractorforeman.com/9-mobile-daily-report-apps-for-construction/' },
  { name: 'DailyBuild', url: 'https://apps.apple.com/iq/app/dailybuild-daily-reports/id6757862222' },
  { name: 'Site Diary (Script & Go)', url: 'https://apps.apple.com/iq/app/site-diary-construction/id1453370618' },
]

const SITES_ES: SiteLink[] = [
  { name: 'IKERP — Bitácora de obra', url: 'https://ikerp.com/documentacion/construccion/bitacora-de-obra' },
  { name: 'BauTask', url: 'https://BauTask.de/es/funciones/partes-de-trabajo/' },
  { name: 'CantiereCam', url: 'https://cantierecam.com/es/' },
  { name: 'Business OS — Diario de obra', url: 'https://bos.code-44.com/es/features/cs-journal/' },
  { name: 'Fidrel', url: 'https://fidrel.com/es/platform/worksite/site-managers' },
  { name: 'SiteBoss', url: 'https://siteboss.es/' },
  { name: 'Kontryx', url: 'https://www.kontryx.app/' },
  { name: 'Geodocs', url: 'https://geodocs.io/es/areas/construction' },
  { name: 'BitacorIA', url: 'https://www.facebook.com/reel/1032224759277595/', note: 'bitacoria.com' },
  { name: 'OneEstimate', url: 'https://oneestimate.ai/es/software-presupuestos-construccion' },
]

const SITES_FR: SiteLink[] = [
  { name: 'Metrak', url: 'https://metrak.ai/fr/construction-daily-report-software' },
  { name: 'Constrigo', url: 'https://constrigo.fr/produit/rapports-check-lists-chantier' },
  { name: 'SEDI Report (TeamProjet)', url: 'https://teamprojet.com/sedi-report/' },
  { name: 'Planix Soft', url: 'https://www.planix-soft.com/' },
  { name: 'Fieldwire (FR)', url: 'https://apps.apple.com/tt/app/fieldwire-construction-app/id780165517?l=fr-FR', note: 'fieldwire.com' },
  { name: 'Procore (FR-CA)', url: 'https://www.procore.com/fr-ca/qualite-et-securite/rapport-journalier' },
  { name: 'Finalcad', url: 'https://photoreport.app/fr/blog/application-rapport-chantier-comparatif/', note: 'finalcad.com (listed in comparison)' },
  { name: 'ArchiReport', url: 'https://photoreport.app/fr/blog/application-rapport-chantier-comparatif/', note: 'archireport.com (listed in comparison)' },
  { name: 'Kizeo Forms', url: 'https://photoreport.app/fr/blog/application-rapport-chantier-comparatif/', note: 'kizeo.com (listed in comparison)' },
  { name: 'Archipad', url: 'https://archipad.com/fr/meilleur-logiciel-suivi-de-chantier/' },
]

const SITES_HI: SiteLink[] = [
  { name: 'Trackovo', url: 'https://trackovo.app/site-management-software-for-construction/' },
  { name: 'SiteTally', url: 'https://play.google.com/store/apps/details?id=com.sitetally.mobile', note: 'sitetally.app' },
  { name: 'Nirmaan', url: 'https://nirmaansite.com/' },
  { name: 'Manoj Venture (MV Builders)', url: 'https://manojventure.com/construction-builder-software/' },
  { name: 'Ittiga (இட்டிகை)', url: 'https://www.ittiga.com/' },
  { name: 'FieldOS', url: 'https://fieldos-mldynamic.netlify.app/' },
  { name: 'CrewSense', url: 'https://www.crewsense.in/features' },
  { name: 'NirmanKhata (निर्माण खाता)', url: 'https://nirmankhata.in/' },
  { name: 'Powerplay', url: 'https://play.google.com/store/apps/details?id=in.powerplay.android.fieldapp&hl=en_US&gl=SE' },
  { name: 'ProHQ', url: 'https://prohq.ai/vs/powerplay/' },
]

const CODES_SOURCES: string[] = [
  'ECP 203 (concrete) / ECP 202 (soil & foundations) / ECP 201 (loads)',
  'SBC — Saudi Building Code',
  'ACI 318',
  'BS 8110 (withdrawn — legacy projects only)',
  'Unified Building Law No. 119 of 2008 (Egypt)',
  'PDPL — Personal Data Protection Law No. 151 of 2020 (Egypt)',
  'E-signature Law No. 15 of 2004 (Egypt)',
  'Horema (geotechnical practice)',
  'Terzaghi & Peck (SPT tables)',
  'IBC Table 1806.2 (presumptive bearing values)',
  'BS 8004 (presumptive bearing values)',
]

const BENCHMARKS: string[] = ['SimilarWeb', 'CalculatorEdge', 'EngAssist', 'ArabEngJobs', 'Site-Engineer.net']

function resolveLang(propLang?: AboutLang): AboutLang {
  if (propLang) return propLang
  const docLang = typeof document !== 'undefined' ? document.documentElement.lang : ''
  if (docLang === 'ar' || docLang === 'en' || docLang === 'es' || docLang === 'fr' || docLang === 'hi') {
    return docLang
  }
  return 'ar'
}

function SiteGroup({ title, sites }: { title: string; sites: SiteLink[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <ul>
        {sites.map((s) => (
          <li key={s.name}>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.name}
            </a>
            {s.note ? ` — ${s.note}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function AboutPage({ lang }: { lang?: AboutLang }) {
  const l = resolveLang(lang)
  const t = STRINGS[l]
  const steps = [t.step1, t.step2, t.step3, t.step4, t.step5, t.step6, t.step7]

  return (
    <article>
      <h1>{t.title}</h1>
      <p>
        <strong>{t.aiStatement}</strong>
      </p>

      <h2>{t.stepsTitle}</h2>
      <ol>
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>

      <h2>{t.sourcesTitle}</h2>

      <h3>{t.toolsTitle}</h3>
      <p>{t.toolsNote}</p>
      <ul>
        {AI_TOOLS.map((tool) => (
          <li key={tool}>{tool}</li>
        ))}
      </ul>

      <h3>{t.sitesTitle}</h3>
      <p>{t.sitesIntro}</p>
      <SiteGroup title={t.groupAr} sites={SITES_AR} />
      <SiteGroup title={t.groupEn} sites={SITES_EN} />
      <SiteGroup title={t.groupEs} sites={SITES_ES} />
      <SiteGroup title={t.groupFr} sites={SITES_FR} />
      <SiteGroup title={t.groupHi} sites={SITES_HI} />

      <h3>{t.codesTitle}</h3>
      <p>{t.codesIntro}</p>
      <ul>
        {CODES_SOURCES.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>

      <h3>{t.benchmarksTitle}</h3>
      <ul>
        {BENCHMARKS.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>

      <h3>{t.plannedTitle}</h3>
      <p>{t.plannedText}</p>

      <h3>{t.inspirationTitle}</h3>
      <p>{t.inspirationText}</p>

      <h2>{t.disclaimersTitle}</h2>
      <ul>
        <li>{t.disc1}</li>
        <li>{t.disc2}</li>
        <li>{t.disc3}</li>
      </ul>
    </article>
  )
}
