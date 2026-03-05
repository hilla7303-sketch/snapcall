# ChipIn.us

The Great American Golf Trip.

ChipIn is a reverse-search golf travel app: users set a per-person budget and get complete trip packages (golf + lodging + events).

## MVP Included

- Budget Calculator flow with 10 mock packages
- Trip creation + Trip Pot flows
- Trip Hub booking ledger:
- Centralized booking items (golf/lodging/events)
- Status workflow (planned -> booked/failed/cancelled)
- Confirmation # and booking URL tracking
- Auto-generated booking checklist from selected package
- Role-based trip access:
- Captain token controls edit permissions
- Invite token grants guest access
- Captain-only APIs enforce write actions (bookings, dates, invites, finalize, tee times)
- Sponsor monetization system:
- Banner ad placements on homepage
- Impression/click tracking
- Sponsor lead intake form (`/advertise`)
- Ad reporting endpoint (`/api/ads/report`)
- Patriotic branding refresh with logo support

## Run Locally

1. Install deps:

```bash
npm install
```

2. Copy env file and fill values:

```bash
cp .env.example .env.local
```

3. Create Supabase tables by running SQL in:

- `/Users/andrewhill/Documents/New project/chipinus/supabase/schema.sql`

4. (Optional) Seed demo data:

```bash
npm run seed:supabase
```

5. Start app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Ad System Endpoints

- `GET /api/ads?placement=homepage_hero|homepage_mid|homepage_footer`
- `POST /api/ads/track`
- `GET /api/ads/click/:creativeId`
- `POST /api/ads/leads`
- `GET /api/ads/report`
- `GET /api/trips/:id/bookings`
- `POST /api/trips/:id/bookings`
- `PATCH /api/trips/:id/bookings`
- `DELETE /api/trips/:id/bookings`
- `POST /api/trips/:id/bookings/sync` (vendor webhook sync stub)
- `GET /api/trips/:id/pot/summary`
- `POST /api/trips/:id/contributions` (allocate guest shares)
- `POST /api/trips/:id/contributions/:contributionId/intent` (guest/captain payment intent)
- `GET /api/trips/:id/disbursements`
- `POST /api/trips/:id/disbursements` (captain vendor payout)

## Escrow + Payout Notes

- Guest contributions are tracked in `trip_contributions`.
- Pot cashflow is tracked in `trip_ledger_entries`.
- Vendor payouts are tracked in `trip_disbursements`.
- Stripe transfer payouts require a destination account id (`acct_...`) for each vendor.

## Branding Assets

- Logo file currently used by UI and metadata:
- `/Users/andrewhill/Documents/New project/chipinus/public/logo-chipin.svg`

If you want the exact uploaded logo, replace this file with your final SVG/PNG using the same filename.
