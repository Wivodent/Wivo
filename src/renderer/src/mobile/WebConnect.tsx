/**
 * "Connect Wivo to your clinic" in the web app (RIGA-GO-LIVE.md B1.7;
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §4.4). Shown by mobile/main.tsx when
 * the build has no address of its own and neither `/connection` nor this
 * browser has a licence for this address.
 *
 * The licence is pasted (the owner's desktop shows it in Settings ->
 * Licence) or opened as a `.wivolicence` file, checked here with WebCrypto,
 * the clinic's name is shown, and only on "Connect" is it kept in this
 * browser and the page reloaded, now connected. It imports nothing that
 * builds a database client.
 */
import { useRef, useState } from 'react'
import { Loader2, KeyRound, FileUp, ArrowLeft, Building2 } from 'lucide-react'
import { MAX_LICENCE_TEXT_BYTES } from '@shared/license/token'
import type { ConnectRefusal } from '@shared/license/connect'
import { checkWebLicence, WEB_LICENCE_STORAGE_KEY, type WebLicenceCheck } from '../lib/webConnection'
import { hostOf, refusalText } from '../lib/connectClinic'
import wivoLogo from '../assets/Wivo Logo.png'
import { t } from '@/lib/i18n'

export function WebConnect({ refused = null }: { refused?: ConnectRefusal | null }) {
  const [text, setText] = useState('')
  const [ok, setOk] = useState<Extract<WebLicenceCheck, { ok: true }> | null>(null)
  const [error, setError] = useState<string | null>(refused ? refusalText(refused) : null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function check(raw: string) {
    setError(null); setBusy(true)
    try {
      const r = await checkWebLicence(raw, { origin: location.origin, subtle: globalThis.crypto?.subtle })
      if (r.ok) setOk(r)
      else setError(refusalText(r.reason))
    } catch {
      setError(t('connect.couldNotCheck'))
    } finally {
      setBusy(false)
    }
  }

  async function openFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_LICENCE_TEXT_BYTES) { setError(t('connect.refusedMalformed')); return }
    const content = await file.text()
    setText(content.trim())
    await check(content)
  }

  function connect() {
    if (!ok) return
    try {
      localStorage.setItem(WEB_LICENCE_STORAGE_KEY, ok.token)
    } catch {
      setError(t('connect.couldNotSave'))
      return
    }
    location.reload()
  }

  return (
    <div className="min-h-[100dvh] bg-nav-bg flex items-center justify-center p-4">
      <div className="bg-bg-card rounded-2xl shadow-panel p-6 w-full max-w-sm space-y-5">
        <div className="text-center space-y-2">
          <img src={wivoLogo} alt="Wivo" className="w-14 h-14 rounded-xl mx-auto" />
          <h1 className="text-lg font-bold text-ink">{t('connect.title')}</h1>
          <p className="text-sm text-ink-muted">{ok ? t('connect.confirmIntro') : t('connect.webIntro')}</p>
        </div>
        {ok ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-ink-faint/20 px-4 py-3 space-y-1">
              <p className="flex items-center gap-2 text-base font-semibold text-ink">
                <Building2 size={16} className="text-accent" /> {ok.name}
              </p>
              <p className="text-xs text-ink-faint break-all">{t('connect.server')}: {hostOf(ok.url)}</p>
            </div>
            {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <button type="button" onClick={connect} className="btn-primary w-full justify-center">
              {t('connect.confirm', { name: ok.name })}
            </button>
            <button type="button" onClick={() => { setOk(null); setError(null) }}
              className="flex items-center gap-1.5 mx-auto text-xs font-medium text-ink-muted">
              <ArrowLeft size={12} /> {t('connect.notThisClinic')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <input ref={fileInput} type="file" accept=".wivolicence,.txt,.json" className="hidden"
              onChange={e => { void openFile(e.target.files?.[0]); e.target.value = '' }} />
            <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}
              className="btn-ghost w-full justify-center border border-ink-faint/25 disabled:opacity-50">
              <FileUp size={14} /> {t('connect.openFile')}
            </button>
            <div>
              <label className="label" htmlFor="web-connect-licence">{t('connect.orPaste')}</label>
              <textarea id="web-connect-licence" value={text} onChange={e => setText(e.target.value)} rows={4}
                placeholder="WIVO1.…" className="input resize-none font-mono text-[11px]" spellCheck={false}
                autoCapitalize="none" autoCorrect="off" />
            </div>
            {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <button type="button" onClick={() => void check(text)} disabled={busy || !text.trim()} aria-busy={busy}
              className="btn-primary w-full justify-center disabled:opacity-50">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <><KeyRound size={14} /> {t('connect.check')}</>}
            </button>
            <p className="text-[11px] text-ink-faint leading-relaxed">{t('connect.webHelp')}</p>
          </div>
        )}
      </div>
    </div>
  )
}
