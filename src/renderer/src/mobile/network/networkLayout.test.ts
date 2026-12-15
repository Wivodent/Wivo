/**
 * The phone's Network layout (Kevin, 2026-12-01): four even tabs and New order
 * as a round "+" above them; the conversation the whole screen with its box
 * pinned to the bottom; New order's Back / Next pinned to the bottom; Terms ·
 * Privacy only on sign-in and Profile. Read from the source, and the Messages
 * tab's list from its function.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { conversationsOf } from './conversations'

const SRC = readFileSync(join(__dirname, 'NetworkApp.tsx'), 'utf8').replace(/\r\n/g, '\n')
const fn = (name: string): string => {
  const at = SRC.indexOf(`\nfunction ${name}(`)
  expect(at, name).toBeGreaterThan(0)
  return SRC.slice(at, SRC.indexOf('\n}\n', at))
}

describe('the tab bar and New order', () => {
  it('four even tabs, in order, and no New order among them', () => {
    const nav = fn('BottomNav')
    expect([...nav.matchAll(/item\('(\w+)'/g)].map(m => m[1])).toEqual(['orders', 'clinics', 'messages', 'profile'])
    expect(nav).toContain('flex-1 basis-0')
    expect(nav).not.toMatch(/Plus|onNew|newOrder/)
  })

  it('the round "+" floats above the tabs on Orders and Clinics only; Orders has "+ New order" at its top', () => {
    const home = fn('Home')
    const tab = (k: string) => home.slice(home.indexOf(`{tab === '${k}' && (`), home.indexOf('\n      )}', home.indexOf(`{tab === '${k}' && (`)))
    expect(tab('orders')).toContain('<NewOrderFab')
    expect(tab('clinics')).toContain('<NewOrderFab')
    expect(home.match(/<NewOrderFab/g)).toHaveLength(2)
    expect(tab('orders')).toMatch(/<h2[^>]*>\{t\('network.myOrders'\)\}<\/h2>[\s\S]*<Plus size=\{18\} aria-hidden="true" \/> \{t\('network.newOrder'\)\}/)
    const fab = fn('NewOrderFab')
    expect(fab).toContain("bottom: 'calc(4.5rem + env(safe-area-inset-bottom))'")
    expect(fab).toMatch(/fixed inset-x-0/)
    // White with a navy ring: seen on the navy page and on the white cards.
    expect(fab).toMatch(/rounded-full bg-bg-card text-accent[^"]*ring-2 ring-accent/)
  })
})

describe('the screens', () => {
  it('the conversation fills the screen: the messages scroll, the box to write in is pinned under them, nothing navy below', () => {
    const shell = fn('Shell')
    expect(shell).toContain("fill ? 'flex h-[100dvh] flex-col' : 'min-h-[100dvh]'")
    expect(shell).toContain('<main className="flex min-h-0 flex-1 flex-col">{children}</main>')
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

  it("New order's Back / Next bar is pinned to the bottom of the screen, with room left for it", () => {
    const order = fn('NewOrder')
    expect(order).toMatch(/data-order-bar className="fixed inset-x-0 bottom-0 z-topbar [^"]*bg-bg-card"/)
    expect(order).toContain('<div aria-hidden="true" className="h-20" />')
    expect(order).not.toMatch(/sticky bottom-0/)
  })

  it('Terms · Privacy and the build line only on sign-in and Profile', () => {
    expect(fn('Shell')).toMatch(/\{legal && \(\s*<footer/)
    const legal = [...SRC.matchAll(/<Shell\b[^>]*\blegal\b[^>]*>/g)].map(m => m[0])
    expect(legal).toHaveLength(2)
    expect(fn('SignInForm')).toContain('<Shell legal>')
    expect(fn('Home')).toContain("legal={tab === 'profile'}")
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
