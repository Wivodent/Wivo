/**
 * The Contrast theme's rule, guarded (2.3.2, after the first test on the test
 * copy turned the text in every Settings card white):
 *
 *   - On-background text (text-page-ink, text-page-muted, text-chrome-*) is
 *     for things placed straight on the navy page: page titles, back links,
 *     tab bars. NEVER inside a card, dialog, dropdown, popover or field.
 *   - The ordinary text tokens stay dark everywhere; the page shell must not
 *     flip them, and every surface resets them, so nothing inside a card can
 *     inherit a light colour.
 *
 * Part 1 walks every .tsx file's JSX and fails on an on-background class
 * inside a light surface written in the same file. Part 2 reads the
 * stylesheet and fails if the Contrast block flips the ink tokens on the page
 * or stops resetting them on surfaces.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

const ROOT = join(__dirname, '..')
const ON_BACKGROUND = /(^|[\s:])(text-page-ink|text-page-muted|text-chrome-text|text-chrome-muted|text-chrome-faint)(\/\d+)?(?=\s|$)/
// A light surface: its own background is light, so its text must be dark.
const SURFACE = /(^|[\s])(card|bg-bg-card(\/\d+)?|bg-white(\/\d+)?|bg-bg-sidebar(\/\d+)?)(?=\s|$)/
// A wrapper whose direct <section> children are cards (SettingsPage, the phone's Settings).
const SECTIONS_ARE_CARDS = /\[&>section\]:card/
const SURFACE_ROLES = new Set(['dialog', 'alertdialog', 'menu', 'listbox', 'tooltip'])

function tsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...tsxFiles(p))
    else if (p.endsWith('.tsx') && !p.endsWith('.test.tsx')) out.push(p)
  }
  return out
}

/** Every string written into an attribute's value: literals, template parts, branches of a ternary. */
function attrText(init: ts.JsxAttributeValue | undefined): string {
  if (!init) return ''
  const parts: string[] = []
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) parts.push(n.text)
    else if (ts.isTemplateExpression(n)) {
      parts.push(n.head.text)
      n.templateSpans.forEach(s => { visit(s.expression); parts.push(s.literal.text) })
      return
    }
    ts.forEachChild(n, visit)
  }
  visit(init)
  return parts.join(' ')
}

function attrsOf(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): { cls: string; role: string } {
  let cls = ''
  let role = ''
  for (const a of el.attributes.properties) {
    if (!ts.isJsxAttribute(a)) continue
    const name = a.name.getText()
    if (name === 'className') cls = attrText(a.initializer)
    if (name === 'role') role = attrText(a.initializer)
  }
  return { cls, role }
}

/** On-background classes written inside a light surface, in one file. */
export function onBackgroundInsideSurface(source: string, fileName = 'x.tsx'): { line: number; cls: string }[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: { line: number; cls: string }[] = []
  // `sectionsAreCards`: the nearest enclosing element said `[&>section]:card`,
  // so a <section> met before any other element is a card.
  const walk = (n: ts.Node, inSurface: boolean, sectionsAreCards = false): void => {
    let opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement | null = null
    if (ts.isJsxElement(n)) opening = n.openingElement
    else if (ts.isJsxSelfClosingElement(n)) opening = n
    if (opening) {
      const { cls, role } = attrsOf(opening)
      if (inSurface && ON_BACKGROUND.test(cls)) {
        found.push({ line: sf.getLineAndCharacterOfPosition(opening.getStart()).line + 1, cls: cls.trim().slice(0, 120) })
      }
      const isSectionCard = sectionsAreCards && opening.tagName.getText() === 'section'
      // A page inside a surface (the Add Job wizard's scroll area) is a page again.
      const startsPage = /(^|\s)(wizard-page|theme-page)(\s|$)/.test(cls)
      const inside = !startsPage && (inSurface || isSectionCard || SURFACE.test(cls) || SURFACE_ROLES.has(role))
      const childSections = SECTIONS_ARE_CARDS.test(cls)
      if (ts.isJsxElement(n)) n.children.forEach(c => walk(c, inside, childSections))
      return
    }
    // A fragment passes the wrapper's rule on to its children.
    if (ts.isJsxFragment(n)) { n.children.forEach(c => walk(c, inSurface, sectionsAreCards)); return }
    ts.forEachChild(n, c => walk(c, inSurface, sectionsAreCards))
  }
  walk(sf, false)
  return found
}

