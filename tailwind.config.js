/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/src/**/*.{js,ts,jsx,tsx}', './src/renderer/index.html'],
  theme: {
    extend: {
      // One layer scale (components/ui/Layer.tsx; the values in styles/index.css).
      zIndex: {
        page: 'var(--z-page)',
        topbar: 'var(--z-topbar)',
        peek: 'var(--z-peek)',
        popover: 'var(--z-popover)',
        modal: 'var(--z-modal)',
        'modal-popover': 'var(--z-modal-popover)',
        toast: 'var(--z-toast)',
      },
      colors: {
        // Every token is `rgb(var(--x) / <alpha-value>)` so the opacity
        // modifiers used all over the app keep working while the theme swaps the
        // underlying channels. See styles/index.css for the theme definitions.
        accent: {
          DEFAULT: 'rgb(var(--c-accent) / <alpha-value>)',
          hover: 'rgb(var(--c-accent-hover) / <alpha-value>)',
          light: 'rgb(var(--c-accent-light) / <alpha-value>)',
          dark: 'rgb(var(--c-accent-dark) / <alpha-value>)'
        },
        bg: {
          DEFAULT: 'rgb(var(--c-bg) / <alpha-value>)',
          card: 'rgb(var(--c-bg-card) / <alpha-value>)',
          sidebar: 'rgb(var(--c-bg-sidebar) / <alpha-value>)'
        },
        // Text on the PAGE background. Separate from `ink`, which is the text
        // inside a card — a theme with light cards on a dark page needs those
        // two to be opposites, and no single token can be both.
        page: {
          ink:   'rgb(var(--c-page-ink) / <alpha-value>)',
          muted: 'rgb(var(--c-page-ink-muted) / <alpha-value>)',
          // Lines and connectors on the page (H: the theme's line).
          line: 'rgb(var(--c-page-line) / <alpha-value>)'
        },
        // Status words on a card (Free steps: "Ready now", "Yours", "Overdue"):
        // 4.5:1 on the card in every theme (styles/index.css, --c-ok-ink).
        ok: 'rgb(var(--c-ok-ink) / <alpha-value>)',
        // The 2026 look's parts (styles/index.css, "The 2026 look's parts").
        column: 'rgb(var(--c-column) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        progress: 'rgb(var(--c-progress) / <alpha-value>)',
        badge: {
          DEFAULT: 'rgb(var(--c-badge) / <alpha-value>)',
          ink: 'rgb(var(--c-badge-ink) / <alpha-value>)'
        },
        hand: {
          edge: 'rgb(var(--c-hand-edge) / <alpha-value>)',
          fill: 'rgb(var(--c-hand-fill) / <alpha-value>)',
          ink: 'rgb(var(--c-hand-ink) / <alpha-value>)'
        },
        seg: {
          DEFAULT: 'rgb(var(--c-seg) / <alpha-value>)',
          ink: 'rgb(var(--c-seg-ink) / <alpha-value>)'
        },
        late: 'rgb(var(--c-late-ink) / <alpha-value>)',
        // A heading the patient reads on a card (H): the theme's bg, or the ink.
        heading: {
          DEFAULT: 'rgb(var(--c-heading) / <alpha-value>)'
        },
        ink: {
          DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)',
          soft: 'rgb(var(--c-ink-soft) / <alpha-value>)',
          muted: 'rgb(var(--c-ink-muted) / <alpha-value>)',
          faint: 'rgb(var(--c-ink-faint) / <alpha-value>)'
        },
        // Sidebar foreground. Separate from `ink` because in Navy Cloud the nav
        // sits on navy (needs light text) while cards stay light (need dark).
        nav: {
          DEFAULT: 'rgb(var(--c-nav) / <alpha-value>)',
          muted: 'rgb(var(--c-nav-muted) / <alpha-value>)',
          // The sidebar chrome itself. Distinct from bg-sidebar, which doubles as
          // the recessed surface for inputs inside cards and must stay light.
          bg: 'rgb(var(--c-nav-bg) / <alpha-value>)'
        },
        // Chrome — header bars sitting on the page background. In Navy Cloud
        // the headers are navy with light text; in Hele they stay white.
        chrome: {
          DEFAULT: 'rgb(var(--c-chrome) / <alpha-value>)',
          text: 'rgb(var(--c-chrome-text) / <alpha-value>)',
          muted: 'rgb(var(--c-chrome-muted) / <alpha-value>)',
          faint: 'rgb(var(--c-chrome-faint) / <alpha-value>)'
        },
        // Pipeline stage accent colors (muted, distinct) — not themed
        stage: {
          disain: '#6366F1',
          print: '#F59E0B',
          poleeri: '#10B981',
          puhasta: '#3B82F6',
          varvi: '#EC4899',
          valmis: '#22C55E'
        }
      },
      // Overview v2 (Kevin 2026-12-15): cards and panels about 20 px, a soft
      // shadow; a job card on the board stays tighter (JobCard: rounded-[14px]).
      borderRadius: {
        card: '20px',
        panel: '20px'
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(27,33,64,0.04), 0 8px 24px -10px rgba(27,33,64,0.12)',
        panel: '0 8px 40px 0 rgba(14,17,22,0.12)',
        'card-hover': '0 6px 18px 0 rgba(27,33,64,0.08), 0 1px 3px 0 rgba(27,33,64,0.06)'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif']
      }
    }
  },
  plugins: []
}
