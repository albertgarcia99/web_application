/**
 * Kids registration PDF (spec 013, research R13). Sections follow the paper
 * Junior form: guardian, emergency contact, each child, photo/video, conditions,
 * typed signature with place and server date/time.
 */

import { PageSizes, PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'https://esm.sh/pdf-lib@1.17.1';
import { kidsCopy, swissDate } from './kids-copy.ts';

export interface RegistrationPdfChild {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  school?: string | null;
  experience: string;
  other_sports?: string | null;
  programme: string;
  preferred_weekdays?: number[];
  duration_minutes: number;
  days_per_week: number;
  has_medical_info: boolean;
  medical_details?: string | null;
  photo_video_consent: boolean;
}

export interface RegistrationPdfInput {
  language: string;
  guardian: {
    name: string;
    relationship: string;
    address: string;
    postal_code_city: string;
    phone: string;
    email: string;
    billing_address?: string | null;
  };
  emergency: { name: string; relationship: string; phone: string };
  children: RegistrationPdfChild[];
  signed_name: string;
  signed_place: string;
  signed_at: string;
  conditions_version: string;
}

// Characters WinAnsi (standard Helvetica) can draw beyond Latin-1.
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/** Keeps accents and umlauts; replaces what the standard font cannot draw. */
export function pdfSafe(text: unknown): string {
  return Array.from(String(text ?? ''))
    .map((ch) => {
      const code = ch.codePointAt(0)!;
      if (ch === '\t') return ' ';
      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(ch)) return ch;
      if (ch === ' ' || ch === ' ') return ' ';
      return '?';
    })
    .join('');
}

export function ageOn(dateOfBirth: string, onIso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth);
  const t = /^(\d{4})-(\d{2})-(\d{2})/.exec(onIso);
  if (!m || !t) return null;
  let age = Number(t[1]) - Number(m[1]);
  if (Number(t[2]) < Number(m[2]) || (t[2] === m[2] && Number(t[3]) < Number(m[3]))) age -= 1;
  return age >= 0 ? age : null;
}

/** "DD.MM.YYYY HH:MM" in Europe/Zurich. */
export function zurichDateTime(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('de-CH', {
    timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}.${get('month')}.${get('year')} ${get('hour')}:${get('minute')}`;
}

class Writer {
  page: PDFPage;
  y: number;
  readonly margin = 50;
  readonly width: number;
  constructor(readonly doc: PDFDocument, readonly font: PDFFont, readonly bold: PDFFont) {
    this.page = doc.addPage(PageSizes.A4);
    this.y = this.page.getHeight() - this.margin;
    this.width = this.page.getWidth() - 2 * this.margin;
  }
  ensure(height: number) {
    if (this.y - height < this.margin + 20) {
      this.page = this.doc.addPage(PageSizes.A4);
      this.y = this.page.getHeight() - this.margin;
    }
  }
  wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const para of pdfSafe(text).split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
        else { lines.push(line); line = word; }
      }
      lines.push(line);
    }
    return lines;
  }
  text(text: string, opts: { size?: number; bold?: boolean; indent?: number; color?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.bold ? this.bold : this.font;
    const indent = opts.indent ?? 0;
    for (const line of this.wrap(text, font, size, this.width - indent)) {
      this.ensure(size + 4);
      this.page.drawText(line, {
        x: this.margin + indent, y: this.y - size, size, font,
        color: rgb(opts.color ?? 0, opts.color ?? 0, opts.color ?? 0),
      });
      this.y -= size + 4;
    }
  }
  heading(text: string) {
    this.y -= 8;
    this.ensure(30);
    this.text(text, { size: 12, bold: true });
    this.page.drawLine({
      start: { x: this.margin, y: this.y + 1 }, end: { x: this.margin + this.width, y: this.y + 1 },
      thickness: 0.5, color: rgb(0.6, 0.6, 0.6),
    });
    this.y -= 4;
  }
  field(label: string, value: unknown) {
    const labelWidth = 170;
    const lines = this.wrap(String(value ?? '') || '—', this.font, 10, this.width - labelWidth);
    this.ensure(14 * lines.length);
    this.page.drawText(pdfSafe(label), { x: this.margin, y: this.y - 10, size: 9, font: this.bold, color: rgb(0.3, 0.3, 0.3) });
    for (const line of lines) {
      this.page.drawText(line, { x: this.margin + labelWidth, y: this.y - 10, size: 10, font: this.font });
      this.y -= 14;
    }
  }
}

export async function buildRegistrationPdf(input: RegistrationPdfInput): Promise<Uint8Array> {
  const t = kidsCopy(input.language);
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(t.pdf.title));
  doc.setAuthor('CAG Padel Academy GmbH');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, font, bold);
  const signedDay = input.signed_at.slice(0, 10);

  w.text(t.pdf.title, { size: 18, bold: true });
  w.text(t.pdf.subtitle, { size: 11, color: 0.35 });

  w.heading(t.pdf.guardian);
  w.field(t.pdf.name, input.guardian.name);
  w.field(t.pdf.relationship, t.relationship[input.guardian.relationship] ?? input.guardian.relationship);
  w.field(t.pdf.address, input.guardian.address);
  w.field(t.pdf.postalCodeCity, input.guardian.postal_code_city);
  w.field(t.pdf.phone, input.guardian.phone);
  w.field(t.pdf.email, input.guardian.email);
  if (input.guardian.billing_address) w.field(t.pdf.billingAddress, input.guardian.billing_address);

  w.heading(t.pdf.emergency);
  w.field(t.pdf.name, input.emergency.name);
  w.field(t.pdf.relationship, input.emergency.relationship);
  w.field(t.pdf.phone, input.emergency.phone);

  input.children.forEach((c, i) => {
    w.heading(`${t.pdf.child} ${input.children.length > 1 ? i + 1 : ''}`.trim());
    w.field(t.pdf.name, `${c.first_name} ${c.last_name}`);
    w.field(t.pdf.dateOfBirth, swissDate(c.date_of_birth));
    w.field(t.pdf.age, ageOn(c.date_of_birth, signedDay) ?? '');
    w.field(t.pdf.school, c.school ?? '');
    w.field(t.pdf.experience, t.experience[c.experience] ?? c.experience);
    w.field(t.pdf.otherSports, c.other_sports ?? '');
    w.field(t.pdf.programme, t.programmes[c.programme] ?? c.programme);
    const days = (c.preferred_weekdays ?? []).map((d) => t.weekdays[d]).filter(Boolean).join(', ');
    w.field(t.pdf.preferredDays, days || t.pdf.noPreference);
    w.field(t.pdf.product, t.product(c.duration_minutes, c.days_per_week));
    w.field(t.pdf.medical, c.has_medical_info ? `${t.yes}: ${c.medical_details ?? ''}` : t.no);
    w.field(t.pdf.photoVideo, c.photo_video_consent ? t.yes : t.no);
  });

  w.heading(t.pdf.conditions);
  for (const line of t.conditions) w.text(`• ${line}`, { indent: 6 });
  w.y -= 4;
  for (const line of t.pdf.accepted) w.text(`[X] ${line}`, { indent: 6 });

  w.heading(t.pdf.signature);
  w.field(t.pdf.signature, input.signed_name);
  w.field(t.pdf.place, input.signed_place);
  w.field(t.pdf.signedAt, zurichDateTime(input.signed_at));
  w.y -= 10;
  w.text(`${t.pdf.footer} (${input.conditions_version})`, { size: 8, color: 0.45 });

  return await doc.save();
}
