/**
 * DEV ONLY: lib/network for the Network preview (vite.network-preview.config.ts
 * puts this file in its place). No server, no account: a signed-in client
 * with two clinics, orders in every state and a conversation, all made up.
 * `?signedOut=1` shows the sign-in screen. Never part of a build.
 */
import type { WivoOrderV3, WivoOrderV4, CatalogueItem } from '@shared/network/order'
import type {
  Account, Connection, DirectoryClinic, ClinicSession, ClientOrderSummary, ClientOrderDetail, ClientNotice, OrderFeedback,
} from '../lib/network'
import { TERMS_VERSION } from '../lib/legal'

export type {
  AccountKind, AccountRole, Account, DirectoryClinic, Connection, ClientOrderSummary, OrderPriceState, ClientOrderDetail,
  OrderFeedback, ClientNotice, ClinicSession,
} from '../lib/network'

const signedOut = new URLSearchParams(location.search).get('signedOut') === '1'
/** `?bars=1`: the clinic takes order version 4 (sql/191) and has a framework type; OZ-2043 is a case on a shared bar. */
const bars = new URLSearchParams(location.search).get('bars') === '1'
const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 9, 30)).toISOString()

export const networkConfigured = true
const session = { access_token: 'x', user: { id: 'me', email: 'dr.ozola@example.com' } }
export const network = {
  auth: {
    getSession: async () => ({ data: { session: signedOut ? null : session } }),
    mfa: {
      getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2' } }),
      listFactors: async () => ({ data: { totp: [] } }),
    },
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    getUser: async () => ({ data: { user: session.user } }),
    signOut: async () => ({ error: null }),
    signInWithPassword: async () => ({ data: {}, error: null }),
    signUp: async () => ({ data: {}, error: null }),
  },
} as never

export const validApiUrl = (u: string): boolean => /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(u)
export class NetworkError extends Error {
  constructor(public code: string) { super(code); this.name = 'NetworkError' }
}

