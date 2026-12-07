# Data model: Group management, first part

Migration `0029_f108_group_management.sql` (forward only).

## New: `locations`

| Column | Type | Rules |
|---|---|---|
| id | uuid PK | default `gen_random_uuid()` |
| name | text | 1–80 chars, unique |
| is_active | boolean | default true |
| created_at | timestamptz | default now() |

RLS: Admin select/insert/update; no delete. Seed: `Villmergen`.

## Changed: `groups` (from `0024`)

| Column | Change | Rules |
|---|---|---|
| program | **add** text NOT NULL default `'adults'` | `IN ('adults','kids')` (same as 013) |
| location_id | **add** uuid NOT NULL FK `locations` | defaults to Villmergen |
| label | **add** text NULL | 1–40 chars when set |
| min_age, max_age | **add** smallint NULL | 2–99; only when `program = 'kids'`; `min_age <= max_age` when both set |
| name | **now built by trigger** | weekday (es) + `HH:MI–HH:MI` + location + label |
| capacity | unchanged | ≥ 1 or NULL; not below places taken |
| is_active | unchanged | cannot become false with places taken > 0 |

- Unique partial index `groups_one_active_slot` on `(program, location_id, weekday, start_time, end_time, coalesce(label,''))` WHERE `is_active`.
- `REVOKE DELETE ON public.groups FROM authenticated`.

## Functions and triggers

| Name | Kind | Purpose |
|---|---|---|
| `group_places_taken(uuid) → integer` | SQL, definer, stable | live Memberships in the group (013 may extend) |
| `guard_group_change()` | BEFORE INSERT/UPDATE on groups | build name; age rules; capacity ≥ taken; no deactivation with taken > 0 |
| `enforce_group_capacity()` | BEFORE INSERT/UPDATE OF group_id on memberships | lock group; refuse full or kids group |
| `list_public_kids_groups(integer)` | definer, stable; anon + authenticated | active kids groups for parents |

## New view: `group_overview` (security_invoker, Admin by RLS)

`groups` + location name + `places_taken`. Used by the Groups tab and the Membership choices.

## Seed (23 rows, Villmergen)

Adults, capacity 4: Mon–Thu 18:00–19:30 and 19:30–21:00; Fri 08:30–10:00 and 10:00–11:00.
Kids, Wednesday: 14:00–15:00 "4–6 años" (4–6, cap 8); 15:00–16:00 "6–8 años" (6–8, 6); 15:00–16:00 "8–10 años" (8–10, 6); 16:00–17:30 "11+ A" and "11+ B" (11–, 6).
Kids, Mon/Tue/Thu/Fri: 16:00–17:00 "60 min" and 16:00–17:30 "90 min" (no ages, 6).
