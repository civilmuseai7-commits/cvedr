// "المحفوظ على هذا الجهاز" panel + sync badge.
// Shows every stuck item with its reason and the server message, with Retry
// and Delete buttons. A rejected item is shown once — it never repeats the
// notice and never blocks other items.
import { useEffect, useState } from 'react'
import type { Dict } from '../i18n/index.ts'
import {
  deleteQueuedItem, getOutbox, onSyncChange, retryItem, type QueuedItem,
} from '../data/sync.ts'

interface Props {
  t: Dict
  accountId: string
  open: boolean
  onClose: () => void
}

export default function SyncPanel({ t, accountId, open, onClose }: Props) {
  const [items, setItems] = useState<QueuedItem[]>([])

  useEffect(() => {
    if (!open) return
    let alive = true
    void getOutbox(accountId).then((list) => { if (alive) setItems(list) })
    const off = onSyncChange(() => {
      void getOutbox(accountId).then((list) => { if (alive) setItems(list) })
    })
    return () => { alive = false; off() }
  }, [open, accountId])

  if (!open) return null

  return (
    <div
      role="dialog" aria-modal="true" aria-label={t.syncPanelTitle}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(8,20,38,0.55)',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="card" style={{ width: '100%', maxWidth: 560, maxHeight: '80vh', overflow: 'auto', margin: 0, borderRadius: '16px 16px 0 0' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>{t.syncPanelTitle}</h2>
          <button type="button" onClick={onClose} aria-label={t.close}>✕</button>
        </div>
        {items.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>{t.syncPanelEmpty}</p>
        ) : (
          items.map((item) => (
            <div key={item.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginTop: '0.75rem' }}>
              <p style={{ margin: '0 0 0.25rem', fontWeight: 700 }}>
                {item.collection} — {item.recordId}
              </p>
              <p style={{ margin: '0 0 0.25rem' }}>
                <strong>{t.syncReason}:</strong> {item.state === 'rejected' ? t.syncRejected : t.syncQueued}
                {item.reason ? ` (${item.reason})` : ''}
              </p>
              {item.serverMessage && (
                <p style={{ margin: '0 0 0.5rem', color: 'var(--danger)' }}>
                  <strong>{t.syncServerMsg}:</strong> {item.serverMessage}
                </p>
              )}
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button" className="primary"
                  onClick={() => { void retryItem(accountId, item.id).then(() => getOutbox(accountId).then(setItems)) }}
                >
                  {t.syncRetry}
                </button>
                <button
                  type="button"
                  onClick={() => { void deleteQueuedItem(accountId, item.id).then(() => getOutbox(accountId).then(setItems)) }}
                >
                  {t.syncDeleteItem}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

/** Small badge shown in the header; opens the panel on tap. */
export function SyncBadge({ t, accountId, onOpen }: { t: Dict; accountId: string; onOpen: () => void }) {
  const [count, setCount] = useState(0)
  const [hasRejected, setHasRejected] = useState(false)

  useEffect(() => {
    let alive = true
    const refresh = () => {
      void getOutbox(accountId).then((list) => {
        if (!alive) return
        setCount(list.length)
        setHasRejected(list.some((i) => i.state === 'rejected'))
      })
    }
    refresh()
    const off = onSyncChange(refresh)
    return () => { alive = false; off() }
  }, [accountId])

  const label = count === 0
    ? t.syncSynced
    : hasRejected
      ? `${t.syncRejected} (${count})`
      : `${t.syncPending} (${count})`

  return (
    <button
      type="button"
      onClick={onOpen}
      title={t.syncTapToView}
      aria-label={t.syncPanelTitle}
      style={{
        background: count === 0 ? 'transparent' : 'var(--gold)',
        color: count === 0 ? 'var(--foreground)' : 'var(--brand-foreground)',
        border: '1px solid var(--gold)',
        fontWeight: 700,
        padding: '0.3rem 0.75rem',
      }}
    >
      {count > 0 ? '● ' : '○ '}{label}
    </button>
  )
}
