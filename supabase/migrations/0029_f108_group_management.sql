-- 0029_f108_group_management (feature 014, first part of F1.08, issue #13)
--
-- The Admin manages Groups from the Admin panel:
--   1. locations (starts with Villmergen)
--   2. groups: program (adults/kids, same column as planned by 013), location,
--      label and ages; no deletes
--   3. group_places_taken(): live Memberships in a Group (013 may extend it)
--   4. guard_group_change(): builds the name, checks times, ages, capacity and
--      deactivation; one active Group per slot
--   5. group_overview: Groups with location and places taken (Admin by RLS)
--   6. enforce_group_capacity(): a Membership never overfills a Group and
--      never uses a kids Group
--   7. the academy's 23 Groups for January 2027
--   8. list_public_kids_groups(): active kids Groups for parents (no member data)
--
-- Forward only. Adds columns with defaults; no data is changed or deleted.

-- 1. Locations ----------------------------------------------------------------

CREATE TABLE public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 80),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY locations_admin_select ON public.locations
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY locations_admin_insert ON public.locations
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY locations_admin_update ON public.locations
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON public.locations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;

INSERT INTO public.locations (name) VALUES ('Villmergen')
ON CONFLICT (name) DO NOTHING;

-- 2. Groups: programme, location, label, ages --------------------------------

ALTER TABLE public.groups
  ADD COLUMN program text NOT NULL DEFAULT 'adults',
  ADD COLUMN location_id uuid REFERENCES public.locations (id) ON DELETE RESTRICT,
  ADD COLUMN label text,
  ADD COLUMN min_age smallint,
  ADD COLUMN max_age smallint;

ALTER TABLE public.groups
  ADD CONSTRAINT groups_program_check CHECK (program IN ('adults', 'kids')),
  ADD CONSTRAINT groups_label_check CHECK (label IS NULL OR char_length(label) BETWEEN 1 AND 40),
  ADD CONSTRAINT groups_age_range_check CHECK (
    (min_age IS NULL OR min_age BETWEEN 2 AND 99)
    AND (max_age IS NULL OR max_age BETWEEN 2 AND 99)
    AND (min_age IS NULL OR max_age IS NULL OR min_age <= max_age)
  ),
  ADD CONSTRAINT groups_ages_kids_only_check CHECK (
    program = 'kids' OR (min_age IS NULL AND max_age IS NULL)
  );

UPDATE public.groups
SET location_id = (SELECT id FROM public.locations WHERE name = 'Villmergen')
WHERE location_id IS NULL;

ALTER TABLE public.groups ALTER COLUMN location_id SET NOT NULL;

COMMENT ON COLUMN public.groups.program IS
  'adults = F1.09 monthly memberships; kids = 013 Kids semester groups (one weekday each).';
COMMENT ON COLUMN public.groups.name IS
  'Built by guard_group_change(): Spanish weekday, HH:MI-HH:MI, location and label.';

CREATE INDEX IF NOT EXISTS groups_location_id_idx ON public.groups (location_id);

-- Groups are deactivated, never deleted.
REVOKE DELETE ON public.groups FROM authenticated;

