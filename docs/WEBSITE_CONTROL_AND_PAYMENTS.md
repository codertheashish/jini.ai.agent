# JINI AI: Website control, dynamic pricing, Razorpay and persistent login

This document covers what was added, every environment variable, how to deploy on Vercel, and how to test Razorpay in Test Mode.
Payments are **OFF by default**. Nothing can be charged until you deliberately turn on all three switches (see "Safety switches").

## What the Admin Panel controls now

| Admin tab | Controls | Goes live |
|---|---|---|
| **Website** | All editable text and button labels (about 150 fields on the home page, What is Jini, Plans, Downloads, Tutorials, header and footer), navigation links, footer links, the text of legal and help pages, announcement bar, installer download links, media upload | Draft, then Preview (private), then **Publish**: live instantly, no redeploy |
| **Plans and pricing** | Monthly, Yearly, Lifetime: price, description, features, Coming Soon or Available, plan ON/OFF, Subscribe-button visibility, payments master switch | Saved plan changes are live instantly |
| **Payments** | Subscribers, payment history, refunds, cancellations, Razorpay Plan sync, recent webhook events | n/a |
| **Sections** (existing) | Homepage section order and visibility; custom sections can now include an image and a YouTube video | Instant (not part of draft/preview) |
| Content, Users, Devices and trials, Login monitor, Activity log, Google Sheets (existing) | unchanged | unchanged |

Defaults are your existing text. Editing is stored as *overrides* in Redis; "Reset to original" removes an override. Nothing in your code, `content/site.json` or `public/` is overwritten by the Admin Panel. The first time you save, a backup of the original content is stored in Redis, and every publish keeps the previous live version (last 30). **Website → Backups and history → Download full backup** gives you a JSON file.

## Persistent login
* Sessions are random ids stored in Redis (no expiry). The cookie lasts about 10 years and renews on use. Users stay signed in after closing the browser. Only an explicit **Sign out** ends a session.
* Admin → Users: **Deactivate**, **Reset password** and the new `revoke_sessions` action end every session of that account on all devices. Re-activating an account does not bring old sessions back.
* Existing 30-day cookies keep working and are upgraded automatically, so nobody is logged out by the update.
* Admin login is unchanged (8-hour session).

## Safety switches for payments
Customers can pay only if **all three** are true:
1. `PAYMENTS_ENABLED=true` in Vercel environment variables
2. **Admin → Plans and pricing → Activate payments** is ON (live mode additionally requires typing `ENABLE LIVE PAYMENTS`)
3. Razorpay keys are set, and their type matches `RAZORPAY_MODE` (a `rzp_live_` key in test mode, or the reverse, is refused)

The Admin screen shows which of these is blocking. Setting `PAYMENTS_ENABLED=false` instantly stops new payments; existing customers' renewals, refunds and cancellations keep working through the webhook.

## Environment variables

Set in Vercel → Project → Settings → Environment Variables. Never commit real values. Existing variables are unchanged.

| Variable | Needed for | Notes |
|---|---|---|
| `ADMIN_PASSWORD_HASH` | Admin login (existing) | `npm run hash -- "your password"` |
| `SESSION_SECRET` | Sessions, device tokens (existing) | random, 32+ characters. **Do not change it casually: it invalidates device tokens and old cookies** |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Everything dynamic (existing) | `KV_REST_API_URL` / `KV_REST_API_TOKEN` also work |
| `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH` | Screenshots, tutorials, media upload (existing) | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google login (existing) | |
| `DEVICE_PEPPER` | Device id hashing (existing) | |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_SHEET_ID` | Sheets logging (existing, optional) | |
| `PAYMENTS_ENABLED` | **New use.** Master server switch | keep `false` until you finish Test Mode testing |
| `RAZORPAY_MODE` | **New use.** `test` or `live` | default `test` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | **New use.** Razorpay API | test keys start `rzp_test_`, live keys `rzp_live_` |
| `RAZORPAY_WEBHOOK_SECRET` | **New use.** Webhook verification | the secret you type in the Razorpay webhook form |
| `CRON_SECRET` | **New.** Daily expiry job | any random 32+ character string; Vercel sends it as a Bearer token |

`RAZORPAY_API_BASE` exists only for the local test mock and is ignored in live mode. Do not set it on Vercel.

### Added later: email codes, tutorials and automatic activation
| Variable | Needed for | Notes |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` | **Required for email sign-up, sign-in and forgot password** | create a Resend account, verify your sending domain, `EMAIL_FROM="JINI AI <no-reply@yourdomain.com>"`. **Until these are set, email/password sign-in and sign-up are refused (Google sign-in keeps working)** |
| `OTP_COOLDOWN_SECONDS`, `OTP_HOURLY_LIMIT`, `OTP_IP_HOURLY_LIMIT`, `BCRYPT_COST` | optional tuning | defaults 60, 6, 30, 12 |
| `ACTIVATION_TOKEN_DAYS` | optional | default 14 |
| `LEGACY_MANUAL_ACTIVATION` | optional | `1` forces the old manual code screen on |
`MAIL_MODE`, `MAIL_API_BASE` and `DOWNLOAD_TEST_MODE` are test-only: never set them on Vercel.

