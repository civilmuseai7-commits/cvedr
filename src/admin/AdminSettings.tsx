// CVEDR — Admin settings UI (admin-only).
// Self-contained: receives settings + onSave via props, owns no app data.
// API keys are password inputs: the full key is NEVER displayed. When a key
// is already saved, only its masked ending (… + last 4 chars) is shown.
// Keys are stored by the parent (Supabase settings row or localStorage),
// never written to any file. No real keys in this code.

import { useState } from 'react'
import type { AiConnectionSettings, AiSendMode } from './aiClient.ts'

export interface AdminSettingsData extends AiConnectionSettings {
  /** Full Gemini key value (held in memory only; never rendered as text). */
  geminiKey: string
  /** Full Groq key value (held in memory only; never rendered as text). */
  groqKey: string
}

export interface AdminSettingsProps {
  settings: AdminSettingsData
  onSave: (settings: AdminSettingsData) => void
  lang?: 'ar' | 'en' | 'es' | 'fr' | 'hi'
}

/** Show only the masked ending of a key, e.g. "…A-kg". Never the full key. */
export function maskKey(key: string): string {
  if (!key) return ''
  const tail = key.slice(-4)
  return `…${tail}`
}

const STR: Record<
  NonNullable<AdminSettingsProps['lang']>,
  Record<string, string>
