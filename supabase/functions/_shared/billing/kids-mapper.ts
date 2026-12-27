/**
 * Kids enrolment → InvoiceInput mapper (feature 013, contracts/backend.md §6).
 * Line texts in the registration language; the lines add up to total_amount.
 */

import type { ContactInput, ExternalContactRef, InvoiceInput } from './accounting-provider.ts';
import type { BexioConfig } from './bexio/bexio-mappers.ts';
import { chf, kidsCopy, swissDate } from '../kids/kids-copy.ts';
import { REMINDER_FEE_CHF } from './reminder-fee.ts';

export interface KidsEnrolmentBillingRow {
  id: string;
  parent_id: string;
  registration_id: string;
  status: string;
  semester_name: string;
  child_first_name: string;
  child_last_name: string;
  language: string;
  duration_minutes: number;
  days_per_week: number;
  start_week: string;
  sessions: number | null;
  price_per_session: number | string;
  base_amount: number | string | null;
  sibling_pct: number | string;
  sibling_amount: number | string;
  manual_adjustment: number | string;
  manual_adjustment_reason: string | null;
  total_amount: number | string | null;
  invoice_document_id: string | null;
  invoice_document_nr?: string | null;
  late_fee_document_id: string | null;
  late_fee_pct: number | string;
  guardian_name: string;
  email: string;
  phone?: string | null;
  billing_address: string | null;
  billing_contact_external_id: string | null;
}

const cents = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);
const fmtPct = (v: number | string) => String(Number(v));

function term(config: BexioConfig, now: Date) {
  const validTo = new Date(now);
  validTo.setUTCDate(validTo.getUTCDate() + config.payment_term_days);
  return { isValidFrom: now.toISOString().slice(0, 10), isValidTo: validTo.toISOString().slice(0, 10) };
}

export function kidsInvoiceApiReference(enrolmentId: string): string {
  return `agc:kids-enrolment:${enrolmentId}`;
}

export function kidsLateFeeApiReference(enrolmentId: string): string {
  return `agc:kids-enrolment:${enrolmentId}:late-fee`;
}

/**
 * Reminder fee in CHF for a semester invoice unpaid one month after its date:
 * a fixed amount agreed in the Terms (owner decision 2026-12-27). The
 * late_fee_pct setting is no longer used for the amount.
 */
export function kidsLateFeeAmount(_e: Pick<KidsEnrolmentBillingRow, 'total_amount' | 'late_fee_pct'>): number {
  return REMINDER_FEE_CHF;
}

export function kidsEnrolmentToInvoiceInput(
  e: KidsEnrolmentBillingRow,
  contact: ExternalContactRef,
  config: BexioConfig,
  now: Date = new Date(),
): InvoiceInput {
  if (e.sessions == null || e.total_amount == null) {
    throw new Error(`kids enrolment ${e.id} has no final amounts`);
  }
  const t = kidsCopy(e.language).invoice;
  const child = `${e.child_first_name} ${e.child_last_name}`.trim();
  const lines = [{
    text: t.sessions(e.sessions, chf(e.price_per_session), e.duration_minutes, e.days_per_week, swissDate(e.start_week)),
    amount: e.sessions,
    unitPrice: Number(e.price_per_session),
  }];
  if (cents(e.sibling_amount) !== 0) {
    lines.push({ text: t.sibling(fmtPct(e.sibling_pct)), amount: 1, unitPrice: -Number(e.sibling_amount) });
  }
  if (cents(e.manual_adjustment) !== 0) {
    lines.push({ text: t.adjustment(e.manual_adjustment_reason ?? ''), amount: 1, unitPrice: Number(e.manual_adjustment) });
  }
  const sum = lines.reduce((acc, l) => acc + Math.round(l.amount * l.unitPrice * 100), 0);
  if (sum !== cents(e.total_amount)) {
    throw new Error(`kids enrolment ${e.id}: invoice lines ${sum / 100} do not match total ${e.total_amount}`);
  }
  return {
    apiReference: kidsInvoiceApiReference(e.id),
    contact,
    title: t.title(e.semester_name, child),
    lines,
    currency: 'CHF',
    ...term(config, now),
  };
}

export function kidsLateFeeToInvoiceInput(
  e: KidsEnrolmentBillingRow,
  contact: ExternalContactRef,
  config: BexioConfig,
  now: Date = new Date(),
): InvoiceInput {
  const t = kidsCopy(e.language).invoice;
  const child = `${e.child_first_name} ${e.child_last_name}`.trim();
  return {
    apiReference: kidsLateFeeApiReference(e.id),
    contact,
    title: t.lateFeeTitle(e.semester_name, child),
    lines: [{
      text: t.lateFee(fmtPct(e.late_fee_pct), e.invoice_document_nr ?? ''),
      amount: 1,
      unitPrice: kidsLateFeeAmount(e),
    }],
    currency: 'CHF',
    ...term(config, now),
  };
}

/**
 * Contact for a different billing address (R15). Free text from the form:
 * "street, 5612 Villmergen" or lines; the last part with a 4–5 digit postcode
 * becomes postcode and city, the rest the street. Name and email from the guardian.
 */
export function billingAddressContactInput(e: KidsEnrolmentBillingRow): ContactInput {
  const parts = String(e.billing_address ?? '').split(/[\n,]+/).map((p) => p.trim()).filter(Boolean);
  const name = String(e.guardian_name ?? '').trim().split(/\s+/);
  const lastName = name.length > 1 ? name.slice(1).join(' ') : name[0] ?? '';
  const firstName = name.length > 1 ? name[0] : '';
  const input: ContactInput = { firstName, lastName, email: e.email };
  if (e.phone) input.phone = e.phone;
  const lastIdx = parts.findLastIndex((p) => /^(?:[A-Z]{1,2}-)?\d{4,5}\s+\S/.test(p));
  if (lastIdx >= 0) {
    const m = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(.+)$/.exec(parts[lastIdx])!;
    input.postcode = m[1];
    input.city = m[2];
    const street = parts.slice(0, lastIdx).join(', ');
    if (street) input.address = street;
  } else if (parts.length) {
    input.address = parts.join(', ');
  }
  return input;
}