describe('on-background text never sits inside a card (Contrast)', () => {
  it('the checker finds it, and leaves page-level text alone', () => {
    expect(onBackgroundInsideSurface(`
      const A = () => <div className="card p-4"><h3 className="text-page-ink">x</h3></div>
      const B = () => <main><h1 className="text-2xl text-page-ink">x</h1><div className="card"><p className="text-ink">y</p></div></main>
      const C = () => <div className={\`grid \${x ? 'a' : 'b'} [&>section]:card\`}><section><span className={cond ? 'text-page-muted' : ''}>z</span></section></div>
      const D = () => <div role="dialog"><button className="text-chrome-text">q</button></div>
      const E = () => <div className="[&>section]:card">{a && <section><b className="text-page-ink">in a card</b></section>}<p className="text-page-muted">on the page</p><div><section><i className="text-page-ink">nested, not a card</i></section></div></div>
    `).map(f => f.line)).toEqual([2, 4, 5, 6])
  })

  it('holds in every component', () => {
    const problems: string[] = []
    for (const file of tsxFiles(ROOT)) {
      for (const f of onBackgroundInsideSurface(readFileSync(file, 'utf8'), file)) {
        problems.push(`${relative(ROOT, file)}:${f.line}  ${f.cls}`)
      }
    }
    expect(problems).toEqual([])
  })
})

