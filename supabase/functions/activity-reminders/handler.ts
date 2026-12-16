/**
 * activity-reminders — emails a reminder about 24 hours before a lesson with a
 * time or a camp (feature 018). Called every hour by pg_cron (0040) with
 * x-scheduler-secret. Each reminder is claimed first, so it goes out once; a
 * failed send releases the claim and the next run tries again.
 */

import { json, type KidsDb } from '../_shared/kids/rest.ts';
import type { SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';
import { reminderEmail, type ReminderItem } from '../_shared/notifications/client-copy.ts';
import { buildIcs, type CalendarEvent, googleCalendarUrl } from '../_shared/notifications/ics.ts';

export interface ReminderRow extends ReminderItem {
  recipient_id: string;
  email: string;
  all_day: boolean;
}

export interface ActivityRemindersDeps {
  authorize: (secret: string | null) => Promise<boolean>;
  db: KidsDb;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  now: () => Date;
  log?: (event: Record<string, unknown>) => void;
}

const KIND = 'activity_reminder';

export function reminderEvent(row: ReminderRow): CalendarEvent {
  const child = (row.child_name ?? '').trim();
  return {
    uid: `${row.kind}-${row.subject_id}`,
    title: row.kind === 'camp' && child ? `${row.title} – ${child}` : row.title,
    description: [row.schedule_text, row.practical_info].filter((s) => s && s.trim()).join('\n') || 'AGC Padel Academy',
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startDate: row.start_date,
    endDate: row.end_date,
    allDay: row.all_day,
  };
}

export function createActivityRemindersHandler(deps: ActivityRemindersDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!(await deps.authorize(req.headers.get('x-scheduler-secret')))) return json({ error: 'unauthorized' }, 401);
    const now = deps.now();
    try {
      const due = (await deps.db.rpc<ReminderRow[] | null>('activity_reminders_due', { p_now: now.toISOString() })) ?? [];
      let sent = 0;
      let failed = 0;
      let skipped = 0;
      for (const row of due) {
        const key = { p_kind: KIND, p_subject: row.subject_id, p_recipient: row.recipient_id };
        if (!(await deps.db.rpc<boolean>('claim_client_email', key))) {
          skipped++;
          continue;
        }
        const event = reminderEvent(row);
        const email = reminderEmail(row, googleCalendarUrl(event));
        let result: SendEmailResult;
        try {
          result = await deps.sendEmail({
            to: row.email,
            subject: email.subject,
            html: email.html,
            attachments: [{ filename: 'agc-padel.ics', bytes: new TextEncoder().encode(buildIcs(event, now)), contentType: 'text/calendar' }],
          });
        } catch (err) {
          result = { sent: false, error: (err as Error).name || 'send_failed' };
        }
        if (result.sent) {
          sent++;
          await deps.db.rpc('mark_client_email_sent', key);
        } else {
          failed++;
          await deps.db.rpc('release_client_email', key);
        }
        try {
          await deps.db.insert('notifications_log', {
            ...(row.kind === 'lesson' ? { booking_id: row.subject_id } : { camp_registration_id: row.subject_id }),
            notification_type: 'email',
            recipient_type: 'client',
            recipient_email: row.email,
            message_subject: email.subject,
            status: result.sent ? 'sent' : 'failed',
            error_message: result.error ?? null,
            sent_at: result.sent ? now.toISOString() : null,
          });
        } catch {
          deps.log?.({ event: 'reminder_log_failed', kind: row.kind, subject_id: row.subject_id });
        }
      }
      deps.log?.({ event: 'activity_reminders_run', due: due.length, sent, failed, skipped });
      return json({ due: due.length, sent, failed, skipped });
    } catch (err) {
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name, message: (err as Error).message });
      return json({ error: 'internal_error' }, 500);
    }
  };
}
