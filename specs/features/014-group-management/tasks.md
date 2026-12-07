# Tasks: Group management, first part (F1.08)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/group-management.md](contracts/group-management.md), [quickstart.md](quickstart.md)

**Tests**: included (Vitest for helpers, SQL assertions for the migration), as the project's verification rules require.

## Phase 1: Setup

- [X] T001 Confirm `0029` is free on `origin/main` and that production history ends at `0028` (`npx supabase@latest migration list --remote` from the scratch workdir, read only); check whether the 013 session renumbered its `0029` on `sdd/013-kids-semester-memberships` and record the answer in `specs/features/014-group-management/research.md` R-02

## Phase 2: Foundational (blocks every story)

- [X] T002 Create `supabase/migrations/0029_f108_group_management.sql`, section 1: table `public.locations` (id, name unique 1–80 chars, is_active, created_at), RLS with Admin select/insert/update policies using `public.is_admin()`, no delete policy, `REVOKE ALL FROM anon`, grants to `authenticated` (SELECT, INSERT, UPDATE) and `service_role`; insert `Villmergen`
- [X] T003 In `0029`, section 2: add to `public.groups` `program text NOT NULL DEFAULT 'adults'` with CHECK `groups_program_check (program IN ('adults','kids'))`, `location_id uuid` FK to `locations` (backfill Villmergen, then NOT NULL and default via a lookup in the guard), `label text` (1–40 chars when set), `min_age`/`max_age smallint` (2–99); `REVOKE DELETE ON public.groups FROM authenticated`
- [X] T004 In `0029`, section 3: `public.group_places_taken(p_group_id uuid) RETURNS integer` (`LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''`) counting memberships with that group and status in (`pending_payment`,`active`,`paused`); `REVOKE … FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated, service_role`
- [X] T005 [P] Create `tests/sql/0029_f108_group_management.test.sql` with static assertions: RLS on `locations`; no DELETE privilege on `groups` for `authenticated`; `groups_program_check` and the new columns exist; `group_places_taken` exists; Villmergen exists

## Phase 3: User Story 1 - The Admin creates and edits Groups (P1) 🎯 MVP

**Goal**: an Admin creates and corrects Groups; the name builds itself; invalid or duplicate Groups are refused.

**Independent test**: create "Lunes 18:00–19:30 Villmergen" (adults, 4); change its end time; the name follows; a non-Admin is refused.

- [X] T006 [US1] In `0029`, section 4: trigger function `public.guard_group_change()` (`SECURITY DEFINER`, `search_path = ''`) BEFORE INSERT OR UPDATE on `groups`: default `location_id` to Villmergen when NULL; refuse `end_time <= start_time` ('group end must be after start'); refuse ages when `program = 'adults'` ('group ages are only for kids'); refuse `min_age > max_age` ('group age range is invalid'); build `name` = Spanish weekday (Domingo…Sábado by `weekday`) + ' ' + `to_char(start,'HH24:MI')` + '–' + `to_char(end,'HH24:MI')` + ' ' + location name + (' ' || label when set); set `updated_at`
- [X] T007 [US1] In `0029`, section 4: unique partial index `groups_one_active_slot` on `(program, location_id, weekday, start_time, end_time, coalesce(label, ''))` WHERE `is_active`
- [X] T008 [P] [US1] Add SQL assertions to `tests/sql/0029_…test.sql` (rolled back): a new adult group gets the built name; ages on an adult group are refused; end before start is refused; a duplicate active slot is refused; as an impersonated client (`request.jwt.claims`, `SET LOCAL ROLE authenticated`) insert and update are refused
- [X] T009 [P] [US1] Create `src/lib/groups.js`: `WEEKDAY_ES`, `groupDisplayName(group)` (same rule as the trigger, for the form preview), `listLocations()`, `saveGroup(values)` (insert or update by id; never sends `name`), `setGroupActive(id, active)`, `mapGroupError(error)` for the messages in the contract (English UI text: "End time must be after start time.", "Ages apply only to kids groups.", "Minimum age must not be above maximum age.", "A group with this day, time, place and label already exists.", "This group has N live memberships. Move or end them first.", "Maximum places cannot be below the N places taken.", "You cannot change groups.")
- [X] T010 [P] [US1] Create `src/lib/groups.test.js` with the Supabase mock pattern of `src/lib/memberships.test.js`: display name with and without label; `saveGroup` inserts without `name`, updates by id; each error maps to its message
- [X] T011 [US1] Create `src/components/admin/GroupManagementPanel.jsx`: form with Type (Adults/Kids), Location, Weekday (Monday first), Start, End, Maximum places, Label, and Min/Max age shown only for Kids; live name preview from `groupDisplayName`; Save / Cancel edit; toasts with mapped errors
- [X] T012 [US1] In `src/pages/AdminDashboardPage.jsx`, add a "Groups" tab (after "Memberships") rendering `GroupManagementPanel`

