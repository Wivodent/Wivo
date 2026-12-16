/**
 * DEV ONLY: screenshots of the job page (dev/jobPreview.tsx) in Light and
 * Contrast, its Details and Conversation tabs, by a headless Edge or Chrome.
 *
 *   npm run job:shots            → docs/job-preview/*.png
 *   NET_DEBUG=1 npm run job:shots → the page's errors too
 *   ONLY=edit- npm run job:shots  → only the shots whose name starts so (Edit job's)
 *   PORT=5190 npm run job:shots   → another port, when another preview holds 5183
 */
import { createServer } from 'vite'
import { spawn } from 'child_process'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'

const OUT = resolve(process.argv[2] ?? 'docs/job-preview')
const BROWSERS = [
  process.env.CHROME,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean)
const browser = BROWSERS.find(p => existsSync(p))
if (!browser) { console.error('No Edge or Chrome found: set CHROME=/path/to/browser'); process.exit(1) }

const PORT = Number(process.env.PORT ?? 5183)
const CDP = Number(process.env.CDP ?? 9343)
const base = `http://localhost:${PORT}/job-preview.html`
/** English, so the clicks below find their words. */
const LANG = 'lang=en'

/** Page code: Edit bar, crowns 12, 11 (it-fw2) unticked, Save in the dialog. */
const UNTICK_CROWNS = `
      // The bar's line on the map (Edit bar), else its row's Edit bar in Case details.
      const edit = document.querySelector('[data-bar-line][role=button], [data-bar-line] [role=button], [data-edit-bar]')
        ?? [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit bar')
      if (!edit) { console.error('no Edit bar', document.querySelectorAll('[data-bar-line]').length); return false }
      edit.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await new Promise(r => setTimeout(r, 300))
      const box = document.querySelector('[data-framework-ask="which"] [data-bar-item="it-fw2"] input')
      if (!box) { console.error('no box'); return false }
      box.click()
      await new Promise(r => setTimeout(r, 200))
      const ok = [...document.querySelectorAll('[data-framework-ask="which"] button')].find(b => b.textContent.trim() === 'Save')
      if (!ok) return false
      ok.click()
      await new Promise(r => setTimeout(r, 300))`

/**
 * Page code: the window at the top, then a moment to paint. A page with many modules (Patients)
 * could be shot before its first paint, an empty page; a focused field could scroll the document.
 */
const TOP = `document.scrollingElement.scrollTop = 0; await new Promise(r => setTimeout(r, 1000)); return true`