* **Admin → Tutorials:** add, edit, delete, categorise, publish/unpublish YouTube tutorials with optional thumbnails. Only published tutorials appear on /tutorials, instantly. Existing tutorials from the old list can be imported.
* **Email codes:** every email sign-in sends a fresh 6-digit code (10 minutes, single use, 5 tries, resend cooldown and rate limits). Existing accounts verify themselves the first time they sign in. Passwords are bcrypt; older scrypt hashes are upgraded at the next sign-in.
* **Automatic activation:** see `docs/DESKTOP_AUTO_ACTIVATION.md`. **Deploy order matters:** release the updated desktop app first, or switch *Admin → Activations → Allow the old manual activation code* ON while older app versions are in use.

## Deploy on Vercel
1. **Back up first.** Keep your original ZIP. In Admin, download the full backup (Website → Backups and history). Make sure your Git repository is committed.
2. **Copy only the files in `JINI_FINAL_CHANGES.zip` into your repository** (same paths). Do **not** replace `content/` or `public/`: your live `content/site.json` and uploaded screenshots may be newer than the ZIP you gave me. The package contains none of them.
3. Run `npm install` only if you want to run the tests locally. No dependencies were added.
4. In Vercel add `CRON_SECRET` (and leave `PAYMENTS_ENABLED=false`).
5. Commit and push. Vercel redeploys. `vercel.json` registers the daily cron `/api/cron/subscriptions` (runs on Production deployments; the free plan allows one run a day).
6. Check: the site looks the same, `/plans` shows three Coming Soon plans, Admin → Website and Plans tabs load, log in and out and reopen the browser to confirm you stay signed in.
7. Try a harmless Website edit: change a heading, Save draft, Preview, Publish, reload the live site, then Reset to original and Publish again.

## Razorpay Test Mode checklist
1. Razorpay Dashboard → switch to **Test Mode** → Account & Settings → API keys → generate test keys.
2. Dashboard → Webhooks → add `https://YOUR-DOMAIN/api/pay/webhook`, choose a secret, and tick: `payment.captured`, `payment.failed`, `order.paid`, `subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.paused`, `subscription.resumed`, `refund.created`, `refund.processed`.
3. Vercel: set `RAZORPAY_MODE=test`, the three Razorpay variables, and `PAYMENTS_ENABLED=true`. Redeploy.
4. Admin → Plans and pricing: set a price, status **Available**, plan ON, Save. Click **Activate payments**. Admin → Payments should say "Customers can pay: YES" and "Mode: Test".
5. In a private window sign up as a customer and buy each plan with Razorpay's test card or UPI details from their documentation. Confirm in the Razorpay dashboard and in Admin → Payments, and that My profile shows the subscription.
6. Change the Monthly price in Admin. Confirm a new Razorpay Plan appears, a second test customer is charged the new price, and the first customer's plan is unchanged.
7. Test: refund (Admin → Payments), cancel at period end (My profile), cancel now (Admin).
8. Check Admin → Payments → "Recent webhook events" shows events arriving. Razorpay's dashboard also lists webhook delivery attempts.
9. Set `PAYMENTS_ENABLED=false` again until you decide to go live.

## Going live (only when you are ready)
Generate live keys, create a **live** webhook with a new secret, set `RAZORPAY_MODE=live`, the live keys and webhook secret, set `PAYMENTS_ENABLED=true`, redeploy, then in Admin click Activate payments and type `ENABLE LIVE PAYMENTS`. Make one small real purchase yourself and refund it. Plans created in Test Mode are not reused in live mode; live Razorpay Plans are created automatically on first purchase or via **Sync Razorpay Plans**.

## Rollback
* Content: Website → Backups and history → load a previous version (or the original) into the draft, then Publish.
* Payments: set `PAYMENTS_ENABLED=false` (instant stop) or click Deactivate payments in Admin.
* Code: Vercel → Deployments → promote the previous deployment, or revert your Git commit.

## Known limits
* Customers with an active plan cannot buy a second one; upgrading from Monthly to Yearly is not automated.
* Recurring subscriptions are created for 10 years (Monthly: 120 cycles, Yearly: 10 cycles).
* Images uploaded through Admin are committed to GitHub and appear after the automatic redeploy (about a minute). Screenshots and tutorials keep the existing GitHub flow.
* GST invoices and customer emails beyond Razorpay's own notifications are not included.
* A subscription granted manually in Admin → Devices is never changed by the payment system; end a Razorpay subscription from Admin → Payments.

## Tests
`npm run test:session`, `test:cms`, `test:plans`, `test:pay`, `test:google` (plus your existing `test:trial`, `test:admin`) run against a local mock Redis, a mock Razorpay API and a mocked Google. See the scripts for the required environment. They never contact Razorpay, Google or any real service.
