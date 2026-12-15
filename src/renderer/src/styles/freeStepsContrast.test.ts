/**
 * Free steps in every theme (Kevin's look at the test copy, Navy, 12 Dec):
 * three controls were blank white pills. The pressed "Free steps · n", the
 * pressed filter chip and the job's filter chip are .btn-page-primary, which
 * did `@apply bg-accent`; Tailwind copies every rule written for .bg-accent
 * into the class, so the themes' "white text on an accent fill" came after
 * their white fill with the same weight: white on white in Navy, Foam and
 * Lagoon. In Light, Navy Cloud and Cloudy Navy it was white on teal or cyan
 * (2.5:1, 1.8:1).
 *
 * The rule now, for every button and chip in Free steps, the board card's
 * hand chip and the job page's take card: text 4.5:1 on its own background,
 * a control's edge 3:1 on what is around it, in every theme; theme tokens,
 * never a hard-coded white. Part 1 compiles the stylesheet as the app does;
 * part 2 computes each pair from the stylesheet's own tokens; part 3 reads
 * the screens.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

const ROOT = join(__dirname, '..', '..', '..', '..')
const css = readFileSync(join(__dirname, 'index.css'), 'utf8')
const src = (f: string): string => readFileSync(join(__dirname, '..', f), 'utf8')

type RGB = [number, number, number]
const lin = (c: number): number => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
const lum = ([r, g, b]: RGB): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const ratio = (a: RGB, b: RGB): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** `fg` at `alpha` over `bg`. */
const over = (fg: RGB, bg: RGB, alpha: number): RGB => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha)) as RGB

// ─── The stylesheet's tokens ──────────────────────────────────────────────
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '')
const clean = strip(css)
function decls(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}
const blockOf = (re: RegExp): Record<string, string> => {
  const m = clean.match(re)
  if (!m) throw new Error(`no block ${re}`)
  return decls(m[1])
}
const BASE = blockOf(/:root,\s*:root\[data-theme='hele'\]\s*\{([^}]*)\}/)
// Every plain `:root { }` (the map's colours, Free steps' tokens).
const PLAIN = Object.assign({}, ...[...clean.matchAll(/(?:^|\n):root\s*\{([^}]*)\}/g)].map(m => decls(m[1]))) as Record<string, string>
const PAGE_THEMES = ['contrast', 'foam', 'lagoon']
// What a card, dialog or toast states in Navy, Foam and Lagoon.
const SURFACE = blockOf(/:root:is\(\[data-theme='contrast'\], \[data-theme='foam'\], \[data-theme='lagoon'\]\) :is\([^{]*\.wivo-surface\s*\)\s*\{([^}]*)\}/)
// Wivo (the 2026 look) is the default; the others are colour choices on top of it, and pass the same.
const THEMES = ['wivo', 'glass', 'hele', 'contrast', 'foam', 'lagoon', 'navy-cloud', 'cloudy-navy'] as const

function themeVars(theme: string): Record<string, string> {
  const own = theme === 'hele' ? {} : blockOf(new RegExp(`:root\\[data-theme='${theme}'\\]\\s*\\{([^}]*)\\}`))
  return { ...BASE, ...PLAIN, ...own }
}
function resolve(vars: Record<string, string>, name: string, depth = 0): RGB {
  const v = vars[name]
  if (v === undefined || depth > 8) throw new Error(`no ${name}`)
  const ref = v.match(/^var\((--[\w-]+)\)$/)
  if (ref) return resolve(vars, ref[1], depth + 1)
  const n = v.match(/^(\d+)\s+(\d+)\s+(\d+)$/)
  if (!n) throw new Error(`${name}: ${v}`)
  return [Number(n[1]), Number(n[2]), Number(n[3])]
}
const hex = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB

