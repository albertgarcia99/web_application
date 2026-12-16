# Data model: 018 Client notifications

Migration `0040_f018_client_notifications.sql` (forward only, additive).

## `profiles.preferred_language` (new column)
`text NULL CHECK (preferred_language IN ('EN','ES','DE','FR','IT'))`. Set by the website through `set_my_language(p_language)` (SECURITY DEFINER, `authenticated`, own row only, no-op when unchanged).

## `clothing_rounds.notified_at` (new column)
`timestamptz NULL`. Set the first time the admin announces the round (`clothing_round_claim_notice`).

## `client_email_deliveries` (new table)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `kind` | text | `activity_reminder`, `welcome`, `clothing_round_notice` |
| `subject_id` | uuid | booking id, camp registration id, profile id (welcome) or round id |
| `recipient_id` | uuid FK → profiles ON DELETE CASCADE | |
| `status` | text | `claimed`, `sent`, `existing` (backfilled welcome) |
| `created_at` / `sent_at` | timestamptz | |

`UNIQUE (kind, subject_id, recipient_id)`. RLS enabled with no policies and no API grants: only `service_role` (Edge Functions) uses it. Backfill: one `welcome` row with status `existing` for every profile that exists when the migration runs.

## Functions (all `SECURITY DEFINER`, `search_path = ''`, EXECUTE for `service_role` only unless noted)
- `client_language(p_user uuid) → text`: preferred language, else the latest clothing order language, else the latest kids registration language, else `DE`.
- `claim_client_email(p_kind, p_subject, p_recipient) → boolean`: inserts a `claimed` row; false if one exists.
- `release_client_email(p_kind, p_subject, p_recipient)`: deletes a `claimed` row (send failed, so it is retried).
- `mark_client_email_sent(p_kind, p_subject, p_recipient)`: `claimed` → `sent`.
- `activity_reminders_due(p_now timestamptz) → jsonb[] rows`: lessons and camps starting in (now+2h, now+24h], created before now−12h, not cancelled, active client with email, not yet claimed. Returns kind, ids, email, first name, language, title, child name, local start/end, all-day dates, schedule text and practical info.
- `clothing_round_notice_preview(p_round uuid) → int`: count of eligible recipients (for the admin's confirmation).
- `clothing_round_claim_notice(p_round uuid) → setof rows`: raises `round_closed` if the round is closed; sets `notified_at` if empty; claims and returns every active profile with an email address that has not yet got the notice for this round (id, email, first name, language).
- `set_my_language(p_language text)`: `authenticated` only; updates `profiles.preferred_language` of `auth.uid()`.

## pg_cron
Job `activity-reminders`, every hour at minute 15, `net.http_post` to the `activity-reminders` Edge Function with `x-scheduler-secret` (same vault secret as `membership-collection-run`), 60 s timeout.
