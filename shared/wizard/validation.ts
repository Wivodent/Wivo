/**
 * What is missing, per step, in the UI language.
 *
 * Two severities and only two: an 'error' blocks Continue, a 'warning' never
 * does. That distinction is the whole point — "Kiirtöö kahekordistab
 * tootmishinna" must be impossible to miss and equally impossible to be stuck
 * behind, while "Patsiendi nimi on kohustuslik" must stop the job being
 * created without one.
 *
 * The messages are the product, not debug output: they are shown to the user
 * verbatim and there is exactly one wording for each. A step that invents its
 * own phrasing for the same condition is how two screens end up disagreeing
 * about what is wrong.
 */
import type { WorkType } from '../pricing/workTypes'
import { checkConsecutive } from './archRules'
import { baseTypeName } from './types'
import type { NewJobState, StepId } from './types'
import { materialsOf } from './types'
import { jobRules } from './workTypeRules'
import { t } from '../i18n'
import { caseProblems } from '../case/ops'
import { parseTeeth, teethLabel } from '../case/teeth'
import { RESTORATION_KEY } from '../case/labels'
import { hasCase } from './fromCase'

export type WizardField =
  | 'jobTypes' | 'teeth' | 'arch'
  | 'materials' | 'defaultShade' | 'glaze' | 'texture'
  | 'machine' | 'designer' | 'technician' | 'date' | 'deadline' | 'time'
  | 'printId' | 'designId' | 'priority'
  | 'patient' | 'customer' | 'customerReference'
  | 'pricing' | 'case'

export interface ValidationError {
  field: WizardField
  /** WorkType.nimi when the message is about one type. Undefined otherwise. */
  workType?: string
  /** In the UI language, shown to the user VERBATIM. Never a code. */
  message: string
  /** 'error' blocks Continue. 'warning' never blocks. */
  severity: 'error' | 'warning'
  /**
   * The work type (its WorkType.nimi in Settings → Prices) whose kind may be
   * wrong: a bridge with one tooth. Step 2 offers the owner "Not a bridge?
   * Change type" beside the message.
   */
  changeType?: string
}

const err = (field: WizardField, message: string, workType?: string): ValidationError =>
  ({ field, message, severity: 'error', ...(workType ? { workType } : {}) })

const warn = (field: WizardField, message: string, workType?: string): ValidationError =>
  ({ field, message, severity: 'warning', ...(workType ? { workType } : {}) })

/** At most this many FDI numbers are named in a bridge-gap message. Beyond it
 *  the list stops being an instruction and becomes a wall of digits. */
const GAP_HINT_MAX = 6

/** ' Puudu: 15, 16.' — or '' when there is nothing useful to name. */
const gapHint = (missing: readonly number[]): string =>
  missing.length === 0 || missing.length > GAP_HINT_MAX
    ? ''
    : t('wizardRules.missing', { missing: missing.join(', ') })

/**
 * Errors + warnings for ONE step (1 patient, 2 the case, 3 review). Pure;
 * never throws.
 *
 * Step 2 reads the case when there is one (2.3.2 and later). A state carrying
 * its work only in the per-type fields (a draft from before, the phone until
 * it moves over) is checked by the rules those fields always had.
 */
export function validateStep(
  step: StepId, state: NewJobState, types: readonly WorkType[]
): ValidationError[] {
  if (step === 1) return validatePatient(state)
  if (step === 2) {
    if (hasCase(state)) return validateCase(state)
    if (state.jobTypes.length === 0) return [err('case', t('wizardRules.caseEmpty'))]
    return [...validateTeeth(state, types), ...validateMaterials(state)]
  }
  return validateProduction(state)
}

/** Who the work is for. */
function validatePatient(state: NewJobState): ValidationError[] {
  return state.patient?.name.trim() ? [] : [err('patient', t('wizardRules.patientNameIsRequired'))]
}

/** The case's problems, each named by its item ("Bridge 13–11: …"). */
function validateCase(state: NewJobState): ValidationError[] {
  const c = state.case!
  const out: ValidationError[] = []
  const label = (id: string): string => {
    const item = c.items.find(i => i.id === id)
    if (!item) return ''
    const teeth = teethLabel(parseTeeth(item.hambad))
    return [item.restoration ? t(RESTORATION_KEY[item.restoration]) : item.too, teeth].filter(Boolean).join(' ')
  }
  for (const p of caseProblems(c)) {
    const item = label(p.itemId)
    switch (p.code) {
      case 'no_teeth': out.push(err('case', t('wizardRules.caseNoTeeth', { item }))); break
      case 'no_work_type': out.push(err('case', t('wizardRules.caseNoWorkType', { item }))); break
      case 'bridge_short': out.push(err('case', t('wizardRules.caseBridgeShort', { item }))); break
      case 'bridge_gap': out.push(err('case', t('wizardRules.caseBridgeGap', { item }))); break
      case 'bridge_no_abutment': out.push(err('case', t('wizardRules.caseBridgeNoAbutment', { item }))); break
      case 'bridge_end_pontic': out.push(err('case', t('wizardRules.caseBridgeEndPontic', { item }))); break
      case 'implant_none': out.push(err('case', t('wizardRules.caseImplantNone', { item }))); break
      case 'tooth_twice': out.push(err('case', t('wizardRules.caseToothTwice', { item, tooth: p.tooth }))); break
    }
  }
  // A treatment plan's "Decide later" shade is decided here, before the job
  // is made (docs/PLAN-TREATMENT-PLAN.md 8.4).
  const mustShade = new Set(state.requireShade ?? [])
  for (const i of c.items) {
    if (mustShade.has(i.id) && !i.shade?.base?.trim()) out.push(err('case', t('wizardRules.caseShadeFromPlan', { item: label(i.id) })))
  }
  // Never blocking: a model or a guard can be entered without one, and the
  // price falls back to the work type's own.
  for (const i of c.items) {
    if (!i.materjal?.trim() && !i.materialId) out.push(warn('materials', t('wizardRules.caseNoMaterial', { item: label(i.id) })))
  }
  return out
}

