-- CampusSpace: Room & Facility Reservation System (IT BLDG). Run this whole file in the Supabase SQL Editor.
-- (Safe to re-run: it rebuilds the room tables while keeping your profiles/admin account.)
CREATE EXTENSION IF NOT EXISTS btree_gist;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP VIEW IF EXISTS public.dashboard_summary, public.top_facilities, public.facility_bookings;
DROP TABLE IF EXISTS public.maintenance_issues, public.facility_equipment, public.maintenance_logs, public.borrow_items, public.borrow_requests, public.reservations,
  public.facility_amenities, public.amenities, public.facilities, public.floors, public.buildings, public.equipment, public.categories CASCADE;
DROP FUNCTION IF EXISTS public.adjust_stock() CASCADE;

-- ========== TABLES (3NF — 9 Normalized Tables) ==========
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;  -- profile picture (small image stored as text)

CREATE TABLE public.buildings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT UNIQUE NOT NULL);

-- Normalized floors table (1NF/3NF: removes repeating TEXT[] array from buildings)
CREATE TABLE public.floors (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  building_id BIGINT NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 1 CHECK (sort_order > 0),
  UNIQUE (building_id, name));

CREATE TABLE public.amenities (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT UNIQUE NOT NULL);

CREATE TABLE public.facilities (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  floor_id BIGINT NOT NULL REFERENCES public.floors(id) ON DELETE RESTRICT,
  name TEXT NOT NULL, type TEXT NOT NULL, description TEXT,
  capacity INT NOT NULL CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (floor_id, name));

-- M:N junction: facilities <-> amenities
CREATE TABLE public.facility_amenities (
  facility_id BIGINT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  amenity_id BIGINT NOT NULL REFERENCES public.amenities(id) ON DELETE CASCADE,
  is_on BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (facility_id, amenity_id));

-- Equipment inside each room and its condition (AC, chairs, tiles, lights, projector...)
CREATE TABLE public.facility_equipment (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  facility_id BIGINT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  name TEXT NOT NULL, note TEXT,
  condition TEXT NOT NULL DEFAULT 'working' CHECK (condition IN ('working','needs_repair','broken','missing')),
  UNIQUE (facility_id, name));

-- Maintenance requests: anyone can report, admins track them until fixed
CREATE TABLE public.maintenance_issues (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  facility_id BIGINT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  item TEXT NOT NULL, problem TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','fixed')),
  reported_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), fixed_at TIMESTAMPTZ);

CREATE TABLE public.reservations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  facility_id BIGINT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL, end_time TIMESTAMPTZ NOT NULL,
  purpose TEXT NOT NULL, attendees INT NOT NULL CHECK (attendees > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  -- No two active reservations may overlap on the same facility (enforced by the database itself)
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    facility_id WITH =, tstzrange(start_time, end_time) WITH &&) WHERE (status IN ('pending','approved')));

-- ========== FUNCTIONS & TRIGGERS ==========
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name','New User'), NEW.email, 'user')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$ LANGUAGE plpgsql SECURITY DEFINER;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Reject reservations for closed/maintenance rooms or more people than the room holds
CREATE OR REPLACE FUNCTION public.validate_reservation() RETURNS TRIGGER AS $$
DECLARE f public.facilities;
BEGIN
  SELECT * INTO f FROM public.facilities WHERE id = NEW.facility_id;
  IF f.status <> 'active' THEN RAISE EXCEPTION 'This facility is not available for booking (%).', f.status; END IF;
  IF NEW.attendees > f.capacity THEN RAISE EXCEPTION 'Attendees exceed room capacity (%).', f.capacity; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER check_reservation BEFORE INSERT ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.validate_reservation();

-- ========== VIEWS ==========
CREATE VIEW public.dashboard_summary WITH (security_invoker = true) AS
  SELECT 'pending' AS metric, COUNT(*) AS total FROM public.reservations WHERE status = 'pending'
  UNION ALL SELECT 'upcoming', COUNT(*) FROM public.reservations WHERE status = 'approved' AND start_time >= NOW()
  UNION ALL SELECT 'today', COUNT(*) FROM public.reservations WHERE status = 'approved' AND start_time::date = CURRENT_DATE
  UNION ALL SELECT 'facilities', COUNT(*) FROM public.facilities WHERE status = 'active';

CREATE VIEW public.top_facilities AS
  SELECT f.id, f.name || ' (' || fl.name || ')' AS name, COUNT(r.id) AS bookings
  FROM public.facilities f
  JOIN public.floors fl ON fl.id = f.floor_id
  LEFT JOIN public.reservations r ON r.facility_id = f.id AND r.status = 'approved'
  GROUP BY f.id, f.name, fl.name
  ORDER BY bookings DESC, f.name LIMIT 5;

