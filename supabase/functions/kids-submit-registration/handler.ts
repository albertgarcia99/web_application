/**
 * kids-submit-registration — the parent sends the Kids registration form (spec 013 US1).
 * Contract: specs/features/013-kids-semester-memberships/contracts/backend.md §1
 */

import { deliverRegistration, type DeliveryDeps, KIDS_BUCKET } from '../_shared/kids/registration-delivery.ts';
import { bearer, errorResponse, json, RestError } from '../_shared/kids/rest.ts';
import { validateRegistrationPayload } from '../_shared/kids/validate.ts';

export type SubmitDeps = DeliveryDeps;

export function createSubmitRegistrationHandler(deps: SubmitDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);
    try {
      const userId = await deps.db.getUserId(bearer(req));
      if (!userId) return errorResponse('unauthenticated', 401);
      const [profile] = await deps.db.select<{ is_active: boolean }>('profiles', `id=eq.${userId}&select=is_active`);
      if (!profile?.is_active) return errorResponse('client_inactive', 403, 'This account is inactive.');

      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const check = validateRegistrationPayload(body);
      if (!check.ok) return errorResponse(check.error, 422, undefined, { fields: check.fields });

      let saved: { registration_id: string; children: { child_id: string }[] };
      try {
        saved = await deps.db.rpc('kids_submit_registration', { p_parent: userId, p_payload: body });
      } catch (err) {
        if (err instanceof RestError) {
          const code = err.code;
          if (code === 'child_not_owned' || code === 'client_inactive') return errorResponse(code, 403);
          if (code === 'product_not_allowed' || code === 'invalid_registration') return errorResponse(code, 422);
          if (err.status === 400) return errorResponse('invalid_registration', 422);
        }
        throw err;
      }

      // The registration is saved; PDF and emails are best effort and retried daily.
      let delivery = { pdf_path: null as string | null, academy_emailed: false, parent_emailed: false };
      try {
        delivery = await deliverRegistration(deps, saved.registration_id);
      } catch (err) {
        deps.log?.({ event: 'registration_delivery_failed', error: (err as Error).name });
      }
      let pdfUrl: string | null = null;
      if (delivery.pdf_path) {
        pdfUrl = await deps.db.signedUrl(KIDS_BUCKET, delivery.pdf_path, 3600).catch(() => null);
      }
      return json({
        registration_id: saved.registration_id,
        children: saved.children,
        pdf_url: pdfUrl,
        academy_emailed: delivery.academy_emailed,
        parent_emailed: delivery.parent_emailed,
      });
    } catch (err) {
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
