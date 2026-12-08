import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { membershipPeriodToInvoiceInput } from './membership-mapper.ts';

const CONFIG = {
  bexio_user_id: 1,
  currency_id: 1,
  bank_account_id: 2,
  payment_type_id: 3,
  sales_account_id: 9,
  tax_id_sales: 14,
  taxes_sales: [{ id: 14, value: 0 }],
  unit_id: 5,
  mwst_type: 0,
  mwst_is_net: false,
  payment_term_days: 10,
};

Deno.test('maps one CHF line and copies the fee amount', () => {
  const input = membershipPeriodToInvoiceInput({
    id: 'intent-1',
    subject_id: 'subject-1',
    client_id: 'client-1',
    membership_ref: 'membership-1',
    period_key: '2026-08:fee',
    claim_kind: 'cancel_fee',
    charge_intent_id: 'charge-1',
    display_label: 'Tuesday Adults',
    amount: 20,
    currency: 'CHF',
    status: 'pending',
  }, { externalId: 'contact-1' }, CONFIG, new Date('2026-09-01T00:00:00.000Z'));

  assertEquals(input.apiReference, 'agc:membership-period:intent-1');
  assertEquals(input.lines.length, 1);
  assertEquals(input.lines[0].unitPrice, 20);
  assertEquals(input.currency, 'CHF');
  assertEquals(input.taxId, 14);
  assertEquals(input.title, 'Tuesday Adults — 2026-08:fee');
});

const MONTH = {
  id: 'intent-2',
  subject_id: 'subject-1',
  client_id: 'client-1',
  membership_ref: 'membership-1',
  period_key: '2027-01',
  claim_kind: 'month' as const,
  charge_intent_id: 'charge-2',
  display_label: 'Viernes 08:30–10:00 · Villmergen',
  amount: 100,
  currency: 'CHF' as const,
  status: 'pending',
};

const NOW = new Date('2027-01-01T08:00:00.000Z');

function lineTotal(lines: Array<{ amount: number; unitPrice: number }>): number {
  return Math.round(lines.reduce((sum, line) => sum + line.amount * line.unitPrice, 0) * 100) / 100;
}

Deno.test('a month without a holiday discount keeps one line', () => {
  const input = membershipPeriodToInvoiceInput(
    { ...MONTH, full_amount: 100, discount_amount: 0, sessions_in_month: 5, missed_sessions: 0, missed_dates: [] },
    { externalId: 'contact-1' },
    CONFIG,
    NOW,
  );
  assertEquals(input.lines, [{ text: MONTH.display_label, amount: 1, unitPrice: 100 }]);
});

Deno.test('a month from before 015 (no breakdown) keeps one line', () => {
  const input = membershipPeriodToInvoiceInput(MONTH, { externalId: 'contact-1' }, CONFIG, NOW);
  assertEquals(input.lines.length, 1);
  assertEquals(input.lines[0].unitPrice, 100);
});

Deno.test('a discounted month has the full fee and a negative holiday line', () => {
  const input = membershipPeriodToInvoiceInput(
    {
      ...MONTH,
      amount: 80,
      full_amount: 100,
      discount_amount: 20,
      sessions_in_month: 5,
      missed_sessions: 1,
      missed_dates: ['2027-01-01'],
    },
    { externalId: 'contact-1' },
    CONFIG,
    NOW,
  );
  assertEquals(input.lines, [
    { text: MONTH.display_label, amount: 1, unitPrice: 100 },
    { text: 'Holiday discount: 01.01.2027 (1 of 5 sessions)', amount: 1, unitPrice: -20 },
  ]);
  assertEquals(lineTotal(input.lines), 80);
  assertEquals(input.title, `${MONTH.display_label} — 2027-01`);
});

Deno.test('several holiday dates are listed in order', () => {
  const input = membershipPeriodToInvoiceInput(
    {
      ...MONTH,
      period_key: '2027-05',
      amount: 50,
      full_amount: 100,
      discount_amount: 50,
      sessions_in_month: 4,
      missed_sessions: 2,
      missed_dates: ['2027-05-27', '2027-05-06'],
    },
    { externalId: 'contact-1' },
    CONFIG,
    NOW,
  );
  assertEquals(input.lines[1].text, 'Holiday discount: 06.05.2027, 27.05.2027 (2 of 4 sessions)');
  assertEquals(lineTotal(input.lines), 50);
});

Deno.test('a cancel fee never gets a holiday line', () => {
  const input = membershipPeriodToInvoiceInput(
    {
      ...MONTH,
      period_key: '2027-01:fee',
      claim_kind: 'cancel_fee',
      amount: 8,
      full_amount: 100,
      discount_amount: 20,
      sessions_in_month: 5,
      missed_sessions: 1,
      missed_dates: ['2027-01-01'],
    },
    { externalId: 'contact-1' },
    CONFIG,
    NOW,
  );
  assertEquals(input.lines.length, 1);
  assertEquals(input.lines[0].unitPrice, 8);
});
