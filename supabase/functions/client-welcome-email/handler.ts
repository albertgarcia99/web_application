/**
 * client-welcome-email — one welcome email per new account (feature 018).
 * Called by the website after sign-in. Accounts that existed when 0040 was
 * applied are marked as already welcomed, so they never get it.
 */

import { bearer, errorResponse, json, type KidsDb } from '../_shared/kids/rest.ts';
import type { SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';
import { welcomeEmail } from '../_shared/notifications/client-copy.ts';

export interface ClientWelcomeDeps {
  db: KidsDb;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  log?: (event: Record<string, unknown>) => void;
}

const LANGS = ['EN', 'ES', 'DE', 'FR', 'IT'];

export function createClientWelcomeHandler(deps: ClientWelcomeDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);
    try {
      const userId = await deps.db.getUserId(bearer(req));
      if (!userId) return errorResponse('unauthenticated', 401);
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const profiles = await deps.db.select<{ email: string | null; first_name: string | null; is_active: boolean }>(
        'profiles', `id=eq.${userId}&select=email,first_name,is_active`,
      );
      const profile = profiles[0];
      if (!profile || profile.is_active !== true) return json({ sent: false, reason: 'inactive' });
      if (!profile.email?.trim()) return json({ sent: false, reason: 'no_email' });

      const key = { p_kind: 'welcome', p_subject: userId, p_recipient: userId };
      if (!(await deps.db.rpc<boolean>('claim_client_email', key))) return json({ sent: false, reason: 'already' });

      const requested = String(body.language ?? '').toUpperCase();
      const language = LANGS.includes(requested)
        ? requested
        : await deps.db.rpc<string>('client_language', { p_user: userId });
      const email = welcomeEmail(profile.first_name, language);
      let result: SendEmailResult;
      try {
        result = await deps.sendEmail({ to: profile.email.trim(), subject: email.subject, html: email.html });
      } catch (err) {
        result = { sent: false, error: (err as Error).name || 'send_failed' };
      }
      await deps.db.rpc(result.sent ? 'mark_client_email_sent' : 'release_client_email', key);
      deps.log?.({ event: 'welcome_email', user_id: userId, sent: result.sent, error: result.error ?? null });
      return json(result.sent ? { sent: true } : { sent: false, reason: 'send_failed' });
    } catch (err) {
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
