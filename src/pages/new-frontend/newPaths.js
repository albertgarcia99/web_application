export const NEW_AUTH_CALLBACK_PATH = '/new/auth/callback';
export const NEW_RESET_PATH = '/new/reset-password';

export function safeNewPath(value, fallback = '/new') {
  if (typeof value !== 'string') return fallback;
  if (value !== '/new' && !value.startsWith('/new/')) return fallback;
  if (value.includes('\\') || value.includes('://') || value.includes('//')) return fallback;
  return value;
}

// Email links use the addresses Supabase already accepts (/auth/callback and
// /reset-password); the router sends them on to the /new pages with ?query and #hash.
export function newAuthCallbackUrl() {
  return `${window.location.origin}/auth/callback`;
}

export function newResetUrl() {
  return `${window.location.origin}/reset-password`;
}
