/**
 * The patient's dictionary (docs/PLAN-TREATMENT-PLAN.md 7, 8.3, 8.6; Kevin's
 * decision 4): every word the patient reads on the options view and the PDF,
 * in English, Estonian, Russian and Latvian. Separate from the app's i18n,
 * because the language is the PLAN's (the patient's), not the app's, and the
 * app itself is not offered in Latvian yet (ROADMAP-2.5 L2).
 *
 * Every key exists in all four languages, with no empty value and no English
 * left in a translation (patientText.test.ts). The wording rule (1, 14)
 * holds here too: no "generated", "AI", "suggested", "best"; "{doctor}
 * recommends" is the one allowed form and always carries the doctor's name.
 * Wivo writes no benefit and no clinical claim: the option's title and
 * sub-line are the doctor's own words, the lines the clinic's own names.
 *
 * Russian and Latvian need a native speaker's check before the release
 * (docs/PLAN-TREATMENT-PLAN.md 15).
 */
import type { PlanLang } from '../portal/publicService'

export const PATIENT_TEXT_KEYS = [
  'yourOptions', 'greetingOne', 'greetingMany', 'option', 'doctor', 'doctorRecommends', 'theDoctor',
  'total', 'discountIncluded', 'monthly', 'choose', 'chooseThis', 'chosen', 'deposit', 'validUntil',
  'vatIncluded', 'vatAdded', 'vatNotIncluded', 'upperJaw', 'lowerJaw', 'bothJaws', 'noItems',
  'pdfTitle', 'patient', 'date', 'doctorLabel', 'version', 'noteFromDoctor', 'mapLegend', 'mapOf', 'language', 'right', 'left',
  'toothN', 'mapPlanned', 'mapExtraction',
  'visitsTitle', 'visitN', 'scheduleTitle', 'depositRow', 'payAtVisit', 'payAllAtOnce', 'instalmentN',
  // The second screen (sql/202): the device's own words, in the plan's language.
  'screenOpening', 'screenGone', 'screenOffline',
] as const
export type PatientTextKey = (typeof PATIENT_TEXT_KEYS)[number]

