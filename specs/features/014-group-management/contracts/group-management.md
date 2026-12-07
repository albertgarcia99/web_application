# Contract: Group management

## Admin (authenticated, `is_admin()`)

- Read `group_overview` ordered by program, weekday (Monday first: `(weekday + 6) % 7`), start_time.
- Insert/update `groups` with `program, location_id, weekday, start_time, end_time, capacity, label, min_age, max_age, is_active`. `name` is ignored and rebuilt.
- Errors (message text, mapped in `src/lib/groups.js`): `group end must be after start`, `group ages are only for kids`, `group age range is invalid`, `group capacity is below places taken (%)`, `group has live memberships (%)`, unique violation `groups_one_active_slot`, `42501` for non-Admins.
- Read/insert `locations`.

## Memberships

- `memberships` insert or `group_id` change to a full group → `group is full`; to a kids group → `memberships use adult groups`.

## Public

- `rpc('list_public_kids_groups', { p_age })` → `[{ id, name, weekday, start_time, end_time, location, min_age, max_age, is_full }]`, active kids groups only.
