// CVEDR AI proxy — Cloudflare Worker (free tier).
// POST /api/ai-report — one AI step per request; the client orchestrates
// the 3-step chain (Gemini writes → Groq reviews → Gemini corrects) and
// saves progress after each step, resuming from the failed step.
// Secrets (GEMINI_API_KEY, GROQ_API_KEY) are Worker secrets — NEVER in this
// file or in the repo. See docs/SETUP-WORKER.md.
//
// Models (same as the n8n workflow, 2027-01-01):
//   write/correct: Gemini models/gemini-3.5-flash-lite (Google AI Studio, free)
//   review:        Groq   openai/gpt-oss-120b          (Groq console, free)
// Per-step timeout: 180s. The worker does NOT retry — the client retries
// once on timeout and resumes from the failed step.

export interface Env {
  GEMINI_API_KEY?: string
  GROQ_API_KEY?: string
  AI_MODEL_GEMINI?: string
  AI_MODEL_GROQ?: string
}

type AiStep = 'write' | 'review' | 'correct'

interface AiReportRequest {
  step: AiStep
  report?: unknown
  draft?: string
  review?: string
  lang?: string
}

const GEMINI_MODEL_DEFAULT = 'models/gemini-3.5-flash-lite'
const GROQ_MODEL_DEFAULT = 'openai/gpt-oss-120b'
const STEP_TIMEOUT_MS = 180_000
const EMPTY_SECTION = 'لا توجد بيانات مسجلة اليوم'

// GitHub Pages origin for the live site, plus local dev origins.
const ALLOWED_ORIGINS = ['https://civilmuseai7-commits.github.io']

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false
  if (ALLOWED_ORIGINS.includes(origin)) return true
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin')
  const headers: Record<string, string> = { Vary: 'Origin' }
  if (isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin as string
  }
  return headers
}

function json(
  request: Request,
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...corsHeaders(request),
      ...extraHeaders,
    },
  })
}

function isValidRequest(body: unknown): body is AiReportRequest {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  if (b.step !== 'write' && b.step !== 'review' && b.step !== 'correct') return false
  if (b.lang !== undefined && typeof b.lang !== 'string') return false
  if (b.step === 'write' && (typeof b.report !== 'object' || b.report === null)) return false
  if (b.step === 'review' && (typeof b.draft !== 'string' || b.draft.trim() === '')) return false
  if (b.step === 'correct' && (typeof b.draft !== 'string' || b.draft.trim() === '')) return false
  if (b.step === 'correct' && (typeof b.review !== 'string' || b.review.trim() === '')) return false
  return true
}

function neededSecret(step: AiStep): 'GEMINI_API_KEY' | 'GROQ_API_KEY' {
  return step === 'review' ? 'GROQ_API_KEY' : 'GEMINI_API_KEY'
}

// --- Prompts (same wording as the n8n workflow prompts) ---

function writePrompt(report: unknown, lang: string): string {
  return [
    'أنت مهندس مدني تكتب مسودة التقرير اليومي للموقع باللغة العربية.',
    'اكتب تقريراً يومياً واضحاً ومنظماً من بيانات التقرير التالية (JSON).',
    'استخدم فقط البيانات المعطاة؛ لا تخترع كميات أو تواريخ أو أسماء أو نتائج اختبارات.',
    'الأقسام المطلوبة بالترتيب: بيانات المشروع والتاريخ، الطقس، العمالة، المعدات، المواد المستلمة والمستهلكة، الأعمال المنفذة، المخطط مقابل المنفذ، التأخيرات، التعليمات وطلبات الاستفسار والزوار، الفحوصات والاختبارات، السلامة، خطة الغد، التوقيعات.',
    `أي قسم بلا بيانات اكتب فيه حرفياً: "${EMPTY_SECTION}".`,
    'اكتب التقرير بلغة المهندس الموقع المصري الواضحة، واذكر الوحدات كما وردت في البيانات.',
    'لا تكتب أي شهادة مطابقة لأي كود، ولا توقيعاً، ولا نتيجة اختبار غير واردة في البيانات.',
    `لغة واجهة المستخدم المطلوبة للتقرير: ${lang}.`,
    '',
    'بيانات التقرير:',
    typeof report === 'string' ? report : JSON.stringify(report, null, 2),
  ].join('\n')
}

function reviewPrompt(draft: string): string {
  return [
    'أنت مهندس مدني خبير تراجع مسودة تقرير يومي لموقع إنشاءات.',
    'راجع المسودة التالية من حيث: الاكتمال (هل كل الأقسام موجودة؟)، الدقة (هل الأرقام والتواريخ متسقة ولا تعارض بينها؟)، الاتساق (هل الكميات والنسب والوحدات منطقية؟)، والوضوح.',
    'لا تضف بيانات جديدة من عندك. اذكر كل ملاحظة برقم، مع القسم المعني والتصحيح المقترح.',
    'إذا كانت المسودة سليمة تماماً اكتب: "لا توجد ملاحظات".',
    '',
    'المسودة:',
    draft,
  ].join('\n')
}

function correctPrompt(draft: string, review: string): string {
  return [
    'أنت مهندس مدني تصحح مسودة تقرير يومي لموقع إنشاءات بناءً على ملاحظات المراجعة.',
    'طبق كل ملاحظات المراجعة التالية على المسودة بدقة، دون إضافة بيانات جديدة غير واردة في المسودة أو الملاحظات.',
    'إن كان في الملاحظات ما يتعارض مع بيانات المسودة، اعتمد بيانات المسودة الأصلية واذكر ذلك في سطر "ما تم تصحيحه" في نهاية التقرير.',
    `أي قسم بقي بلا بيانات اكتب فيه حرفياً: "${EMPTY_SECTION}".`,
    'أعد كتابة التقرير النهائي كاملاً، ثم أضف في النهاية قسماً قصيراً بعنوان "ما تم تصحيحه" يلخص التعديلات.',
    '',
    'المسودة:',
    draft,
    '',
    'ملاحظات المراجعة:',
    review,
  ].join('\n')
}

