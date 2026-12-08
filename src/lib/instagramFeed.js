import { supabase } from '@/lib/customSupabaseClient';

// Instagram posts for the home page of /new (spec: 016-home-instagram-reviews).
// The Instagram token never reaches the browser: the instagram-feed Edge
// Function keeps it in Vault. The admin pastes it once and it goes straight
// to the function.

const FUNCTION = 'instagram-feed';

const isPost = (post) =>
  post
  && typeof post.image_url === 'string'
  && /^https:\/\//i.test(post.image_url)
  && typeof post.permalink === 'string'
  && /^https:\/\/(www\.)?instagram\.com\//i.test(post.permalink);

/** Up to 4 posts, or [] on any problem (not connected, function not deployed yet, network). */
export async function fetchInstagramFeed() {
  try {
    const { data, error } = await supabase.functions.invoke(FUNCTION, { body: { action: 'feed' } });
    if (error || !Array.isArray(data?.posts)) return [];
    return data.posts.filter(isPost).slice(0, 4);
  } catch {
    return [];
  }
}

async function invokeAsAdmin(body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('forbidden');
  const { data, error } = await supabase.functions.invoke(FUNCTION, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body,
  });
  if (error) {
    let code = 'unavailable';
    const response = error.context;
    if (response && typeof response.json === 'function') {
      try {
        const parsed = await response.json();
        code = parsed?.error || code;
      } catch { /* not JSON */ }
    }
    throw new Error(code);
  }
  return data;
}

export const adminInstagramStatus = () => invokeAsAdmin({ action: 'status' });

export const adminConnectInstagram = (token) => invokeAsAdmin({ action: 'connect', token: String(token ?? '').trim() });

export const adminDisconnectInstagram = () => invokeAsAdmin({ action: 'disconnect' });
