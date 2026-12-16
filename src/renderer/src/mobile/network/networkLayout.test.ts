/**
 * The Network's layout (docs/NETWORK-V2.md): on a phone a frosted tab bar with
 * New order as the round "+" in its middle, on a computer a sidebar; the
 * conversation the whole screen with its box pinned to the bottom; New order without the
 * tabs, its Back / Next docked at the bottom; Terms · Privacy only on sign-in and
 * Profile; the privacy line wherever an order is sent. Read from the source,
 * and the Messages tab's list from its function.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { conversationsOf } from './conversations'

const read = (f: string) => readFileSync(join(__dirname, f), 'utf8').replace(/\r\n/g, '\n')
const SRC = read('NetworkApp.tsx')
const FRAME = read('NetworkFrame.tsx')
const fn = (name: string, src = SRC): string => {
  const at = src.search(new RegExp(`\\n(export )?function ${name}\\(`))
  expect(at, name).toBeGreaterThan(0)
  return src.slice(at, src.indexOf('\n}\n', at))
}

describe('the tab bar and the sidebar', () => {
  it('Orders, Labs, the round "+" for New order, Messages, Profile', () => {
    const nav = fn('BottomNav', FRAME)
    expect([...nav.matchAll(/item\('(\w+)'/g)].map(m => m[1])).toEqual(['orders', 'labs', 'messages', 'profile'])
    expect(nav).toContain('flex-1 basis-0')
    const plus = nav.indexOf('data-new-order-fab')
    expect(plus).toBeGreaterThan(nav.indexOf("item('labs'"))
    expect(plus).toBeLessThan(nav.indexOf("item('messages'"))
    expect(nav).toContain('onClick={nav.newOrder}')
    expect(nav).toMatch(/net-frost [^"]*rounded-\[28px\]/)
    expect(nav).toContain("bottom: 'calc(0.5rem + env(safe-area-inset-bottom))'")
  })

  it('the sidebar: Orders, Network and Account, with the language and the account at the bottom', () => {
    const side = fn('Sidebar', FRAME)
    expect([...side.matchAll(/group\(t\('network\.(\w+)'\)/g)].map(m => m[1])).toEqual(['sideOrders', 'sideNetwork', 'sideAccount'])
    for (const place of ['orders', 'drafts', 'labs', 'profile']) expect(side).toContain(`nav.go('${place}')`)
    expect(side.indexOf('{language}')).toBeGreaterThan(side.indexOf('mt-auto'))
    // Left out until the database has them (docs/NETWORK-V2.md).
    expect(side).not.toMatch(/invoice|savedCase/i)
  })

  it('the sidebar from 1024 px, the tab bar below it, and no tab bar under the full-screen conversation', () => {
    const frame = fn('NetFrame', FRAME)
    expect(frame).toMatch(/if \(nav\.wide\)[\s\S]*<Sidebar/)
    expect(frame).toContain('{!fill && !flow && <BottomNav nav={nav} />}')
  })
})

describe('the screens', () => {
  it('Wivo Glass: every frame stands on the Glass background', () => {
    expect(fn('NetFrame', FRAME).match(/app-surface theme-page/g)).toHaveLength(2)
    expect(fn('Shell')).toContain('app-surface theme-page')
  })

  it('the conversation fills the screen: the messages scroll, the box to write in is pinned under them', () => {
    const frame = fn('NetFrame', FRAME)
    expect(frame).toContain("fill ? 'flex h-[100dvh] flex-col' : 'min-h-[100dvh]'")
    expect(frame).toContain('<main className="flex min-h-0 flex-1 flex-col">{children}</main>')
    expect(SRC).toContain('fill={messagesView}')
    const sheet = fn('OrderMessages')
    expect(sheet).toContain('className="flex min-h-0 flex-1 flex-col bg-bg-card"')
    expect(sheet).toMatch(/<ClientThread [^>]*\bfill \/>/)
    const thread = fn('ClientThread')
    expect(thread).toContain("fill ? 'min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4'")
    expect(thread).toMatch(/data-composer className=\{fill \? 'shrink-0 [^']*bg-bg-card/)
    expect(thread).toContain("paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))'")
    expect(thread).not.toMatch(/sticky bottom-0/)
  })

  it("New order on a phone: no tabs, Back / Next docked at the bottom and opaque, with room left for it", () => {
    const order = fn('NewOrder')
    expect(order).toContain('<PhoneOrderBar>')
    // Docked at the bottom, opaque, with a spacer as tall as the bar; the flow has no tabs under it.
    const bar = fn('PhoneOrderBar')
    expect(bar).toMatch(/data-order-bar className="net-bar fixed inset-x-0 bottom-0 z-topbar [^"]*"/)
    expect(bar).toContain('style={{ height: height + 8 }}')
    expect(bar).toContain('new ResizeObserver(measure)')
    expect(order).toContain('<Shell wide flow onBack')
    expect(fn('PickClinic')).toContain('<Shell flow onBack')
  })

  it('Terms · Privacy and the build line only on sign-in and Profile', () => {
    expect(fn('Shell')).toMatch(/const footer = legal && \(\s*<footer/)
    const legal = [...SRC.matchAll(/<Shell\b[^>]*\blegal\b[^>]*>/g)].map(m => m[0])
    expect(legal).toHaveLength(2)
    expect(fn('SignInForm')).toContain('<Shell legal>')
    expect(fn('Home')).toContain("legal={tab === 'profile'}")
  })

  it("the privacy line: in the new order's summary, on the send step, on Order again; the order says no name was sent", () => {
    const order = fn('NewOrder')
    expect(order.slice(order.indexOf('const summaryPanel'), order.indexOf('return (\n    <Shell'))).toContain('<PrivacyLine />')
    expect(order.slice(order.indexOf("{step === 'send' && ("))).toContain('{!wide && <PrivacyLine />}')
    expect(order).toContain('{draft?.again && !wide && <PrivacyLine />}')
    expect(fn('OrderScreen')).toContain("t('network.orderTo'")
  })
})

describe('Add file on a sent order', () => {
  it('asks first: picking files only opens the sheet, and only "Send to {lab}" sends', () => {
    const add = fn('AddFile')
    expect(add).toMatch(/onChange=\{e => \{ const list = [^\n]*; setPicked\(list\) \}\}/)
    // The one place a message is made and the one place a file goes up are in send(), and only the button calls it.
    expect(add.match(/api\.message\(/g)).toHaveLength(1)
    expect(add.match(/api\.messageUpload\(/g)).toHaveLength(1)
    const send = add.slice(add.indexOf('async function send()'), add.indexOf('return ('))
    expect(send).toContain('api.message(orderId')
    expect(send).toContain('api.messageUpload(id, f)')
    expect(add.match(/send\(\)/g)).toHaveLength(2)
    expect(add).toContain('onClick={() => void send()} data-add-file-send')
    for (const shown of ['{f.name}', '{fileSize(f.size)}', "t('network.addFileNote')", "t('network.addFileSend', { clinic: clinicName })", "t('network.addFileCancel')"]) expect(add).toContain(shown)
  })
})

describe('the Messages tab', () => {
  const row = (key: string, messages: number, created_at: string) => ({ o: { messages, created_at }, key, open: () => 'order', talk: () => 'talk' })
  const notice = (clinic: string, order: string, at: string, read = true, kind = 'message') =>
    ({ kind, order_id: order, created_at: at, read_at: read ? at : null, conn: { clinic_id: clinic } })

  it('the orders with a conversation, the latest written to first, with what is unread; opening one opens its conversation', () => {
    const rows = [row('c1:a', 2, '2026-11-01'), row('c1:b', 0, '2026-11-20'), row('c2:c', 1, '2026-11-10'), row('c2:d', 0, '2026-11-25')]
    const list = conversationsOf(rows, [
      notice('c1', 'a', '2026-11-28T10:00', false), notice('c1', 'a', '2026-11-27T10:00', false),
      notice('c2', 'c', '2026-11-12T09:00'),
      // A message notice before the order list knows of the message still counts; another kind does not.
      notice('c2', 'd', '2026-11-29T08:00', false), notice('c1', 'b', '2026-11-30T08:00', false, 'ready'),
    ])
    expect(list.map(r => [r.key, r.at, r.unread])).toEqual([
      ['c2:d', '2026-11-29T08:00', 1], ['c1:a', '2026-11-28T10:00', 2], ['c2:c', '2026-11-12T09:00', 0],
    ])
    expect(list[0].open()).toBe('talk')
  })

  it('without notices, by when the order was made', () => {
    const list = conversationsOf([row('c:a', 1, '2026-10-01'), row('c:b', 3, '2026-10-05')], [])
    expect(list.map(r => r.key)).toEqual(['c:b', 'c:a'])
  })
})
