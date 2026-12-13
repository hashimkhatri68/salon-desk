# SalonDesk by MHK Digital Solutions: salon & barber shop management (v1)

A phone and tablet app for small barber shops and salons. Barbers record services on their own phones,
the cashier takes payments and closes the day, and the owner watches sales and cash from anywhere in real time.

**Stack:** Expo (React Native, TypeScript, Expo Router) for iOS and Android phones and tablets, and **Supabase**
(Postgres, Auth, Row Level Security, Realtime, Edge Functions) as the cloud backend.

Why this stack:
- One codebase for Android and iOS, phones and tablets, built in the cloud with EAS (no Mac needed for Android).
- Money needs a real relational database. Postgres gives transactions, constraints and SQL reports,
  and RLS enforces who can see what on the server, not just in the app.
- Supabase Realtime pushes every change to every device, so the owner's dashboard updates live.
- Supabase runs managed daily backups (point-in-time recovery on paid plans).

## What's in v1

| Area | What it does |
|---|---|
| Roles | **Owner** (everything), **Cashier** (all bills, payments, daily closing), **Barber** (own sales only). Enforced by Postgres RLS. |
| Sign in | Owner: email + password. Staff: shop code + username + 4 to 6 digit PIN (owner creates them). |
| Sales entry | Tap service tiles, multiple services per bill, quantity, discount (amount or %), note, pay now (cash/card/bank/wallet/other, with change calculator) or pay later. Transaction ID, reference number, date and time are automatic. |
| Services & pricing | Owner adds services and prices. Price changes never touch past sales (each line stores its price). Price 0 = ask each time. |
| Payments vs sales | Sales and money collected are tracked separately: part payments, unpaid bills, payments for older bills, refunds. |
| Owner dashboard | KPIs (sales, cash, card, digital, customers, transactions, average bill, unpaid), daily trend, this week vs last week, monthly, payment mix, sales by barber, latest bills. Today / week / month. |
| Employee performance | Customers, services, sales, average bill, daily and monthly charts, services breakdown per employee. |
| Daily closing | Automatic totals (transactions, gross, discounts, cancellations, refunds, net, cash/card/digital), opening float, expected vs counted cash, variance, notes, locked report, share as text. |
| Transaction history | Search by ref/service/note; filter by date, employee, service, payment method, status; CSV export. |
| Audit | Sales, payments, adjustments, closings and the audit log are **append-only** (database triggers reject UPDATE/DELETE for everyone). Corrections are refund / correction / cancel / move-to-employee records with a required reason. Owner sees the full audit trail. |
| No duplicates | Every sale and payment gets its UUID on the phone before sending; the server treats it as an idempotency key, so retries, double taps and offline re-sync never create duplicates. Reference numbers are sequential per shop. |
| Offline | Sales and payments are queued on the phone when offline and synced automatically (in order) when back online. Entries for a day that was already closed are kept and flagged as late. |
| Alerts | In-app owner alerts for refunds, cancellations, corrections, day closed, and cash variance above a threshold you set. |
| Tablet | Layouts switch to multi-column on tablets (service grid beside the bill, dashboard charts side by side). |

Built so these can be added later without redesign: customer database, appointments, loyalty, WhatsApp reminders,
products/inventory (another kind of `sale_items` line), multiple branches (add `branch_id` next to `business_id`),
SaaS subscriptions (every row is already scoped to a business), push notifications (read the `notifications` table).

## Set up (about 15 minutes)

1. **Create a Supabase project** at https://supabase.com (free tier is fine to start). Note the project URL and the anon/publishable key from Project Settings > API.
2. **Apply the database and deploy the staff function** with the Supabase CLI:
   ```bash
   npm install
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF
   npx supabase db push                       # applies supabase/migrations
   npx supabase functions deploy staff-admin  # owner creates staff logins through this
   ```
   In the dashboard, Database > Publications, check that `supabase_realtime` includes the shop tables (the migration adds them).
   For staff logins to work, keep Auth > Providers > Email enabled. Turning off "Confirm email" makes owner sign up instant.
3. **Configure the app:** the shop's project URL and publishable key are already set in `src/lib/supabase.ts`. To point at a different project, copy `.env.example` to `.env` and fill in its values.
4. **Run it:** `npx expo start`, then open it in **Expo Go** on your phone (scan the QR code) or an emulator.
5. **First use:** choose "I'm the owner", create an account, set up the shop (name, currency, time zone), set service prices in Settings, then add staff under Employees. Staff sign in with the shop code shown there.

### Build installable apps
```bash
npx eas-cli@latest build --platform android --profile preview   # APK you can install directly
npx eas-cli@latest build --platform ios                          # needs an Apple developer account
```

## Developing

```bash
npm run typecheck   # TypeScript
npm test            # unit tests: bill maths, money rounding, reports, offline queue, CSV
npm run test:db     # SQL tests on a local Postgres: ledger maths, RLS per role, idempotency, append-only, closing
```

Layout:
```
supabase/migrations/       schema, RLS, write functions, reports (the source of truth for all numbers)
supabase/functions/        staff-admin edge function (creates staff logins with the service key)
supabase/tests/            SQL tests (run_local.sh)
src/app/                   screens (Expo Router): (auth), (owner) tabs, (staff) tabs, sale/[id], close-day, ...
src/components/            UI kit, charts, NewSale (the register), TransactionsView, ClosingView
src/lib/                   api, money/bill maths, reports aggregation, offline outbox, dates
src/providers/             AuthProvider (session + shop), SyncProvider (outbox + realtime)
```

Key rules live in the database, not the app: barbers can only record their own services at list price, payments
cannot exceed the balance, refunds cannot exceed what was paid, a paid sale must be refunded before cancelling,
and nothing in the ledger can be edited or deleted.
