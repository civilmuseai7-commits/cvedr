// CVEDR themes — ported from the Lovable design system (5 themes; the oklch
// tokens live in theme.css as [data-theme] blocks). No dependencies.
// localStorage key: cvedr-theme. Default: night when the OS prefers dark.
import { useSyncExternalStore } from 'react'

export type ThemeId = 'navy' | 'concrete' | 'olive' | 'night' | 'graphite'

export const THEMES: { id: ThemeId; nameKey: string; noteKey: string; dark: boolean }[] = [
  { id: 'navy', nameKey: 'themeNavy', noteKey: 'themeNavyNote', dark: false },
  { id: 'concrete', nameKey: 'themeConcrete', noteKey: 'themeConcreteNote', dark: false },
  { id: 'olive', nameKey: 'themeOlive', noteKey: 'themeOliveNote', dark: false },
  { id: 'night', nameKey: 'themeNight', noteKey: 'themeNightNote', dark: true },
  { id: 'graphite', nameKey: 'themeGraphite', noteKey: 'themeGraphiteNote', dark: true },
]

export const THEME_KEY = 'cvedr-theme'

export function isTheme(v: unknown): v is ThemeId {
  return THEMES.some((t) => t.id === v)
}

/** Runs in <head> before paint so the saved theme shows without a flash. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("cvedr-theme");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"night":"navy"}var d=document.documentElement;d.dataset.theme=t;if(t==="night"||t==="graphite"){d.classList.add("dark")}}catch(e){}})();`

/** Runs in <head> before paint so a saved non-Arabic language never flashes Arabic first. */
export const LANG_BOOT_SCRIPT = `(function(){try{var l=localStorage.getItem("cvedr:lang");if(l&&l!=="ar"){var d=document.documentElement;d.classList.add("lang-pending");d.lang=l;d.dir="ltr"}}catch(e){}})();`

const listeners = new Set<() => void>()

function current(): ThemeId {
  const v = document.documentElement.dataset['theme']
  return isTheme(v) ? v : 'navy'
}

export function getTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (isTheme(saved)) return saved
  } catch {
    /* ignore */
  }
  try {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'night'
  } catch {
    /* ignore */
  }
  return 'navy'
}

export function setTheme(id: ThemeId) {
  const root = document.documentElement
  root.dataset['theme'] = id
  root.classList.toggle('dark', THEMES.find((t) => t.id === id)?.dark ?? false)
  try {
    localStorage.setItem(THEME_KEY, id)
  } catch {
    /* private mode: the theme still applies for this visit */
  }
  listeners.forEach((l) => l())
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    current,
    () => 'navy',
  )
}
