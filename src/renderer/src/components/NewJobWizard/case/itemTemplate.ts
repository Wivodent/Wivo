/**
 * Which template an item's steps are made from in Add Job (2.5.0):
 *
 *   1. the one chosen for the item in step 2 (state.itemTemplates);
 *   2. else its work type's own, linked in Settings → Stages & templates
 *      (WorkType.workflowId): picked automatically;
 *   3. else the job's (state.templateId, else the clinic's default).
 *
 * An archived or deleted template is passed over. Pure: itemTemplate.test.ts.
 */
import type { WorkType } from '@shared/pricing/workTypes'

interface TemplateLike { id: string; archived?: boolean }

export function itemTemplateId(
  item: { id: string; too?: string | null },
  ctx: {
    chosen?: Readonly<Record<string, string>>
    types: readonly Pick<WorkType, 'nimi' | 'workflowId'>[]
    templates: readonly TemplateLike[]
    jobTemplateId: string | null
  },
): string | null {
  const live = (id: string | null | undefined) => !!id && ctx.templates.some(x => x.id === id && !x.archived)
  const chosen = ctx.chosen?.[item.id]
  if (live(chosen)) return chosen!
  const own = ctx.types.find(w => w.nimi === item.too)?.workflowId
  if (live(own)) return own!
  return ctx.jobTemplateId
}

/** The choice for one item: null takes it back to its default (the work type's, else the job's). */
export function chooseItemTemplate(
  chosen: Readonly<Record<string, string>> | undefined, itemId: string, templateId: string | null,
): Record<string, string> {
  const next = { ...(chosen ?? {}) }
  if (templateId) next[itemId] = templateId
  else delete next[itemId]
  return next
}
