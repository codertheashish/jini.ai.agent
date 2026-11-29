# JINI AI website (website-only repo)

Next.js 15. No database, no analytics, no payments. Never put the Jini desktop app code in this repo.

## Run locally
    npm install && npm run dev

## Admin setup (Vercel > Settings > Environment Variables)
See `.env.example`. Create the password hash with `npm run hash -- "your long password"`.
GitHub token: fine-grained, this repo only, Contents read/write. Admin is at `/admin`.
Every admin change is a Git commit; Vercel redeploys automatically (about a minute).

## Edit manually
`content/site.json`: download URLs (`downloads`). Social links: `CREATOR` in `lib/content.js`.

## Accounts
Google redirect URI: `https://jini-ai-agent.vercel.app/api/auth/google/callback`. Email sign-up needs the free Upstash Redis variables; Google sign-in works without it.
Admin: open `/admin` directly (not linked on the site). Set the password with `npm run hash -- "your password"` and paste the output into `ADMIN_PASSWORD_HASH`.

## Adding the Windows installer
Put your GitHub release URL in `content/site.json` under `downloads.windows` (use a public repo or a public releases-only repo). Commit; Vercel redeploys.
Business details (legal name, address, phone, GST, support hours) go in `content/site.json` under `business`; empty fields are hidden.

## Admin panel (tabs)
Dashboard, Users (search, filters, pagination, activate/deactivate, password reset), Login monitor, Sections (add/edit/enable/disable/reorder/delete), Devices and trials, Content, Activity log, Google Sheets.
Admin APIs are protected on the server (admin session + same-origin + confirmation flags). Google Sheets is optional; if Google fails, logins still work and rows wait for a retry.

## Local admin tests
Start `npm run mock:redis`, then the site with `SESSION_SECRET`, `UPSTASH_REDIS_REST_URL=http://127.0.0.1:7799`, `UPSTASH_REDIS_REST_TOKEN=test`, `ADMIN_PASSWORD_HASH` (hash of `test-admin-pass-123`), `GOOGLE_*` pointing at the fake Google on port 7798 (`GOOGLE_TOKEN_URL=http://127.0.0.1:7798/token`, `GOOGLE_SHEETS_BASE=http://127.0.0.1:7798/v4/spreadsheets`), then `npm run test:admin`.

## Google Sheets tabs
`Logins` and `Events` grow as things happen. `Free Trial`, `Monthly`, `Yearly`, `Lifetime` (and `Plan not set` for old subscriptions) are rewritten from live records after each activation or subscription change, or with "Refresh plan sheets". When activating a subscription in "Devices and trials", choose the plan first.
