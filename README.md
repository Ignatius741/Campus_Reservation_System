# CampusSpace (SpaceBook) — Room & Facility Reservation System

A full-stack campus room reservation and equipment maintenance portal built with **React 18 + Vite**, **Supabase** (PostgreSQL, Auth, Row Level Security), and deployed on **Netlify**.

- **Live Application:** https://campus-space1.netlify.app
- **Repository:** https://github.com/Ignatius741/Campus_Reservation_System

## Tech Stack
- **Frontend:** React 18, Vite 5, React Router 6, custom responsive CSS design system (light/dark/system themes)
- **Backend & Database:** Supabase PostgreSQL, Supabase Auth, PostgREST API, Row Level Security (RLS), triggers, views, and `btree_gist` exclusion constraints
- **Hosting:** Netlify (`netlify.toml` and `public/_redirects` for SPA routing)

## Database & ERD Summary (9 Normalized 3NF Tables)
1. `profiles` — User accounts linked 1:1 to `auth.users` with `role` (`admin` / `user`)
2. `buildings` — Campus buildings
3. `floors` — Normalized floors per building (`building_id` -> `buildings.id`, `sort_order`)
4. `amenities` — Room amenity catalog (`Air Conditioning`, `Wi-Fi`, `Projector`, `Whiteboard`, `Sound System`)
5. `facilities` — Bookable rooms linked to `floors(id)` (`ON DELETE RESTRICT`)
6. `facility_amenities` — **M:N junction table** (`facilities` <-> `amenities`, composite PK)
7. `facility_equipment` — Room equipment condition tracking (`working`, `needs_repair`, `broken`, `missing`)
8. `maintenance_issues` — User-reported and auto-created equipment repair tickets
9. `reservations` — Bookings protected by `no_double_booking` (`EXCLUDE USING gist`) and the `check_reservation` validation trigger

### Advanced SQL Objects
- **Triggers:** `on_auth_user_created` (`handle_new_user`), `check_reservation` (`validate_reservation`)
- **Views:** `dashboard_summary` (`security_invoker = true`), `top_facilities`, `facility_bookings`
- **Security:** `ENABLE ROW LEVEL SECURITY` on all 9 tables with role/ownership policies and `is_admin()`

## Core Features
- **Authentication & RBAC:** Sign up, login, logout, session persistence, and role verification for `admin` and `user` accounts, including route protection on `/dashboard`.
- **Explore Rooms (`/`):** Browse rooms grouped by building and floor, search by name, filter by seats and room type, view amenities and equipment condition, reserve rooms, and (for admins) manage buildings, floors, rooms, amenities, and equipment.
- **Live Schedule (`/schedule`):** Hour-by-hour availability timeline with filters for date, time window, building, room type, capacity, working equipment, and current availability.
- **My Bookings / Requests (`/reservations`):** Supabase-backed search/status filtering, reservation cancellation, deletion of eligible bookings, and admin approval/rejection.
- **Maintenance (`/maintenance`):** Report equipment issues, filter by building/floor/status, and (for admins) track repairs (`open` -> `in_progress` -> `fixed`), delete, or clear fixed issues.
- **Admin Dashboard (`/dashboard`):** Real-time KPI cards, top 5 booked rooms chart, and upcoming approved bookings.
- **Settings (`/settings`):** Update profile name and avatar photo, send password reset email, switch themes, and configure default landing page and time format.

## Run Locally
1. In the Supabase SQL Editor, run all of `supabase/schema.sql`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
4. Sign up in the app, then promote your admin account in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'you@example.com';
   ```

## Deploy to Netlify
1. Push the project folder (not a `.zip` file) to GitHub, ensuring `.gitignore` excludes `node_modules` and `.env*`.
2. Connect the GitHub repository in Netlify (`npm run build`, publish directory `dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify Environment Variables.
4. In Supabase **Authentication -> URL Configuration**, set **Site URL** to `https://campus-space1.netlify.app` and add `https://campus-space1.netlify.app/**` to **Redirect URLs**.
