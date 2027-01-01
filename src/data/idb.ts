// Tiny IndexedDB promise wrapper with a localStorage fallback.
// The app works fully offline; IndexedDB is preferred, localStorage is the
// safety net (e.g. private browsing where IDB is unavailable).

const DB_NAME = 'cvedr'
const STORE_NAME = 'kv'
const LS_PREFIX = 'cvedr:kv:'

let idbSupported: boolean | null = null

function idbAvailable(): boolean {
  if (idbSupported !== null) return idbSupported
  try {
    idbSupported = typeof indexedDB !== 'undefined'
  } catch {
    idbSupported = false
  }
  return idbSupported
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

async function idbGet(key: string): Promise<unknown> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(key)
    req.onsuccess = () => resolve(req.result ?? null)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'))
    tx.oncomplete = () => db.close()
  })
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(value, key)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'))
  })
}

async function idbDel(key: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(key)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'))
  })
}

export const kv = {
  async get<T>(key: string): Promise<T | null> {
    if (idbAvailable()) {
      try {
        return (await idbGet(key)) as T | null
      } catch {
        idbSupported = false // fall through to localStorage
      }
    }
    try {
      const raw = localStorage.getItem(LS_PREFIX + key)
      return raw == null ? null : (JSON.parse(raw) as T)
    } catch {
      return null
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    if (idbAvailable()) {
      try {
        await idbSet(key, value)
        return
      } catch {
        idbSupported = false
      }
    }
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value))
    } catch {
      // Storage full / unavailable: data stays in memory for this session.
    }
  },
  async del(key: string): Promise<void> {
    if (idbAvailable()) {
      try {
        await idbDel(key)
      } catch {
        idbSupported = false
      }
    }
    try {
      localStorage.removeItem(LS_PREFIX + key)
    } catch {
      // ignore
    }
  },
}
