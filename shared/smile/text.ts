/**
 * Smile preview v1: the illustration's words for the patient, in the plan's
 * language (the option cards and the PDF), en / et / ru / lv.
 *
 * THE ONE EXCEPTION TO THE FORBIDDEN WORDS (shared/plan/wording.ts): Kevin
 * asked (2026-12-04) for the label "AI-generated illustration, not a shade
 * match", in so many words, because the faces are made with an image
 * generator and the patient should know it. That label names "AI" and
 * "generated", which every other plan text may not. It lives here, outside
 * the plan dictionary, so the plan's own test still holds everywhere else;
 * shared/smile/smile.test.ts allows it for `label` and nothing else. The
 * Russian and Latvian need a native speaker's check, as the rest of the
 * patient dictionary does.
 */
import type { PlanLang } from '../portal/publicService'

export interface SmileWords {
  /** Under every picture, and stamped inside it. */
  label: string
  /** The picture's text for a screen reader: {label} is the option's letter. */
  alt: string
  /** "Now" and "After": the builder's toggle, and the PDF's line under a picture. */
  now: string
  after: string
}

export const SMILE_TEXT: Readonly<Record<PlanLang, SmileWords>> = {
  en: {
    label: 'AI-generated illustration, not a shade match',
    alt: 'Illustration of a smile, option {label}',
    now: 'Now',
    after: 'After',
  },
  et: {
    label: 'Tehisintellektiga loodud illustratsioon, mitte hambatooni määramine',
    alt: 'Naeratuse illustratsioon, variant {label}',
    now: 'Praegu',
    after: 'Pärast',
  },
  ru: {
    label: 'Иллюстрация, созданная ИИ, а не подбор цвета зубов',
    alt: 'Иллюстрация улыбки, вариант {label}',
    now: 'Сейчас',
    after: 'После',
  },
  lv: {
    label: 'Ar mākslīgo intelektu veidota ilustrācija, nevis zobu toņa noteikšana',
    alt: 'Smaida ilustrācija, variants {label}',
    now: 'Tagad',
    after: 'Pēc',
  },
}

export function smileText(lang: PlanLang): SmileWords {
  return SMILE_TEXT[lang] ?? SMILE_TEXT.en
}
