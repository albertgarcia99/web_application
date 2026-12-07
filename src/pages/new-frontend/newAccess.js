// The new website is not public yet. On the live domain only an Admin can open
// /new. Vercel previews and local builds keep it open so it can be tested
// before publishing.
const LIVE_HOSTS = ['agcpadelacademy.com', 'www.agcpadelacademy.com'];

export function isLiveHost(hostname) {
  return LIVE_HOSTS.includes(String(hostname || '').toLowerCase());
}

export function canSeeNewWeb({ hostname, role }) {
  return !isLiveHost(hostname) || role === 'admin';
}