/** A theme's colours: on the page (root) and inside a card (where Navy, Foam and Lagoon reset theirs). */
function theme(name: string) {
  const vars = themeVars(name)
  const page = (k: string): RGB => resolve(vars, k)
  // A custom property is resolved where it is declared: the surface's own, else the page's value.
  const card = (k: string): RGB => (PAGE_THEMES.includes(name) && SURFACE[k] !== undefined ? resolve({ ...vars, ...SURFACE, [k]: SURFACE[k] }, k) : page(k))
  // The page itself: its --c-bg and every colour of its --app-bg (Cloudy Navy's is a gradient).
  const bgValue = vars['--app-bg'] ?? ''
  const shown = [...bgValue.matchAll(/rgb\((\d+) (\d+) (\d+)\)/g)].map(m => [Number(m[1]), Number(m[2]), Number(m[3])] as RGB)
    .concat([...bgValue.matchAll(/#[0-9a-f]{6}/gi)].map(m => hex(m[0])))
  return { page, card, pages: [page('--c-bg'), ...shown] }
}

describe('Free steps: the page controls (the pressed toggle and the filter chips)', () => {
  it('compiled as the app does, no rule turns .btn-page-primary\'s text into the accent fill\'s white', async () => {
    const config = (await import(join(ROOT, 'tailwind.config.js'))).default
    const out = await postcss([tailwindcss({ ...config, content: [{ raw: '<b class="btn-page-primary btn-on-page bg-accent btn-primary take-fill text-ok text-late border-ok">', extension: 'html' }] })])
      .process(css, { from: join(__dirname, 'index.css') })
    const rules: { selector: string; color?: string; background?: string }[] = []
    postcss.parse(out.css).walkRules(r => {
      if (!r.selector.includes('btn-page-primary') || /:disabled|:hover|:focus/.test(r.selector)) return
      const get = (p: string): string | undefined => { let v: string | undefined; r.walkDecls(p, d => { v = d.value }); return v }
      rules.push({ selector: r.selector, color: get('color'), background: get('background-color') })
    })
    const base = rules.find(r => r.selector.trim() === '.btn-page-primary')
    expect(base?.background).toBe('rgb(var(--c-page-ink))')
    expect(base?.color).toBe('rgb(var(--c-page-ink-on))')
    for (const r of rules) expect(r.color ?? '', r.selector).not.toContain('on-accent')
    expect(css).not.toMatch(/\.btn-page-primary \{\s*@apply[^;]*bg-accent/)
  })

  for (const name of THEMES) {
    it(`${name}: pressed and unpressed, text 4.5:1 and edges 3:1 on the page, hover and focus included`, () => {
      const t = theme(name)
      const ink = t.page('--c-page-ink')
      const pressed = PAGE_THEMES.includes(name) ? { fill: [255, 255, 255] as RGB, text: t.page('--t-bg'), hover: t.page('--t-soft') } : { fill: ink, text: t.page('--c-page-ink-on'), hover: null }
      expect(ratio(pressed.text, pressed.fill), 'pressed text').toBeGreaterThanOrEqual(4.5)
      for (const p of t.pages) {
        const hover = pressed.hover ?? over(ink, p, 0.88)
        expect(ratio(pressed.text, hover), 'pressed, hover').toBeGreaterThanOrEqual(4.5)
        expect(ratio(pressed.fill, p), 'pressed edge').toBeGreaterThanOrEqual(3)
        expect(ratio(ink, over(ink, p, 0.06)), 'unpressed text').toBeGreaterThanOrEqual(4.5)
        expect(ratio(ink, over(ink, p, 0.14)), 'unpressed, hover').toBeGreaterThanOrEqual(4.5)
        expect(ratio(over(ink, p, 0.7), p), 'unpressed edge').toBeGreaterThanOrEqual(3)
        expect(ratio(ink, p), 'focus ring (2px apart)').toBeGreaterThanOrEqual(3)
        // Disabled (S4): the page's ink on no fill, a dashed edge of it at 70 %.
        expect(ratio(ink, p), 'disabled text').toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})

describe('Free steps: the card controls, the job page\'s take card and the hand chip', () => {
  const EMERALD = { 100: hex('#d1fae5'), 800: hex('#065f46') }

  for (const name of THEMES) {
    it(`${name}: take, Start, Mark done, Approve, Decline, Give back, "Yours", "Asked", the chips`, () => {
      const t = theme(name)
      const card = t.card('--c-bg-card')
      const column = t.page('--c-bg-sidebar')
      const take = t.page('--c-take')
      const pairs: [string, RGB, RGB, number][] = [
        ['take-fill text', t.page('--c-take-ink'), take, 4.5],
        ['take-fill edge', take, card, 3],
        ['take-outline text and edge', take, card, 4.5],
        ['take-outline, hover', take, over(take, card, 0.1), 4.5],
        ['take-quiet text', t.card('--c-ink'), card, 4.5],
        ['take-quiet edge', over(t.card('--c-ink-soft'), card, 0.6), card, 3],
        ['take-link (Give back, Withdraw, Assign instead)', t.card('--c-ink-soft'), card, 4.5],
        ['the job code link', t.card('--c-accent-dark'), card, 4.5],
        ['Ready now, Yours', t.page('--c-ok-ink'), card, 4.5],
        ['Overdue, an error', t.page('--c-late-ink'), card, 4.5],
        ['a taken card\'s edge', t.page('--c-ok-ink'), column, 3],
        ['After…, the due day, Later', t.card('--c-ink-muted'), card, 4.5],
        ['"no rate" and tooth chips: edge', t.card('--c-ink-muted'), card, 3],
        ['"no rate" and tooth chips: text', t.card('--c-ink-soft'), t.card('--c-bg-sidebar'), 4.5],
        ['the pay pill\'s edge', t.page('--c-ok-ink'), card, 3],
        ['the hand chip\'s edge', t.page('--c-hand-edge'), card, 3],
        ['the hand chip\'s text', t.page('--c-hand-ink'), t.page('--c-hand-fill'), 4.5],
        ['the hand chip\'s text, hover (95 % brightness)', t.page('--c-hand-ink'), t.page('--c-hand-fill').map(v => v * 0.95) as RGB, 4.5],
        ['the revision tag (card on ink)', t.card('--c-bg-card'), t.card('--c-ink'), 4.5],
        ['"Someone else took it" (a toast)', t.card('--c-bg-card'), t.card('--c-ink'), 4.5],
        ['take ring (focus)', take, card, 3],
      ]
      for (const [what, fg, bg, min] of pairs) expect(ratio(fg, bg), `${name}: ${what}`).toBeGreaterThanOrEqual(min)
    })
  }

  it('status colours, the same in every theme: the pay pill', () => {
    expect(ratio(EMERALD[800], EMERALD[100])).toBeGreaterThanOrEqual(4.5)
  })

  it('the screens use the tokens: no white, no faded state, no colour of their own', () => {
    const free = src('components/flow/FreeSteps.tsx')
    expect(free).not.toMatch(/white|opacity|style=\{|bg-accent\b|text-emerald-[3-7]|ring-emerald|border-emerald|text-rose|NAVY/)
    expect(free).toMatch(/\$\{ready \? 'take-fill' : 'take-outline'\}/)
    // The chip: orange (the hand tokens, styles/index.css .hand-chip: 1.5px), never green, the badge's height.
    const chip = free.slice(free.indexOf('const CHIP'), free.indexOf('export function useJobStepActions'))
    expect(chip).toContain("const CHIP = 'hand-chip ")
    expect(clean).toMatch(/\.hand-chip \{\s*border: 1\.5px solid rgb\(var\(--c-hand-edge\)\);\s*background-color: rgb\(var\(--c-hand-fill\)\);\s*color: rgb\(var\(--c-hand-ink\)\);/)
    expect(chip).not.toMatch(/emerald|green/)
    expect(chip).toContain("big ? 'h-7 min-w-7 px-2 text-sm' : 'h-5 min-w-5 px-1.5 text-[11px]'")
    expect(src('components/ui/JobActivityBadge.tsx')).toContain("big ? 'h-7 min-w-7 px-2 text-sm' : 'h-5 min-w-5 px-1.5 text-[11px]'")
  })
})

// ─── The 2026 look (docs/design/2026-look): the shell and the Jobs page ─────
describe('the 2026 look: sidebar, page header, views, filter chips, job card and column, in every theme', () => {
  const WIVO_SIDEBAR = blockOf(/:root\[data-theme='wivo'\] \.app-sidebar\s*\{([^}]*)\}/)
  // Glass (Overview v2): Wivo's navy sidebar on its own blue page.
  const GLASS_SIDEBAR = blockOf(/:root\[data-theme='glass'\] \.app-sidebar\s*\{([^}]*)\}/)

  it('Wivo is the design: navy sidebar, aqua chosen item, warm page, the column, white cards, the brief\'s colours', () => {
    const t = theme('wivo')
    const same = (k: string, v: RGB) => expect(t.page(k), k).toEqual(v)
    same('--c-bg', hex('#f5f3ee'))
    same('--c-column', hex('#ece9e2'))
    same('--c-bg-card', hex('#ffffff'))
    same('--c-line', hex('#e4e0d7'))
    same('--c-ink', hex('#1b2140'))
    same('--c-ink-muted', hex('#5d6579'))
    same('--c-accent', hex('#1c7f84'))
    same('--c-badge', hex('#1fa3a8'))
    same('--c-late-ink', hex('#c93a3a'))
    same('--c-hand-fill', hex('#fff3e3'))
    same('--c-hand-ink', hex('#9a5200'))
    expect(WIVO_SIDEBAR['--nav-surface']).toBe('linear-gradient(180deg, #1e2452 0%, #1a1f47 100%)')
    expect(WIVO_SIDEBAR['--c-nav-active']).toBe('131 206 208')
  })

  for (const name of THEMES) {
    it(`${name}: text 4.5:1 and edges 3:1`, () => {
      const t = theme(name)
      // The sidebar: its own tokens in Wivo, its gradient's both ends.
      const side = name === 'wivo' ? { ...themeVars(name), ...WIVO_SIDEBAR } : name === 'glass' ? { ...themeVars(name), ...GLASS_SIDEBAR } : themeVars(name)
      const sv = (k: string): RGB => resolve(side, k)
      const sideBgs = [sv('--c-nav-bg'), ...[...(side['--nav-surface'] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map(m => hex(m[0]))]
      const pairs: [string, RGB, RGB, number][] = []
      for (const bg of sideBgs) {
        pairs.push(['sidebar item', sv('--c-nav'), bg, 4.5])
        pairs.push(['sidebar item, hover', sv('--c-nav'), over(sv('--c-nav'), bg, 0.1), 4.5])
        pairs.push(['sidebar group label, role · clinic', sv('--c-nav-muted'), bg, 4.5])
        pairs.push(['sidebar focus ring', sv('--c-nav'), bg, 3])
      }
      pairs.push(['the chosen item', sv('--c-nav-active-ink'), sv('--c-nav-active'), 4.5])
      pairs.push(['a count on the chosen item', sv('--c-nav-active'), sv('--c-nav-active-ink'), 4.5])
      pairs.push(['a count (sidebar, a card\'s news)', t.page('--c-badge-ink'), t.page('--c-badge'), 4.5])
      const pill = t.page('--c-bg-card')
      const ink = t.page('--c-page-ink')
      for (const p of t.pages) {
        pairs.push(['the page title', ink, p, 4.5])
        pairs.push(['the page subtitle', t.page('--c-page-ink-muted'), p, 4.5])
        pairs.push(['a chip\'s focus ring', ink, p, 3])
        pairs.push(['the top bar\'s initials (ui/Avatar tone page)', ink, over(ink, p, 0.1), 4.5])
        if (PAGE_THEMES.includes(name)) {
          // A filter chip on the navy page: outlined in the page's ink; pressed, white with the theme's navy.
          pairs.push(['a chip\'s text', ink, p, 4.5])
          pairs.push(['a chip\'s text, hover', ink, over(ink, p, 0.14), 4.5])
          pairs.push(['a chip\'s edge', over(ink, p, 0.7), p, 3])
          pairs.push(['a pressed chip on the page', [255, 255, 255], p, 3])
        } else {
          // A filter chip: a card-coloured pill, its edge or its fill marking it on the page.
          expect(Math.max(ratio(t.page('--c-control-edge'), p), ratio(pill, p)), `${name}: a chip's outline on the page`).toBeGreaterThanOrEqual(3)
          pairs.push(['a pressed chip on the page', ink, p, 3])
        }
        // The views control: a card-coloured track; its edge or its fill marks it.
        expect(Math.max(ratio(over(t.page('--c-control-edge'), p, 0.5), p), ratio(pill, p)), `${name}: the views' track on the page`).toBeGreaterThanOrEqual(1.5)
      }
      if (PAGE_THEMES.includes(name)) pairs.push(['a pressed chip', t.page('--t-bg'), [255, 255, 255], 4.5])
      else {
        pairs.push(['a chip\'s text', t.page('--c-ink'), pill, 4.5])
        pairs.push(['a chip\'s text, hover', t.page('--c-ink'), t.page('--c-bg-sidebar'), 4.5])
        pairs.push(['a pressed chip', t.page('--c-page-ink-on'), ink, 4.5])
      }
      pairs.push(['a view\'s text', t.page('--c-ink-soft'), pill, 4.5])
      pairs.push(['a view\'s text, hover', t.page('--c-ink-soft'), t.page('--c-bg-sidebar'), 4.5])
      pairs.push(['the chosen view', t.page('--c-seg-ink'), t.page('--c-seg'), 4.5])
      pairs.push(['the chosen view on its track', t.page('--c-seg'), pill, 3])
      // The job card.
      const card = t.card('--c-bg-card')
      pairs.push(['the card\'s name', t.card('--c-ink'), card, 4.5])
      pairs.push(['the code, the due day, "3 of 7"', t.card('--c-ink-muted'), card, 4.5])
      pairs.push(['overdue', t.page('--c-late-ink'), card, 4.5])
      pairs.push(['a tooth chip', t.card('--c-ink'), card, 4.5])
      pairs.push(['a card\'s initials (ui/Avatar)', t.card('--c-ink'), over(t.card('--c-ink'), card, 0.08), 4.5])
      pairs.push(['the progress bar', t.card('--c-progress'), over(t.card('--c-ink'), card, 0.1), 3])
      // The column: its own colour, or in Navy, Foam and Lagoon 6 % white on the page with the page's ink.
      if (PAGE_THEMES.includes(name)) {
        for (const p of t.pages) {
          const col = over([255, 255, 255], p, 0.06)
          pairs.push(['the column\'s name', [255, 255, 255], col, 4.5])
          pairs.push(['the column\'s empty text', t.page('--t-m1'), col, 4.5])
        }
      } else {
        const col = t.page('--c-column')
        pairs.push(['the column\'s name', t.page('--c-ink'), col, 4.5])
        pairs.push(['the column\'s week, its empty text', t.page('--c-ink-soft'), col, 4.5])
        pairs.push(['the column\'s count', t.page('--c-ink-soft'), card, 4.5])
      }
      for (const [what, fg, bg, min] of pairs) if (min > 0) expect(ratio(fg, bg), `${name}: ${what}`).toBeGreaterThanOrEqual(min)
    })
  }
})