export const PATIENT_TEXT: Record<PlanLang, Record<PatientTextKey, string>> = {
  en: {
    yourOptions: 'Your treatment options',
    greetingOne: '{name}, here is your treatment plan',
    greetingMany: '{name}, here are your options',
    option: 'Option {label}',
    doctor: 'Dr. {name}',
    doctorRecommends: '{doctor} recommends',
    theDoctor: 'Your doctor',
    total: 'Total',
    discountIncluded: 'incl. package discount −{amount}',
    monthly: 'or {months} × {amount}, from the clinic, no interest',
    choose: 'Choose option {label}',
    chooseThis: 'Choose this option',
    chosen: 'Your choice',
    deposit: 'When you choose a plan, your visits are booked. A {amount} deposit holds the plan; it is part of the total.',
    validUntil: 'Prices valid until {date}',
    vatIncluded: 'Prices include VAT.',
    vatAdded: '+ VAT',
    vatNotIncluded: 'VAT is added to these prices.',
    upperJaw: 'upper jaw',
    lowerJaw: 'lower jaw',
    bothJaws: 'both jaws',
    noItems: 'Nothing in this option yet.',
    pdfTitle: 'Treatment plan',
    patient: 'Patient',
    date: 'Date',
    doctorLabel: 'Doctor',
    version: 'Version {n}',
    noteFromDoctor: 'From your doctor',
    mapLegend: 'Solid: already there · dashed: planned · red cross: extraction',
    mapOf: 'The mouth, option {label}',
    language: 'Language',
    right: 'Right',
    left: 'Left',
    // The mouth map's words (Kevin 2026-12-04, (b)): in Present mode and on the second screen, the plan's language.
    toothN: 'Tooth {n}',
    mapPlanned: 'planned',
    mapExtraction: 'to be removed',
    visitsTitle: 'Your visits, option {label}',
    visitN: 'Visit {n}',
    scheduleTitle: 'How you pay',
    depositRow: 'Deposit, when you accept the plan',
    payAtVisit: 'At visit {n}',
    payAllAtOnce: 'All at once, at visit {n}',
    instalmentN: 'Instalment {n} of {count}',
    screenOpening: 'Opening your treatment plan…',
    screenGone: 'This code has ended. Ask the clinic for a new one.',
    screenOffline: 'No connection. Trying again…',
  },
  et: {
    yourOptions: 'Teie ravivõimalused',
    greetingOne: '{name}, siin on teie raviplaan',
    greetingMany: '{name}, siin on teie valikud',
    option: 'Variant {label}',
    doctor: 'dr {name}',
    doctorRecommends: '{doctor} soovitab',
    theDoctor: 'Teie arst',
    total: 'Kokku',
    discountIncluded: 'sh paketisoodustus −{amount}',
    monthly: 'või {months} × {amount}, kliinikult, intressita',
    choose: 'Vali variant {label}',
    chooseThis: 'Vali see variant',
    chosen: 'Teie valik',
    deposit: 'Kui valite plaani, broneeritakse teie visiidid. {amount} ettemaks hoiab plaani kinni; see on osa kogusummast.',
    validUntil: 'Hinnad kehtivad kuni {date}',
    vatIncluded: 'Hinnad sisaldavad käibemaksu.',
    vatAdded: '+ käibemaks',
    vatNotIncluded: 'Hindadele lisandub käibemaks.',
    upperJaw: 'ülalõug',
    lowerJaw: 'alalõug',
    bothJaws: 'mõlemad lõuad',
    noItems: 'Selles variandis pole veel midagi.',
    pdfTitle: 'Raviplaan',
    patient: 'Patsient',
    date: 'Kuupäev',
    doctorLabel: 'Arst',
    version: 'Versioon {n}',
    noteFromDoctor: 'Arstilt',
    mapLegend: 'Täidetud: olemas · katkendjoon: plaanis · punane rist: hamba eemaldamine',
    mapOf: 'Suu, variant {label}',
    language: 'Keel',
    right: 'Parem',
    left: 'Vasak',
    toothN: 'Hammas {n}',
    mapPlanned: 'plaanis',
    mapExtraction: 'eemaldatakse',
    visitsTitle: 'Teie visiidid, variant {label}',
    visitN: 'Visiit {n}',
    scheduleTitle: 'Kuidas te maksate',
    depositRow: 'Ettemaks, kui plaani kinnitate',
    payAtVisit: 'Visiidil {n}',
    payAllAtOnce: 'Korraga, visiidil {n}',
    instalmentN: 'Osamakse {n}/{count}',
    screenOpening: 'Teie raviplaani avamine…',
    screenGone: 'See kood on lõppenud. Küsige kliinikust uus.',
    screenOffline: 'Ühendus puudub. Proovime uuesti…',
  },
  ru: {
    yourOptions: 'Ваши варианты лечения',
    greetingOne: '{name}, вот ваш план лечения',
    greetingMany: '{name}, вот ваши варианты',
    option: 'Вариант {label}',
    doctor: 'д-р {name}',
    doctorRecommends: '{doctor} рекомендует',
    theDoctor: 'Ваш врач',
    total: 'Итого',
    discountIncluded: 'вкл. скидку за пакет −{amount}',
    monthly: 'или {months} × {amount}, от клиники, без процентов',
    choose: 'Выбрать вариант {label}',
    chooseThis: 'Выбрать этот вариант',
    chosen: 'Ваш выбор',
    deposit: 'Когда вы выберете план, вас запишут на визиты. Предоплата {amount} закрепляет план; она входит в общую сумму.',
    validUntil: 'Цены действительны до {date}',
    vatIncluded: 'Цены включают НДС.',
    vatAdded: '+ НДС',
    vatNotIncluded: 'К ценам добавляется НДС.',
    upperJaw: 'верхняя челюсть',
    lowerJaw: 'нижняя челюсть',
    bothJaws: 'обе челюсти',
    noItems: 'В этом варианте пока ничего нет.',
    pdfTitle: 'План лечения',
    patient: 'Пациент',
    date: 'Дата',
    doctorLabel: 'Врач',
    version: 'Версия {n}',
    noteFromDoctor: 'От вашего врача',
    mapLegend: 'Сплошной: уже есть · пунктир: запланировано · красный крест: удаление',
    mapOf: 'Зубы, вариант {label}',
    language: 'Язык',
    right: 'Справа',
    left: 'Слева',
    toothN: 'Зуб {n}',
    mapPlanned: 'запланировано',
    mapExtraction: 'будет удалён',
    visitsTitle: 'Ваши визиты, вариант {label}',
    visitN: 'Визит {n}',
    scheduleTitle: 'Как вы платите',
    depositRow: 'Предоплата, когда вы принимаете план',
    payAtVisit: 'На визите {n}',
    payAllAtOnce: 'Всё сразу, на визите {n}',
    instalmentN: 'Взнос {n} из {count}',
    screenOpening: 'Открываем ваш план лечения…',
    screenGone: 'Срок действия этого кода истёк. Попросите в клинике новый.',
    screenOffline: 'Нет соединения. Пробуем снова…',
  },
  lv: {
    yourOptions: 'Jūsu ārstēšanas iespējas',
    greetingOne: '{name}, šeit ir jūsu ārstēšanas plāns',
    greetingMany: '{name}, šeit ir jūsu iespējas',
    option: 'Variants {label}',
    doctor: 'Dr. {name}',
    doctorRecommends: '{doctor} iesaka',
    theDoctor: 'Jūsu ārsts',
    total: 'Kopā',
    discountIncluded: 'ieskaitot paketes atlaidi −{amount}',
    monthly: 'vai {months} × {amount}, no klīnikas, bez procentiem',
    choose: 'Izvēlēties variantu {label}',
    chooseThis: 'Izvēlēties šo variantu',
    chosen: 'Jūsu izvēle',
    deposit: 'Kad izvēlaties plānu, jūsu vizītes tiek pierakstītas. {amount} avanss nodrošina plānu; tas ir daļa no kopsummas.',
    validUntil: 'Cenas spēkā līdz {date}',
    vatIncluded: 'Cenās ir iekļauts PVN.',
    vatAdded: '+ PVN',
    vatNotIncluded: 'Cenām tiek pieskaitīts PVN.',
    upperJaw: 'augšžoklis',
    lowerJaw: 'apakšžoklis',
    bothJaws: 'abi žokļi',
    noItems: 'Šajā variantā vēl nekā nav.',
    pdfTitle: 'Ārstēšanas plāns',
    patient: 'Pacients',
    date: 'Datums',
    doctorLabel: 'Ārsts',
    version: 'Versija {n}',
    noteFromDoctor: 'No jūsu ārsta',
    mapLegend: 'Pilns: jau ir · raustīta līnija: plānots · sarkans krusts: zoba ekstrakcija',
    mapOf: 'Zobi, variants {label}',
    language: 'Valoda',
    right: 'Labā',
    left: 'Kreisā',
    toothN: 'Zobs {n}',
    mapPlanned: 'plānots',
    mapExtraction: 'tiks izņemts',
    visitsTitle: 'Jūsu vizītes, variants {label}',
    visitN: 'Vizīte {n}',
    scheduleTitle: 'Kā jūs maksājat',
    depositRow: 'Avanss, kad pieņemat plānu',
    payAtVisit: 'Vizītē {n}',
    payAllAtOnce: 'Visu uzreiz, vizītē {n}',
    instalmentN: 'Iemaksa {n} no {count}',
    screenOpening: 'Atveram jūsu ārstēšanas plānu…',
    screenGone: 'Šī koda derīgums ir beidzies. Palūdziet klīnikā jaunu.',
    screenOffline: 'Nav savienojuma. Mēģinām vēlreiz…',
  },
}

