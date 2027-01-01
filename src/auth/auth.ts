// Local auth. Free accounts (email + password); the first account created
// is the admin. When Supabase is configured the AI agent's adapter
// (src/data/supabase.ts) can take over — until then everything is local:
// passwords are stored as SHA-256 hashes, never plaintext, never in a file.
// Guest mode starts EMPTY — no seeded/demo data, ever (real bug fix).

import { kv } from '../data/idb.ts'
import { GUEST_ID, store } from '../data/store.ts'
import type { Account } from '../data/types.ts'
import { nowISO, uid } from '../data/types.ts'

const ACCOUNTS_KEY = 'accounts'
const SESSION_KEY = 'cvedr:session'

export interface Session {
  accountId: string
  email: string | null
  isAdmin: boolean
  guest: boolean
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function loadAccounts(): Promise<Account[]> {
  return (await kv.get<Account[]>(ACCOUNTS_KEY)) ?? []
}

async function saveAccounts(accounts: Account[]): Promise<void> {
  await kv.set(ACCOUNTS_KEY, accounts)
}

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function writeSession(s: Session | null): void {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

export function currentSession(): Session | null {
  return readSession()
}

/** Recovery code: 8 characters, shown ONCE at signup. Only its hash is stored. */
export function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I — phone-friendly
  const arr = new Uint8Array(8)
  crypto.getRandomValues(arr)
  return Array.from(arr, (b) => chars[b % chars.length]).join('')
}

export const auth = {
  async signup(email: string, password: string): Promise<{ account: Account; recoveryCode: string }> {
    const cleanEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('invalid-email')
    if (password.length < 8) throw new Error('weak-password')
    const accounts = await loadAccounts()
    if (accounts.some((a) => a.email === cleanEmail)) throw new Error('email-exists')
    const recoveryCode = generateRecoveryCode()
    const account: Account = {
      id: uid(),
      email: cleanEmail,
      passwordHash: await sha256Hex(password),
      isAdmin: accounts.length === 0, // first account = admin
      createdAt: nowISO(),
      recoveryHash: await sha256Hex(recoveryCode),
      recoveryCreatedAt: nowISO(),
    }
    accounts.push(account)
    await saveAccounts(accounts)
    writeSession({ accountId: account.id, email: account.email, isAdmin: account.isAdmin, guest: false })
    await store.init(account.id)
    return { account, recoveryCode }
  },

  async login(email: string, password: string): Promise<Account> {
    const cleanEmail = email.trim().toLowerCase()
    const accounts = await loadAccounts()
    const account = accounts.find((a) => a.email === cleanEmail)
    if (!account) throw new Error('invalid-credentials')
    if ((await sha256Hex(password)) !== account.passwordHash) throw new Error('invalid-credentials')
    writeSession({ accountId: account.id, email: account.email, isAdmin: account.isAdmin, guest: false })
    await store.init(account.id)
    return account
  },

  /** Guest mode: starts EMPTY, local-only, wiped on logout/exit and after 24h. */
  async loginGuest(): Promise<Session> {
    await store.wipeGuestIfExpired()
    const session: Session = { accountId: GUEST_ID, email: null, isAdmin: false, guest: true }
    writeSession(session)
    await store.init(GUEST_ID)
    return session
  },

  async logout(): Promise<void> {
    const s = readSession()
    if (s?.guest) {
      await store.wipeAccount(GUEST_ID) // guest data wiped on exit
    }
    writeSession(null)
    await store.init(GUEST_ID)
  },

  /** Verify the recovery code → the caller may then reset the password. */
  async verifyRecoveryCode(email: string, code: string): Promise<boolean> {
    const cleanEmail = email.trim().toLowerCase()
    const accounts = await loadAccounts()
    const account = accounts.find((a) => a.email === cleanEmail)
    if (!account || !account.recoveryHash) return false
    const clean = code.trim().toUpperCase().replace(/[\s-]/g, '')
    return (await sha256Hex(clean)) === account.recoveryHash
  },

  async resetPasswordWithCode(email: string, code: string, newPassword: string): Promise<boolean> {
    if (newPassword.length < 8) throw new Error('weak-password')
    const ok = await this.verifyRecoveryCode(email, code)
    if (!ok) return false
    const cleanEmail = email.trim().toLowerCase()
    const accounts = await loadAccounts()
    const account = accounts.find((a) => a.email === cleanEmail)
    if (!account) return false
    account.passwordHash = await sha256Hex(newPassword)
    await saveAccounts(accounts)
    return true
  },

  /** Creating a new recovery code cancels the old one. Returns the code to show once. */
  async newRecoveryCode(accountId: string): Promise<string> {
    const accounts = await loadAccounts()
    const account = accounts.find((a) => a.id === accountId)
    if (!account) throw new Error('not-found')
    const code = generateRecoveryCode()
    account.recoveryHash = await sha256Hex(code)
    account.recoveryCreatedAt = nowISO()
    await saveAccounts(accounts)
    return code
  },

  /** Restore the previous session on load (guest session also restored, empty by design). */
  async restore(): Promise<Session> {
    const s = readSession()
    if (s) {
      await store.init(s.accountId)
      return s
    }
    return this.loginGuest()
  },
}
