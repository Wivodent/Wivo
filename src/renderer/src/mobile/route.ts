/**
 * The phone app's places, as real paths so the back button works and a
 * link like the notification e-mail's (/job/<id>) opens the job directly.
 * Cloudflare serves index.html for every path (mobile-static/_redirects).
 * Home is Today.
 */
export type Route = { name: 'home' } | { name: 'job'; id: string } | { name: 'settings' } | { name: 'new' }
  | { name: 'my' } | { name: 'free' }
  // Every job, with search; `due`: only what a Today tile counted.
  | { name: 'jobs'; due?: 'today' | 'overdue'; search?: boolean }
  // Orders from outside (the Network): an order opened, or who asks to connect.
  | { name: 'orders'; orderId?: string; requests?: boolean }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseRoute(pathname: string): Route {
  const [first, second, ...rest] = pathname.split('/').filter(Boolean)
  if (first === 'job' && second && UUID.test(second) && rest.length === 0) return { name: 'job', id: second.toLowerCase() }
  if (first === 'settings' && !second) return { name: 'settings' }
  if (first === 'new' && !second) return { name: 'new' }
  if (first === 'my' && !second) return { name: 'my' }
  if (first === 'free' && !second) return { name: 'free' }
  if (first === 'jobs' && !second) return { name: 'jobs' }
  if (first === 'jobs' && rest.length === 0) {
    if (second === 'search') return { name: 'jobs', search: true }
    if (second === 'due-today') return { name: 'jobs', due: 'today' }
    if (second === 'overdue') return { name: 'jobs', due: 'overdue' }
  }
  if (first === 'orders' && !second) return { name: 'orders' }
  if (first === 'orders' && second === 'requests' && rest.length === 0) return { name: 'orders', requests: true }
  if (first === 'orders' && second && UUID.test(second) && rest.length === 0) return { name: 'orders', orderId: second.toLowerCase() }
  return { name: 'home' }
}

/** The Network mode (mobile/network): /network and below, before and without a clinic sign-in. */
export const isNetworkPath = (pathname: string): boolean => pathname === '/network' || pathname.startsWith('/network/')

export function routePath(r: Route): string {
  switch (r.name) {
    case 'orders': return r.orderId ? `/orders/${r.orderId}` : r.requests ? '/orders/requests' : '/orders'
    case 'jobs': return r.due === 'today' ? '/jobs/due-today' : r.due === 'overdue' ? '/jobs/overdue' : r.search ? '/jobs/search' : '/jobs'
    case 'job': return `/job/${r.id}`
    case 'settings': return '/settings'
    case 'new': return '/new'
    case 'my': return '/my'
    case 'free': return '/free'
    default: return '/'
  }
}

/** The network-only build (app.wivodent.com): /network and below stay; every other address is /network. */
export const networkOnlyPath = (pathname: string): string => (isNetworkPath(pathname) ? pathname : '/network')
