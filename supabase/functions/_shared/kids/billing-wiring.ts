/**
 * Production wiring for Kids billing (feature 013): Bexio provider + notifier deps.
 * Shared by kids-admin, kids-collection-run and bexio-reconcile. No secrets are read
 * here except through the existing Bexio client and mailer.
 */

import { ProviderConfigError, type AccountingProvider } from '../billing/accounting-provider.ts';
import { BexioAdapter } from '../billing/bexio/bexio-adapter.ts';
import { BexioClient } from '../billing/bexio/bexio-client.ts';
import type { BexioConfig } from '../billing/bexio/bexio-mappers.ts';
import {
  createPostgrestKidsInvoiceRepo,
  issueInvoiceForKidsEnrolment,
  issueKidsLateFee,
} from '../billing/financial-service.ts';
import { sendTransactionalEmail } from '../billing/mailer.ts';
import { readSecret, writeSecret } from '../billing/vault.ts';
import type { KidsNotifierDeps } from './invoice-notifier.ts';
import type { KidsDb } from './rest.ts';

export async function loadBexio(supabaseUrl: string, serviceRoleKey: string): Promise<{
  provider: AccountingProvider;
  config: BexioConfig;
}> {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/billing_integrations?provider=eq.bexio&select=config,status`,
    { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } },
  );
  if (!res.ok) throw new Error(`db select billing_integrations failed: ${res.status}`);
  const rows = (await res.json()) as Array<{ config: BexioConfig; status: string }>;
  const row = rows[0];
  if (!row || (row.status !== 'connected' && row.status !== 'degraded')) {
    throw new ProviderConfigError('bexio integration is not connected', ['status']);
  }
  const config = row.config ?? ({} as BexioConfig);
  const client = new BexioClient({
    clientId: Deno.env.get('BEXIO_CLIENT_ID') ?? '',
    clientSecret: Deno.env.get('BEXIO_CLIENT_SECRET') ?? '',
    refreshTokenName: 'bexio_refresh_token',
    accessCacheName: 'bexio_access_token_cache',
    readSecret,
    writeSecret,
  });
  return { provider: new BexioAdapter(client, config), config };
}

/** Emails with an invoice PDF go through Resend, as camp and lesson invoice emails do. */
export function sendKidsEmail(input: Parameters<typeof sendTransactionalEmail>[0]) {
  const resendKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim() || null;
  return sendTransactionalEmail(input, { sendgridKey: null, resendKey });
}

export function kidsNotifierDeps(opts: {
  db: KidsDb;
  provider: AccountingProvider;
  config: BexioConfig;
  supabaseUrl: string;
  serviceRoleKey: string;
  log?: (event: Record<string, unknown>) => void;
}): KidsNotifierDeps {
  const billing = {
    provider: opts.provider,
    repo: createPostgrestKidsInvoiceRepo(opts.supabaseUrl, opts.serviceRoleKey),
    config: opts.config,
  };
  return {
    db: opts.db,
    issueInvoice: (id) => issueInvoiceForKidsEnrolment(billing, id),
    issueLateFee: (id) => issueKidsLateFee(billing, id),
    getPdf: (externalId) => opts.provider.getInvoicePdf({ externalId }),
    sendEmail: sendKidsEmail,
    log: opts.log,
  };
}
