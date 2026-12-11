/**
 * Add Job, step 2: each item's workflow, next to its steps (2.5.0). An item
 * starts with its work type's (Settings → Stages & templates), else the
 * job's; choosing another rebuilds that item's steps (case/useCaseFlow, with
 * Keep my edits / Rebuild when edits made by hand would go). Shown only when
 * the clinic has more than one workflow.
 */
import type { CaseItem } from '@shared/case'
import type { NewJobState } from '@shared/wizard'
import { useWorkTypes } from '@/stores/useSettings'
import { t } from '@/lib/i18n'
import { teethLabel } from '@/lib/orderView'
import { chooseItemTemplate, itemTemplateId } from './itemTemplate'

export function ItemTemplates({ state, patch, items, templates = [] }: {
  state: NewJobState
  patch: (p: Partial<NewJobState>) => void
  items: readonly CaseItem[]
  /** The clinic's workflows, as case/useCaseFlow read them. */
  templates?: readonly { id: string; name: string; isDefault: boolean; archived: boolean }[]
}) {
  const { types } = useWorkTypes()
  const live = templates.filter(x => !x.archived)
  if (live.length < 2 || items.length === 0) return null
  const jobTemplate = live.find(x => x.id === state.templateId) ?? live.find(x => x.isDefault) ?? live[0]
  const nameOf = (id: string | null) => live.find(x => x.id === id)?.name ?? ''

  return (
    <div className="mb-4" data-item-templates="">
      <p className="text-sm font-semibold text-ink">{t('flow.itemTemplates')}</p>
      <p className="text-sm text-ink-muted mb-2">{t('flow.itemTemplatesHelp')}</p>
      <div className="flex flex-col gap-1.5">
        {items.map(item => {
          // The default without a choice: the work type's own, else the job's.
          const byType = itemTemplateId(item, { types, templates: live, jobTemplateId: null })
          const fallback = byType ?? jobTemplate?.id ?? null
          const chosen = state.itemTemplates?.[item.id]
          const value = chosen && live.some(x => x.id === chosen) ? chosen : ''
          const label = [item.too || '—', teethLabel(item.hambad ?? '') || item.hambad].filter(Boolean).join(' · ')
          return (
            <label key={item.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2 items-center">
              <span className="text-base text-ink truncate">{label}</span>
              <select
                className="w-full min-h-[40px] rounded-lg border border-ink-faint/30 bg-bg-card px-3 text-base text-ink focus:border-accent outline-none"
                value={value}
                aria-label={t('flow.itemTemplateFor', { item: label })}
                onChange={e => patch({ itemTemplates: chooseItemTemplate(state.itemTemplates, item.id, e.target.value || null) })}
              >
                <option value="">
                  {byType ? t('flow.itemTemplateByType', { name: nameOf(byType) }) : t('flow.itemTemplateJob', { name: nameOf(fallback) })}
                </option>
                {live.filter(x => x.id !== fallback).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          )
        })}
      </div>
    </div>
  )
}
