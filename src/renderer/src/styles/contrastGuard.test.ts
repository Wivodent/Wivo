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
      const inside = inSurface || isSectionCard || SURFACE.test(cls) || SURFACE_ROLES.has(role)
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
    const shell = rule(/:root\[data-theme='contrast'\] \.theme-page/)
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
    const m = css.match(/:root\[data-theme='contrast'\] :is\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*\{([^}]*)\}/)
    expect(m).not.toBeNull()
    const [, selectors, body] = m as RegExpMatchArray
    for (const s of ['.card', '.settings-cards > section', "[role='dialog']", "[role='menu']", "[role='listbox']", '.input']) {
      expect(selectors, s).toContain(s)
    }
    expect(body).toMatch(/--c-ink:\s*17 20 38/)
    expect(body).toMatch(/--c-page-ink:/)
  })
})
