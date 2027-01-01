// Module registry — auto-discovers feature modules via import.meta.glob.
// Each module exports from index.tsx:
//   MODULE = { id, navSection: 'main'|'tools'|'settings', order, titleKey, component }
// and from strings.ts:
//   STRINGS: Record<'ar'|'en'|'es'|'fr'|'hi', Record<string, string>>
// Modules are self-contained and receive app data via props only; the
// integration phase wires those props to the real store. An empty
// src/modules/ directory is fine — the registry simply finds nothing.

import type { ComponentType } from 'react'
import type { Lang } from './i18n/index.ts'

export type NavSection = 'main' | 'tools' | 'settings'

export interface ModuleDef {
  id: string
  navSection: NavSection
  order: number
  titleKey: string
  component: ComponentType<Record<string, unknown>>
}

interface RawModule {
  MODULE?: ModuleDef
}

interface RawStrings {
  STRINGS?: Partial<Record<Lang, Record<string, string>>>
}

const moduleFiles = import.meta.glob<RawModule>('./modules/*/index.tsx', { eager: true })
const stringFiles = import.meta.glob<RawStrings>('./modules/*/strings.ts', { eager: true })

export const modules: ModuleDef[] = Object.values(moduleFiles)
  .map((m) => m.MODULE)
  .filter((m): m is ModuleDef => Boolean(m && m.id && m.component))
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

/** Merge every module's strings into the core dict (called by i18n at load). */
export function moduleStrings(): Record<Lang, Record<string, string>> {
  const out: Record<Lang, Record<string, string>> = { ar: {}, en: {}, es: {}, fr: {}, hi: {} }
  for (const file of Object.values(stringFiles)) {
    const s = file.STRINGS
    if (!s) continue
    for (const lang of Object.keys(out) as Lang[]) {
      Object.assign(out[lang], s[lang] ?? {})
    }
  }
  return out
}

export function modulesBySection(section: NavSection): ModuleDef[] {
  return modules.filter((m) => m.navSection === section)
}
