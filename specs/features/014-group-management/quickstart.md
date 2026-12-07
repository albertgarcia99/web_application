# Quickstart: validate group management

## Automated (developer machine)

- `npm run lint`, `npm test` (Vitest for `src/lib/groups.js` and the panel helpers), `vite build`.
- `tests/sql/0029_f108_group_management.test.sql` after the migration: RLS and grants, no delete, name built, 23 seeded rows, duplicate refused, capacity and deactivation guards, public function returns kids only.

## Production order (each step only after the product owner's yes)

1. Dry run, then apply `0029` as one timestamped migration from a scratch workdir.
2. Merge the PR so Vercel publishes the Groups tab.

## Scenarios for the product owner

1. Admin → Groups: Adults (10) and Kids (13) lists, each Monday first.
2. Create a test group; the name builds itself. Change its end time; the name follows. Deactivate it.
3. Memberships → Assign group: only adult groups, with "0 / 4". Assigning works.
4. Fill a group to its maximum (or lower a test group's maximum to 1 and assign one); the next assignment says "This group is full".
5. Try to deactivate a group with a member: refused with the count.