-- 3. Places taken -------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.group_places_taken(p_group_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::integer
  FROM public.memberships
  WHERE group_id = p_group_id
    AND status IN ('pending_payment', 'active', 'paused');
$$;

REVOKE EXECUTE ON FUNCTION public.group_places_taken(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.group_places_taken(uuid) TO authenticated, service_role;

-- 4. Group guard: name, times, ages, capacity, deactivation --------------------

CREATE OR REPLACE FUNCTION public.guard_group_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  place_name text;
  taken integer := 0;
  day_name text;
BEGIN
  IF NEW.location_id IS NULL THEN
    SELECT id INTO NEW.location_id FROM public.locations WHERE name = 'Villmergen';
  END IF;

  IF NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'group end must be after start' USING ERRCODE = '23514';
  END IF;

  IF NEW.program = 'adults' AND (NEW.min_age IS NOT NULL OR NEW.max_age IS NOT NULL) THEN
    RAISE EXCEPTION 'group ages are only for kids' USING ERRCODE = '23514';
  END IF;

  IF NEW.min_age IS NOT NULL AND NEW.max_age IS NOT NULL AND NEW.min_age > NEW.max_age THEN
    RAISE EXCEPTION 'group age range is invalid' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    taken := public.group_places_taken(OLD.id);

    IF NEW.capacity IS NOT NULL AND NEW.capacity < taken THEN
      RAISE EXCEPTION 'group capacity is below places taken (%)', taken USING ERRCODE = '23514';
    END IF;

    IF OLD.is_active AND NOT NEW.is_active AND taken > 0 THEN
      RAISE EXCEPTION 'group has live memberships (%)', taken USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT name INTO place_name FROM public.locations WHERE id = NEW.location_id;
  day_name := (ARRAY['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'])[NEW.weekday + 1];

  NEW.name := day_name || ' ' || to_char(NEW.start_time, 'HH24:MI') || '–' || to_char(NEW.end_time, 'HH24:MI')
    || ' ' || coalesce(place_name, '')
    || CASE WHEN NEW.label IS NOT NULL THEN ' ' || NEW.label ELSE '' END;

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_group_change ON public.groups;
CREATE TRIGGER trg_guard_group_change
  BEFORE INSERT OR UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.guard_group_change();

CREATE UNIQUE INDEX groups_one_active_slot
  ON public.groups (program, location_id, weekday, start_time, end_time, (coalesce(label, '')))
  WHERE is_active;

-- 5. Admin overview -----------------------------------------------------------

CREATE VIEW public.group_overview
WITH (security_invoker = true) AS
SELECT
  g.id,
  g.name,
  g.program,
  g.location_id,
  l.name AS location_name,
  g.weekday,
  g.start_time,
  g.end_time,
  g.capacity,
  g.label,
  g.min_age,
  g.max_age,
  g.is_active,
  public.group_places_taken(g.id) AS places_taken,
  (g.capacity IS NOT NULL AND public.group_places_taken(g.id) >= g.capacity) AS is_full
FROM public.groups AS g
JOIN public.locations AS l ON l.id = g.location_id;

REVOKE ALL ON public.group_overview FROM anon;
GRANT SELECT ON public.group_overview TO authenticated;

-- 6. Membership capacity ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_group_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  g record;
BEGIN
  IF NEW.group_id IS NULL
     OR NEW.status NOT IN ('pending_payment', 'active', 'paused')
     OR (TG_OP = 'UPDATE' AND NEW.group_id IS NOT DISTINCT FROM OLD.group_id) THEN
    RETURN NEW;
  END IF;

  SELECT id, program, capacity INTO g
    FROM public.groups WHERE id = NEW.group_id
    FOR UPDATE;

  IF g.program = 'kids' THEN
    RAISE EXCEPTION 'memberships use adult groups' USING ERRCODE = '23514';
  END IF;

  IF g.capacity IS NOT NULL AND public.group_places_taken(NEW.group_id) >= g.capacity THEN
    RAISE EXCEPTION 'group is full' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_group_capacity ON public.memberships;
CREATE TRIGGER trg_enforce_group_capacity
  BEFORE INSERT OR UPDATE OF group_id ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.enforce_group_capacity();

-- 7. The academy's Groups for January 2027 (Villmergen) -----------------------
-- weekday: 0 = Sunday ... 6 = Saturday (as in 0024).

INSERT INTO public.groups (name, program, location_id, weekday, start_time, end_time, capacity, label, min_age, max_age)
SELECT 'pending', s.program, l.id, s.weekday, s.start_time, s.end_time, s.capacity, s.label, s.min_age, s.max_age
FROM (VALUES
  ('adults', 1, time '18:00', time '19:30', 4, NULL::text, NULL::smallint, NULL::smallint),
  ('adults', 1, time '19:30', time '21:00', 4, NULL, NULL, NULL),
  ('adults', 2, time '18:00', time '19:30', 4, NULL, NULL, NULL),
  ('adults', 2, time '19:30', time '21:00', 4, NULL, NULL, NULL),
  ('adults', 3, time '18:00', time '19:30', 4, NULL, NULL, NULL),
  ('adults', 3, time '19:30', time '21:00', 4, NULL, NULL, NULL),
  ('adults', 4, time '18:00', time '19:30', 4, NULL, NULL, NULL),
  ('adults', 4, time '19:30', time '21:00', 4, NULL, NULL, NULL),
  ('adults', 5, time '08:30', time '10:00', 4, NULL, NULL, NULL),
  ('adults', 5, time '10:00', time '11:00', 4, NULL, NULL, NULL),
  ('kids', 3, time '14:00', time '15:00', 8, '4–6 años', 4, 6),
  ('kids', 3, time '15:00', time '16:00', 6, '6–8 años', 6, 8),
  ('kids', 3, time '15:00', time '16:00', 6, '8–10 años', 8, 10),
  ('kids', 3, time '16:00', time '17:30', 6, '11+ A', 11, NULL),
  ('kids', 3, time '16:00', time '17:30', 6, '11+ B', 11, NULL),
  ('kids', 1, time '16:00', time '17:00', 6, '60 min', NULL, NULL),
  ('kids', 1, time '16:00', time '17:30', 6, '90 min', NULL, NULL),
  ('kids', 2, time '16:00', time '17:00', 6, '60 min', NULL, NULL),
  ('kids', 2, time '16:00', time '17:30', 6, '90 min', NULL, NULL),
  ('kids', 4, time '16:00', time '17:00', 6, '60 min', NULL, NULL),
  ('kids', 4, time '16:00', time '17:30', 6, '90 min', NULL, NULL),
  ('kids', 5, time '16:00', time '17:00', 6, '60 min', NULL, NULL),
  ('kids', 5, time '16:00', time '17:30', 6, '90 min', NULL, NULL)
) AS s (program, weekday, start_time, end_time, capacity, label, min_age, max_age)
CROSS JOIN (SELECT id FROM public.locations WHERE name = 'Villmergen') AS l
WHERE NOT EXISTS (
  SELECT 1 FROM public.groups AS g
  WHERE g.is_active
    AND g.program = s.program
    AND g.location_id = l.id
    AND g.weekday = s.weekday
    AND g.start_time = s.start_time
    AND g.end_time = s.end_time
    AND coalesce(g.label, '') = coalesce(s.label, '')
);

-- 8. Public kids Groups -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_public_kids_groups(p_age integer DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  name text,
  weekday smallint,
  start_time time,
  end_time time,
  location text,
  min_age smallint,
  max_age smallint,
  is_full boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT g.id, g.name, g.weekday, g.start_time, g.end_time, l.name,
         g.min_age, g.max_age,
         (g.capacity IS NOT NULL AND public.group_places_taken(g.id) >= g.capacity)
  FROM public.groups AS g
  JOIN public.locations AS l ON l.id = g.location_id
  WHERE g.is_active
    AND g.program = 'kids'
    AND (p_age IS NULL OR g.min_age IS NULL OR p_age >= g.min_age)
    AND (p_age IS NULL OR g.max_age IS NULL OR p_age <= g.max_age)
  ORDER BY (g.weekday + 6) % 7, g.start_time, g.name;
$$;

REVOKE EXECUTE ON FUNCTION public.list_public_kids_groups(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_kids_groups(integer) TO anon, authenticated, service_role;