## Phase 4: User Story 2 - Adults and kids apart, with occupancy (P1)

**Goal**: two lists with places taken.

**Independent test**: two live memberships in a group show "2 / 4"; kids groups never appear under Adults.

- [X] T013 [US2] In `0029`, section 5: view `public.group_overview` (`security_invoker = true`): all `groups` columns + `location_name` + `public.group_places_taken(id) AS places_taken` + `(capacity IS NOT NULL AND places_taken >= capacity) AS is_full`; `REVOKE ALL FROM anon`; `GRANT SELECT TO authenticated`
- [X] T014 [P] [US2] In `src/lib/groups.js`, add `listGroupOverview()` reading `group_overview`, and `splitAndSortGroups(rows)` → `{ adults, kids }`, each ordered Monday first (`(weekday + 6) % 7`) then start time; tests in `src/lib/groups.test.js`
- [X] T015 [US2] In `GroupManagementPanel.jsx`, show Adults and Kids lists: name, "taken / max" (or "taken / —"), Active/Inactive badge, Edit and Deactivate/Reactivate buttons

## Phase 5: User Story 3 - Capacity is respected (P1)

**Goal**: no group holds more live memberships than its maximum.

**Independent test**: a 1-place test group with one member refuses a second assignment.

- [X] T016 [US3] In `0029`, section 6: trigger function `public.enforce_group_capacity()` (`SECURITY DEFINER`, `search_path = ''`) BEFORE INSERT OR UPDATE OF `group_id` ON `memberships`, acting only when `NEW.group_id` is set, the status is live, and (INSERT or group changed): lock the group row `FOR UPDATE`; refuse a kids group ('memberships use adult groups'); refuse when `capacity IS NOT NULL AND group_places_taken(NEW.group_id) >= capacity` ('group is full')
- [X] T017 [US3] In `guard_group_change()`, refuse lowering `capacity` below `group_places_taken(id)` ('group capacity is below places taken (N)')
- [X] T018 [P] [US3] SQL assertions (rolled back): fill a group with capacity 1, a second membership is refused; lowering capacity below taken is refused; a membership in a kids group is refused
- [X] T019 [P] [US3] In `src/lib/memberships.js`, `listGroups()` reads `group_overview` filtered by `program = 'adults'` and `is_active`, returning `places_taken`, `capacity`, `is_full`; `mapMembershipError` maps 'group is full' → "This group is full." and 'memberships use adult groups' → "Memberships use adult groups."; tests in `src/lib/memberships.test.js`
- [X] T020 [US3] In `src/components/admin/MembershipManagementPanel.jsx`, group options show "(taken / max)" and full groups are disabled with "(full)"

## Phase 6: User Story 4 - Deactivating a Group (P2)

**Goal**: deactivate and reactivate, never delete, never with members.

**Independent test**: deactivate an empty group; it disappears from "Assign group" and stays as inactive in Groups.

