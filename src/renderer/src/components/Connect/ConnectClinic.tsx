/**
 * "Connect Wivo to your clinic": the desktop's first start (RIGA-GO-LIVE.md
 * B1.4; docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2, §4.2).
 *
 * Shown instead of the app when the build has no address of its own and no
 * licence names one (main.tsx, lib/connectClinic showConnectScreen). Nothing
 * has been sent to any Supabase host at this point, and nothing is until the
 * licence is installed: the person opens the licence file (or Wivo was
 * opened with it, a `.wivolicence` file) or pastes it, the main process
 * checks its signature, the screen shows the clinic's name and asks, and
 * only then is the licence saved and the app reloaded, now connected.
 *
 * The owner claim (§6.5) comes after this screen: lib/connectClinic
 * afterConnect marks the licence's organisation, and the sign-in screen
 * asks the clinic whether it still has no owner (components/Auth/OwnerClaim).
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2, KeyRound, FileUp, ArrowLeft, Building2 } from 'lucide-react'
import { MAX_LICENCE_TEXT_BYTES, extractLicenceToken } from '@shared/license/token'
import type { LicencePreview } from '@shared/license/connect'
import { afterConnect, hostOf, previewFromBridge, refusalText } from '../../lib/connectClinic'
import wivoLogo from '../../assets/Wivo Logo.png'
import { t, lang, setLang, LANGUAGES } from '@/lib/i18n'

export interface ConnectBridge {
  licencePreview?: (token: string) => Promise<unknown>
  licenseInstall?: (token: string) => Promise<unknown>
  licenceFile?: () => Promise<string | null>
  onLicenceFile?: (cb: (token: string) => void) => () => void
}

const desktopBridge = (): ConnectBridge => (window as unknown as { wivo?: ConnectBridge }).wivo ?? {}

export function ConnectClinic({
  bridge = desktopBridge(),
  refused = null,
  reload = () => window.location.reload(),
}: {
  bridge?: ConnectBridge
  /** Why the licence installed now cannot be used (it names a refused project), if that is why this shows. */
  refused?: string | null
  reload?: () => void
}) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<Extract<LicencePreview, { ok: true }> | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(refused)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function check(raw: string) {
    setError(null)
    const found = extractLicenceToken(raw)
    if (!found) { setError(t('connect.refusedMalformed')); return }
    if (!bridge.licencePreview) { setError(t('connect.refusedNotEnforced')); return }
    setBusy(true)
    try {
      const p = previewFromBridge(await bridge.licencePreview(found))
      if (p.ok) { setPreview(p); setToken(found) } else setError(refusalText(p.reason))
    } catch {
      setError(t('connect.couldNotCheck'))
    } finally {
      setBusy(false)
    }
  }

  // A .wivolicence file Wivo was opened with, now or while this screen is open.
  useEffect(() => {
    let live = true
    void bridge.licenceFile?.().then(found => {
      if (live && found) { setText(found); void check(found) }
    }).catch(() => {})
    const off = bridge.onLicenceFile?.(found => { setText(found); void check(found) })
    return () => { live = false; off?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function openFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_LICENCE_TEXT_BYTES) { setError(t('connect.refusedMalformed')); return }
    const content = await file.text()
    setText(content.trim())
    await check(content)
  }

  async function connect() {
    if (!token || !bridge.licenseInstall) return
    setBusy(true); setError(null)
    try {
      const status = await bridge.licenseInstall(token) as { state?: string } | null
      if (!status || status.state === 'invalid' || status.state === 'missing') {
        setError(t('connect.couldNotSave'))
        setBusy(false)
        return
      }
      // Either way the app reloads, connected: to the sign-in, or (a clinic with no owner
      // yet, §6.5) to "Create the owner account" (lib/connectClinic afterConnect).
      afterConnect(preview?.org ?? null)
      reload()
    } catch {
      setError(t('connect.couldNotSave'))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-nav-bg flex items-center justify-center p-4">
      <div className="relative bg-bg-card rounded-2xl shadow-panel p-8 w-full max-w-md space-y-6">
        <div className="absolute right-3 top-3 flex gap-1">
          {LANGUAGES.map(l => (
            <button key={l.key} type="button" onClick={() => setLang(l.key)} aria-pressed={lang === l.key}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                lang === l.key ? 'bg-accent/10 text-accent' : 'text-ink-faint hover:text-ink'}`}>
              {l.label}
            </button>
          ))}
        </div>
        <div className="text-center space-y-2">
          <img src={wivoLogo} alt="Wivo" className="w-16 h-16 rounded-xl mx-auto" />
          <h1 className="text-xl font-bold text-ink">{t('connect.title')}</h1>
          <p className="text-sm text-ink-muted">{preview ? t('connect.confirmIntro') : t('connect.intro')}</p>
        </div>

        {preview ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-ink-faint/20 bg-bg-sidebar/40 px-4 py-3 space-y-2">
              <p className="flex items-center gap-2 text-base font-semibold text-ink">
                <Building2 size={16} className="text-accent" /> {preview.name}
              </p>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-faint">{t('connect.server')}</dt>
                  <dd className="text-ink font-medium break-all text-right">{hostOf(preview.url)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-faint">{t('connect.validUntil')}</dt>
                  <dd className="text-ink font-medium">{preview.exp}</dd>
                </div>
              </dl>
            </div>
            <p className="text-[11px] text-ink-faint leading-relaxed">{t('connect.confirmHelp')}</p>
            {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <button type="button" onClick={() => void connect()} disabled={busy} aria-busy={busy}
              className="btn-primary w-full justify-center disabled:opacity-50">
              {busy ? <Loader2 size={16} className="animate-spin" /> : t('connect.confirm', { name: preview.name })}
            </button>
            <button type="button" onClick={() => { setPreview(null); setToken(null); setError(null) }} disabled={busy}
              className="flex items-center gap-1.5 mx-auto text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50">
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
              <label className="label" htmlFor="connect-licence">{t('connect.orPaste')}</label>
              <textarea id="connect-licence" value={text} onChange={e => setText(e.target.value)} rows={4}
                placeholder="WIVO1.…" className="input resize-none font-mono text-[11px]" spellCheck={false} />
            </div>
            {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <button type="button" onClick={() => void check(text)} disabled={busy || !text.trim()} aria-busy={busy}
              className="btn-primary w-full justify-center disabled:opacity-50">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <><KeyRound size={14} /> {t('connect.check')}</>}
            </button>
            <p className="text-[11px] text-ink-faint leading-relaxed">{t('connect.help')}</p>
          </div>
        )}
      </div>
    </div>
  )
}
