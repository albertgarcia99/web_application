import { supabase } from '@/lib/customSupabaseClient';

export const FORBIDDEN_COLLECTION_PHRASES = [
  'Automatic transaction',
  'standing approval',
  'standing order',
];

export const COLLECTION_COPY = {
  unavailable: 'Automatic collection is unavailable. Pay by invoice.',
  waiting: 'Waiting for bank mandate approval',
  unsupported: 'Auto-pay is unavailable at your bank. Pay by invoice.',
  invoice: 'Pay by invoice',
  submitted: 'Automatic collection has been sent. Pay by invoice is hidden until it finishes.',
};

async function invokeCollection(name, body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('You must be signed in.');
  const { data, error } = await supabase.functions.invoke(name, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body,
  });
  if (error) {
    let detail = error.message;
    const response = error.context;
    if (response && typeof response.json === 'function') {
      try {
        const parsed = await response.json();
        detail = parsed?.error || parsed?.message || detail;
      } catch { /* body already consumed or not JSON */ }
    }
    throw new Error(detail || 'Collection request failed');
  }
  return data;
}

export function setCollectionMethod(subjectId, method) {
  return invokeCollection('membership-set-collection-method', {
    subject_id: subjectId,
    method,
  });
}

export function requestNewMandate(subjectId) {
  return invokeCollection('membership-request-mandate', { subject_id: subjectId });
}

export async function listCollectionSubjects() {
  const { data, error } = await supabase
    .from('collection_subjects')
    .select('id, display_label, client_id, collection_methods(method, stopped_at), direct_debit_mandates(attempt_no, status), membership_period_intents(id, period_key, claim_kind, amount, status, duplicate_receipt, collection_requests(status))')
    .order('display_label', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/**
 * F1.26 User Story 6: when the invoice email and the reminder on the 20th went out.
 * Admin-only rows (migration 0027). If the table is not there yet, the panel
 * still loads without these times.
 */
export async function listInvoiceNotices() {
  const { data, error } = await supabase
    .from('membership_invoice_notices')
    .select('intent_id, kind, status, sent_at, attempts');
  if (error) return [];
  return data ?? [];
}

export function summarizeNotices(rows) {
  const byIntent = {};
  for (const row of rows ?? []) {
    if (!row?.intent_id) continue;
    const entry = byIntent[row.intent_id] ?? {
      invoiceEmailedAt: null,
      invoiceEmailFailed: false,
      reminderSentAt: null,
      reminderFailed: false,
    };
    if (row.kind === 'invoice_email') {
      entry.invoiceEmailedAt = row.status === 'sent' ? row.sent_at : null;
      entry.invoiceEmailFailed = row.status === 'failed';
    } else if (row.kind === 'reminder') {
      entry.reminderSentAt = row.status === 'sent' ? row.sent_at : null;
      entry.reminderFailed = row.status === 'failed';
    }
    byIntent[row.intent_id] = entry;
  }
  return byIntent;
}

export function formatNoticeTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('de-CH', {
    timeZone: 'Europe/Zurich',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function noticeLabel(summary) {
  if (!summary) return '';
  const parts = [];
  if (summary.invoiceEmailedAt) parts.push(`invoice emailed ${formatNoticeTime(summary.invoiceEmailedAt)}`);
  else if (summary.invoiceEmailFailed) parts.push('invoice email not delivered');
  if (summary.reminderSentAt) parts.push(`reminder sent ${formatNoticeTime(summary.reminderSentAt)}`);
  else if (summary.reminderFailed) parts.push('reminder not delivered');
  return parts.join(' · ');
}