const ACCOUNT: Account = {
  id: 'me', kind: 'person', role: 'doctor', display_name: 'Dr. Ilze Ozola', company_name: 'Ozola Dental', country: 'LV', city: 'Riga',
  email_notifications: true, billing_email: null, accepted_terms_version: TERMS_VERSION, accepted_terms_at: day(-30), preferred_language: 'en',
}
const DENTIKS: DirectoryClinic = { id: 'c1', name: 'Dentiks Lab', country: 'LV', city: 'Riga', api_url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co' }
const NORD: DirectoryClinic = { id: 'c2', name: 'Nord Dental Studio', country: 'EE', city: 'Tallinn', api_url: 'https://bbbbbbbbbbbbbbbbbbbb.supabase.co' }

export const myAccount = async (): Promise<Account | null> => ACCOUNT
export const saveAccount = async (): Promise<void> => {}
export const acceptTerms = async (): Promise<void> => {}
export const savePreferredLanguage = async (): Promise<void> => {}
export const signInMetadata = async (): Promise<Record<string, unknown> | null> => null
export const directory = async (): Promise<DirectoryClinic[]> => [DENTIKS, NORD, { ...NORD, id: 'c3', name: 'Baltic Smile Lab', city: 'Tartu' }]
export const clinicByInvite = async (): Promise<DirectoryClinic | null> => DENTIKS
export const myConnections = async (): Promise<Connection[]> => [
  { id: 'k1', clinic_id: 'c1', state: 'confirmed', requested_at: day(-40), clinic: DENTIKS },
  { id: 'k2', clinic_id: 'c2', state: 'requested', requested_at: day(-1), clinic: NORD },
]
export const requestConnection = async (): Promise<void> => {}
export const endConnection = async (): Promise<void> => {}
export const forgetClinicSession = (): void => {}

export async function connect(conn: Connection & { clinic: DirectoryClinic }): Promise<{ state: Connection['state']; session?: ClinicSession }> {
  if (conn.state !== 'confirmed') return { state: conn.state }
  return { state: 'confirmed', session: { session: 's', expires_at: day(1), clinic: conn.clinic.name, can_see: { prices: true } } }
}

// ── The clinic's side ────────────────────────────────────────────────────────

const v3 = (items: WivoOrderV3['items'], ref: string): WivoOrderV3 =>
  ({ format: 'wivo-order', version: 3, items, shade: 'A2', due: day(6), patient_ref: ref, notes: null })
const item = (work_type: string, teeth: string, over: Partial<WivoOrderV3['items'][number]> = {}) =>
  ({ work_type, teeth, options: {}, implants: '', abutment: null, ...over })

// A case on a shared bar (order v4, docs/PLAN-FRAMEWORK.md §11): an implant bridge 15-13 and crowns 12, 11 on one titanium bar.
const BAR_ORDER: ClientOrderSummary & { payload: WivoOrderV4 } = {
  id: 'o8', created_at: day(0), work_type: 'Implant bridge', patient_ref: 'OZ-2043', due: day(9), status: 'received', reject_reason: null, messages: 0, price: 1360, price_state: 'estimated',
  payload: { format: 'wivo-order', version: 4, shade: 'A2', due: day(9), patient_ref: 'OZ-2043', notes: null, items: [
    item('Implant bridge', '15,14,13', { restoration: 'implant_bridge', implants: '15,13', pontics: '14', material: 'Zirconia' }),
    item('Zirconia crown', '12,11', { restoration: 'crown', material: 'Zirconia' }),
    { ...item('Titanium bar', '15,14,13,12,11', { restoration: 'framework', material: 'Titanium Grade 5' }), framework: { on: [0, 1] } },
  ] },
}

const ORDERS: (ClientOrderSummary & { payload: WivoOrderV3 | WivoOrderV4 })[] = [
  ...(bars ? [BAR_ORDER] : []),
  { id: 'o1', created_at: day(0), work_type: 'Zirconia crown', patient_ref: 'OZ-2041', due: day(6), status: 'in_progress', reject_reason: null, messages: 3, price: 640, price_state: 'confirmed',
    payload: v3([item('Zirconia crown', '13', { restoration: 'crown', shade: 'A2', material: 'Zirconia' }), item('Implant bridge', '12,11,21', { restoration: 'implant_bridge', implants: '12,21', pontics: '11', shade: 'A2', material: 'Zirconia' })], 'OZ-2041') },
  { id: 'o2', created_at: day(-2), work_type: 'Veneer', patient_ref: 'OZ-2038', due: day(3), status: 'ready', reject_reason: null, messages: 0, price: 420, price_state: 'confirmed',
    payload: v3([item('Veneer', '12,11,21,22', { restoration: 'veneer', shade: 'BL2' })], 'OZ-2038') },
  { id: 'o3', created_at: day(-5), work_type: 'Night guard', patient_ref: 'OZ-2030', due: day(-1), status: 'sent', reject_reason: null, messages: 1, price: 95, price_state: 'confirmed',
    payload: v3([item('Night guard', '16', { restoration: 'night_guard' })], 'OZ-2030') },
  { id: 'o4', created_at: day(-1), work_type: 'Zirconia crown', patient_ref: 'OZ-2040', due: day(8), status: 'received', reject_reason: null, messages: 0, price: null, price_state: 'quoted',
    payload: v3([item('Zirconia crown', '36', { restoration: 'crown' })], 'OZ-2040') },
  { id: 'o5', created_at: day(-9), work_type: 'Zirconia crown', patient_ref: 'OZ-2019', due: day(-4), status: 'problem', reject_reason: null, messages: 2, price: 310, price_state: 'confirmed',
    payload: v3([item('Zirconia crown', '46', { restoration: 'crown' })], 'OZ-2019') },
  { id: 'o6', created_at: day(-14), work_type: 'Veneer', patient_ref: 'OZ-2001', due: day(-8), status: 'arrived', reject_reason: null, messages: 0, price: 210, price_state: 'confirmed',
    payload: v3([item('Veneer', '21', { restoration: 'veneer' })], 'OZ-2001') },
  { id: 'o7', created_at: day(-20), work_type: 'Inlay', patient_ref: 'OZ-1990', due: null, status: 'rejected', reject_reason: 'No scan attached', messages: 0, price: null,
    payload: v3([item('Inlay', '26', { restoration: 'inlay' })], 'OZ-1990') },
]

const MESSAGES: NonNullable<ClientOrderDetail['messages']> = [
  { id: 'm1', from_client: true, body: 'Please keep the contact on 14 light; the patient is sensitive there.', created_at: day(0) },
  { id: 'm2', from_client: false, body: 'Noted. The design is ready, please approve the bridge shape.', created_at: day(1), needs_review: true },
  { id: 'm3', from_client: true, body: 'Approved, thank you!', created_at: day(1), review_of: 'm2', review_state: 'approved' },
]

const CATALOG: CatalogueItem[] = ([
  { name: 'Zirconia crown', teeth: 'tooth', groups: [], price: 160, unit: 'hammas', order_version: 3, tooth_chart: 28 },
  { name: 'Implant bridge', teeth: 'tooth', groups: [], price: 480, order_version: 3, tooth_chart: 28 },
  { name: 'Veneer', teeth: 'tooth', groups: [], price: 105, unit: 'hammas', order_version: 3, tooth_chart: 28 },
  { name: 'Night guard', teeth: 'arch', groups: [], price: 95, order_version: 3, tooth_chart: 28 },
  { name: 'Inlay', teeth: 'tooth', groups: [], price_form: 'request', order_version: 3, tooth_chart: 28 },
  ...(bars ? [{ name: 'Titanium bar', teeth: 'tooth' as const, groups: [], price: 144, unit: 'hammas' as const, framework: true, framework_option: 'metal-bar', tooth_chart: 28 as const }] : []),
] as CatalogueItem[]).map(c => (bars ? { ...c, order_version: 4 } : c))

const NOTICES: ClientNotice[] = [
  { id: 'n1', kind: 'ready', order_id: 'o2', ref: 'OZ-2038', reason: null, created_at: day(1), read_at: null },
  { id: 'n2', kind: 'message', order_id: 'o1', ref: 'OZ-2041', reason: null, created_at: day(1), read_at: null },
]

export function clinicApi(clinicId: string, _apiUrl: string, _session: string) {
  const mine = clinicId === 'c1' ? ORDERS : []
  const detail = (orderId: string): ClientOrderDetail => {
    const o = mine.find(x => x.id === orderId) ?? ORDERS[0]
    return {
      id: o.id, created_at: o.created_at, payload: o.payload, status: o.status, reject_reason: o.reject_reason,
      price: o.price, price_state: o.price_state,
      messages: o.id === 'o1' ? MESSAGES : [],
      files: o.id === 'o1' ? [{ id: 'f1', file_name: 'upper-scan.stl', size: 18_400_000, created_at: day(0), message_id: null, from_client: true }] : [],
    }
  }
  const feedback: OrderFeedback = { enabled: true, received: false, problem: null, fit: null, rating: null }
  return {
    catalog: async () => CATALOG,
    orders: async () => mine.map(({ payload: _p, ...s }) => s),
    notices: async () => (clinicId === 'c1' ? NOTICES : []),
    readNotices: async () => 0,
    nextRef: async () => 'OZ-2042',
    order: async (orderId: string) => detail(orderId),
    newOrder: async () => 'o9',
    message: async () => 'm9',
    end: async () => {},
    download: async () => ({ url: '#' }),
    upload: async () => {},
    messageUpload: async () => {},
    fit: async () => null,
    rateClinic: async () => null,
    priceDecision: async (_o: string, approve: boolean) => ({ approved: approve }),
    received: async () => null,
    reportProblem: async () => null,
    feedback: async () => feedback,
    review: async () => null,
  }
}