describe('the Contrast stylesheet keeps the rule', () => {
  const css = readFileSync(join(ROOT, 'styles', 'index.css'), 'utf8')
  const rule = (selector: RegExp): string => {
    const m = css.match(new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`))
    return m ? m[1] : ''
  }

  it('the page shell does not flip the text tokens', () => {
    const shell = rule(/:root:is\(\[data-theme='contrast'\], \[data-theme='foam'\], \[data-theme='lagoon'\]\) \.theme-page/)
    expect(shell).not.toBe('')
    expect(shell).not.toMatch(/--c-(ink|accent)/)
  })

  it('the ordinary text tokens are dark at the root', () => {
    const root = rule(/:root\[data-theme='contrast'\]/)
    for (const token of ['--c-ink', '--c-ink-muted', '--c-ink-faint']) {
      const m = root.match(new RegExp(`${token}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`))
      expect(m, token).not.toBeNull()
      const [r, g, b] = (m as RegExpMatchArray).slice(1, 4).map(Number)
      expect(Math.max(r, g, b), token).toBeLessThan(140)
    }
  })

  it('every surface resets the tokens: cards, settings sections, dialogs, menus, fields', () => {
    const m = css.match(/:root:is\(\[data-theme='contrast'\], \[data-theme='foam'\], \[data-theme='lagoon'\]\) :is\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*\{([^}]*)\}/)
    expect(m).not.toBeNull()
    const [, selectors, body] = m as RegExpMatchArray
    for (const s of ['.card', '.settings-cards > section', "[role='dialog']", "[role='menu']", "[role='listbox']", '.input']) {
      expect(selectors, s).toContain(s)
    }
    expect(body).toMatch(/--c-ink:\s*17 20 38/)
    expect(body).toMatch(/--c-page-ink:/)
  })
})

// ─── The Add Job wizard's page (Kevin, 2026-12-01) ──────────────────────────
// Its scroll area is a page like every other: navy in Contrast, with white
// cards on it. So text written straight on it uses the on-background tokens
// (text-page-ink, text-page-muted), and ordinary ink only inside a surface.

const INK = /(^|[\s])(text-ink|text-ink-soft|text-ink-muted|text-ink-faint)(\/\d+)?(?=\s|$)/
/** A pale tint is solid pale in Contrast (index.css): a surface too. */
const PALE = /(^|[\s])bg-(amber|yellow|red|rose|emerald|green|orange|sky|blue)-500\/\d+(?=\s|$)|(^|[\s])bg-(accent|bg-sidebar)\/\d+(?=\s|$)/
/** Components that are a card themselves. */
const CARD_COMPONENTS = new Set(['SectionCard', 'SelectableCard', 'Card'])

/**
 * Ordinary ink written straight on a page, in one file: what the components
 * named in `pageRoots` draw is on the page (a wizard step), what other
 * components in the file draw is not looked at (a helper used in a card); an
 * element with `wizard-page` or `theme-page` starts a page inside a surface.
 * `constants` resolves class names kept in constants (wizardTheme).
 */
export function inkOnPage(source: string, pageRoots: string[], constants: Record<string, string> = {}): { line: number; cls: string }[] {
  const sf = ts.createSourceFile('x.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: { line: number; cls: string }[] = []
  const text = (init: ts.JsxAttributeValue | undefined): string => {
    if (!init) return ''
    const parts: string[] = []
    const visit = (n: ts.Node): void => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) parts.push(n.text)
      else if (ts.isIdentifier(n) && constants[n.text]) parts.push(constants[n.text])
      else if (ts.isTemplateExpression(n)) {
        parts.push(n.head.text)
        n.templateSpans.forEach(s => { visit(s.expression); parts.push(s.literal.text) })
        return
      }
      ts.forEachChild(n, visit)
    }
    visit(init)
    return parts.join(' ')
  }
  const walk = (n: ts.Node, onPage: boolean): void => {
    let opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement | null = null
    if (ts.isJsxElement(n)) opening = n.openingElement
    else if (ts.isJsxSelfClosingElement(n)) opening = n
    if (opening) {
      let cls = ''
      let role = ''
      for (const a of opening.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue
        if (a.name.getText() === 'className') cls = text(a.initializer)
        if (a.name.getText() === 'role') role = text(a.initializer)
      }
      const page = /(^|\s)(wizard-page|theme-page)(\s|$)/.test(cls)
      const surface = SURFACE.test(cls) || PALE.test(cls) || SURFACE_ROLES.has(role) || CARD_COMPONENTS.has(opening.tagName.getText())
      if (onPage && !page && !surface && INK.test(cls)) {
        found.push({ line: sf.getLineAndCharacterOfPosition(opening.getStart()).line + 1, cls: cls.trim().slice(0, 120) })
      }
      const childOnPage = page || (onPage && !surface)
      // JSX handed over in a prop (chart={<>…</>}) is drawn where the element puts it: as its children.
      for (const a of opening.attributes.properties) if (ts.isJsxAttribute(a) && a.initializer) walk(a.initializer, childOnPage)
      if (ts.isJsxElement(n)) n.children.forEach(c => walk(c, childOnPage))
      return
    }
    // A component of the file: on the page if it is one of the roots.
    const name = (ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name && ts.isIdentifier(n.name) ? n.name.text : null
    ts.forEachChild(n, c => walk(c, name ? pageRoots.includes(name) : onPage))
  }
  walk(sf, false)
  return found
}

describe('the Add Job wizard is a page in Contrast: navy outside its cards', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
  const css = readFileSync(join(ROOT, 'styles', 'index.css'), 'utf8')

  it('the checker finds ink straight on the page, and leaves cards and tints alone', () => {
    expect(inkOnPage(`
      const A = () => <div><p className="text-ink-muted">on the page</p></div>
      const B = () => <SectionCard><p className="text-ink">in a card</p></SectionCard>
      const C = () => <div className="bg-rose-500/10"><p className="text-ink-soft">a pale tint</p></div>
      const D = () => <button className="bg-bg-card text-ink-soft">its own surface</button>
      const E = () => <p className={HELP}>from a constant</p>
      const G = () => <Columns chart={<p className="text-ink-soft">in a prop</p>} />
      function Helper() { return <p className="text-ink-muted">used in a card</p> }
    `, ['A', 'B', 'C', 'D', 'E', 'G'], { HELP: 'text-base text-ink-muted' }).map(f => f.line)).toEqual([2, 6, 7])
    expect(inkOnPage(`const F = () => <div className="bg-bg-card"><div className="wizard-page"><h2 className="text-ink">x</h2></div></div>`, [])).toHaveLength(1)
  })

  it('the wizard\'s scroll area is a page: navy in Contrast, with light on-background text again inside the white panel', () => {
    const shell = read('components/NewJobWizard/WizardShell.tsx')
    expect(shell).toMatch(/ref=\{scrollRef\} className="[^"]*\btheme-page wizard-page\b/)
    expect(shell).not.toMatch(/ref=\{scrollRef\} className="[^"]*bg-bg-sidebar/)
    // In the other themes it keeps its colour.
    expect(css).toMatch(/\.wizard-page\s*\{[^}]*background-color:\s*rgb\(var\(--c-bg-sidebar\)\)/)
    const contrast = css.match(/:root:is\(\[data-theme='contrast'\], \[data-theme='foam'\], \[data-theme='lagoon'\]\) \.wizard-page\s*\{([^}]*)\}/)
    expect(contrast).not.toBeNull()
    expect((contrast as RegExpMatchArray)[1]).toMatch(/--c-page-ink:\s*255 255 255/)
    expect((contrast as RegExpMatchArray)[1]).toMatch(/--c-page-ink-muted:/)
  })

  it('nothing on the wizard\'s page is written in card ink: the shell, the three steps and what they put straight on the page', async () => {
    const theme = await import('../components/NewJobWizard/wizardTheme')
    const constants = Object.fromEntries(Object.entries(theme).filter(([, v]) => typeof v === 'string')) as Record<string, string>
    const problems: string[] = []
    const files: [string, string[]][] = [
      ['components/NewJobWizard/WizardShell.tsx', []],
      ['components/NewJobWizard/steps/StepOrder.tsx', ['StepOrder']],
      ['components/NewJobWizard/steps/StepCase.tsx', ['StepCase']],
      ['components/NewJobWizard/case/CaseBoard.tsx', ['CaseBoard']],
      ['components/NewJobWizard/steps/StepFinish.tsx', ['StepFinish']],
      ['components/NewJobWizard/steps/StepProduction.tsx', ['StepProduction']],
      ['components/NewJobWizard/case/CaseColumns.tsx', ['CaseColumns']],
      // StepProduction puts these straight on the page on a case job.
      ['components/NewJobWizard/production/PartnerShare.tsx', ['PartnerShare']],
    ]
    for (const [file, root] of files) {
      for (const f of inkOnPage(read(file), root, constants)) problems.push(`${file}:${f.line}  ${f.cls}`)
    }
    expect(problems).toEqual([])
  })
})

// ─── A bar's own colours (the invisible bell, Contrast, 2026-12-01) ─────────
// The desktop top bar is the nav bar (bg-nav-bg: light in Contrast) and takes
// text-nav; a chrome bar (bg-chrome: navy in Contrast) takes text-chrome-*.
// White chrome text on the light nav bar disappears.
describe('a control takes the colours of the bar it sits on', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

  /** In one file: chrome text inside a nav bar, or nav text inside a chrome bar. */
  function wrongBarTokens(source: string): string[] {
    const sf = ts.createSourceFile('x.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const found: string[] = []
    const walk = (n: ts.Node, bar: 'nav' | 'chrome' | null): void => {
      let opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement | null = null
      if (ts.isJsxElement(n)) opening = n.openingElement
      else if (ts.isJsxSelfClosingElement(n)) opening = n
      if (opening) {
        const { cls, role } = attrsOf(opening)
        const line = sf.getLineAndCharacterOfPosition(opening.getStart()).line + 1
        if (bar === 'nav' && /(^|\s)(text|border)-chrome-/.test(cls)) found.push(`${line} chrome on nav: ${cls.trim()}`)
        if (bar === 'chrome' && /(^|\s)(text|border)-nav(\/|\s|$)/.test(cls)) found.push(`${line} nav on chrome: ${cls.trim()}`)
        // A dropdown or a card inside the bar has its own colours.
        const own = SURFACE.test(cls) || SURFACE_ROLES.has(role)
        const next = own ? null : /(^|\s)bg-nav-bg(\s|$)/.test(cls) ? 'nav' : /(^|\s)bg-chrome(\s|$)/.test(cls) ? 'chrome' : bar
        if (ts.isJsxElement(n)) n.children.forEach(c => walk(c, next))
        return
      }
      ts.forEachChild(n, c => walk(c, bar))
    }
    walk(sf, null)
    return found
  }

  it('the checker finds chrome text on the nav bar and nav text on a chrome bar', () => {
    expect(wrongBarTokens(`const A = () => <header className="bg-nav-bg"><button className="text-chrome-text">x</button><div className="bg-bg-card"><p className="text-chrome-muted">menu</p></div></header>`)).toHaveLength(1)
    expect(wrongBarTokens(`const B = () => <header className="bg-chrome"><span className="text-nav/50">x</span></header>`)).toHaveLength(1)
  })

  it('holds in every component', () => {
    const problems: string[] = []
    for (const file of tsxFiles(ROOT)) for (const f of wrongBarTokens(readFileSync(file, 'utf8'))) problems.push(`${relative(ROOT, file)}:${f}`)
    expect(problems).toEqual([])
  })

  it('the bell: page colours on the desktop top bar (the 2026 look: it sits on the page), and in the phone', async () => {
    const { BELL_TONE } = await import('../components/NotificationBell')
    expect(BELL_TONE.nav).not.toMatch(/chrome/)
    expect(BELL_TONE.chrome).not.toMatch(/(^|\s)(text|border)-nav/)
    expect(BELL_TONE.page).toMatch(/\btext-page-ink\b/)
    expect(BELL_TONE.page).not.toMatch(/(^|\s)(text|border)-(nav|chrome)/)
    const top = read('components/TopBar.tsx')
    expect(top).not.toMatch(/<header className="[^"]*\bbg-/)
    expect(top).toMatch(/<NotificationBell tone="page"/)
    // Its other controls on the page, too: the calendar's views and Today, the CSV import.
    expect(read('components/CalendarView/CalendarTopControls.tsx')).not.toMatch(/(^|[\s'"`])(text|border|bg)-nav\b/)
    expect(read('components/ImportCSVButton.tsx')).toContain('text-page-ink')
    // The phone's new look: its header is straight on the page too.
    expect(read('mobile/ui.tsx')).not.toMatch(/<header className="[^"]*\bbg-/)
    expect(read('mobile/MobileApp.tsx')).toMatch(/<NotificationBell tone="page"/)
    expect(read('components/NotificationBell.tsx')).not.toMatch(/className="[^"]*text-chrome-text/)
  })
})

