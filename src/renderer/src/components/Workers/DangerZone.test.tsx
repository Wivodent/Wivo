/**
 * Team → a person → Danger zone (Gary, 2026-12-15): Remove from team and
 * Delete account permanently, each behind a dialog that starts on Cancel.
 * Cancel does nothing but close; Delete works only once the person's name
 * is typed exactly; a blocked person (yourself, an owner) gets the buttons
 * disabled with the reason, not hidden.
 *
 * The dialogs' views have no state: the test walks the element tree they
 * return and presses its buttons (no DOM in this suite).
 */
import { describe, it, expect, vi } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'
import {
  DangerZone, DeleteAccountDialogView, RemoveMemberDialogView, dangerBlock, deleteNameMatches,
} from './DangerZone'

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>

/** Every element in a tree whose props match, depth first (components are not called: their children are walked). */
function findAll(node: ReactNode, match: (props: Record<string, unknown>) => boolean, out: El[] = []): El[] {
  if (Array.isArray(node)) { node.forEach(n => findAll(n, match, out)); return out }
  if (!isValidElement(node)) return out
  const el = node as El
  if (match(el.props)) out.push(el)
  findAll(el.props.children, match, out)
  return out
}
const one = (tree: ReactNode, attr: string): El => {
  const found = findAll(tree, p => p[attr] !== undefined)
  expect(found, attr).toHaveLength(1)
  return found[0]
}
const press = (el: El) => (el.props.onClick as () => void)()
/** A text as renderToStaticMarkup writes it. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const name = 'Mari Tamm'

describe('who can be removed or deleted', () => {
  it('not yourself, not an owner; any other member', () => {
    expect(dangerBlock('me', { id: 'me', role: 'owner' })).toBe('self')
    expect(dangerBlock('me', { id: 'anna', role: 'owner' })).toBe('owner')
    expect(dangerBlock('me', { id: 'mari', role: 'worker' })).toBeNull()
    expect(dangerBlock(null, { id: 'mari', role: 'worker' })).toBeNull()
  })

  it('the typed name must be the name exactly (letter case too); spaces around it do not count', () => {
    expect(deleteNameMatches('Mari Tamm', 'Mari Tamm')).toBe(true)
    expect(deleteNameMatches('  Mari Tamm ', 'Mari Tamm')).toBe(true)
    expect(deleteNameMatches('mari tamm', 'Mari Tamm')).toBe(false)
    expect(deleteNameMatches('Mari', 'Mari Tamm')).toBe(false)
    expect(deleteNameMatches('Mari  Tamm', 'Mari Tamm')).toBe(false)
    expect(deleteNameMatches('', '')).toBe(false)
  })
})

describe('the Remove dialog', () => {
  const view = (onCancel = vi.fn(), onConfirm = vi.fn()) =>
    ({ tree: RemoveMemberDialogView({ name: 'Mari Tamm', busy: false, onCancel, onConfirm }), onCancel, onConfirm })

  it('names the person and says what happens', () => {
    const html = renderToStaticMarkup(view().tree)
    expect(html).toContain(esc(t('team.removeTitle', { name })))
    expect(html).toContain(esc(t('team.removeAccessEnds')))
    expect(html).toContain(esc(t('team.removeJobsKeepName')))
    expect(html).toContain(esc(t('team.removeCanAddBack')))
    expect(html).toContain(`>${esc(t('team.removeConfirm', { name }))}<`)
    expect(html).toContain('role="alertdialog"')
  })

  it('Cancel comes first and takes the focus', () => {
    const { tree } = view()
    const buttons = findAll(tree, p => p['data-dialog-cancel'] !== undefined || p['data-dialog-confirm'] !== undefined)
    expect(buttons[0].props['data-dialog-cancel']).toBe(true)
    expect(buttons[0].props['data-default-focus']).toBe(true)
    expect(buttons[1].props['data-default-focus']).toBeUndefined()
  })

  it('Cancel does nothing but close', () => {
    const { tree, onCancel, onConfirm } = view()
    press(one(tree, 'data-dialog-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('the red button removes', () => {
    const { tree, onCancel, onConfirm } = view()
    press(one(tree, 'data-dialog-confirm'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })
})

describe('the Delete dialog', () => {
  const view = (typed: string, onCancel = vi.fn(), onConfirm = vi.fn()) =>
    ({ tree: DeleteAccountDialogView({ name: 'Mari Tamm', typed, busy: false, onType: () => {}, onCancel, onConfirm }), onCancel, onConfirm })
  const confirm = (typed: string) => one(view(typed).tree, 'data-dialog-confirm')

  it("says it can't be undone and asks for the name", () => {
    const html = renderToStaticMarkup(view('').tree)
    expect(html).toContain(esc(t('team.deleteTitle', { name })))
    expect(html).toContain(esc(t('team.deleteCannotUndo')))
    expect(html).toContain(esc(t('team.deleteTypeName', { name })))
  })

  it('the red button works only once the name is typed exactly', () => {
    expect(confirm('').props.disabled).toBe(true)
    expect(confirm('Mari').props.disabled).toBe(true)
    expect(confirm('mari tamm').props.disabled).toBe(true)
    expect(confirm('Mari Tamm!').props.disabled).toBe(true)
    expect(confirm('Mari Tamm').props.disabled).toBe(false)
  })

  it('a press on it before then deletes nothing', () => {
    const { tree, onConfirm } = view('Mari')
    press(one(tree, 'data-dialog-confirm'))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('with the exact name it deletes', () => {
    const { tree, onConfirm } = view('Mari Tamm')
    press(one(tree, 'data-dialog-confirm'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('Cancel comes first, takes the focus and does nothing but close, even with the name typed', () => {
    const { tree, onCancel, onConfirm } = view('Mari Tamm')
    const buttons = findAll(tree, p => p['data-dialog-cancel'] !== undefined || p['data-dialog-confirm'] !== undefined)
    expect(buttons[0].props['data-default-focus']).toBe(true)
    press(one(tree, 'data-dialog-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('the Danger zone card', () => {
  const card = (blocked: 'self' | 'owner' | null) =>
    renderToStaticMarkup(<DangerZone blocked={blocked} removing={false} deleting={false} onRemove={() => {}} onDelete={() => {}} />)

  it('two real buttons, each with what it does beside it', () => {
    const html = card(null)
    expect(html).toContain(esc(t('team.dangerZone')))
    const rx = (s: string) => esc(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    expect(html).toMatch(new RegExp(`<button[^>]*data-danger-remove[^>]*>.*${rx(t('workers.removeFromTeam'))}</button></div><p[^>]*>${rx(t('team.dangerRemoveHelp'))}</p>`))
    expect(html).toMatch(new RegExp(`<button[^>]*data-danger-delete[^>]*>.*${rx(t('workers.deleteAccountPermanently'))}</button></div><p[^>]*>${rx(t('team.dangerDeleteHelp'))}</p>`))
    expect(html).not.toMatch(/<button[^>]* disabled=""/)
  })

  it('yourself or an owner: shown disabled, with the reason', () => {
    for (const [b, why] of [['self', t('team.blockedSelf')], ['owner', t('team.blockedOwner')]] as const) {
      const html = card(b)
      expect(html).toContain(esc(why))
      expect(html).toMatch(/<button[^>]* disabled=""[^>]*data-danger-remove/)
      expect(html).toMatch(/<button[^>]* disabled=""[^>]*data-danger-delete/)
    }
  })
})
