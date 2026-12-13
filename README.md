# SpaceBook - Room & Facility Reservation System
React + Vite, Supabase (PostgreSQL, Auth, RLS), Netlify.

## Run locally
1. Supabase SQL Editor: run all of `supabase/schema.sql`.
2. Copy `.env.example` to `.env.local` and add your Project URL + publishable key.
3. `npm install`, then `npm run dev` -> http://localhost:5173
4. Sign up, then make yourself admin: `UPDATE public.profiles SET role='admin' WHERE email='you@example.com';`

## Tables
profiles, buildings, amenities, facilities, facility_amenities (M:N junction), reservations.
Double-booking is prevented by the `no_double_booking` exclusion constraint.

## Deploy
Push to GitHub, then deploy (see "Deploy on Netlify" below).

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

## For the final project requirements
- **Database (8 tables, 3NF):** profiles, buildings, floors, equipment_types, facilities, facility_equipment (M:N junction), maintenance_issues, reservations. ERD: `docs/ERD_CrowsFoot_300dpi.png`. Architecture: `docs/Architecture.png`.
- **Security:** RLS on every table (SELECT/INSERT/UPDATE/DELETE policies in `supabase/schema.sql`); admin pages are also guarded in the UI.
- **Live URL:** https://YOUR-APP.netlify.app  (add after deploying)
- **Test accounts:** create one admin and one user, then list them in the documentation (Appendix C).

## Deploy on Netlify
1. Push the project to GitHub.
2. In Netlify: **Add new site > Import an existing project**, pick the GitHub repo. Build command `npm run build`, publish directory `dist` (already set in `netlify.toml`).
3. **Site configuration > Environment variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (use the anon key only, never the service_role key). Add them BEFORE the build, then trigger a new deploy.
4. `netlify.toml` and `public/_redirects` make refreshing pages such as /dashboard work (no 404).
5. In Supabase: **Authentication > URL Configuration**: set Site URL to `https://YOUR-APP.netlify.app` and add `https://YOUR-APP.netlify.app/**` to Redirect URLs.
(`vercel.json` is kept so the same project also deploys on Vercel if your instructor requires it.)

## Weekly Live Schedule, notifications and in-app messages
- **Live Schedule is now the home page** (`/`). Explore Rooms moved to `/rooms`. Settings > Default landing page can switch it back.
- **Week view** (default): rooms x Monday-to-Sunday, one bar per day (7 AM-9 PM): green free, orange pending, red booked, dark green yours; past days are greyed. Click a day to open its hour-by-hour timeline (**Day** view) and book. Use the arrows and "This week" to change week.
- **No browser pop-ups**: success/error messages are toast cards (top-right, close by themselves) and deletes use an in-page confirm dialog (`src/components/UI.jsx`).
- **Notifications bell** (`src/components/Notifications.jsx`): shows reservation approvals/rejections, repair updates on issues you reported and, for admins, requests waiting for approval and open maintenance issues. "Read" status is remembered in the browser.

## Troubleshooting
- **"Could not find a relationship between 'facilities' and 'buildings' in the schema cache"** (rooms/buildings/Maintenance will not load): run `supabase/fix_buildings_link.sql` once in the Supabase SQL Editor. It adds the missing link without deleting any data. New installs get it automatically from `schema.sql`.
