import { assert, assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { tripCopy, tripEmail, type TripMessage } from './trip-copy.ts';
import { message } from './trip-fixtures.ts';

const LANGS = ['EN', 'ES', 'DE', 'FR', 'IT'];

Deno.test('every client email exists in five languages, escaped and without gaps', () => {
  const cases: Partial<TripMessage>[] = [
    { kind: 'registered' }, { kind: 'confirmed' }, { kind: 'club' }, { kind: 'changed', payload: { important: true, withdraw_until: '2027-04-01' } },
    { kind: 'cancelled', payload: { reason: 'minimum_not_reached' } }, { kind: 'cancelled', payload: { reason: 'academy' } },
    { kind: 'withdrawn', payload: { reason: 'withdrawn' } }, { kind: 'withdrawn', payload: { reason: 'medical', participant: '<b>X' } },
    { kind: 'withdrawn', payload: { reason: 'change_rejected' } }, { kind: 'invoice_replaced' }, { kind: 'reminder_fee' },
    { kind: 'date_request_answer', audience: 'requester', payload: { accepted: true } }, { kind: 'date_request_answer', audience: 'requester', payload: { accepted: false }, trip: null },
  ];
  for (const c of cases) {
    const subjects = new Set<string>();
    for (const language of LANGS) {
      const mail = tripEmail(message({ ...c, language }));
      subjects.add(mail.subject + mail.html);
      assert(!/undefined|\bnull\b|NaN|\[object|<b>|<i>/.test(mail.subject + mail.html), `${c.kind} ${language}: ${mail.html}`);
    }
    assertEquals(subjects.size, 5, `${c.kind} differs in every language`);
  }
});

Deno.test('all languages have the same texts', () => {
  for (const l of LANGS) assertEquals(Object.keys(tripCopy(l)).sort(), Object.keys(tripCopy('EN')).sort());
});

Deno.test('the confirmation carries invoice, due date, both clubs, contact and practical information', () => {
  const { html } = tripEmail(message({ language: 'EN' }));
  for (const text of ['RE-1', 'CHF 980.00', '13 April 2027', 'Serramar', 'Bahiamar', '+41 79', 'Racket<br>Shoes', '09:30–11:30']) assert(html.includes(text), text);
});

Deno.test('the final club replaces the rule', () => {
  const m = message({ kind: 'club', language: 'EN' });
  m.trip!.final_club = 'large';
  const { html } = tripEmail(m);
  assert(html.includes('Bahiamar') && !html.includes('Serramar'));
});

Deno.test('no invoice, no confirmation email', () => {
  assertThrows(() => tripEmail(message({ invoice: null })));
});

Deno.test('academy emails: numbers together, escaped request', () => {
  const listMail = tripEmail(message({ kind: 'whatsapp_list', audience: 'academy' }));
  assert(listMail.html.includes('+41790000001, +41790000002') && listMail.html.includes('&lt;u&gt;Pau'));
  assert(tripEmail(message({ kind: 'whatsapp_list', audience: 'academy', numbers: [] })).html.includes('Nadie'));
  assert(tripEmail(message({ kind: 'minimum_warning', audience: 'academy' })).subject.includes('faltan 3'));
  assert(tripEmail(message({ kind: 'club_proposal', audience: 'academy' })).html.includes('Serramar'));
  const req = tripEmail(message({ kind: 'date_request', audience: 'academy', trip: null })).html;
  assert(req.includes('&lt;script&gt;') && !req.includes('<script>'));
});
