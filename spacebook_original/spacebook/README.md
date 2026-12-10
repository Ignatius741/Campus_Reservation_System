# SpaceBook - Room & Facility Reservation System
React + Vite, Supabase (PostgreSQL, Auth, RLS), Vercel.

## Run locally
1. Supabase SQL Editor: run all of `supabase/schema.sql`.
2. Copy `.env.example` to `.env.local` and add your Project URL + publishable key.
3. `npm install`, then `npm run dev` -> http://localhost:5173
4. Sign up, then make yourself admin: `UPDATE public.profiles SET role='admin' WHERE email='you@example.com';`

## Tables
profiles, buildings, amenities, facilities, facility_amenities (M:N junction), reservations.
Double-booking is prevented by the `no_double_booking` exclusion constraint.

## Deploy
Push to GitHub, import in Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Design (CampusSpace)
The UI follows the CampusSpace Figma design: warm cream + forest green, Plus Jakarta Sans, light/dark themes (Settings or the moon icon).
Pages: Explore Rooms (`/`), Live Schedule (`/schedule`), My Bookings / Requests (`/reservations`), Settings (`/settings`); admins also get Dashboard and Buildings.
Room and campus images are illustrated SVGs (`src/components/Scenes.jsx`, `Skyline.jsx`). To use real photos, swap them for `<img>` tags.

## IT BLDG setup (rooms, equipment, maintenance)
Run `supabase/schema.sql` again in the Supabase SQL Editor. It rebuilds the room tables with **IT BLDG (2 floors)** only:
- Second Floor: Com Lab 1, Com Lab 2, ICT Room 1, ICT Room 2
- First Floor: Math Lab, Multimedia Lab, Com Lab 1, Com Lab 2, Com Lab 3
Every room has 60 chairs and 5 equipment items (Air conditioning, Chairs, Floor tiles, Lights, Projector). NOTE: re-running resets rooms and reservations (user accounts are kept).

- **Explore Rooms**: each card lists the room's equipment and condition. Admins get a pencil button to edit the room, its chairs, status and each equipment item's condition (Working / Needs repair / Broken / Missing).
- **Maintenance** (header tab): everyone can see issues and report one; admins can Start repair, Mark fixed or Reopen. Setting an equipment item to anything other than Working in Edit Room creates an issue automatically; marking it fixed (or setting it back to Working) closes it.
- **Settings** is opened from the profile picture menu (top right), together with Log out.

## Latest updates
- **Add building or room**: one dialog (Explore Rooms > "Add building or room"). Choose an existing building or create a new one with its own floors. Every building keeps its own rooms; use the BUILDING buttons (Explore Rooms, Maintenance) or the building dropdown (Live Schedule) to switch. Admins can rename/delete a building with "Edit building".
- **Edit** button on every room card (admins) now shows the word "Edit".
- **Maintenance**: admins can delete a fixed issue or "Clear fixed issues" for the selected building.
- **Reservations**: users can delete their own mistaken reservations (pending, cancelled, rejected, or approved ones that have not started). Admins can delete any.
- **Profile**: Settings lets you upload a profile photo (cropped to a small square) and change your name.
- The old "Buildings & amenities" page was removed; buildings are managed from Explore Rooms.
Run `supabase/schema.sql` again once to get the new database columns and rules (this resets rooms and reservations).