/** The per-type teeth rules (a state without a case). */
function validateTeeth(state: NewJobState, types: readonly WorkType[]): ValidationError[] {
  const out: ValidationError[] = []
  const rules = jobRules(state.jobTypes, types)
  for (let i = 0; i < state.jobTypes.length; i++) {
    const name = state.jobTypes[i]
    const r = rules.perType[i]
    if (!r || r.toothMode !== 'tooth') continue
    const teeth = state.selectedTeeth[name] ?? []

    if (r.isBridge) {
      const check = checkConsecutive(teeth)
      if (!check.ok) {
        if (check.reason === 'empty') {
          out.push(err('teeth', t('wizardRules.chooseTeethFor', { name }), name))
        } else if (check.reason === 'too-few') {
          out.push({ ...err('teeth', t('wizardRules.isABridgeChooseAtLeast', { name }), name), changeType: r.nimi })
        } else if (check.reason === 'mixed-arch') {
          out.push(err('teeth', t('wizardRules.isABridgeTheTeethMust', { name }), name))
        } else {
          // Name the teeth that would close the gap. `missing` is already
          // computed by checkConsecutive and was previously thrown away,
          // leaving the user to work out which tooth the bridge is short of.
          // Capped: an 18–28 selection is missing fourteen numbers, and a
          // fourteen-number list is not an instruction.
          out.push(err('teeth', t('wizardRules.isABridgeChooseConsecutiveTeeth', { name, missing: gapHint(check.missing) }), name))
        }
      }
      continue
    }

    if (r.requiresTeeth && teeth.length === 0) {
      out.push(err('teeth', t('wizardRules.chooseTeethFor', { name }), name))
    }
    // Never a hard limit: a lab that quotes two separate crowns as one job is
    // doing something legitimate, it just usually is not what was meant.
    if (r.suggestSingleTooth && teeth.length > 1) {
      out.push(warn('teeth', t('wizardRules.moreThanOneToothIsSelected', { name }), name))
    }
  }

  // One arch answer covers every arch-level type on the job, so this is asked
  // (and reported) once rather than per type.
  if (rules.archTypes.length > 0 && !state.selectedArch) {
    out.push(err('arch', t('wizardRules.chooseAJawUpperLowerOr')))
  }

  // The jaw can now be narrowed tooth by tooth, which means it can be emptied.
  // An arch type with nothing left on it is not a smaller job, it is a job
  // that says it covers a jaw and covers nothing — and it would price and
  // print as if it did.
  if (state.selectedArch) {
    for (const key of rules.archTypes) {
      const picked = state.selectedTeeth[key]
      if (picked !== undefined && picked.length === 0) {
        out.push(err('teeth', t('wizardRules.atLeastOneToothMustRemain', { key: baseTypeName(key) }), key))
      }
    }
  }
  return out
}

/** At least one material (a state without a case). */
function validateMaterials(state: NewJobState): ValidationError[] {
  const out: ValidationError[] = []
  // At least one, not one PER TYPE. Unassigned work falls back to the job's
  // first material, which is how a single-material case has always behaved —
  // demanding an answer per row would make the common job harder to enter
  // than it was before per-type materials existed.
  if (materialsOf(state).length === 0) {
    out.push(err('materials', t('wizardRules.chooseAMaterialOrAddYour')))
  }
  return out
}

/** Due date and rush (step 3). */
function validateProduction(state: NewJobState): ValidationError[] {
  const out: ValidationError[] = []
  // A time with no date cannot be stored: valmis_aeg is one timestamp, and
  // "17:00 on no particular day" has nowhere to go.
  if (state.time && !state.deadline) {
    out.push(err('deadline', t('wizardRules.setADueDateOrRemove')))
  }
  // Plain string compare is correct for 'YYYY-MM-DD' and avoids a timezone.
  if (state.deadline && state.date && state.deadline < state.date) {
    out.push(err('deadline', t('wizardRules.theDueDateCannotBeBefore')))
  }
  if (state.rush) {
    out.push(warn('priority', t('wizardRules.rushDoublesTheProductionPrice')))
  }
  return out
}

/** Every step's issues, in step order. */
export function validateAll(
  state: NewJobState, types: readonly WorkType[]
): ValidationError[] {
  const steps: StepId[] = [1, 2, 3]
  return steps.flatMap(s => validateStep(s, state, types))
}

/** No 'error'-severity entries for this step. */
export function canContinue(
  step: StepId, state: NewJobState, types: readonly WorkType[]
): boolean {
  return !validateStep(step, state, types).some(e => e.severity === 'error')
}

/** No 'error'-severity entries anywhere. Gates the "Loo töö" button. */
export function canCreate(state: NewJobState, types: readonly WorkType[]): boolean {
  return !validateAll(state, types).some(e => e.severity === 'error')
}
