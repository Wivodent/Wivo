/**
 * DEV ONLY: the Orders page's made-up orders and clients (?page=orders, the
 * 2026 look 10). Three new, one accepted; one clinic asking to connect.
 * References only, never a name (an order names no patient); plain letters.
 */
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
const SEE = { status: true, messages: true, files: true, prices: false }

const client = (id: string, name: string, company: string | null, role: string, state: 'confirmed' | 'requested') => ({
  id, state, kind: company ? 'company' : 'person', role, display_name: name, company_name: company, country: 'LV', customer_id: null,
  can_see: SEE, requested_at: ago(60 * 24 * 40), confirmed_at: state === 'confirmed' ? ago(60 * 24 * 39) : null, ended_at: null,
})

export const PREVIEW_CLIENTS = [
  client('client-oz', 'Dr. Ilze Ozola', 'Klinika Liepa', 'clinic', 'confirmed'),
  client('client-dz', 'Dr. Anita Kruze', 'Studija Dzintars', 'clinic', 'confirmed'),
  client('client-jd', 'Dr. Elza Avotina', 'Jurmala Dental', 'clinic', 'confirmed'),
  client('client-new', 'Dr. Anna Lepp', null, 'doctor', 'requested'),
]

const order = (id: string, clientId: string, workType: string, teeth: string, shade: string | null, due: string, ref: string, minutes: number,
  status: 'received' | 'accepted' = 'received', jobId: string | null = null) => ({
  id, client_id: clientId, work_type: workType, patient_ref: ref, due, status, reject_reason: null, job_id: jobId, created_at: ago(minutes),
  payload: { format: 'wivo-order', version: 1, work_type: workType, teeth, options: {}, shade, due, patient_ref: ref, notes: null },
  estimated_price: null, price: null, price_state: null,
})

export const PREVIEW_ORDERS = [
  order('ord-1187', 'client-oz', 'Crown', '14,15', 'A2', '2026-12-18', 'K-2291', 12),
  order('ord-1186', 'client-dz', 'Implant crown', '36', 'A3', '2026-12-22', 'D-118', 60),
  order('ord-1183', 'client-jd', 'Veneer', '13,12,11,21,22,23', 'B1', '2027-01-08', 'J-77', 60 * 26),
  order('ord-1179', 'client-oz', 'Splint', '', null, '2026-12-21', 'K-2240', 60 * 24 * 4, 'accepted', 'job-flow'),
]
