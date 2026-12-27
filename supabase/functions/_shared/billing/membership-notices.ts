/**
 * F1.26 User Story 6 (spec Session 2026-12-06): pure rules and email bodies for
 * the membership invoice email, the reminder on the 20th, and the Admin
 * unpaid list. No I/O here; membership-collection-run wires it.
 *
 * Notices only. Nothing in this module decides a charge, a fee or a
 * Membership change (FR-037). The fee shown in the reminder is a preview of
 * the rule in migration 0042 (a fixed CHF 20 reminder fee), not the fee itself.
 */

export const ACADEMY_TIME_ZONE = 'Europe/Zurich';
export const REMINDER_DAY = 20;
export const REMINDER_HOUR = 8;
import { REMINDER_FEE_CHF } from './reminder-fee.ts';

/** Fixed reminder fee for an unpaid month, agreed in the Terms (migration 0042). */
export const REMINDER_FEE = REMINDER_FEE_CHF;

export interface ZurichParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const zurichFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ACADEMY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function zurichNow(date: Date): ZurichParts {
  const parts: Record<string, string> = {};
  for (const part of zurichFormatter.formatToParts(date)) parts[part.type] = part.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * The month whose reminders and Admin list are due now, or null.
 * Due from the 20th at 08:00 Zurich until the end of that month. Later hourly
 * runs in the same month catch up a missed 20th; nothing is due for a month
 * on or after the 1st of the next month (FR-032, FR-036).
 */
export function reminderPeriod(date: Date): string | null {
  const now = zurichNow(date);
  if (now.day < REMINDER_DAY) return null;
  if (now.day === REMINDER_DAY && now.hour < REMINDER_HOUR) return null;
  return `${now.year}-${pad2(now.month)}`;
}

export type ClaimKind = 'month' | 'cancel_fee';
export type ReminderClass = 'remind' | 'in_progress' | 'skip';

const REMINDABLE_STATUSES = new Set(['invoiced', 'collection_failed', 'reversed']);

/**
 * Month claims of the period that are issued and not fully paid are reminded.
 * A Direct Debit collection in progress is listed apart and not reminded.
 * Cancel-fee claims, other months, paid and not-yet-issued claims are skipped
 * (FR-032, FR-038). A partial payment leaves the claim `invoiced`.
 */
export function classifyForReminder(
  claim: { claimKind: ClaimKind | string; periodKey: string; intentStatus: string },
  period: string,
): ReminderClass {
  if (claim.claimKind !== 'month' || claim.periodKey !== period) return 'skip';
  if (claim.intentStatus === 'collection_submitted') return 'in_progress';
  if (REMINDABLE_STATUSES.has(claim.intentStatus)) return 'remind';
  return 'skip';
}

/** The reminder fee added if the month is still unpaid: fixed, whatever the amount. */
export function feePreview(_amount: number): number {
  return REMINDER_FEE;
}

/**
 * Invoice email only for issued claims created after the cutoff written by
 * migration 0027, so applying it never re-sends old invoices (research R-13).
 */
export function shouldEmailInvoice(
  claim: { createdAt: string; documentExternalId: string | null },
  noticesFrom: string | null,
): boolean {
  if (!noticesFrom || !claim.documentExternalId) return false;
  return Date.parse(claim.createdAt) > Date.parse(noticesFrom);
}

// ---------------------------------------------------------------------------
// Admin unpaid list
// ---------------------------------------------------------------------------

export interface DigestLine {
  intentId: string;
  clientName: string | null;
  clientEmail: string | null;
  clientActive: boolean;
  amount: number;
  documentNr: string | null;
  inProgress: boolean;
  reminderFailed: boolean;
}

export interface Digest {
  periodKey: string;
  open: DigestLine[];
  inProgress: DigestLine[];
  openCount: number;
  openTotal: number;
  allPaid: boolean;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildDigest(periodKey: string, lines: DigestLine[]): Digest {
  const byName = (a: DigestLine, b: DigestLine) => (a.clientName ?? '').localeCompare(b.clientName ?? '');
  const open = lines.filter((line) => !line.inProgress).sort(byName);
  const inProgress = lines.filter((line) => line.inProgress).sort(byName);
  const openTotal = roundMoney(open.reduce((sum, line) => sum + line.amount, 0));
  return {
    periodKey,
    open,
    inProgress,
    openCount: open.length,
    openTotal,
    allPaid: open.length === 0 && inProgress.length === 0,
  };
}

// ---------------------------------------------------------------------------
// Email bodies (English and German, like the existing invoice email)
// ---------------------------------------------------------------------------

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function splitPeriod(periodKey: string): { year: number; month: number } {
  const [year, month] = periodKey.slice(0, 7).split('-').map(Number);
  return { year, month };
}

function nextPeriod(periodKey: string): { year: number; month: number } {
  const { year, month } = splitPeriod(periodKey);
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export function monthLabel(periodKey: string): string {
  const { year, month } = splitPeriod(periodKey);
  return `${MONTHS_EN[month - 1]} ${year}`;
}

function monthLabelDe(periodKey: string): string {
  const { year, month } = splitPeriod(periodKey);
  return `${MONTHS_DE[month - 1]} ${year}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(amount: number, currency = 'CHF'): string {
  return `${amount.toFixed(2)} ${currency}`;
}

export function reminderEmailSubject(documentNr: string | null): string {
  const nr = documentNr ? ` ${documentNr}` : '';
  return `Payment reminder / Zahlungserinnerung: AGC invoice${nr}`;
}

export function reminderEmailHtml(opts: {
  name: string | null;
  periodKey: string;
  amount: number;
  currency: string;
  documentNr: string | null;
}): string {
  const name = opts.name?.trim() ? escapeHtml(opts.name.trim()) : '';
  const helloEn = name ? `Hello ${name},` : 'Hello,';
  const helloDe = name ? `Hallo ${name},` : 'Hallo,';
  const nr = opts.documentNr ? ` ${escapeHtml(opts.documentNr)}` : '';
  const amount = money(opts.amount, opts.currency);
  const fee = money(feePreview(opts.amount), opts.currency);
  const month = monthLabel(opts.periodKey);
  const monthDe = monthLabelDe(opts.periodKey);
  const next = nextPeriod(opts.periodKey);
  const nextKey = `${next.year}-${pad2(next.month)}`;
  const nextMonth = monthLabel(nextKey);
  const nextMonthDe = monthLabelDe(nextKey);
  const dueEn = `1 ${nextMonth}`;
  const dueDe = `1. ${nextMonthDe}`;
  return `<p>${helloEn}</p>
<p>Our records show that your membership invoice${nr} for <strong>${month}</strong> (<strong>${amount}</strong>) is still open.</p>
<p>Please pay it before <strong>${dueEn}</strong>. If it is still unpaid on ${dueEn}, a reminder fee of <strong>${fee}</strong> is added, as set out in our Terms and Conditions. Your membership continues as usual.</p>
<p>The invoice is attached again as a PDF. Please pay by bank transfer using the Swiss QR code on the last page. If you have already paid in the last few days, please ignore this message.</p>
<p>Thank you,<br/>AGC Padel Academy</p>
<hr />
<p>${helloDe}</p>
<p>Ihre Mitgliedschaftsrechnung${nr} für <strong>${monthDe}</strong> (<strong>${amount}</strong>) ist bei uns noch offen.</p>
<p>Bitte bezahlen Sie sie vor dem <strong>${dueDe}</strong>. Ist sie am ${dueDe} noch offen, wird gemäss unseren AGB eine Mahngebühr von <strong>${fee}</strong> erhoben. Ihre Mitgliedschaft läuft normal weiter.</p>
<p>Die Rechnung ist nochmals als PDF angehängt. Bitte überweisen Sie den Betrag mit dem Swiss-QR-Code auf der letzten Seite. Falls Sie in den letzten Tagen bereits bezahlt haben, betrachten Sie diese Nachricht bitte als gegenstandslos.</p>
<p>Vielen Dank,<br/>AGC Padel Academy</p>`;
}

export function digestEmailSubject(periodKey: string): string {
  return `AGC memberships: unpaid invoices for ${monthLabel(periodKey)}`;
}

function digestRow(line: DigestLine): string {
  const flags: string[] = [];
  if (!line.clientActive) flags.push('deactivated');
  if (line.reminderFailed) flags.push('reminder not delivered');
  return `<tr>
<td>${escapeHtml(line.clientName ?? '—')}</td>
<td>${escapeHtml(line.clientEmail ?? '—')}</td>
<td>${escapeHtml(line.documentNr ?? '—')}</td>
<td style="text-align:right">${money(line.amount)}</td>
<td>${escapeHtml(flags.join(', '))}</td>
</tr>`;
}

function digestTable(lines: DigestLine[]): string {
  return `<table cellpadding="4" cellspacing="0" border="1" style="border-collapse:collapse">
<tr><th>Client</th><th>Email</th><th>Invoice</th><th>Amount</th><th>Notes</th></tr>
${lines.map(digestRow).join('\n')}
</table>`;
}

export function digestEmailHtml(digest: Digest): string {
  const month = monthLabel(digest.periodKey);
  if (digest.allPaid) {
    return `<p>All membership invoices for ${month} are paid.</p>
<p>AGC Padel Academy</p>`;
  }
  const parts: string[] = [];
  if (digest.openCount > 0) {
    parts.push(`<p>These membership invoices for <strong>${month}</strong> are still unpaid on the 20th. Each client has received a reminder unless noted.</p>`);
    parts.push(digestTable(digest.open));
    parts.push(`<p><strong>Open: ${digest.openCount} invoice(s), ${money(digest.openTotal)}</strong></p>`);
  } else {
    parts.push(`<p>No membership invoice for <strong>${month}</strong> is unpaid without a collection in progress.</p>`);
  }
  if (digest.inProgress.length > 0) {
    parts.push(`<p>Collection in progress (Direct Debit submitted, not yet confirmed; no reminder sent):</p>`);
    parts.push(digestTable(digest.inProgress));
  }
  parts.push(`<p>If a fee applies, it is created automatically on the 1st of next month.</p>
<p>AGC Padel Academy</p>`);
  return parts.join('\n');
}
