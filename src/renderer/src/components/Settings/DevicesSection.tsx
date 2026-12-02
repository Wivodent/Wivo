/**
 * Settings -> Devices (sql/169, docs/PLAN-SELF-SERVE-ONBOARDING.md 5.6): every
 * Wivo installation of the clinic, desktop and phone, newest seen first, with
 * its version, build, where a desktop takes its updates from, and when it was
 * first and last seen. The owner and admins only; they can name a device and
 * remove one. The list is in the clinic's own database; Wivo cannot read it.
 *
 * A table on a wide screen, cards on a narrow one (the phone app's Settings
 * too). A database without the list: the neutral "not available yet".
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { MonitorSmartphone, Monitor, Smartphone, Pencil, Trash2, Check, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmDialog } from '../../lib/confirm'
import { describeError } from '../Patients/errors'
import {
  deviceSummary, isOrgAdmin, versionOlder, useDeviceActions, useDevices, useThisDeviceId,
  type DevicePlatform, type DeviceRow,
} from '../../lib/devices'
import { t, dateLocale } from '@/lib/i18n'

const when = (iso: string) => format(new Date(iso), 'd MMM yyyy HH:mm', { locale: dateLocale })

const PLATFORM_KEY: Record<DevicePlatform, Parameters<typeof t>[0]> = {
  win32: 'devices.platformWindows', darwin: 'devices.platformMac', linux: 'devices.platformLinux',
  ios: 'devices.platformIos', android: 'devices.platformAndroid', web: 'devices.platformWeb',
}

/** What a device is called on the list: its name, else its kind and platform. */
export function deviceLabel(d: Pick<DeviceRow, 'name' | 'kind' | 'platform'>): string {
  return d.name ?? `${t(d.kind === 'desktop' ? 'devices.kindDesktop' : 'devices.kindPhone')} · ${t(PLATFORM_KEY[d.platform] ?? 'devices.platformWeb')}`
}

export function DevicesSection() {
  const auth = useAuth()
  const admin = isOrgAdmin(auth)
  const { data, isLoading, error } = useDevices(admin)
  const thisId = useThisDeviceId()
  if (!admin) return null
  return (
    <section className="space-y-3" aria-labelledby="devices-title" data-devices>
      <div className="flex items-center gap-2">
        <MonitorSmartphone size={14} className="text-accent" aria-hidden="true" />
        <h3 id="devices-title" className="text-sm font-semibold text-ink">{t('devices.title')}</h3>
      </div>
      <p className="text-xs text-ink-muted max-w-2xl leading-relaxed">{t('devices.hint')}</p>
      {isLoading ? <p className="text-xs text-ink-muted">{t('devices.loading')}</p>
        : error ? <p role="alert" className="text-xs text-rose-600">{describeError(error)}</p>
        : data?.unavailable ? <p className="text-xs text-ink-muted">{t('app.notAvailableYet')}</p>
        : <DevicesList rows={data?.rows ?? []} thisId={thisId} />}
    </section>
  )
}

