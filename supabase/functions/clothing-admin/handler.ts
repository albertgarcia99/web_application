/**
 * clothing-admin — Admin-only Edge Function (spec 017, contracts/backend.md).
 * mark_arrived: marks a closed ordering round as arrived, builds one bill per
 * client, then issues each Bexio invoice and emails it with the PDF. Running it
 * again only handles the bills that still have no invoice.
 * notice_preview / notify_round (feature 018): how many clients would get the
 * "new round open" email, and sending it (once per client and round, in Resend
 * batches of up to 100).
 */

import { bearer, errorResponse, isUuid, json, type KidsDb, RestError } from '../_shared/kids/rest.ts';
import type { ClothingInvoiceOutcome } from '../_shared/billing/clothing-billing.ts';
import { RESEND_BATCH_LIMIT, type SendEmailInput, type SendEmailResult } from '../_shared/billing/mailer.ts';
import { clothingNoticeEmail } from '../_shared/notifications/client-copy.ts';

interface NoticeRecipient {
  recipient_id: string;
  email: string;
  first_name: string | null;
  language: string | null;
  round_name: string;
  notified_at: string;
}

export interface ClothingAdminDeps {
  db: KidsDb;
  issueInvoiceAndNotify: (billId: string) => Promise<ClothingInvoiceOutcome>;
  sendBatch?: (inputs: SendEmailInput[]) => Promise<SendEmailResult>;
  /** Pause between batches (Resend allows about 2 calls per second). */
  pause?: (ms: number) => Promise<void>;
  log?: (event: Record<string, unknown>) => void;
}

export function createClothingAdminHandler(deps: ClothingAdminDeps) {
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function notifyRound(roundId: string, actor: string): Promise<Response> {
    if (!deps.sendBatch) return errorResponse('internal_error', 500);
    const rows = (await deps.db.rpc<NoticeRecipient[] | null>('clothing_round_claim_notice', { p_round_id: roundId })) ?? [];
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < rows.length; i += RESEND_BATCH_LIMIT) {
      if (i > 0) await pause(700);
      const chunk = rows.slice(i, i + RESEND_BATCH_LIMIT);
      const mails = chunk.map((r) => {
        const email = clothingNoticeEmail(r.first_name, r.language, r.round_name);
        return { to: r.email, subject: email.subject, html: email.html };
      });
      let result: SendEmailResult;
      try {
        result = await deps.sendBatch(mails);
      } catch (err) {
        result = { sent: false, error: (err as Error).name || 'send_failed' };
      }
      for (const r of chunk) {
        const key = { p_kind: 'clothing_round_notice', p_subject: roundId, p_recipient: r.recipient_id };
        await deps.db.rpc(result.sent ? 'mark_client_email_sent' : 'release_client_email', key);
      }
      if (result.sent) sent += chunk.length;
      else {
        failed += chunk.length;
        deps.log?.({ event: 'clothing_notice_batch_failed', round_id: roundId, size: chunk.length, error: result.error ?? null });
      }
    }
    const rounds = await deps.db.select<{ notified_at: string | null }>('clothing_rounds', `id=eq.${roundId}&select=notified_at`);
    deps.log?.({ event: 'clothing_round_notified', round_id: roundId, sent, failed, actor });
    return json({ round_id: roundId, sent, failed, notified_at: rounds[0]?.notified_at ?? null });
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);
    try {
      const userId = await deps.db.getUserId(bearer(req));
      if (!userId) return errorResponse('unauthenticated', 401);
      const profiles = await deps.db.select<{ role: string; is_active: boolean }>(
        'profiles', `id=eq.${userId}&select=role,is_active`,
      );
      if (profiles[0]?.role !== 'admin' || profiles[0]?.is_active !== true) {
        return errorResponse('forbidden', 403, 'Admin only.');
      }
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if (!['mark_arrived', 'notice_preview', 'notify_round'].includes(String(body.action))) {
        return errorResponse('unknown_action', 400);
      }
      if (!isUuid(body.round_id)) {
        return errorResponse('invalid_request', 422, 'Missing or invalid: round_id', { fields: ['round_id'] });
      }
      if (body.action === 'notice_preview') {
        const recipients = await deps.db.rpc<number>('clothing_round_notice_preview', { p_round_id: body.round_id });
        const rounds = await deps.db.select<{ notified_at: string | null; closed_at: string | null }>(
          'clothing_rounds', `id=eq.${body.round_id}&select=notified_at,closed_at`,
        );
        if (!rounds[0]) return errorResponse('not_found', 404);
        return json({
          round_id: body.round_id,
          recipients: Number(recipients ?? 0),
          notified_at: rounds[0].notified_at ?? null,
          open: !rounds[0].closed_at,
        });
      }
      if (body.action === 'notify_round') return await notifyRound(String(body.round_id), userId);

      const pending = await deps.db.rpc<Array<{ bill_id: string }>>('clothing_prepare_bills', { p_round_id: body.round_id });
      deps.log?.({ event: 'clothing_round_arrived', round_id: body.round_id, bills: pending.length, actor: userId });
      const bills: ClothingInvoiceOutcome[] = [];
      for (const row of pending) {
        bills.push(await deps.issueInvoiceAndNotify(row.bill_id));
      }
      return json({
        round_id: body.round_id,
        issued: bills.filter((b) => b.issued).length,
        pending: bills.filter((b) => b.pending).length,
        failed: bills.filter((b) => !b.issued && !b.pending).length,
        bills,
      });
    } catch (err) {
      if (err instanceof RestError) {
        if (err.code === 'round_open') return errorResponse('round_open', 409, 'Close the round first.');
        if (err.code === 'round_closed') return errorResponse('round_closed', 409, 'This round is closed.');
        if (err.code === 'not_found') return errorResponse('not_found', 404);
      }
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