/** Each language in its own words, for the switch on the patient's view (the same in every language). */
export const PLAN_LANG_NAMES: Record<PlanLang, string> = { en: 'English', et: 'Eesti', ru: 'Русский', lv: 'Latviešu' }

/** A patient text in the plan's language, its {placeholders} filled. */
export function pt(lang: PlanLang, key: PatientTextKey, params: Record<string, string | number> = {}): string {
  const raw = PATIENT_TEXT[lang]?.[key] ?? PATIENT_TEXT.en[key]
  return raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
}

const LOCALE: Record<PlanLang, string> = { en: 'en-GB', et: 'et-EE', ru: 'ru-RU', lv: 'lv-LV' }

/** An amount in euros as the language writes it: "2 964 €", "420,50 €" (whole euros without cents). */
export function planMoney(lang: PlanLang, n: number): string {
  const v = Number.isFinite(n) ? n : 0
  const whole = Math.round(v * 100) % 100 === 0
  const s = new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(v)
  return `${s} €`
}

/** A day ('YYYY-MM-DD' or a timestamp) as the language writes it: "2 Apr 2027", "2. apr 2027". */
export function planDate(lang: PlanLang, day: string | null | undefined): string {
  if (!day) return ''
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day + 'T12:00:00Z') : new Date(day)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d)
}

/** The mouth map's words in the plan's language (Present mode, the second screen; Kevin 2026-12-04, (b)). */
export interface MapWords {
  right: string
  left: string
  upperJaw: string
  lowerJaw: string
  tooth: (n: number) => string
  planned: string
  extraction: string
}

export function patientMapWords(lang: PlanLang): MapWords {
  return {
    right: pt(lang, 'right'), left: pt(lang, 'left'), upperJaw: pt(lang, 'upperJaw'), lowerJaw: pt(lang, 'lowerJaw'),
    tooth: n => pt(lang, 'toothN', { n }), planned: pt(lang, 'mapPlanned'), extraction: pt(lang, 'mapExtraction'),
  }
}
