/**
 * Kevin's second round of plan test findings (T1-T9, 2026-12-04), as the
 * screens' source and markup show them.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')

describe('T9: accepting needs no authenticator code', () => {
  it('the code dialog opens only when the clinic asks for one, or the database still does', () => {
    const s = src('PlanVisitsStep.tsx')
    expect(s).toContain('if (settings.planAcceptCode) setAsking(true)')
    expect(s).toContain("else await confirmed(false)")
    expect(s).toContain("hint === 'fresh_code_required') { setAsking(true); return }")
  })
  it('an idle Accept screen asks for a PIN (sql/196), cancelling with a payment for the code', () => {
    const s = src('PlanVisitsStep.tsx')
    expect(s).toContain("useIdle(settings.planIdlePinMin, stage === 'accept' && canEdit && !result)")
    expect(s).toContain('<PinUnlockDialog planId={draft.id} why="accept"')
    expect(s).toContain("setCancelCode(true)")
  })
})