// --- Provider calls (one fetch per step) ---

function geminiModelName(env: Env): string {
  const raw = (env.AI_MODEL_GEMINI || GEMINI_MODEL_DEFAULT).trim()
  return raw.replace(/^models\//, '')
}

function groqModelName(env: Env): string {
  return (env.AI_MODEL_GROQ || GROQ_MODEL_DEFAULT).trim()
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function geminiText(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const candidates = (data as { candidates?: unknown }).candidates
  if (!Array.isArray(candidates) || candidates.length === 0) return null
  const parts = (candidates[0] as { content?: { parts?: { text?: string }[] } }).content?.parts
  if (!Array.isArray(parts)) return null
  const text = parts.map((p) => (typeof p.text === 'string' ? p.text : '')).join('')
  return text.trim() === '' ? null : text
}

function groqText(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const choices = (data as { choices?: unknown }).choices
  if (!Array.isArray(choices) || choices.length === 0) return null
  const content = (choices[0] as { message?: { content?: string } }).message?.content
  return typeof content === 'string' && content.trim() !== '' ? content : null
}

interface StepOutcome {
  ok: boolean
  text?: string
  error?: string
  reason?: string
  providerStatus?: number
}

async function runStep(
  body: AiReportRequest,
  env: Env,
): Promise<StepOutcome> {
  const lang = body.lang || 'ar'
  try {
    if (body.step === 'review') {
      const key = env.GROQ_API_KEY as string
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: groqModelName(env),
            temperature: 0.2,
            messages: [
              { role: 'system', content: 'أنت مهندس مدني خبير تراجع التقارير اليومية لمواقع الإنشاءات.' },
              { role: 'user', content: reviewPrompt(body.draft as string) },
            ],
          }),
        },
        STEP_TIMEOUT_MS,
      )
      if (!res.ok) return { ok: false, error: 'provider_error', reason: `groq_http_${res.status}`, providerStatus: res.status }
      const text = groqText(await res.json().catch(() => null))
      if (!text) return { ok: false, error: 'provider_error', reason: 'groq_empty_response' }
      return { ok: true, text }
    }

    // write + correct go through Gemini.
    const key = env.GEMINI_API_KEY as string
    const prompt =
      body.step === 'write'
        ? writePrompt(body.report, lang)
        : correctPrompt(body.draft as string, body.review as string)
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModelName(env)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Header auth (not a query param) so the key never lands in a URL/log.
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3 },
        }),
      },
      STEP_TIMEOUT_MS,
    )
    if (!res.ok) return { ok: false, error: 'provider_error', reason: `gemini_http_${res.status}`, providerStatus: res.status }
    const text = geminiText(await res.json().catch(() => null))
    if (!text) return { ok: false, error: 'provider_error', reason: 'gemini_empty_response' }
    return { ok: true, text }
  } catch (err) {
    const name = (err as { name?: string })?.name
    if (name === 'AbortError' || name === 'TimeoutError') {
      return { ok: false, error: 'timeout', reason: 'timeout_after_180s' }
    }
    return { ok: false, error: 'provider_error', reason: 'fetch_failed' }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const started = Date.now()
    const url = new URL(request.url)

    // CORS preflight.
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders(request),
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'content-type, authorization',
          'Access-Control-Max-Age': '86400',
        },
      })
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      // Never leak key values — booleans only.
      return json(request, {
        ok: true,
        service: 'cvedr-ai',
        configured: {
          gemini: Boolean(env.GEMINI_API_KEY),
          groq: Boolean(env.GROQ_API_KEY),
        },
      })
    }

    if (request.method !== 'POST' || url.pathname !== '/api/ai-report') {
      return json(
        request,
        { ok: false, error: 'not_found', message: 'Use POST /api/ai-report', durationMs: Date.now() - started },
        404,
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json(
        request,
        { ok: false, error: 'invalid_json', reason: 'body_not_json', durationMs: Date.now() - started },
        400,
      )
    }

    if (!isValidRequest(body)) {
      return json(
        request,
        {
          ok: false,
          error: 'invalid_request',
          reason: 'bad_request_shape',
          message:
            'Expected { step: "write" | "review" | "correct", report? (write), draft? (review/correct), review? (correct), lang? }.',
          durationMs: Date.now() - started,
        },
        400,
      )
    }

    const secret = neededSecret(body.step)
    const key = secret === 'GROQ_API_KEY' ? env.GROQ_API_KEY : env.GEMINI_API_KEY
    if (!key) {
      return json(
        request,
        {
          ok: false,
          error: 'not_configured',
          step: body.step,
          missing: [secret],
          message: `AI is not configured: Worker secret ${secret} is missing. Set it with: npx wrangler secret put ${secret}`,
          durationMs: Date.now() - started,
        },
        503,
      )
    }

    const outcome = await runStep(body, env)
    const durationMs = Date.now() - started
    if (!outcome.ok) {
      const status = outcome.error === 'timeout' ? 504 : 502
      return json(
        request,
        {
          ok: false,
          error: outcome.error,
          step: body.step,
          reason: outcome.reason,
          durationMs,
        },
        status,
      )
    }

    return json(request, { ok: true, step: body.step, text: outcome.text, durationMs })
  },
}
