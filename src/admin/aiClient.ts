// CVEDR — client-side AI orchestration (admin-only).
//
// Direct mode (default): calls the Cloudflare Worker step by step
//   write (Gemini) → review (Groq) → correct (Gemini),
// saving progress after each step via onProgress, waiting 180s per step,
// with ONE automatic retry on timeout, resuming from the failed step
// without re-calling successful steps. Pass `resume` with a saved draft /
// review to continue a chain that stopped mid-way.
// n8n mode (fallback): POSTs the report once to the n8n webhook URL
// (webhook path cvedr-api-9f3k7d2). n8n trial ends ~2027-01-14.
// No API keys live here — the Worker holds them as secrets.

export type AiSendMode = 'direct' | 'n8n'

export interface AiConnectionSettings {
  /** 'direct' = Cloudflare Worker, 'n8n' = n8n webhook fallback. */
  aiSendMode: AiSendMode
  /** Worker base URL, e.g. https://cvedr-ai.<subdomain>.workers.dev */
  workerUrl: string
  /** n8n webhook URL, e.g. https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2 */
  n8nWebhookUrl: string
}

export type AiStepName = 'write' | 'review' | 'correct'

export interface AiStepProgress {
  step: AiStepName
  status: 'started' | 'done' | 'failed'
  /** Text produced by this step (draft / review / corrected report). */
  text?: string
  reason?: string
  durationMs: number
  attempts: number
}

export interface AiResumeState {
  draft?: string
  review?: string
}

export type AiResult =
  | {
      ok: true
      /** Final corrected report text (direct mode) or the n8n response text. */
      text: string
      via: AiSendMode
      draft: string
      review: string
      durationMs: number
    }
  | {
      ok: false
      step: AiStepName | 'n8n'
      reason: string
      durationMs: number
      attempts: number
    }

export const AI_STEP_TIMEOUT_MS = 180_000

function workerEndpoint(settings: AiConnectionSettings): string {
  return settings.workerUrl.replace(/\/+$/, '') + '/api/ai-report'
}

interface WorkerReply {
  ok?: boolean
  text?: string
  error?: string
  reason?: string
}

async function postJsonWithTimeout(
  url: string,
  body: unknown,
  timeoutMs: number,
): Promise<{ status: number; json: WorkerReply | null; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    let parsed: WorkerReply | null = null
    try {
      parsed = JSON.parse(text) as WorkerReply
    } catch {
      parsed = null
    }
    return { status: res.status, json: parsed, text }
  } finally {
    clearTimeout(timer)
  }
}

function isTimeoutError(err: unknown): boolean {
  const name = (err as { name?: string })?.name
  return name === 'AbortError' || name === 'TimeoutError'
}

async function callWorkerStep(
  settings: AiConnectionSettings,
  step: AiStepName,
  payload: Record<string, unknown>,
  onProgress: (p: AiStepProgress) => void,
): Promise<{ text: string; durationMs: number; attempts: number } | { error: string; durationMs: number; attempts: number }> {
  const started = Date.now()
  let attempts = 0
  let lastReason = 'fetch_failed'
  while (attempts < 2) {
    attempts += 1
    if (attempts === 1) {
      onProgress({ step, status: 'started', durationMs: 0, attempts })
    }
    try {
      const res = await postJsonWithTimeout(workerEndpoint(settings), { step, ...payload }, AI_STEP_TIMEOUT_MS)
      const durationMs = Date.now() - started
      if (res.status === 200 && res.json?.ok && typeof res.json.text === 'string') {
        onProgress({ step, status: 'done', text: res.json.text, durationMs, attempts })
        return { text: res.json.text, durationMs, attempts }
      }
      lastReason = res.json?.error
        ? `${res.json.error}${res.json.reason ? `:${res.json.reason}` : ''}`
        : `http_${res.status}`
      // Only a timeout is retried; a 400/503/502 from the Worker is final.
      onProgress({ step, status: 'failed', reason: lastReason, durationMs, attempts })
      return { error: lastReason, durationMs, attempts }
    } catch (err) {
      const durationMs = Date.now() - started
      if (isTimeoutError(err)) {
        lastReason = 'timeout_after_180s'
        if (attempts < 2) {
          // One automatic retry on timeout, same step.
          continue
        }
        onProgress({ step, status: 'failed', reason: lastReason, durationMs, attempts })
        return { error: lastReason, durationMs, attempts }
      }
      lastReason = 'fetch_failed'
      onProgress({ step, status: 'failed', reason: lastReason, durationMs, attempts })
      return { error: lastReason, durationMs, attempts }
    }
  }
  return { error: lastReason, durationMs: Date.now() - started, attempts }
}