> = {
  ar: {
    title: 'إعدادات المسؤول — الذكاء الاصطناعي',
    adminOnly: 'هذه الإعدادات للمسؤول فقط. المفاتيح لا تظهر أبداً كاملة ولا تُحفظ في أي ملف.',
    sendMode: 'طريقة إرسال التقرير للذكاء الاصطناعي',
    direct: 'مباشر (الأساس)',
    directHelp: 'يرسل التقرير إلى Cloudflare Worker: Gemini يكتب، ثم Groq يراجع، ثم Gemini يصحح. المفاتيح محفوظة كأسرار في Worker ولا تظهر في المتصفح.',
    n8n: 'n8n (احتياطي)',
    n8nHelp: 'يرسل التقرير إلى Webhook في n8n. احتياطي فقط — تجربة n8n المجانية تنتهي حوالي 2027-01-14.',
    workerUrl: 'رابط الـ Worker',
    workerUrlPh: 'https://cvedr-ai.<subdomain>.workers.dev',
    webhookUrl: 'رابط Webhook في n8n',
    webhookUrlPh: 'https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2',
    geminiKey: 'مفتاح Gemini (Google AI Studio — مجاني)',
    groqKey: 'مفتاح Groq (مجاني)',
    keySaved: 'محفوظ، ينتهي بـ',
    keyEmpty: 'غير مضبوط',
    keyPlaceholder: 'الصق المفتاح هنا (لن يظهر كاملاً أبداً)',
    keyChange: 'تغيير',
    keyClear: 'مسح',
    keyHelp: 'المفتاح يُحفظ في صف الإعدادات (Supabase) أو في هذا الجهاز فقط، ولا يُعرض كاملاً لأحد.',
    save: 'حفظ الإعدادات',
    saved: 'تم الحفظ.',
  },
  en: {
    title: 'Admin settings — AI',
    adminOnly: 'Admin only. Keys are never shown in full and never saved to any file.',
    sendMode: 'How reports are sent to AI',
    direct: 'Direct (primary)',
    directHelp: 'Sends the report to the Cloudflare Worker: Gemini writes, Groq reviews, Gemini corrects. Keys are stored as Worker secrets and never appear in the browser.',
    n8n: 'n8n (fallback)',
    n8nHelp: 'Sends the report to the n8n webhook. Fallback only — the n8n free trial ends around 2027-01-14.',
    workerUrl: 'Worker URL',
    workerUrlPh: 'https://cvedr-ai.<subdomain>.workers.dev',
    webhookUrl: 'n8n webhook URL',
    webhookUrlPh: 'https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2',
    geminiKey: 'Gemini key (Google AI Studio — free)',
    groqKey: 'Groq key (free)',
    keySaved: 'Saved, ends with',
    keyEmpty: 'Not set',
    keyPlaceholder: 'Paste the key here (never shown in full)',
    keyChange: 'Change',
    keyClear: 'Clear',
    keyHelp: 'The key is stored only in the settings row (Supabase) or on this device, and is never shown in full to anyone.',
    save: 'Save settings',
    saved: 'Saved.',
  },
  es: {
    title: 'Ajustes del administrador — IA',
    adminOnly: 'Solo para el administrador. Las claves nunca se muestran completas ni se guardan en ningún archivo.',
    sendMode: 'Cómo se envían los informes a la IA',
    direct: 'Directo (principal)',
    directHelp: 'Envía el informe al Cloudflare Worker: Gemini escribe, Groq revisa, Gemini corrige. Las claves se guardan como secretos del Worker y nunca aparecen en el navegador.',
    n8n: 'n8n (respaldo)',
    n8nHelp: 'Envía el informe al webhook de n8n. Solo como respaldo: la prueba gratuita de n8n termina alrededor del 2027-01-14.',
    workerUrl: 'URL del Worker',
    workerUrlPh: 'https://cvedr-ai.<subdomain>.workers.dev',
    webhookUrl: 'URL del webhook de n8n',
    webhookUrlPh: 'https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2',
    geminiKey: 'Clave de Gemini (Google AI Studio — gratis)',
    groqKey: 'Clave de Groq (gratis)',
    keySaved: 'Guardada, termina en',
    keyEmpty: 'No configurada',
    keyPlaceholder: 'Pegue la clave aquí (nunca se muestra completa)',
    keyChange: 'Cambiar',
    keyClear: 'Borrar',
    keyHelp: 'La clave solo se guarda en la fila de ajustes (Supabase) o en este dispositivo, y nunca se muestra completa.',
    save: 'Guardar ajustes',
    saved: 'Guardado.',
  },
  fr: {
    title: 'Paramètres admin — IA',
    adminOnly: 'Admin uniquement. Les clés ne sont jamais affichées en entier ni enregistrées dans un fichier.',
    sendMode: 'Envoi des rapports vers l’IA',
    direct: 'Direct (principal)',
    directHelp: 'Envoie le rapport au Cloudflare Worker : Gemini rédige, Groq relit, Gemini corrige. Les clés sont stockées comme secrets du Worker et n’apparaissent jamais dans le navigateur.',
    n8n: 'n8n (secours)',
    n8nHelp: 'Envoie le rapport au webhook n8n. Secours uniquement — l’essai gratuit n8n se termine vers le 2027-01-14.',
    workerUrl: 'URL du Worker',
    workerUrlPh: 'https://cvedr-ai.<subdomain>.workers.dev',
    webhookUrl: 'URL du webhook n8n',
    webhookUrlPh: 'https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2',
    geminiKey: 'Clé Gemini (Google AI Studio — gratuit)',
    groqKey: 'Clé Groq (gratuite)',
    keySaved: 'Enregistrée, se termine par',
    keyEmpty: 'Non définie',
    keyPlaceholder: 'Collez la clé ici (jamais affichée en entier)',
    keyChange: 'Modifier',
    keyClear: 'Effacer',
    keyHelp: 'La clé est stockée uniquement dans la ligne de paramètres (Supabase) ou sur cet appareil, et n’est jamais affichée en entier.',
    save: 'Enregistrer',
    saved: 'Enregistré.',
  },
  hi: {
    title: 'एडमिन सेटिंग्स — AI',
    adminOnly: 'केवल एडमिन के लिए। कुंजियाँ कभी पूरी नहीं दिखाई जातीं और किसी फ़ाइल में सहेजी नहीं जातीं।',
    sendMode: 'रिपोर्ट AI को कैसे भेजी जाए',
    direct: 'सीधा (मुख्य)',
    directHelp: 'रिपोर्ट Cloudflare Worker को भेजता है: Gemini लिखता है, Groq समीक्षा करता है, Gemini सुधारता है। कुंजियाँ Worker secrets के रूप में रहती हैं और ब्राउज़र में कभी नहीं दिखतीं।',
    n8n: 'n8n (बैकअप)',
    n8nHelp: 'रिपोर्ट n8n webhook को भेजता है। केवल बैकअप — n8n निःशुल्क परीक्षण लगभग 2027-01-14 को समाप्त होता है।',
    workerUrl: 'Worker URL',
    workerUrlPh: 'https://cvedr-ai.<subdomain>.workers.dev',
    webhookUrl: 'n8n webhook URL',
    webhookUrlPh: 'https://cvedr.app.n8n.cloud/webhook/cvedr-api-9f3k7d2',
    geminiKey: 'Gemini कुंजी (Google AI Studio — निःशुल्क)',
    groqKey: 'Groq कुंजी (निःशुल्क)',
    keySaved: 'सहेजी गई, अंत में',
    keyEmpty: 'सेट नहीं है',
    keyPlaceholder: 'कुंजी यहाँ चिपकाएँ (कभी पूरी नहीं दिखेगी)',
    keyChange: 'बदलें',
    keyClear: 'हटाएँ',
    keyHelp: 'कुंजी केवल सेटिंग्स पंक्ति (Supabase) या इस डिवाइस में सहेजी जाती है, और कभी पूरी नहीं दिखाई जाती।',
    save: 'सेटिंग्स सहेजें',
    saved: 'सहेजा गया।',
  },
}

