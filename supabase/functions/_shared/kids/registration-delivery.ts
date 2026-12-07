/**
 * Builds, stores and emails the registration PDF (spec 013 FR-029/FR-033).
 * Idempotent: only the missing parts are done, so kids-collection-run can retry.
 * A failure never loses the registration; the timestamps simply stay null.
 */

import type { SendEmailInput, SendEmailResult } from '../billing/mailer.ts';
import { kidsCopy } from './kids-copy.ts';
import { buildRegistrationPdf, type RegistrationPdfChild } from './registration-pdf.ts';
import type { KidsDb } from './rest.ts';

export const KIDS_BUCKET = 'kids-registrations';
export const DEFAULT_ACADEMY_EMAIL = 'info@agcpadel.com';

export interface DeliveryDeps {
  db: KidsDb;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  academyEmail: string;
  log?: (event: Record<string, unknown>) => void;
}

export interface DeliveryResult {
  pdf_path: string | null;
  academy_emailed: boolean;
  parent_emailed: boolean;
}

interface RegistrationRow {
  id: string;
  parent_id: string;
  language: string;
  guardian_name: string;
  guardian_relationship: string;
  address: string;
  postal_code_city: string;
  phone: string;
  email: string;
  billing_address: string | null;
  emergency_name: string;
  emergency_relationship: string;
  emergency_phone: string;
  signed_name: string;
  signed_place: string;
  signed_at: string;
  conditions_version: string;
  pdf_path: string | null;
  academy_emailed_at: string | null;
  parent_emailed_at: string | null;
}

export async function deliverRegistration(deps: DeliveryDeps, registrationId: string): Promise<DeliveryResult> {
  const { db } = deps;
  const [reg] = await db.select<RegistrationRow>('kids_registrations', `id=eq.${registrationId}&select=*`);
  if (!reg) throw new Error('registration_not_found');
  const children = await db.select<RegistrationPdfChild>(
    'kids_registration_children',
    `registration_id=eq.${registrationId}&select=first_name,last_name,date_of_birth,school,experience,other_sports,programme,preferred_weekdays,duration_minutes,days_per_week,has_medical_info,medical_details,photo_video_consent&order=created_at.asc`,
  );

  let pdfPath = reg.pdf_path;
  let bytes: Uint8Array | null = null;
  try {
    if (!pdfPath) {
      bytes = await buildRegistrationPdf({
        language: reg.language,
        guardian: {
          name: reg.guardian_name, relationship: reg.guardian_relationship, address: reg.address,
          postal_code_city: reg.postal_code_city, phone: reg.phone, email: reg.email, billing_address: reg.billing_address,
        },
        emergency: { name: reg.emergency_name, relationship: reg.emergency_relationship, phone: reg.emergency_phone },
        children,
        signed_name: reg.signed_name,
        signed_place: reg.signed_place,
        signed_at: reg.signed_at,
        conditions_version: reg.conditions_version,
      });
      const path = `${reg.parent_id}/${reg.id}.pdf`;
      await db.upload(KIDS_BUCKET, path, bytes, 'application/pdf');
      await db.update('kids_registrations', `id=eq.${reg.id}`, { pdf_path: path });
      pdfPath = path;
    } else if (!reg.academy_emailed_at || !reg.parent_emailed_at) {
      bytes = await db.download(KIDS_BUCKET, pdfPath);
    }
  } catch (err) {
    deps.log?.({ event: 'registration_pdf_failed', registration_id: reg.id, error: (err as Error).name });
    return { pdf_path: null, academy_emailed: Boolean(reg.academy_emailed_at), parent_emailed: Boolean(reg.parent_emailed_at) };
  }

  const t = kidsCopy(reg.language);
  const names = children.map((c) => `${c.first_name} ${c.last_name}`).join(', ');
  const firstNames = children.map((c) => c.first_name).join(', ');
  const attachment = bytes ? [{ filename: `kids-registration-${reg.id.slice(0, 8)}.pdf`, bytes, contentType: 'application/pdf' }] : [];
  let academyEmailed = Boolean(reg.academy_emailed_at);
  let parentEmailed = Boolean(reg.parent_emailed_at);

  if (!academyEmailed && bytes) {
    const r = await deps.sendEmail({
      to: deps.academyEmail,
      subject: kidsCopy('EN').email.registrationSubject(names),
      html: kidsCopy('EN').email.registrationAcademyHtml(reg.guardian_name, names, reg.language),
      attachments: attachment,
    }).catch((err) => ({ sent: false, error: (err as Error).name }) as SendEmailResult);
    if (r.sent) {
      await db.update('kids_registrations', `id=eq.${reg.id}`, { academy_emailed_at: new Date().toISOString() });
      academyEmailed = true;
    } else {
      deps.log?.({ event: 'registration_academy_email_failed', registration_id: reg.id });
    }
  }

  if (!parentEmailed && bytes) {
    const r = await deps.sendEmail({
      to: reg.email,
      subject: t.email.registrationSubject(firstNames),
      html: t.email.registrationParentHtml(reg.guardian_name, firstNames),
      attachments: attachment,
    }).catch((err) => ({ sent: false, error: (err as Error).name }) as SendEmailResult);
    if (r.sent) {
      await db.update('kids_registrations', `id=eq.${reg.id}`, { parent_emailed_at: new Date().toISOString() });
      parentEmailed = true;
    } else {
      deps.log?.({ event: 'registration_parent_email_failed', registration_id: reg.id });
    }
  }

  return { pdf_path: pdfPath, academy_emailed: academyEmailed, parent_emailed: parentEmailed };
}
