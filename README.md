# Nozzle Motion — 3D printing service platform

Next.js 16 (App Router, Cache Components) single app: public landing page, client platform (signup, file uploads, job tracking, chat), and admin dashboard (order queue, quotes, inbox).

## Run locally

```bash
npm install
npm run seed   # creates the admin account (see below)
npm run dev
```

Open http://localhost:3000. Data lives in Neon Postgres (`DATABASE_URL` in `.env.local`); uploads are local files in `uploads/` unless Vercel Blob is configured.

Admin account: `npm run seed` creates it from `NM_ADMIN_EMAIL` / `NM_ADMIN_PASSWORD` in your `.env.local` — **use a password you haven't used anywhere else**, since this repository is public.

```bash
NM_ADMIN_EMAIL=you@example.com NM_ADMIN_PASSWORD='strong-pass' npm run seed
```

## How it works

- **Auth** — email + password (bcrypt), JWT in an httpOnly cookie (`AUTH_SECRET`). `src/proxy.ts` guards `/dashboard/*` (any user) and `/admin/*` (admin only).
- **Uploads** — STL/3MF/OBJ/STEP/GCODE, 200 MB/file. Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, local disk otherwise. Downloads go through `/api/files/[id]` with per-order access checks.
- **Chat** — one thread per job (`order:<id>`) plus `general:<userId>`. Writes hit `/api/chat/[thread]`; live updates stream over SSE (`/api/chat-events/[thread]`) with automatic 5 s polling fallback if the stream drops.
- **Instant quote** — `/quote` (public) and `/dashboard/new` share one configurator: the STL/OBJ is parsed in the browser, measured against the build plate, and priced live. The part sits in a CAD viewport — drag the gizmo to move / rotate / scale it (T, R, S, Esc), snap to a mm and degree step, seven standard views (1–7), orthographic camera (O), zoom to fit (F), pan with shift- or right-drag, undo/redo (Ctrl+Z / Ctrl+Shift+Z), plus numeric read-back in the pose fields. What you see is what you're quoted: the drawing and the measurement run the same transform math (`src/lib/stl.ts`), and the part is re-seated on the bed after every rotation. Rates, materials, colours and the printer all live in one editable table at the top of `src/lib/pricing.ts` — change numbers there, nothing is hardcoded in the UI. The submitted estimate is stored in `orders.config` and the server recomputes it (`src/lib/quote-draft.ts` refuses non-sane inputs), so a tampered client price is ignored. `npm run check:quote` re-runs the mesh + pricing math.
- **3D file view on job pages** — every STL/OBJ row on `/admin/orders/[id]` and `/dashboard/orders/[id]` has **View in 3D**: the stored bytes come back through `/api/files/[id]` (per-order access check) and render read-only in the customer's colour, at the exact plate position they left it. The admin inbox (`/admin/inbox`) puts the same file strip — name, size, Download, View in 3D — above the chat for the selected job. Jobs filed before the pose existed render with a caption saying so.
- **DB** — Postgres on Neon, through `postgres.js`. `DATABASE_URL` is the pooled endpoint; the schema in `src/lib/db.ts` auto-creates on first request. The old SQLite dev data is copied in with `npm run db:copy`.

## Deploy to Vercel

1. Create a Blob store (Storage tab) → `BLOB_READ_WRITE_TOKEN`.
2. Create a Neon project → `DATABASE_URL` (use the pooled endpoint).
3. Set `AUTH_SECRET` (`openssl rand -hex 32`).
4. Seed the admin against Neon: set `NM_ADMIN_EMAIL` / `NM_ADMIN_PASSWORD` in the Vercel environment and run `npm run seed` once locally with `--env-file` pointed at your production env, or sign up once and promote the row with `UPDATE users SET role = 'admin' WHERE email = 'you@example.com';`.

Note: SSE streams don't survive Vercel's serverless function timeouts well — the chat already falls back to 5-second polling, so it stays functional. A small VPS with `npm run build && npm start` gives true instant delivery if that matters.

## Test accounts in the Neon database

- `admin@nozzle-motion.dev` — admin (password in your `.env.local`)
- `client@test.dev` — has job #1 with an uploaded STL, quote, and a chat thread
- `nm-configurator-test-2026@example.com` (user 6) — two verification jobs, with a weak throwaway password. Job **#8** carries a full CAD pose (scale 120 %, rotated 90°, parked at X −110 and lifted 40 mm off the bed), so it exercises the placement warnings and the 3D file view. Job **#6** predates the pose fields, so it exercises the "came in without a saved configurator pose" fallback. Delete both when you no longer need the demo:

```sql
DELETE FROM messages WHERE thread_key IN ('order:6','order:8') OR thread_key = 'general:6';
DELETE FROM files WHERE order_id IN (6, 8);
DELETE FROM orders WHERE id IN (6, 8);
DELETE FROM users WHERE id = 6;
```