export default function AdminSettings({ settings, onSave, lang = 'ar' }: AdminSettingsProps) {
  const t = STR[lang]
  const [mode, setMode] = useState<AiSendMode>(settings.aiSendMode)
  const [workerUrl, setWorkerUrl] = useState(settings.workerUrl)
  const [n8nWebhookUrl, setN8nWebhookUrl] = useState(settings.n8nWebhookUrl)
  // Keys: keep the saved value in state (never rendered as text). Editing
  // starts from empty so the old value is never placed in an input.
  const [geminiKey, setGeminiKey] = useState(settings.geminiKey)
  const [groqKey, setGroqKey] = useState(settings.groqKey)
  const [editingGemini, setEditingGemini] = useState(settings.geminiKey === '')
  const [editingGroq, setEditingGroq] = useState(settings.groqKey === '')
  const [geminiDraft, setGeminiDraft] = useState('')
  const [groqDraft, setGroqDraft] = useState('')
  const [savedMsg, setSavedMsg] = useState(false)

  const fieldStyle: React.CSSProperties = {
    width: '100%',
    font: 'inherit',
    padding: '0.5rem',
    borderRadius: 6,
    border: '1px solid var(--border, #ccc)',
    boxSizing: 'border-box',
  }

  function save() {
    onSave({
      aiSendMode: mode,
      workerUrl: workerUrl.trim(),
      n8nWebhookUrl: n8nWebhookUrl.trim(),
      geminiKey: editingGemini ? geminiDraft.trim() : geminiKey,
      groqKey: editingGroq ? groqDraft.trim() : groqKey,
    })
    if (editingGemini) {
      setGeminiKey(geminiDraft.trim())
      setEditingGemini(false)
      setGeminiDraft('')
    }
    if (editingGroq) {
      setGroqKey(groqDraft.trim())
      setEditingGroq(false)
      setGroqDraft('')
    }
    setSavedMsg(true)
  }

  function keyRow(
    label: string,
    savedValue: string,
    editing: boolean,
    draft: string,
    setDraft: (v: string) => void,
    startEdit: () => void,
    clear: () => void,
  ) {
    return (
      <div style={{ marginBottom: '1rem' }}>
        <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.25rem' }}>{label}</label>
        {editing ? (
          <input
            type="password"
            value={draft}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.keyPlaceholder}
            style={fieldStyle}
            aria-label={label}
          />
        ) : (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              {savedValue ? `${t.keySaved} ${maskKey(savedValue)}` : t.keyEmpty}
            </span>
            <button type="button" className="gold" onClick={startEdit}>{t.keyChange}</button>
            {savedValue !== '' && (
              <button type="button" onClick={clear}>{t.keyClear}</button>
            )}
          </div>
        )}
        <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>{t.keyHelp}</p>
      </div>
    )
  }

  return (
    <section className="card">
      <h2>{t.title}</h2>
      <p style={{ color: 'var(--muted)' }}>{t.adminOnly}</p>

      <fieldset style={{ border: '1px solid var(--border, #ccc)', borderRadius: 8, marginBottom: '1rem' }}>
        <legend style={{ fontWeight: 700 }}>{t.sendMode}</legend>
        <label style={{ display: 'block', marginBottom: '0.5rem' }}>
          <input
            type="radio"
            name="aiSendMode"
            checked={mode === 'direct'}
            onChange={() => setMode('direct')}
          />{' '}
          {t.direct}
          <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--muted)' }}>{t.directHelp}</span>
        </label>
        <label style={{ display: 'block' }}>
          <input
            type="radio"
            name="aiSendMode"
            checked={mode === 'n8n'}
            onChange={() => setMode('n8n')}
          />{' '}
          {t.n8n}
          <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--muted)' }}>{t.n8nHelp}</span>
        </label>
      </fieldset>

      <div style={{ marginBottom: '1rem' }}>
        <label htmlFor="cvedr-worker-url" style={{ display: 'block', fontWeight: 700, marginBottom: '0.25rem' }}>
          {t.workerUrl}
        </label>
        <input
          id="cvedr-worker-url"
          type="url"
          dir="ltr"
          value={workerUrl}
          onChange={(e) => setWorkerUrl(e.target.value)}
          placeholder={t.workerUrlPh}
          style={fieldStyle}
        />
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <label htmlFor="cvedr-n8n-url" style={{ display: 'block', fontWeight: 700, marginBottom: '0.25rem' }}>
          {t.webhookUrl}
        </label>
        <input
          id="cvedr-n8n-url"
          type="url"
          dir="ltr"
          value={n8nWebhookUrl}
          onChange={(e) => setN8nWebhookUrl(e.target.value)}
          placeholder={t.webhookUrlPh}
          style={fieldStyle}
        />
      </div>

      {keyRow(t.geminiKey, geminiKey, editingGemini, geminiDraft, setGeminiDraft, () => {
        setGeminiDraft('')
        setEditingGemini(true)
      }, () => {
        setGeminiKey('')
        setGeminiDraft('')
        setEditingGemini(true)
      })}
      {keyRow(t.groqKey, groqKey, editingGroq, groqDraft, setGroqDraft, () => {
        setGroqDraft('')
        setEditingGroq(true)
      }, () => {
        setGroqKey('')
        setGroqDraft('')
        setEditingGroq(true)
      })}

      <button type="button" className="primary" onClick={save}>{t.save}</button>
      {savedMsg && <p role="status" style={{ color: 'var(--muted)' }}>{t.saved}</p>}
    </section>
  )
}