async function sendViaN8n(
  report: Record<string, unknown>,
  settings: AiConnectionSettings,
): Promise<AiResult> {
  const started = Date.now()
  if (!settings.n8nWebhookUrl) {
    return { ok: false, step: 'n8n', reason: 'n8n_webhook_url_missing', durationMs: 0, attempts: 0 }
  }
  let attempts = 0
  let lastReason = 'fetch_failed'
  while (attempts < 2) {
    attempts += 1
    try {
      const res = await postJsonWithTimeout(settings.n8nWebhookUrl, report, AI_STEP_TIMEOUT_MS)
      const durationMs = Date.now() - started
      if (res.status >= 200 && res.status < 300) {
        return { ok: true, text: res.text, via: 'n8n', draft: '', review: '', durationMs }
      }
      lastReason = `http_${res.status}`
      return { ok: false, step: 'n8n', reason: lastReason, durationMs, attempts }
    } catch (err) {
      const durationMs = Date.now() - started
      if (isTimeoutError(err) && attempts < 2) {
        lastReason = 'timeout_after_180s'
        continue
      }
      lastReason = isTimeoutError(err) ? 'timeout_after_180s' : 'fetch_failed'
      return { ok: false, step: 'n8n', reason: lastReason, durationMs, attempts }
    }
  }
  return { ok: false, step: 'n8n', reason: lastReason, durationMs: Date.now() - started, attempts }
}

/**
 * Send a daily report through the AI chain.
 * @param report structured report data (same keys the n8n workflow expects)
 * @param settings connection settings (mode + URLs)
 * @param onProgress called after every step so the caller can save progress
 * @param resume previously saved draft/review to resume from the failed step
 */
export async function sendReportToAI(
  report: Record<string, unknown>,
  settings: AiConnectionSettings,
  onProgress: (p: AiStepProgress) => void,
  resume?: AiResumeState,
): Promise<AiResult> {
  const started = Date.now()

  if (settings.aiSendMode === 'n8n') {
    return sendViaN8n(report, settings)
  }

  if (!settings.workerUrl) {
    return { ok: false, step: 'write', reason: 'worker_url_missing', durationMs: 0, attempts: 0 }
  }

  // Step 1 — Gemini writes the draft (skip if resuming with a saved draft).
  let draft = resume?.draft ?? ''
  if (!draft) {
    const wrote = await callWorkerStep(settings, 'write', { report, lang: (report.lang as string) || 'ar' }, onProgress)
    if ('error' in wrote) {
      return { ok: false, step: 'write', reason: wrote.error, durationMs: Date.now() - started, attempts: wrote.attempts }
    }
    draft = wrote.text
  }

  // Step 2 — Groq reviews the draft (skip if resuming with a saved review).
  let review = resume?.review ?? ''
  if (!review) {
    const reviewed = await callWorkerStep(settings, 'review', { draft }, onProgress)
    if ('error' in reviewed) {
      return { ok: false, step: 'review', reason: reviewed.error, durationMs: Date.now() - started, attempts: reviewed.attempts }
    }
    review = reviewed.text
  }

  // Step 3 — Gemini corrects the draft using the review.
  const corrected = await callWorkerStep(settings, 'correct', { draft, review }, onProgress)
  if ('error' in corrected) {
    return { ok: false, step: 'correct', reason: corrected.error, durationMs: Date.now() - started, attempts: corrected.attempts }
  }

  return { ok: true, text: corrected.text, via: 'direct', draft, review, durationMs: Date.now() - started }
}
