# Debtbook

Personal debt book for money you owe and money you’re owed. Works as an installable PWA — data stays on the phone.

Live app: [https://biswajit82232.github.io/debtbook/](https://biswajit82232.github.io/debtbook/)

## Use it

1. Open the site on your phone (HTTPS).
2. **Android / Chrome:** tap **Install** or the browser install icon.
3. **iPhone:** Share → **Add to Home Screen**.
4. Use it offline after the first visit.

Settings (gear) has export/import, currency, an optional PIN, hide settled, and overdue alerts. Tap a history row to edit it. Tap a name to rename.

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