-- Public availability (times only, no names or purposes) so everyone can see what is taken
CREATE VIEW public.facility_bookings AS
  SELECT id, facility_id, start_time, end_time, status FROM public.reservations WHERE status IN ('pending','approved');

-- ========== GRANTS ==========
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.dashboard_summary, public.top_facilities, public.facility_bookings TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- ========== ROW LEVEL SECURITY ==========
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_issues ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles read own or admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles admin update" ON public.profiles;
DROP POLICY IF EXISTS "profiles update own" ON public.profiles;
CREATE POLICY "profiles read own or admin" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles admin update" ON public.profiles FOR UPDATE TO authenticated USING (public.is_admin());
-- Users can edit their own name and picture, but never their own role
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()));

-- Reference tables: everyone reads, only admins write
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['buildings','floors','amenities','facilities','facility_amenities','facility_equipment'] LOOP
    EXECUTE format('CREATE POLICY "%1$s read" ON public.%1$s FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "%1$s admin insert" ON public.%1$s FOR INSERT TO authenticated WITH CHECK (public.is_admin())', t);
    EXECUTE format('CREATE POLICY "%1$s admin update" ON public.%1$s FOR UPDATE TO authenticated USING (public.is_admin())', t);
    EXECUTE format('CREATE POLICY "%1$s admin delete" ON public.%1$s FOR DELETE TO authenticated USING (public.is_admin())', t);
  END LOOP;
END $$;

CREATE POLICY "issues read" ON public.maintenance_issues FOR SELECT TO authenticated USING (true);
CREATE POLICY "issues report" ON public.maintenance_issues FOR INSERT TO authenticated WITH CHECK (reported_by = auth.uid() OR public.is_admin());
CREATE POLICY "issues admin update" ON public.maintenance_issues FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "issues admin delete" ON public.maintenance_issues FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "reservations read own or admin" ON public.reservations FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "reservations insert" ON public.reservations FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id AND status = 'pending') OR public.is_admin());
CREATE POLICY "reservations admin update" ON public.reservations FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "reservations user cancel own" ON public.reservations FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND status = 'cancelled');
-- Users may delete their own mistaken reservations (not ones that already took place)
CREATE POLICY "reservations user delete own" ON public.reservations FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND (status <> 'approved' OR start_time > NOW()));
CREATE POLICY "reservations admin delete" ON public.reservations FOR DELETE TO authenticated USING (public.is_admin());

-- ========== SEED DATA ==========
-- IT BLDG (2 normalized floors, 9 rooms, amenities M:N mapping, and 5 equipment items per room).
INSERT INTO public.buildings (name) VALUES ('IT BLDG');
INSERT INTO public.floors (building_id, name, sort_order) VALUES
  (1, 'Second Floor', 1),
  (1, 'First Floor', 2);

INSERT INTO public.facilities (floor_id, name, type, capacity) VALUES
  (1, 'Com Lab 1', 'Computer Lab', 60), (1, 'Com Lab 2', 'Computer Lab', 60),
  (1, 'ICT Room 1', 'ICT Room', 60), (1, 'ICT Room 2', 'ICT Room', 60),
  (2, 'Math Lab', 'Math Lab', 60), (2, 'Multimedia Lab', 'Multimedia Lab', 60),
  (2, 'Com Lab 1', 'Computer Lab', 60), (2, 'Com Lab 2', 'Computer Lab', 60),
  (2, 'Com Lab 3', 'Computer Lab', 60);

INSERT INTO public.amenities (name) VALUES
  ('Air Conditioning'), ('Wi-Fi'), ('Projector'), ('Whiteboard'), ('Sound System');

INSERT INTO public.facility_amenities (facility_id, amenity_id, is_on)
  SELECT f.id, a.id, true
  FROM public.facilities f
  CROSS JOIN public.amenities a
  WHERE a.name IN ('Air Conditioning', 'Wi-Fi', 'Projector', 'Whiteboard')
     OR (f.type = 'Multimedia Lab' AND a.name = 'Sound System');

INSERT INTO public.facility_equipment (facility_id, name, note)
  SELECT f.id, e.name, e.note FROM public.facilities f
  CROSS JOIN (VALUES ('Air conditioning', NULL), ('Chairs', '60 / 60'), ('Floor tiles', 'Complete'), ('Lights', NULL), ('Projector', NULL)) AS e(name, note);

-- Make yourself admin (use your email):
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
