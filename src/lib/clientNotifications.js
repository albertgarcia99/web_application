// Feature 018: the website tells the server the signed-in client's language (for
// emails) and asks once for the welcome email. Both are best effort: errors are
// only logged and never block the page.
import { supabase } from '@/lib/customSupabaseClient';

const LANGS = ['EN', 'ES', 'DE', 'FR', 'IT'];

function readFlag(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeFlag(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode: it is simply sent again on the next visit.
  }
}

/** Stores the website language on the client's profile when it changed. */
export async function syncLanguage(userId, code) {
  if (!userId || !LANGS.includes(code)) return;
  const key = `agc-language-synced:${userId}`;
  if (readFlag(key) === code) return;
  const { error } = await supabase.rpc('set_my_language', { p_language: code });
  if (error) {
    console.warn('Language not saved:', error.message);
    return;
  }
  writeFlag(key, code);
}

/** Final answers: the server will not send a welcome email to this account (any more). */
const FINAL = new Set(['already', 'inactive', 'no_email']);

/** Asks once per account and browser for the welcome email (sent only to new accounts). */
export async function requestWelcomeEmail(userId, code) {
  if (!userId) return;
  const key = `agc-welcome-checked:${userId}`;
  if (readFlag(key)) return;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return;
  const { data, error } = await supabase.functions.invoke('client-welcome-email', {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body: { language: code },
  });
  if (error) {
    console.warn('Welcome email not requested:', error.message);
    return;
  }
  if (data?.sent || FINAL.has(data?.reason)) writeFlag(key, '1');
}

export async function syncClient(userId, code) {
  try {
    await syncLanguage(userId, code);
    await requestWelcomeEmail(userId, code);
  } catch (error) {
    console.warn('Client sync failed:', error?.message);
  }
}
