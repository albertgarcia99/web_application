// Admin → Collections: which membership invoices of a month are paid and which
// are not. Built in the browser from the same rows as the Collections list.
import { supabase } from '@/lib/customSupabaseClient';

const FIELDS = 'id, display_label, client_id, membership_period_intents(id, period_key, claim_kind, amount, status, paid_at)';

export async function listMembershipPayments() {
  const { data, error } = await supabase
    .from('collection_subjects')
    .select(FIELDS)
    .order('display_label', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** 'paid' | 'unpaid' | 'not_invoiced' | 'reversed' */
export function paymentState(status) {
  if (status === 'paid') return 'paid';
  if (status === 'reversed') return 'reversed';
  if (status === 'pending') return 'not_invoiced';
  return 'unpaid';
}

/** "2026-12" or "2026-12:fee" → "2026-12". */
export const monthOf = (periodKey) => String(periodKey ?? '').slice(0, 7);

/** Months that have invoices, newest first. */
export function paymentMonths(subjects) {
  const months = new Set();
  for (const s of subjects ?? []) {
    for (const i of s.membership_period_intents ?? []) {
      const m = monthOf(i.period_key);
      if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
    }
  }
  return [...months].sort().reverse();
}

/** One row per invoice of that month (the monthly price, or the 10% surcharge). */
export function paymentRows(subjects, month) {
  const rows = [];
  for (const s of subjects ?? []) {
    for (const i of s.membership_period_intents ?? []) {
      if (monthOf(i.period_key) !== month) continue;
      rows.push({
        id: i.id,
        label: s.display_label,
        kind: i.claim_kind === 'cancel_fee' || String(i.period_key).endsWith(':fee') ? 'fee' : 'month',
        amount: Number(i.amount) || 0,
        state: paymentState(i.status),
        paidAt: i.paid_at ?? null,
      });
    }
  }
  const order = { unpaid: 0, not_invoiced: 1, reversed: 2, paid: 3 };
  return rows.sort((a, b) => order[a.state] - order[b.state] || String(a.label).localeCompare(String(b.label)));
}

export function paymentTotals(rows) {
  const sum = (state) => rows.filter((r) => r.state === state).reduce((t, r) => t + r.amount, 0);
  return {
    paid: sum('paid'),
    unpaid: sum('unpaid') + sum('not_invoiced'),
    paidCount: rows.filter((r) => r.state === 'paid').length,
    unpaidCount: rows.filter((r) => r.state === 'unpaid' || r.state === 'not_invoiced').length,
  };
}

/** Current month in Zurich as YYYY-MM. */
export function currentMonth(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit' }).format(now).slice(0, 7);
}

/** The month to show first: this month if it has invoices, else the newest one. */
export function defaultMonth(months, now = new Date()) {
  const current = currentMonth(now);
  return months.includes(current) ? current : (months[0] ?? current);
}
