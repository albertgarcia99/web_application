import type { ExternalContactRef, InvoiceInput } from './accounting-provider.ts';
import type { BexioConfig } from './bexio/bexio-mappers.ts';
import { resolveSalesTaxId } from './bexio/tax-selection.ts';

export interface MembershipPeriodIntentRow {
  id: string;
  subject_id: string;
  client_id: string;
  membership_ref: string;
  period_key: string;
  claim_kind: 'month' | 'cancel_fee';
  charge_intent_id: string | null;
  display_label: string;
  amount: number;
  currency: 'CHF';
  status: string;
  /** Holiday discount breakdown from the charge intent (feature 015). */
  full_amount?: number | null;
  discount_amount?: number | null;
  sessions_in_month?: number | null;
  missed_sessions?: number | null;
  missed_dates?: string[] | null;
}

function swissDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}.${month}.${year}`;
}

/** "Holiday discount: 01.01.2027 (1 of 5 sessions)" — dates sorted ascending. */
export function holidayDiscountText(dates: string[], missed: number, sessions: number): string {
  const list = [...dates].sort().map(swissDate).join(', ');
  return `Holiday discount: ${list} (${missed} of ${sessions} sessions)`;
}

function invoiceLines(intent: MembershipPeriodIntentRow): InvoiceInput['lines'] {
  const discount = Number(intent.discount_amount ?? 0);
  if (intent.claim_kind === 'month' && discount > 0 && intent.full_amount != null) {
    return [
      { text: intent.display_label, amount: 1, unitPrice: Number(intent.full_amount) },
      {
        text: holidayDiscountText(
          intent.missed_dates ?? [],
          Number(intent.missed_sessions ?? 0),
          Number(intent.sessions_in_month ?? 0),
        ),
        amount: 1,
        unitPrice: -discount,
      },
    ];
  }
  return [{ text: intent.display_label, amount: 1, unitPrice: Number(intent.amount) }];
}

export function membershipPeriodToInvoiceInput(
  intent: MembershipPeriodIntentRow,
  contact: ExternalContactRef,
  config: BexioConfig,
  now: Date = new Date(),
): InvoiceInput & { taxId: number } {
  const validTo = new Date(now);
  validTo.setUTCDate(validTo.getUTCDate() + config.payment_term_days);
  return {
    apiReference: `agc:membership-period:${intent.id}`,
    contact,
    title: `${intent.display_label} — ${intent.period_key}`,
    lines: invoiceLines(intent),
    currency: 'CHF',
    isValidFrom: now.toISOString().slice(0, 10),
    isValidTo: validTo.toISOString().slice(0, 10),
    taxId: resolveSalesTaxId(config),
  };
}
