/**
 * Unit tests for kids-mapper (feature 013, T036). Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  billingAddressContactInput,
  kidsEnrolmentToInvoiceInput,
  kidsLateFeeAmount,
  kidsLateFeeToInvoiceInput,
  type KidsEnrolmentBillingRow,
} from './kids-mapper.ts';

const CONFIG = {
  bexio_user_id: 1,
  currency_id: 1,
  bank_account_id: 2,
  payment_type_id: 3,
  sales_account_id: 9,
  tax_id_sales: 14,
  unit_id: 5,
  mwst_type: 0,
  mwst_is_net: false,
  payment_term_days: 14,
};

export const ENROLMENT: KidsEnrolmentBillingRow = {
  id: 'e0000000-0000-4000-8000-000000000001',
  parent_id: 'p0000000-0000-4000-8000-000000000001',
  registration_id: 'r0000000-0000-4000-8000-000000000001',
  status: 'waiting_payment',
  semester_name: 'Spring 2027',
  child_first_name: 'Ana',
  child_last_name: 'Test',
  language: 'EN',
  duration_minutes: 90,
  days_per_week: 2,
  start_week: '2027-01-04',
  sessions: 42,
  price_per_session: '35.00',
  base_amount: '1470.00',
  sibling_pct: '5.00',
  sibling_amount: '73.50',
  manual_adjustment: '-20.00',
  manual_adjustment_reason: 'Late start',
  total_amount: '1376.50',
  invoice_document_id: null,
  late_fee_document_id: null,
  late_fee_pct: '10.00',
  guardian_name: 'Maria Test Muster',
  email: 'parent@example.invalid',
  phone: '+41 79 000 00 00',
  billing_address: null,
  billing_contact_external_id: null,
};

const NOW = new Date('2027-01-10T08:00:00Z');

Deno.test('semester invoice: session, sibling and adjustment lines add up to total_amount', () => {
  const input = kidsEnrolmentToInvoiceInput(ENROLMENT, { externalId: '77' }, CONFIG, NOW);
  assertEquals(input.apiReference, `agc:kids-enrolment:${ENROLMENT.id}`);
  assertEquals(input.title, 'Kids Academy Spring 2027 — Ana Test');
  assertEquals(input.lines.length, 3);
  assertEquals(input.lines[0], {
    text: '42 sessions × CHF 35.00 (90 min, 2 days/week, from 04.01.2027)',
    amount: 42,
    unitPrice: 35,
  });
  assertEquals(input.lines[1], { text: 'Sibling discount 5 %', amount: 1, unitPrice: -73.5 });
  assertEquals(input.lines[2], { text: 'Adjustment: Late start', amount: 1, unitPrice: -20 });
  const sum = input.lines.reduce((a, l) => a + Math.round(l.amount * l.unitPrice * 100), 0);
  assertEquals(sum, 137650);
  assertEquals(input.isValidFrom, '2027-01-10');
  assertEquals(input.isValidTo, '2027-01-24');
});

Deno.test('semester invoice: no sibling or adjustment line when zero', () => {
  const input = kidsEnrolmentToInvoiceInput({
    ...ENROLMENT, sibling_pct: 0, sibling_amount: 0, manual_adjustment: 0, manual_adjustment_reason: null,
    total_amount: '1470.00',
  }, { externalId: '77' }, CONFIG, NOW);
  assertEquals(input.lines.length, 1);
});

Deno.test('semester invoice: texts in the registration language', () => {
  const de = kidsEnrolmentToInvoiceInput({ ...ENROLMENT, language: 'DE' }, { externalId: '77' }, CONFIG, NOW);
  assert(de.lines[1].text.includes('5 %'));
  assert(de.lines[0].text !== '42 sessions × CHF 35.00 (90 min, 2 days/week, from 04.01.2027)');
});

Deno.test('semester invoice: refuses amounts that do not add up, or no final amounts', () => {
  assertThrows(() => kidsEnrolmentToInvoiceInput({ ...ENROLMENT, total_amount: '1376.00' }, { externalId: '1' }, CONFIG, NOW));
  assertThrows(() => kidsEnrolmentToInvoiceInput({ ...ENROLMENT, sessions: null }, { externalId: '1' }, CONFIG, NOW));
});

Deno.test('late fee: one line, pct × total rounded to the cent, own api reference', () => {
  assertEquals(kidsLateFeeAmount(ENROLMENT), 137.65);
  assertEquals(kidsLateFeeAmount({ total_amount: '522.55', late_fee_pct: '10' }), 52.26);
  const input = kidsLateFeeToInvoiceInput({ ...ENROLMENT, invoice_document_nr: 'RE-00012' }, { externalId: '77' }, CONFIG, NOW);
  assertEquals(input.apiReference, `agc:kids-enrolment:${ENROLMENT.id}:late-fee`);
  assertEquals(input.lines, [{ text: 'Late fee 10 % — invoice RE-00012', amount: 1, unitPrice: 137.65 }]);
});

Deno.test('billing address contact: street, postcode and city from free text', () => {
  const c = billingAddressContactInput({ ...ENROLMENT, billing_address: 'Firma AG\nBahnhofstrasse 5\n5610 Wohlen AG' });
  assertEquals(c.firstName, 'Maria');
  assertEquals(c.lastName, 'Test Muster');
  assertEquals(c.address, 'Firma AG, Bahnhofstrasse 5');
  assertEquals(c.postcode, '5610');
  assertEquals(c.city, 'Wohlen AG');
  const d = billingAddressContactInput({ ...ENROLMENT, billing_address: 'Somewhere without postcode' });
  assertEquals(d.address, 'Somewhere without postcode');
  assertEquals(d.postcode, undefined);
});