/** The list itself, for the section and the tests. */
export function DevicesList({ rows, thisId }: { rows: readonly DeviceRow[]; thisId: string | null }) {
  const actions = useDeviceActions()
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const s = deviceSummary(rows)

  if (rows.length === 0) return <p className="text-xs text-ink-muted">{t('devices.none')}</p>

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id)
    setProblem(null)
    try { await fn() } catch (e) { setProblem(describeError(e)) } finally { setBusy(null) }
  }
  const saveName = () => editing && run(editing.id, async () => { await actions.rename(editing.id, editing.name); setEditing(null) })
  const remove = (d: DeviceRow) => void confirmDialog({
    title: t('devices.removeTitle', { device: deviceLabel(d) }), message: t('devices.removeConfirm'),
    confirmLabel: t('devices.remove'), danger: true,
  }).then(yes => { if (yes) void run(d.id, () => actions.remove(d.id)) })

  const behind = (d: DeviceRow) => s.newest !== null && versionOlder(d.version, s.newest)

  const nameCell = (d: DeviceRow) => editing?.id === d.id ? (
    <span className="flex items-center gap-1">
      <input autoFocus value={editing.name} maxLength={60} aria-label={t('devices.name')}
        onChange={e => setEditing({ id: d.id, name: e.target.value })}
        onKeyDown={e => { if (e.key === 'Enter') void saveName(); if (e.key === 'Escape') setEditing(null) }}
        className="input min-h-[32px] w-full max-w-[220px] text-sm" placeholder={t('devices.namePlaceholder')} />
      <button type="button" onClick={() => void saveName()} disabled={busy === d.id} aria-label={t('devices.saveName')}
        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
        <Check size={16} />
      </button>
      <button type="button" onClick={() => setEditing(null)} aria-label={t('devices.cancel')}
        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-ink-muted hover:bg-bg-sidebar">
        <X size={16} />
      </button>
    </span>
  ) : (
    <span className="flex min-w-0 items-center gap-2">
      {d.kind === 'desktop' ? <Monitor size={16} className="shrink-0 text-ink-muted" aria-hidden="true" /> : <Smartphone size={16} className="shrink-0 text-ink-muted" aria-hidden="true" />}
      <span className="min-w-0">
        {/* The mark wraps under a long name on a narrow screen instead of cutting it. */}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="break-words text-sm font-semibold text-ink">{deviceLabel(d)}</span>
          {d.id === thisId && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent">{t('devices.thisDevice')}</span>}
        </span>
        {d.name && <span className="block text-xs text-ink-muted">{t(d.kind === 'desktop' ? 'devices.kindDesktop' : 'devices.kindPhone')} · {t(PLATFORM_KEY[d.platform] ?? 'devices.platformWeb')}</span>}
      </span>
    </span>
  )
  const buttons = (d: DeviceRow) => (
    <span className="flex items-center gap-1">
      <button type="button" onClick={() => setEditing({ id: d.id, name: d.name ?? '' })} aria-label={t('devices.rename', { device: deviceLabel(d) })}
        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-bg-sidebar">
        <Pencil size={15} />
      </button>
      <button type="button" onClick={() => remove(d)} disabled={busy === d.id} aria-label={t('devices.removeOne', { device: deviceLabel(d) })}
        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-rose-700 hover:bg-rose-50 disabled:opacity-50">
        <Trash2 size={15} />
      </button>
    </span>
  )
  const version = (d: DeviceRow) => (
    <span className={`tabular-nums ${behind(d) ? 'font-semibold text-amber-700' : 'text-ink'}`}>
      {d.version}{behind(d) && <span className="sr-only"> · {t('devices.olderVersion')}</span>}
    </span>
  )

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink" data-devices-summary>
        {t('devices.summary', { desktops: s.desktops, phones: s.phones })}
        {' · '}
        {s.behind > 0
          ? <span className="font-semibold text-amber-700">{t('devices.behind', { n: s.behind, version: s.newest ?? '' })}</span>
          : t('devices.allNewest', { version: s.newest ?? '' })}
      </p>
      {problem && <p role="alert" className="text-xs text-rose-600">{problem}</p>}

      {/* Wide: a table. */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-ink-faint/20">
        <table className="w-full text-sm">
          <thead className="bg-bg-sidebar text-left text-[11px] uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-semibold">{t('devices.device')}</th>
              <th className="px-3 py-2 font-semibold">{t('devices.version')}</th>
              <th className="px-3 py-2 font-semibold">{t('devices.build')}</th>
              <th className="px-3 py-2 font-semibold">{t('devices.updatesFrom')}</th>
              <th className="px-3 py-2 font-semibold">{t('devices.firstSeen')}</th>
              <th className="px-3 py-2 font-semibold">{t('devices.lastSeen')}</th>
              <th className="px-3 py-2"><span className="sr-only">{t('devices.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(d => (
              <tr key={d.id} className="border-t border-ink-faint/15 align-middle">
                <td className="px-3 py-2 max-w-[280px]">{nameCell(d)}</td>
                <td className="px-3 py-2">{version(d)}</td>
                <td className="px-3 py-2 text-ink-soft">{d.build}</td>
                <td className="px-3 py-2 text-xs text-ink-soft break-all">{d.update_source ?? '–'}</td>
                <td className="px-3 py-2 text-xs text-ink-muted tabular-nums whitespace-nowrap">{when(d.first_seen_at)}</td>
                <td className="px-3 py-2 text-xs text-ink tabular-nums whitespace-nowrap">{when(d.last_seen_at)}</td>
                <td className="px-3 py-2">{buttons(d)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow (and the phone app): cards. */}
      <ul className="md:hidden space-y-2">
        {rows.map(d => (
          <li key={d.id} className="rounded-xl border border-ink-faint/20 p-3 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">{nameCell(d)}</div>
              {editing?.id !== d.id && buttons(d)}
            </div>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
              <dt className="text-ink-muted">{t('devices.version')}</dt><dd>{version(d)}</dd>
              <dt className="text-ink-muted">{t('devices.build')}</dt><dd className="text-ink-soft">{d.build}</dd>
              {d.update_source && <><dt className="text-ink-muted">{t('devices.updatesFrom')}</dt><dd className="text-ink-soft break-all">{d.update_source}</dd></>}
              <dt className="text-ink-muted">{t('devices.lastSeen')}</dt><dd className="text-ink tabular-nums">{when(d.last_seen_at)}</dd>
              <dt className="text-ink-muted">{t('devices.firstSeen')}</dt><dd className="text-ink-muted tabular-nums">{when(d.first_seen_at)}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}
