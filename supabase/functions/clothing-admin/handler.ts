/**
 * clothing-admin — Admin-only Edge Function (spec 017, contracts/backend.md).
 * One action: mark_arrived. It marks a closed ordering round as arrived, builds
 * one bill per client, then issues each Bexio invoice and emails it with the PDF.
 * Running it again only handles the bills that still have no invoice.
 */

import { bearer, errorResponse, isUuid, json, type KidsDb, RestError } from '../_shared/kids/rest.ts';
import type { ClothingInvoiceOutcome } from '../_shared/billing/clothing-billing.ts';

export interface ClothingAdminDeps {
  db: KidsDb;
  issueInvoiceAndNotify: (billId: string) => Promise<ClothingInvoiceOutcome>;
  log?: (event: Record<string, unknown>) => void;
}

export function createClothingAdminHandler(deps: ClothingAdminDeps) {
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
      if (body.action !== 'mark_arrived') return errorResponse('unknown_action', 400);
      if (!isUuid(body.round_id)) {
        return errorResponse('invalid_request', 422, 'Missing or invalid: round_id', { fields: ['round_id'] });
      }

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
        if (err.code === 'not_found') return errorResponse('not_found', 404);
      }
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