- [X] T021 [US4] In `guard_group_change()`, refuse `is_active` true → false while `group_places_taken(id) > 0` ('group has live memberships (N)')
- [X] T022 [P] [US4] SQL assertions (rolled back): deactivating a group with a live membership is refused; an empty one deactivates and reactivates; `DELETE` as Admin is refused
- [X] T023 [US4] In `GroupManagementPanel.jsx`, Deactivate asks for confirmation and shows the mapped error; Reactivate on inactive rows; no delete control

## Phase 7: User Story 5 - The academy's Groups for January (P1)

**Goal**: the 23 groups exist after `0029`.

**Independent test**: after applying, Groups lists 10 adult and 13 kids groups as in spec US5.

- [X] T024 [US5] In `0029`, section 7: insert the 23 groups of [data-model.md](data-model.md) "Seed" (Villmergen), each with `WHERE NOT EXISTS` on the slot key so a re-run adds nothing; labels exactly "4–6 años", "6–8 años", "8–10 años", "11+ A", "11+ B", "60 min", "90 min"; 11+ groups have `min_age 11`, no `max_age`
- [X] T025 [P] [US5] SQL assertions: 10 active adult and 13 active kids groups in Villmergen; "Miércoles 14:00–15:00 Villmergen 4–6 años" has capacity 8 and ages 4–6; names unique among active groups

## Phase 8: User Story 6 - Kids Groups readable for enrolment (P2)

**Goal**: any visitor can read active kids groups, filtered by age, with no member data.

**Independent test**: `rpc('list_public_kids_groups', { p_age: 7 })` as anon returns the 6–8 group and the no-age groups, not the 8–10 or adult groups.

- [X] T026 [US6] In `0029`, section 8: `public.list_public_kids_groups(p_age integer DEFAULT NULL)` returning `TABLE(id uuid, name text, weekday smallint, start_time time, end_time time, location text, min_age smallint, max_age smallint, is_full boolean)` (`SECURITY DEFINER`, `STABLE`, `search_path = ''`), active kids groups only, age filter per research R-07; `GRANT EXECUTE TO anon, authenticated`
- [X] T027 [P] [US6] SQL assertions: as `anon`, age 7 returns the 6–8 group and the no-age groups, not 8–10; no adult group is ever returned; inactive kids groups are not returned
- [X] T028 [P] [US6] In `src/lib/groups.js`, add `listPublicKidsGroups(age)` (RPC) for feature 013; test in `src/lib/groups.test.js`

## Phase 9: Polish and delivery

- [X] T029 Check the whole `0029` with the libpg-query parser in the scratchpad, and review that every function has `SET search_path = ''` and the grants of the contract
- [X] T030 Run `npm run lint`, `npm test` and `vite build` (placeholder `VITE_` values, out dir in TEMP); fix failures
- [X] T031 One commit per finished user story on `sdd/014-group-management`; ask the product owner before pushing and opening the PR (`gh pr create --repo albertgarcia99/web_application`)
- [ ] T032 With the product owner's explicit yes: confirm T001's 013 renumbering again, dry run, apply `0029` as one timestamped migration from the scratch workdir, then run the SQL assertions (read-only parts with `--read-only`; rolled-back parts only with the product owner's yes)
- [ ] T033 After the product owner merges, give quickstart scenarios 1–5 for the live Admin panel

## Dependencies and order

- Phase 2 blocks everything. US1 → US2 (list needs the panel) → US3, US4 (same guard and panel). US5 needs the guard (names). US6 needs only Phase 2 and the `program` column.
- The migration sections are one file, so its tasks run in order; `src/lib` and SQL test tasks marked [P] can run alongside.

## Parallel examples

- After T006: T008 (SQL test), T009–T010 (helpers and tests).
- After T013: T014 alongside T018 and T019.

## Implementation strategy

MVP = US1 + US2 + US3 + US5: the Admin sees the 23 groups with occupancy and can assign members without overfilling, before 19 December. US4 and US6 complete the feature in the same PR.