/** Each screen: where it starts, the window, and the clicks that reach it (text or aria-label, in English). */
const SHOTS = [
  // The 2026 look (docs/design/2026-look/01, 02): the Jobs page in the shell, at 1280 and 1920, in Wivo;
  // the board in the older themes too (their colours on the new design).
  ...['board', 'free', 'done'].flatMap(mode => [[1280, 800], [1920, 1080]].map(size => ({
    name: `jobs-${mode}-wivo-${size[0]}`, query: `?page=board&mode=${mode}&theme=wivo`, steps: [], size,
  }))),
  ...['hele', 'contrast', 'foam', 'lagoon', 'navy-cloud', 'cloudy-navy'].map(theme => ({
    name: `jobs-board-${theme}-1280`, query: `?page=board&mode=board&theme=${theme}`, steps: [], size: [1280, 800],
  })),
  { name: 'jobs-board-wivo-1180', query: '?page=board&mode=board&theme=wivo', steps: [], size: [1180, 800] },
  // Phase 2 (03-06): the job page, Overview, Calendar and Patients at 1280 and 1920 in Wivo, and at 1280 in Navy.
  ...[['job', '?job=flow&pos=fullscreen'], ['overview', '?page=overview'], ['calendar', '?page=calendar'], ['patients', '?page=patients']].flatMap(([name, q]) => [
    ...[[1280, 800], [1920, 1080]].map(size => ({ name: `p2-${name}-wivo-${size[0]}`, query: `${q}&theme=wivo`, steps: [], size, js: TOP })),
    { name: `p2-${name}-contrast-1280`, query: `${q}&theme=contrast`, steps: [], size: [1280, 800], js: TOP },
  ]),
  // Overview v2 and the Glass theme (docs/design/2026-look/overview-v2): the whole Overview in Wivo and Glass
  // at 1920 and 1280, and the Jobs board in Glass at 1920.
  ...['wivo', 'glass'].flatMap(theme => [[1920, 1080], [1280, 800]].map(size => ({
    name: `ov2-overview-${theme}-${size[0]}`, query: `?page=overview&theme=${theme}`, steps: [], size, full: 'main .overflow-y-auto', js: TOP,
  }))),
  { name: 'ov2-overview-contrast-1280', query: '?page=overview&theme=contrast', steps: [], size: [1280, 800], full: 'main .overflow-y-auto', js: TOP },
  { name: 'ov2-board-glass-1920', query: '?page=board&mode=board&theme=glass', steps: [], size: [1920, 1080] },
  // Phase 3 (07-11): Invoices, Payroll, Stock, Orders and Settings at 1280 and 1920 in Wivo, and at 1280 in Navy.
  ...[['invoices', '?page=invoices'], ['payroll', '?page=payroll'], ['stock', '?page=stock'], ['orders', '?page=orders'], ['settings', '?page=settings&shell=1']].flatMap(([name, q]) => [
    ...[[1280, 800], [1920, 1080]].map(size => ({ name: `p3-${name}-wivo-${size[0]}`, query: `${q}&theme=wivo`, steps: [], size, js: TOP })),
    { name: `p3-${name}-contrast-1280`, query: `${q}&theme=contrast`, steps: [], size: [1280, 800], js: TOP },
  ]),
  // Narrow (before 2.6.0): the desktop pages at 1024 and 768 (a narrow window, or a large text size: the window
  // is at least 1024 wide, 640 of the app's own pixels at 160 %), the phone app at 390, its Home also as a tablet.
  ...[['board', '?page=board'], ['free', '?page=board&mode=free'], ['job', '?job=flow&pos=fullscreen'], ['calendar', '?page=calendar'],
    ['patients', '?page=patients'], ['payroll', '?page=payroll'], ['orders', '?page=orders'], ['settings', '?page=settings&shell=1'], ['login', '?page=login']]
    .flatMap(([name, q]) => [[1024, 768], [768, 1000]].map(size => ({ name: `nw-${name}-${size[0]}`, query: `${q}&theme=wivo`, steps: [], size, js: TOP }))),
  ...[['home', '/'], ['job', '/job&job=flow'], ['settings', '/settings'], ['orders', '/orders'], ['new', '/new']].map(([name, at]) =>
    ({ name: `nw-phone-${name}-390`, query: `?page=phone&at=${at}&theme=wivo`, steps: [], size: [390, 844], mobile: true })),
  // The phone app's new look (2026-12-16, docs/design/2026-look/mobile-v2), in Wivo Glass at 390 px.
  ...[['menu', '/', `document.querySelector('[data-phone-logo]')?.click(); await new Promise(r => setTimeout(r, 900)); return !!document.querySelector('[data-phone-recent]')`],
    ['today', '/', `await new Promise(r => setTimeout(r, 900)); return !!document.querySelector('[data-phone-step]')`],
    ['job', '/job', `await new Promise(r => setTimeout(r, 900)); return !!document.querySelector('[data-phone-timeline]')`],
    ['job-chooser', '/job', `for (let i = 0; i < 40 && !document.querySelector('[data-phone-action-kind]'); i++) await new Promise(r => setTimeout(r, 100)); document.querySelector('[data-phone-action-kind]')?.click(); await new Promise(r => setTimeout(r, 500)); return !!document.querySelector('[data-phone-chooser]')`],
    ['myjobs', '/my', `await new Promise(r => setTimeout(r, 900)); return !!document.querySelector('[data-phone-group]')`],
    ['orders', '/orders', `await new Promise(r => setTimeout(r, 1200)); return true`],
    ['settings', '/settings', `await new Promise(r => setTimeout(r, 900)); return true`]].map(([name, at, js]) =>
    ({ name: `m2-${name}`, query: `?page=phone&m2=1&at=${at}&theme=glass`, steps: [], size: [390, 844], mobile: true, js })),
  { name: 'nw-phone-login-390', query: '?page=login&phone=1&theme=wivo', steps: [], size: [390, 844], mobile: true },
  { name: 'nw-phone-home-contrast-390', query: '?page=phone&at=/&theme=contrast', steps: [], size: [390, 844], mobile: true },
  ...[[768, 1024], [1024, 768]].map(size => ({ name: `nw-phone-home-${size[0]}`, query: '?page=phone&at=/&theme=wivo', steps: [], size, mobile: true })),
  // The icon sidebar opened by a hover (2.6.0): the full menu over the page, which stays where it was.
  ...[[1024, 768], [768, 1000]].map(size => ({ name: `nw-menu-open-${size[0]}`, query: '?page=board&theme=wivo', steps: [], size,
    js: `document.querySelector('[data-sidebar]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); const p = document.querySelector('[data-sidebar-open]'); if (p && p.getBoundingClientRect().width === 248) return true }
      return false` })),
  // A window with room for the full menu: its foot's "Collapse menu" (wide), and "Keep menu open" (folded, then hovered).
  { name: 'nw-menu-collapse-1440', query: '?page=board&theme=wivo', steps: [], size: [1440, 900], js: 'return !!document.querySelector(\'[data-sidebar-keep="collapse"]\')' },
  { name: 'nw-menu-keep-1440', query: '?page=board&theme=wivo', steps: [], size: [1440, 900],
    js: `document.querySelector('[data-sidebar-keep]').click(); await new Promise(r => setTimeout(r, 400));
      document.querySelector('[data-sidebar]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); if (document.querySelector('[data-sidebar-keep="keep"]') && document.querySelector('[data-sidebar-open]')?.getBoundingClientRect().width === 248) return true }
      return false` },
  // The open icon menu as a frosted panel over the page (Kevin 2026-12-15): folded, then hovered, over
  // Overview in Wivo, Glass and Navy at 1920 and the Jobs board at 1440; and Glass's wide menu.
  ...[['overview-wivo-1920', '?page=overview&theme=wivo', [1920, 1080]], ['overview-glass-1920', '?page=overview&theme=glass', [1920, 1080]],
    ['overview-contrast-1920', '?page=overview&theme=contrast', [1920, 1080]],
    ['board-wivo-1440', '?page=board&theme=wivo', [1440, 900]], ['board-glass-1440', '?page=board&theme=glass', [1440, 900]]].map(([name, q, size]) => ({
    name: `peek-${name}`, query: q, steps: [], size,
    js: `document.querySelector('[data-sidebar-keep]').click(); await new Promise(r => setTimeout(r, 400));
      document.querySelector('[data-sidebar]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); if (document.querySelector('[data-sidebar-open]')?.getBoundingClientRect().width === 248) { await new Promise(r => setTimeout(r, 300)); return true } }
      return false`,
  })),
  // Today's plan says what its bumps and dots are (Kevin 2026-12-15): a bump's card, a dot's card, a week's day.
  { name: 'plan-hover-bump-wivo-1440', query: '?page=overview&theme=wivo', steps: [], size: [1440, 900], js: TOP, hover: ['[data-plan-bump]', -1] },
  { name: 'plan-hover-dot-glass-1440', query: '?page=overview&theme=glass', steps: [], size: [1440, 900], js: TOP, hover: ['[data-plan-dot]', 0] },
  { name: 'plan-hover-week-wivo-1440', query: '?page=overview&theme=wivo', steps: [], size: [1440, 900],
    js: `${TOP.replace('return true', '')}; [...document.querySelectorAll('[data-day-plan] button')].find(b => b.textContent.trim() === 'Week')?.click(); await new Promise(r => setTimeout(r, 400)); return true`,
    hover: ['[data-day-plan="week"] [data-plan-chart] > button', 2] },
  { name: 'peek-board-contrast-1440', query: '?page=board&theme=contrast', steps: [], size: [1440, 900],
    js: `document.querySelector('[data-sidebar-keep]').click(); await new Promise(r => setTimeout(r, 400));
      document.querySelector('[data-sidebar]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); if (document.querySelector('[data-sidebar-open]')?.getBoundingClientRect().width === 248) { await new Promise(r => setTimeout(r, 300)); return true } }
      return false` },
  { name: 'peek-wide-glass-1440', query: '?page=board&theme=glass', steps: [], size: [1440, 900], js: TOP },
  // Team: a person's Danger zone, its two dialogs and a row's ⋯ menu (Gary, 2026-12-15), in Wivo and Glass.
  ...['wivo', 'glass'].flatMap(theme => {
    const open = `${TOP.replace('return true', '')}; for (let i = 0; i < 50 && !document.querySelector('[data-member-row="p1"]'); i++) await new Promise(r => setTimeout(r, 100));
      document.querySelector('[data-member-row="p1"] button').click(); await new Promise(r => setTimeout(r, 400));`
    return [
      { name: `team-danger-${theme}-1440`, query: `?page=team&theme=${theme}`, steps: [], size: [1440, 900],
        js: `${open} document.querySelector('[data-danger-zone]').scrollIntoView({ block: 'end' }); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-danger-zone]')` },
      { name: `team-remove-${theme}-1440`, query: `?page=team&theme=${theme}`, steps: [], size: [1440, 900],
        js: `${open} document.querySelector('[data-danger-remove]').click(); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-remove-dialog]')` },
      { name: `team-delete-${theme}-1440`, query: `?page=team&theme=${theme}`, steps: [], size: [1440, 900],
        js: `${open} document.querySelector('[data-danger-delete]').click(); await new Promise(r => setTimeout(r, 300));
          const input = document.querySelector('[data-delete-name]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          set.call(input, 'Mari'); input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 200)); return !!document.querySelector('[data-delete-dialog]')` },
      { name: `team-menu-${theme}-1440`, query: `?page=team&theme=${theme}`, steps: [], size: [1440, 900],
        js: `${open} document.querySelector('[data-member-row="preview-user"] [data-member-menu]').click(); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-member-menu-list]')` },
    ]
  }),
  // Everything that floats is drawn at the body's level, over every card (Kevin 2026-12-15, ui/Layer).
  ...['glass', 'wivo', 'contrast'].map(theme => ({ name: `layer-bell-${theme}-1440`, query: `?page=overview&theme=${theme}`, steps: [], size: [1440, 900],
    js: `${TOP.replace('return true', '')}; document.querySelector('[data-notification-bell]').click(); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-notifications]')` })),
  ...['glass', 'contrast'].map(theme => ({ name: `layer-account-${theme}-1440`, query: `?page=board&theme=${theme}`, steps: [], size: [1440, 900],
    js: `document.querySelector('[data-sidebar-keep]').click(); await new Promise(r => setTimeout(r, 400));
      document.querySelector('[data-sidebar]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await new Promise(r => setTimeout(r, 700));
      document.querySelector('[data-account-block] button').click(); await new Promise(r => setTimeout(r, 300));
      return !!document.querySelector('[data-account-menu]')` })),
  { name: 'layer-done-view-glass-1440', query: '?page=board&mode=done&theme=glass', steps: [], size: [1440, 900],
    js: `${TOP.replace('return true', '')}; document.querySelector('[data-done-view-button]')?.click(); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-done-view-menu]')` },
  { name: 'layer-calendar-filter-glass-1440', query: '?page=calendar&cal=combined&theme=glass', steps: [], size: [1440, 900],
    js: `${TOP.replace('return true', '')}; const fb = document.querySelector('[data-calendar-filter-button]'); fb?.click(); await new Promise(r => setTimeout(r, 300));

      document.querySelector('[data-calendar-filter] button[aria-haspopup]')?.click(); await new Promise(r => setTimeout(r, 300)); return !!document.querySelector('[data-filter-menu]')` },
  // Wivo Glass, the default from 2.6.0, and Glass light (Reduce transparency, lib/glassLight; Kevin 2026-12-16).
  ...['overview', 'board'].flatMap(page => [['glass', ''], ['light', '&glass=light']].map(([look, q]) => ({
    name: `glasslight-${page}-${look}-1440`, query: `?page=${page}&theme=glass${q}`, steps: [], size: [1440, 900], js: TOP }))),
  ...[['glass', ''], ['light', '&glass=light']].map(([look, q]) => ({
    name: `glasslight-settings-${look}-1440`, query: `?page=settings&shell=1&theme=glass${q}`, steps: [/^Language & look/], size: [1440, 900],
    js: `document.querySelector('[data-reduce-transparency]')?.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 600)); return !!document.querySelector('[data-reduce-transparency]')` })),
  // Every page in Wivo Glass at 1440 (Kevin 2026-12-16): glass sheets, tops, padding, corners, scrollbars.
  // GLASS_SUFFIX=-before for the shots before a change.
  ...[
    ['overview', '?page=overview', []], ['jobs-board', '?page=board&mode=board', []], ['jobs-table', '?page=board&mode=table', []],
    ['jobs-free', '?page=board&mode=free', []], ['jobs-done', '?page=board&mode=done', []], ['job', '?pos=fullscreen', []],
    ['calendar-week', '?page=calendar&cal=visits-week', []], ['calendar-month', '?page=calendar&cal=visits-month', []],
    ['calendar-combined', '?page=calendar&cal=combined', []], ['calendar-jobs', '?page=calendar&cal=jobs', []],
    ['requests', '?page=requests', []], ['orders', '?page=orders', []], ['patients', '?page=patients', []], ['clients', '?page=clients', []],
    ['team', '?page=team', []], ['invoices', '?page=invoices', []],
    ['payroll-people', '?page=payroll', []], ['payroll-rates', '?page=payroll', [/^Pay rates$/]], ['payroll-payouts', '?page=payroll', [/^Payouts$/]],
    ['stats', '?page=stats', []], ['stock', '?page=stock', []], ['settings', '?page=settings&shell=1', []],
    // Each group by its tile's description (a tile starts with its chip; "Invoices" is the menu's too).
    ...[['language-look', 'Language, text size'], ['clinic-details', 'Name, address, bank'], ['team-roles', 'Who can log in'],
      ['calendar-mode', 'Working hours, and which'], ['prices', 'What you make and what it costs'], ['stages', 'Steps and who does them'],
      ['case-setup', 'Materials, implant systems'], ['pay-rules', 'Salaries and per-job'], ['invoices', 'Language, numbering, VAT'],
      ['taxes', 'Country:'], ['stock', 'Items, minimum levels'], ['network', 'Connected clients, their'], ['devices', 'Computers and phones running']]
      .map(([name, desc]) => [`settings-${name}`, '?page=settings&shell=1', [new RegExp(desc)]]),
  ].map(([name, q, steps]) => ({ name: `glass-${name}${process.env.GLASS_SUFFIX ?? ''}-1440`, query: `${q}&theme=glass`, steps, size: [1440, 900], js: TOP })),
  // The pages changed for Glass, in Wivo and Contrast too.
  ...['wivo', 'contrast'].flatMap(theme => [['jobs-table', '?page=board&mode=table', []], ['clients', '?page=clients', []], ['payroll-rates', '?page=payroll', [/^Pay rates$/]]]
    .map(([name, q, steps]) => ({ name: `themes-${name}-${theme}-1440`, query: `${q}&theme=${theme}`, steps, size: [1440, 900], js: TOP }))),
  // Payroll -> Pay rates, 2.6.1 (docs/design/2026-look/payroll-v2): the page, the add and change forms,
  // the work types without step pay opened, one person, and "How pay is counted" folded after "Got it".
  ...['glass', 'wivo', 'contrast'].flatMap(theme => [
    { name: `pay-page-${theme}-1440`, steps: [/^Pay rates$/], full: 'main .overflow-y-auto' },
    { name: `pay-add-${theme}-1440`, steps: [/^Pay rates$/, /^Add individual rate$/], dialog: true },
    { name: `pay-edit-${theme}-1440`, steps: [/^Pay rates$/, /^Edit: /], dialog: true },
    { name: `pay-group-${theme}-1440`, steps: [/^Pay rates$/, /work types? without step pay$/], full: 'main .overflow-y-auto' },
    { name: `pay-person-${theme}-1440`, steps: [/^Pay rates$/, /^MAMari-Liis/], full: 'main .overflow-y-auto' },
    { name: `pay-how-${theme}-1440`, steps: [/^Pay rates$/, /^Got it$/], full: 'main .overflow-y-auto' },
  ].map(s => ({ ...s, query: `?page=payroll&theme=${theme}`, size: [1440, 900], js: TOP }))),
  { name: 'pay-page-glass-1180', query: '?page=payroll&theme=glass', steps: [/^Pay rates$/], size: [1180, 800], js: TOP, full: 'main .overflow-y-auto' },
  // Payroll in three tabs (2.6.0): Earnings with Anna open (her monthly salary, read only), Pay rates for the
  // clinic and, through "Edit pay rates →", for Anna, its "Add rule" on a monthly salary, and Payouts.
  ...(() => {
    const wait = sel => `for (let i = 0; i < 60 && !document.querySelector('${sel}'); i++) await new Promise(r => setTimeout(r, 100));`
    const anna = `${TOP.replace('return true', '')}; ${wait('main button[aria-expanded] [data-avatar]')}
      [...document.querySelectorAll('main button[aria-expanded]')].find(b => b.querySelector('[data-avatar]') && b.textContent.includes('Anna')).click();
      await new Promise(r => setTimeout(r, 400)); ${wait('[data-pay-summary]')}`
    const annaRates = `${anna} document.querySelector('[data-edit-pay-rates]').click(); ${wait('[data-person-pay]')}`
    const q = { query: '?page=payroll&theme=glass', size: [1440, 900] }
    return [
      { name: 'pay3-earnings-glass-1440', ...q, steps: [], js: `${anna} return !!document.querySelector('[data-pay-summary]')`, full: 'main .overflow-y-auto' },
      { name: 'pay3-rates-glass-1440', ...q, steps: [/^Pay rates$/], js: TOP, full: 'main .overflow-y-auto' },
      { name: 'pay3-rates-person-glass-1440', ...q, steps: [], js: `${annaRates} return !!document.querySelector('[data-person-pay]')`, full: 'main .overflow-y-auto' },
      { name: 'pay3-add-rule-glass-1440', ...q, steps: [], js: `${annaRates} document.querySelector('[data-add-rule]').click(); ${wait('[data-rule-kind]')}
        const sel = document.querySelector('[data-rule-kind]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, 'kuu');
        sel.dispatchEvent(new Event('change', { bubbles: true })); ${wait('[data-rule-period]')} return !!document.querySelector('[data-rule-period]')` },
      { name: 'pay3-payouts-glass-1440', ...q, steps: [/^Payouts$/], js: TOP, full: 'main .overflow-y-auto' },
    ]
  })(),
  // A settings group: the way back and the group's title.
  { name: 'p3-settings-group-wivo-1280', query: '?page=settings&shell=1&theme=wivo', steps: [/^Calendar & mode/], size: [1280, 800], js: TOP },
  // The calendar as the app opens it (Combined, month) and the visits' month.
  ...['combined', 'visits-month'].map(cal => ({ name: `p2-calendar-${cal}-wivo-1280`, query: `?page=calendar&cal=${cal}&theme=wivo`, steps: [], size: [1280, 800] })),
  { name: 'details-light', query: '?theme=hele', steps: [/^Conversation ·/] },
  { name: 'details-contrast', query: '?theme=contrast', steps: [/^Conversation ·/] },
  { name: 'conversation-light', query: '?theme=hele', steps: [/^Conversation[0-9]*$/] },
  { name: 'conversation-contrast', query: '?theme=contrast', steps: [/^Conversation[0-9]*$/] },
  { name: 'settings-light', query: '?page=settings&theme=hele', steps: [], scroll: 'main .overflow-y-auto' },
  { name: 'settings-contrast', query: '?page=settings&theme=contrast', steps: [], scroll: 'main .overflow-y-auto' },
  { name: 'settings-search', query: '?page=settings&theme=contrast', steps: [], type: ['input[type=search]', 'vat'], scroll: 'main .overflow-y-auto' },
  { name: 'payexport-light', query: '?page=payexport&theme=hele', steps: ['Tehnik'], dialog: true, scroll: '[data-pay-download] .card' },
  { name: 'payexport-contrast', query: '?page=payexport&theme=contrast', steps: ['Tehnik'], dialog: true, scroll: '[data-pay-download] .card' },
  // Settings -> Devices (sql/169): the owner's list, a wide window and a phone's width.
  { name: 'devices-light', query: '?page=settings&theme=hele', steps: [/^Devices/], size: [1440, 900] },
  { name: 'devices-contrast', query: '?page=settings&theme=contrast', steps: [/^Devices/], size: [1440, 900] },
  { name: 'devices-phone-light', query: '?page=settings&theme=hele', steps: [/^Devices/], size: [390, 844], mobile: true },
  { name: 'devices-phone-contrast', query: '?page=settings&theme=contrast', steps: [/^Devices/], size: [390, 844], mobile: true },
  // The Mouth map dialog (2026-12-02): as the window shows it, a desktop, a laptop and a phone.
  { name: 'mouthmap-desktop', query: '?theme=hele', steps: [/^Mouth map$/], dialog: true, size: [1920, 1080] },
  { name: 'mouthmap-laptop', query: '?theme=contrast', steps: [/^Mouth map$/], dialog: true, size: [1366, 768] },
  { name: 'mouthmap-phone', query: '?theme=hele', steps: [/^Mouth map$/], dialog: true, size: [390, 844], mobile: true },
  // Step times and the ready-date estimate (docs/PLAN-STATS.md, sql/185-186): Reports' tab,
  // the job page line under the due date, a board card's warning, and Settings -> Clinic's working hours.
  { name: 'steptimes-light', query: '?page=steptimes&theme=hele', steps: [], scroll: 'main' },
  { name: 'steptimes-contrast', query: '?page=steptimes&theme=contrast', steps: [], scroll: 'main' },
  { name: 'steptimes-person', query: '?page=steptimes&theme=hele', steps: ['By person', /took much longer than usual$/], scroll: 'main' },
  { name: 'estimate-light', query: '?job=flow&theme=hele', steps: [] },
  { name: 'estimate-contrast', query: '?job=flow&theme=contrast', steps: [] },
  { name: 'estimate-card', query: '?page=card&job=flow&theme=hele', steps: [], size: [420, 420] },
  // A due date per step (sql/190): the job page's flow (a step overdue, one set by hand), Edit flow with a node's date,
  // the board card's current step date, the phone's list, and Add Job's flow with the dates proposed (step 3: the date alone).
  ...[['light', 'hele'], ['contrast', 'contrast']].map(([tag, theme]) => ({ name: `stepdue-job-${tag}`, query: `?job=flow&theme=${theme}`, steps: [] })),
  { name: 'stepdue-editflow', query: '?job=flow&theme=hele', steps: ['Edit flow', /^printimine, .*36: change this step$/], size: [1280, 1200] },
  { name: 'stepdue-card', query: '?page=card&job=flow&theme=hele', steps: [], size: [420, 460] },
  { name: 'stepdue-card-contrast', query: '?page=card&job=flow&theme=contrast', steps: [], size: [420, 460] },
  { name: 'stepdue-phone', query: '?page=phoneflow&job=flow&theme=hele', steps: [], size: [390, 844], mobile: true },
  { name: 'stepdue-addjob', query: '?page=addjobflow&job=flow&theme=hele', steps: [], size: [1280, 640] },
  { name: 'stepdue-addjob-editor', query: '?page=addjobflow&job=flow&theme=hele&only=1', steps: [/^printimine, .*36: change this step$/], size: [1280, 760] },
  // Free steps in the step boxes (sql/213, Kevin 12 Dec; ?take=1): a free step with my pay and Take, mine with Give back
  // under Start and Mark done, one asked for (Withdraw), Done with neither; each row as tall as its tallest box.
  ...[['light', 'hele'], ['contrast', 'contrast']].flatMap(([tag, theme]) => [1280, 1920].map(w => ({
    name: `take-${tag}-${w}`, query: `?job=flow&take=1&theme=${theme}`, steps: [], size: [w, 1000],
  }))),
  { name: 'workinghours-light', query: '?page=settings&theme=hele', steps: [/^Calendar & mode/], scroll: 'main .overflow-y-auto' },
  { name: 'workinghours-contrast', query: '?page=settings&theme=contrast', steps: [/^Calendar & mode/], scroll: 'main .overflow-y-auto' },
  // Edit job on Add Job's case editor (2026-12-02): every kind of job, Light and Contrast,
  // a desktop (What │ chart │ How) and a laptop (one column), the whole form.
  ...['single', 'bridge', 'implantBridge', 'allOn4', 'flow', 'oldItems', 'preItems'].flatMap(kind => [
    ['light', 'hele'], ['contrast', 'contrast'],
  ].flatMap(([tag, theme]) => [[1920, 1080], [1366, 768]].map(size => ({
    name: `edit-${kind}-${tag}-${size[0]}`, query: `?job=${kind}&theme=${theme}`, steps: [/^Edit$/], size, full: 'form[data-job-edit]',
    // The first item open in the item editor, as after a click on it in the legend.
    pick: '[data-case-column="chart"] ul li:first-child button',
  })))),
  // A shared framework on an existing job (docs/PLAN-FRAMEWORK.md §8, §9.3; ?job=framework, its steps done up to the bar's print):
  // Edit job, crowns 12, 11 taken off the bar (Edit bar), the price line under the price; Save: "The bar's print is already done";
  // on an invoice: Bill the difference; an older build's change: Fix the bar; saved with the crowns off: "update the steps".
  ...[['framework-edit-price', ''], ['framework-edit-invoiced', '&invoiced=1']].map(([name, more]) => ({
    name, query: `?job=framework&theme=hele${more}`, steps: [/^Edit$/], size: [1920, 1080], full: 'form[data-job-edit]', js: `${UNTICK_CROWNS};
      return !document.querySelector('[data-framework-ask]')`,
  })),
  { name: 'framework-edit-done', query: '?job=framework&theme=hele', steps: [/^Edit$/], size: [1366, 900], js: `${UNTICK_CROWNS};
      const save = [...document.querySelectorAll('button[type=submit]')].find(b => b.getAttribute('form') === 'job-form')
      if (!save) return false
      save.click()
      for (let i = 0; i < 30; i++) { if (document.querySelector('[data-framework-ask="framework-done"]')) return true; await new Promise(r => setTimeout(r, 100)) }
      return false` },
  // "Make one bar" (docs/PLAN-FRAMEWORK.md §10; ?job=oneBar, Metal bar on two items): the offer on the job page, then Edit job
  // with the bar proposed and the price before and after under the price (nothing saved).
  { name: 'framework-make-one-bar-page', query: '?job=oneBar&theme=hele', steps: [] },
  { name: 'framework-make-one-bar', query: '?job=oneBar&theme=hele', steps: [/^Make one bar$/], size: [1920, 1080], full: 'form[data-job-edit]' },
  { name: 'framework-fix', query: '?job=framework&bar=damaged&theme=hele', steps: [/^Edit$/], size: [1920, 1080], full: 'form[data-job-edit]' },
  { name: 'framework-steps-off', query: '?job=framework&bar=unticked&theme=hele', steps: [] },
  { name: 'framework-steps-updated', query: '?job=framework&bar=unticked&theme=hele', steps: ['Update the steps'], size: [1280, 900] },
  // The read side (step 6): the job page (and so its print: Print prints the Details tab), the Mouth map, the board card's chip.
  { name: 'framework-job-page', query: '?job=framework&theme=hele', steps: [] },
  { name: 'framework-mouthmap', query: '?job=framework&theme=hele', steps: [/^Mouth map$/], dialog: true, size: [1366, 768] },
  { name: 'framework-card', query: '?page=card&job=framework&theme=hele', steps: [], size: [420, 420] },
  // Every case list the clinic's own (2.4.3): Settings -> Case setup with a clinic's lists (?lists=demo,
  // dev/previewCaseLists), Wivo's catalogue open, the hidden ones shown, + New, Settings -> Materials' and
  // Machines' one lists, a phone's width, and Edit job's "Add to your list?" after a typed machine.
  ...[['light', 'hele'], ['contrast', 'contrast']].map(([tag, theme]) => ({
    name: `caselists-${tag}`, query: `?page=settings&lists=demo&theme=${theme}`, steps: [/^Case setup/], scroll: 'main .overflow-y-auto',
  })),
  { name: 'caselists-catalogue', query: '?page=settings&lists=demo&theme=hele', steps: [/^Case setup/, 'Add from Wivo catalogue'], scroll: 'main .overflow-y-auto' },
  { name: 'caselists-hidden', query: '?page=settings&lists=demo&theme=hele', steps: [/^Case setup/, /^Show hidden \(/], scroll: 'main .overflow-y-auto' },
  { name: 'caselists-new', query: '?page=settings&lists=demo&theme=hele', steps: [/^Case setup/, 'New material'], scroll: 'main .overflow-y-auto' },
  { name: 'caselists-materials', query: '?page=settings&lists=demo&theme=hele', steps: [/^Materials/], scroll: 'main .overflow-y-auto' },
  { name: 'caselists-machines', query: '?page=settings&lists=demo&theme=hele', steps: [/^Machines/], scroll: 'main .overflow-y-auto' },
  { name: 'caselists-phone', query: '?page=settings&lists=demo&theme=hele', steps: [/^Case setup/], size: [390, 844], mobile: true },
  ...[['light', 'hele'], ['contrast', 'contrast']].map(([tag, theme]) => ({
    name: `caselists-offer-${tag}`, query: `?job=single&lists=demo&theme=${theme}`, steps: [/^Edit$/], size: [1920, 1080], full: 'form[data-job-edit]',
    pick: '[data-case-column="chart"] ul li:first-child button',
    // The machine's "Other...", a machine typed: the owner is offered "Add to your list?".
    js: `const label = [...document.querySelectorAll('label')].find(l => l.textContent.trim().startsWith('Machine'))
      const sel = label && document.getElementById(label.htmlFor)
      if (!sel) return false
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, '__other')
      sel.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise(r => setTimeout(r, 300))
      const input = sel.parentElement.querySelector('input')
      if (!input) return false
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Programat P710')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 300))
      return !!document.querySelector('[data-add-to-list]')`,
  })),
]

const server = await createServer({ configFile: resolve('vite.job-preview.config.ts'), logLevel: 'error', server: { port: PORT, strictPort: true } })
await server.listen()
mkdirSync(OUT, { recursive: true })
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), `wivo-job-preview-${CDP}`)}`,
  '--disable-gpu', '--hide-scrollbars', '--lang=en-US', 'about:blank'])
let ws = null
try {
  let tabs = []
  for (let i = 0; i < 100 && !tabs.length; i++) {
    try { tabs = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).filter(x => x.type === 'page') } catch { /* starting */ }
    if (!tabs.length) await new Promise(r => setTimeout(r, 150))
  }
  ws = new WebSocket(tabs[0].webSocketDebuggerUrl)
  await new Promise(r => { ws.onopen = r })
  let id = 0
  const pending = new Map()
  ws.onmessage = e => {
    const m = JSON.parse(String(e.data))
    // NET_DEBUG=1: the page's own errors, as they happen.
    if (process.env.NET_DEBUG && (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'))) console.error('[page]', JSON.stringify(m.params).slice(0, 600))
    pending.get(m.id)?.(m); pending.delete(m.id)
  }
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const run = async expr => {
    const r = (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })).result
    if (process.env.NET_DEBUG && r?.exceptionDetails) console.error('[run]', JSON.stringify(r.exceptionDetails).slice(0, 600))
    return r?.result?.value
  }
  const settle = () => run('await new Promise(r => setTimeout(r, 400)); return true')
  /**
   * Until the page has drawn, asked from outside it: a wait inside the page ends when a navigation replaces
   * it (run gives undefined), which took the first shots of a run while the page was still loading (blank).
   */
  const drawn = async (tries) => {
    for (let i = 0; i < tries; i++) {
      if (await run(`return (document.querySelector('main')?.textContent?.length ?? 0) > 200 || (document.body?.textContent?.length ?? 0) > 400`)) return true
      await new Promise(r => setTimeout(r, 100))
    }
    return false
  }

  /** Click the first button or link whose text or aria-label matches. */
  const click = async (what) => {
    const test = what instanceof RegExp ? `new RegExp(${JSON.stringify(what.source)}, ${JSON.stringify(what.flags)})` : null
    const ok = await run(`
      const want = ${JSON.stringify(typeof what === 'string' ? what : '')}
      const re = ${test ?? 'null'}
      const hit = el => { const s = [(el.getAttribute('aria-label') ?? ''), (el.textContent ?? '').trim()]; return s.some(x => re ? re.test(x.trim()) : x.includes(want)) }
      for (let i = 0; i < 40; i++) {
        const el = [...document.querySelectorAll('button, a, [role=button]')].find(hit)
        if (el) { el.click(); return true }
        await new Promise(r => setTimeout(r, 100))
      }
      return false`)
    if (!ok) throw new Error(`nothing to click: ${what}`)
    await settle()
  }

  await send('Page.enable')
  // Scrollbars drawn as the app draws them (headless hides them): SCROLLBARS=1.
  if (process.env.SCROLLBARS) await send('Emulation.setScrollbarsHidden', { hidden: false })
  if (process.env.NET_DEBUG) await send('Runtime.enable')
  // A warm-up: on a cold start Vite compiles and may reload the page once it finds new dependencies;
  // without this the first screenshot can be the empty page.
  const first = SHOTS.find(x => !process.env.ONLY || x.name.startsWith(process.env.ONLY))
  if (first) {
    await send('Page.navigate', { url: `${base}${first.query}` })
    // Up to two minutes: a page with many modules (Patients) is built on its first visit to a new server.
    await drawn(1200)
    await run('await new Promise(r => setTimeout(r, 3000)); return true')
  }
  for (const shot of SHOTS.filter(x => !process.env.ONLY || x.name.startsWith(process.env.ONLY))) {
    const [w, h] = shot.size ?? [1280, 900]
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: shot.mobile ? 2 : 1, mobile: !!shot.mobile })
    await send('Page.navigate', { url: `${base}${shot.query}` })
    // A cold start compiles the page first: up to 30 s.
    if (!(await drawn(300))) console.error(`${shot.name}: the page did not draw in 30 s`)
    await settle()
    for (const step of shot.steps) await click(step)
    // Typed into a field, as a person would (the search).
    if (shot.type) await run(`const el = document.querySelector(${JSON.stringify(shot.type[0])}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${JSON.stringify(shot.type[1])}); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return true`)
    if (shot.dialog) await run(`for (let i = 0; i < 60; i++) { if (document.querySelector('[role=dialog]')) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
    if (process.env.NET_DEBUG) console.error('[text]', shot.name, String(await run('return document.body.innerText')).slice(0, 300).replace(/s+/g, ' '))
    // The whole of a scrolling form at the window's width: the window made as tall as it.
    if (shot.full) {
      if (shot.pick) await run(`for (let i = 0; i < 40; i++) { const el = document.querySelector(${JSON.stringify(shot.pick)}); if (el) { el.click(); return true } await new Promise(r => setTimeout(r, 100)) } return false`)
      await settle()
      // Page code a person's steps need beyond clicks (a list's "Other..." and typing into it).
      if (shot.js && !(await run(shot.js))) throw new Error(`${shot.name}: its page code found nothing`)
      await settle()
      const sel = JSON.stringify(shot.full)
      // Made as tall as the form until it stops growing (the mouth map takes the width it is given).
      let height = h
      for (let i = 0; i < 5; i++) {
        const need = Math.max(h, Math.ceil(Number(await run(`const s = document.querySelector(${sel}); return s ? s.scrollHeight + s.getBoundingClientRect().top + 8 : 0`)) || h))
        if (need === height) break
        height = need
        await send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile: false })
        await settle()
      }
      const png = await send('Page.captureScreenshot', { format: 'png' })
      const file = join(OUT, `${shot.name}.png`)
      writeFileSync(file, Buffer.from(png.result.data, 'base64'))
      console.log(file)
      continue
    }
    // A shot with its own size is the window as it is (a dialog as tall as the window).
    if (shot.size) {
      if (shot.js && !(await run(shot.js))) throw new Error(`${shot.name}: its page code found nothing`)
      await settle()
      // The mouse resting on an element ([selector, which one: -1 the last]): its hover card.
      if (shot.hover) {
        const [sel, nth = 0] = shot.hover
        const at = await run(`const all = [...document.querySelectorAll(${JSON.stringify(sel)})]; const el = all.at(${nth}); if (!el) return null
          el.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 200)); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]`)
        if (!at) throw new Error(`${shot.name}: nothing to hover: ${sel}`)
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] })
        await settle()
      }
      const png = await send('Page.captureScreenshot', { format: 'png' })
      const file = join(OUT, `${shot.name}.png`)
      writeFileSync(file, Buffer.from(png.result.data, 'base64'))
      console.log(file)
      continue
    }
    // The whole page, not only the window: the window made as tall as the page.
    const area = JSON.stringify(shot.scroll ?? '.job-page')
    const height = Math.max(h, Math.ceil(Number(await run(`const s = document.querySelector(${area}); return s ? s.scrollHeight + s.getBoundingClientRect().top + 8 : document.documentElement.scrollHeight`)) || h))
    await send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile: false })
    await settle()
    const png = await send('Page.captureScreenshot', { format: 'png' })
    const file = join(OUT, `${shot.name}.png`)
    writeFileSync(file, Buffer.from(png.result.data, 'base64'))
    console.log(file)
  }
} finally {
  ws?.close()
  // The browser closes itself, its helper processes too: killing the process it was started as
  // left Edge running (it hands over to another process).
  try {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json()
    const b = new WebSocket(webSocketDebuggerUrl)
    await new Promise(r => { b.onopen = r; b.onerror = r })
    b.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
    await new Promise(r => { b.onclose = r; setTimeout(r, 5000) })
  } catch { /* it never started */ }
  proc.kill()
  await server.close()
}
