/**
 * clothing-order-email — emails the client a summary when a clothing order is
 * placed, changed or cancelled (feature 017, owner decision 2026-12-16).
 * Called by the website right after a save or cancel, by the client who owns
 * the order or by an active Admin. Every attempt is logged in notifications_log.
 */

import { bearer, errorResponse, isUuid, json, type KidsDb } from '../_shared/kids/rest.ts';
import type { SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';
import { orderEmail, orderEmailSubject, type OrderEmailKind, type OrderForEmail } from '../_shared/clothing/order-email.ts';

export interface ClothingOrderEmailDeps {
  db: KidsDb;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  log?: (event: Record<string, unknown>) => void;
}

export function createClothingOrderEmailHandler(deps: ClothingOrderEmailDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);
    try {
      const userId = await deps.db.getUserId(bearer(req));
      if (!userId) return errorResponse('unauthenticated', 401);
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if (!isUuid(body.order_id)) {
        return errorResponse('invalid_request', 422, 'Missing or invalid: order_id', { fields: ['order_id'] });
      }
      const orderId = String(body.order_id);
      const order = await deps.db.rpc<OrderForEmail | null>('clothing_order_for_email', { p_order_id: orderId });
      if (!order) return errorResponse('not_found', 404);

      if (order.client_id !== userId) {
        const profiles = await deps.db.select<{ role: string; is_active: boolean }>(
          'profiles', `id=eq.${userId}&select=role,is_active`,
        );
        if (profiles[0]?.role !== 'admin' || profiles[0]?.is_active !== true) {
          return errorResponse('forbidden', 403);
        }
      }

      // After the clothing has arrived the order no longer changes: nothing to confirm.
      if (order.status === 'ordered' && order.state !== 'ordered') return json({ sent: false, reason: 'not_open' });
      if (!order.client_email) return json({ sent: false, reason: 'no_email' });

      const sent = await deps.db.select<{ message_subject: string }>(
        'notifications_log', `clothing_order_id=eq.${orderId}&status=eq.sent&select=message_subject`,
      );
      let kind: OrderEmailKind;
      if (order.status === 'cancelled') {
        kind = 'cancelled';
        if (sent.some((r) => r.message_subject === orderEmailSubject(order, 'cancelled'))) {
          return json({ sent: true, kind, reused: true });
        }
      } else {
        kind = sent.length > 0 ? 'updated' : 'placed';
      }

      const email = orderEmail(order, kind);
      let result: SendEmailResult;
      try {
        result = await deps.sendEmail({ to: order.client_email, subject: email.subject, html: email.html });
      } catch (err) {
        result = { sent: false, error: (err as Error).name || 'send_failed' };
      }
      try {
        await deps.db.insert('notifications_log', {
          clothing_order_id: orderId,
          notification_type: 'email',
          recipient_type: 'client',
          recipient_email: order.client_email,
          message_subject: email.subject,
          status: result.sent ? 'sent' : 'failed',
          error_message: result.error ?? null,
          sent_at: result.sent ? new Date().toISOString() : null,
        });
      } catch {
        deps.log?.({ event: 'clothing_order_email_log_failed', order_id: orderId });
      }
      deps.log?.({ event: 'clothing_order_email', order_id: orderId, kind, sent: result.sent, error: result.error ?? null });
      return json({ sent: result.sent, kind });
    } catch (err) {
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
