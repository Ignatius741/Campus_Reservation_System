-- Run this ONCE in the Supabase SQL Editor if you already ran schema.sql and see:
--   "Could not find a relationship between 'facilities' and 'buildings' in the schema cache"
-- It keeps all your rooms, buildings and reservations (nothing is deleted).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'facilities_building_id_fkey') THEN
    ALTER TABLE public.facilities
      ADD CONSTRAINT facilities_building_id_fkey FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE RESTRICT;
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