// ─── app.wivodent.com (Kevin, 2026-12-01): the Contrast look ────────────────
describe('Wivo Network looks like Contrast: navy page, navy bar, white cards', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

  it('its frame: the page is a theme-page, the bar is the navy chrome bar with chrome text', () => {
    const app = read('mobile/network/NetworkApp.tsx')
    // The page navy at any height; the conversation fills the screen (Kevin, 2026-12-01).
    expect(app).toContain("<div className={`theme-page bg-bg text-ink ${fill ? 'flex h-[100dvh] flex-col' : 'min-h-[100dvh]'}`}")
    expect(app).toMatch(/<header className=\{`[^`]*\bbg-chrome\b[^`]*\btext-chrome-text\b/)
    expect(app).toContain('<label className="flex items-center gap-1 rounded-full bg-chrome-faint/20 px-2 text-chrome-text">')
  })

  it('nothing its screens write straight on the navy page is in card ink', async () => {
    const theme = await import('../components/NewJobWizard/wizardTheme')
    const constants = Object.fromEntries(Object.entries(theme).filter(([, v]) => typeof v === 'string')) as Record<string, string>
    // The screens whose top level sits on the page (the rest draw inside cards).
    const roots = ['NetworkApp', 'Shell', 'SignInForm', 'Steps', 'FindClinic', 'JoinClinic', 'LegalPage', 'Conversations']
    expect(inkOnPage(read('mobile/network/NetworkApp.tsx'), roots, constants)).toEqual([])
  })
})

// ─── The job page in Contrast (Kevin, 2026-12-01) ───────────────────────────
// Navy outside the cards, cards white, as every page: the flow card, Delivery,
// the order conversation, the tabs, Details, Notes and Price.
describe('the job page looks like every page in Contrast', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
  it('its scroll area is a page (navy in Contrast), not the white panel or the nav colour', () => {
    const panel = read('components/JobDetail/JobDetailPanel.tsx')
    expect(panel).toMatch(/<div className="theme-page job-page flex-1 overflow-y-auto">/)
    expect(panel).not.toMatch(/flex-1 overflow-y-auto bg-nav-bg/)
    // Its old nav colour in the other themes, navy in Contrast (the .theme-page rule out-ranks it), light text on it there.
    const css = read('styles/index.css')
    expect(css).toMatch(/\.job-page\s*\{[^}]*background-color:\s*rgb\(var\(--c-nav-bg\)\)/)
    expect(css).toMatch(/:root:is\(\[data-theme='contrast'\], \[data-theme='foam'\], \[data-theme='lagoon'\]\) \.job-page\s*\{[^}]*--c-page-ink:\s*255 255 255/)
  })

  it('nothing it draws straight on the page is in card ink: every part sits in a card', () => {
    const problems: string[] = []
    const files: [string, string[]][] = [
      ['components/JobDetail/JobDetailPanel.tsx', []],
      ['components/JobDetail/JobReadView.tsx', ['JobReadView']],
      ['components/JobDetail/JobTimeline.tsx', ['JobTimeline']],
      ['components/Delivery/JobDelivery.tsx', ['JobDelivery']],
      ['components/Network/OrderThread.tsx', ['JobOrderThread']],
      ['components/Network/MarkSent.tsx', ['MarkSentButton']],
      ['components/JobDetail/JobNotesPanel.tsx', ['JobNotesPanel']],
      ['components/Feedback/Feedback.tsx', ['JobFeedback']],
    ]
    for (const [file, root] of files) {
      for (const f of inkOnPage(read(file), root)) problems.push(`${file}:${f.line}  ${f.cls}`)
    }
    expect(problems).toEqual([])
  })
})
