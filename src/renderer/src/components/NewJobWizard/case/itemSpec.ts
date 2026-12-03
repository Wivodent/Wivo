/**
 * How an item is made, as words, for every place that shows a case item read
 * only: Case details (Add Job, Edit job), the job page's work items and so its
 * print (2.4.2). A value typed under "Other..." shows as it was typed.
 */
import {
  implantsOf, methodLabel, connectionLabel,
  type CaseItem,
} from '@shared/case'
import { t } from '@/lib/i18n'
import { designModeLabel } from './ItemFields'

const clean = (s: string | null | undefined): string | null => (s && s.trim() ? s.trim() : null)

/** The method, the first implant's system, platform, connection, Ti base and scan body, and the design mode. */
export function itemSpecParts(item: Pick<CaseItem, 'method' | 'methodOther' | 'implantaadid' | 'implantSpecs' | 'designMode' | 'hambad'>): string[] {
  const implants = implantsOf(item as CaseItem)
  const first = implants.length ? item.implantSpecs?.[String(implants[0])] : undefined
  return [
    item.method ? methodLabel(item.method) : clean(item.methodOther),
    first ? clean([first.manufacturer, first.line, first.platform].filter(Boolean).join(' ')) : null,
    first?.connection ? connectionLabel(first.connection) : clean(first?.connectionOther),
    clean(first?.tiBase) ? `${t('caseEditor.tiBase')}: ${first!.tiBase!.trim()}` : null,
    clean(first?.scanBody) ? `${t('caseEditor.scanBody')}: ${first!.scanBody!.trim()}` : null,
    item.designMode ? clean(designModeLabel(item.designMode)) : null,
  ].filter((x): x is string => !!x)
}

/** The teeth of this item that are marked missing (a pontic or an implant replaces each). */
export function itemMissing(item: Pick<CaseItem, 'hambad'>, missing: readonly number[]): number[] {
  const teeth = (item.hambad ?? '').split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n > 0)
  return teeth.filter(tooth => missing.includes(tooth))
}
