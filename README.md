# Debtbook

Personal debt book for money you owe and money you’re owed. Works as an installable PWA. The phone keeps a copy, and a signed-in book syncs through Supabase.

Live app: [https://biswajit82232.github.io/debtbook/](https://biswajit82232.github.io/debtbook/)

## Use it

1. Open the site on your phone (HTTPS).
2. **Android / Chrome:** tap **Install** or the browser install icon.
3. **iPhone:** Share → **Add to Home Screen**.
4. Use it offline after the first visit.

Settings (gear) has cloud sync, export/import, currency, an optional PIN, hide settled, and overdue alerts. Tap a history row to edit it. Tap a name to rename.

Sign in with the same email on each phone. Edits made offline merge the next time the app is online: newer changes win, and a delete stays deleted. Import backup and Start fresh replace the cloud book for that account.

## Cloud sync (Vercel + Supabase)

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor.
2. In Supabase → Authentication → URL configuration, set the site URL to the Vercel address and add that address under redirect URLs.
3. In Vercel, import this repo. The project includes `vercel.json`. Set:
   - `VITE_SUPABASE_URL` — Project URL
   - `VITE_SUPABASE_ANON_KEY` — anon public key
4. Redeploy. Do not add the service role key. The anon key is public; row level security limits each person to their own book.

Copy [`.env.example`](.env.example) to `.env` for local `npm run dev`. Without those variables the app stays on-device only.

## Local

```bash
npm install
npm run dev
```

```bash
npm test
npm run lint
npm run build
npm run preview
```

Production GitHub Pages is deployed from `dist` with `BASE_PATH=/debtbook/`. In the repo: **Settings → Pages → Source → GitHub Actions**.
