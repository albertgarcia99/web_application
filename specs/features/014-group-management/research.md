# Research: Group management, first part (F1.08)

## R-01 Existing state

- **Decision**: Build on `public.groups` from `0024` (name, weekday 0 = Sunday … 6 = Saturday, start/end time, capacity, is_active; Admin-only RLS for select/insert/update; `GRANT DELETE` to `authenticated` but no delete policy, so deletes are already refused by RLS).
- Production on 2026-12-07: 0 groups, 0 memberships (read-only query).
- The Admin panel has no Groups tab. `src/lib/memberships.js` `listGroups()` reads active groups for the "Assign group" and "New membership" choices.

## R-02 Overlap with feature 013 (kids)

- **Finding**: `sdd/013-kids-semester-memberships` (not applied) adds `groups.program ('adults','kids')` in its own `0029` and plans an Admin "Kids groups" screen (its US6).
- **Decision**: 014 owns `groups`. It takes migration `0029`, adds `program` with the same name, values and default, and provides the single Groups screen. The 013 session was asked on 2026-12-07 to renumber to `0030`/`0031`, drop its `program` section and reuse this screen.
- **Alternatives**: a separate `kind` column (two names for one thing); letting 013 own groups (adults need groups before 19 December, 013 ships later).

## R-03 Name

- **Decision**: a `BEFORE INSERT OR UPDATE` trigger builds `name` = Spanish weekday + `HH:MI–HH:MI` + location + label. The Admin never types the name.
- **Alternatives**: a generated column (cannot read `locations`); building it in the browser (bypassable, drifts).

## R-04 Locations

- **Decision**: a small `locations` table (name unique, is_active), seeded with Villmergen; `groups.location_id` NOT NULL, defaulting to Villmergen for existing rows (there are none).
- **Alternatives**: free text on the group (typos split one place in two).

## R-05 Capacity

- **Decision**: `group_places_taken(group_id)` counts live Memberships (pending_payment, active, paused). A `BEFORE INSERT OR UPDATE OF group_id` trigger on `memberships` locks the group row (`FOR UPDATE`) and refuses when places taken ≥ capacity. The group guard refuses lowering capacity below places taken and deactivating with places taken > 0.
- 013 may later `CREATE OR REPLACE` `group_places_taken` to add active kids enrolments; callers do not change.
- **Alternatives**: checking only in the browser (race, bypass).

## R-06 Duplicates

- **Decision**: unique partial index on `(program, location_id, weekday, start_time, end_time, coalesce(label,''))` where `is_active`.

## R-07 Public kids groups

- **Decision**: `list_public_kids_groups(p_age integer default null)`, `SECURITY DEFINER`, `STABLE`, granted to `anon` and `authenticated`. Returns only active kids groups: id, name, weekday, times, location, min/max age, is_full. No member data. Age filter: `(min_age IS NULL OR p_age >= min_age) AND (max_age IS NULL OR p_age <= max_age)`.
- **Alternatives**: opening `groups` to everyone by RLS (exposes adult groups and future columns).

## R-08 Initial list

- **Decision**: inserted by `0029` with `WHERE NOT EXISTS` on the slot key, so a re-run adds nothing. 10 adult, 13 kids groups as in spec US5.

## R-09 Adult memberships only see adult groups

- **Decision**: the Membership "Assign group" / "New membership" choices list `program = 'adults'` only; `guard_membership_create` is not rewritten, but the capacity trigger also refuses a kids group for a Membership (Memberships are F1.09 adult places).

- **T001 check (2026-12-07)**: production history ends at `0028`; `origin/main` ends at `0028`; 013 renumbered to `0030_f118_kids_semesters` / `0031_f118_kids_billing` and dropped its `program` section (commit `01b92b2` on `sdd/013-kids-semester-memberships`). 013 relies on: `location_id` defaulting to Villmergen, the trigger building `name`, `coalesce(label, '')` in the slot index, and `group_places_taken(uuid)` to replace later.
