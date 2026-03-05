# SnapCall Ops Runbook

## 1) Backfill `users/{uid}/gameHistory/{gameId}`
Run this once after deploying the denormalized history model:

```bash
cd "/Users/andrewhill/Documents/New project/firebase/functions"
npm run backfill:history
```

Optional limit:

```bash
node scripts/backfill_game_history.js --limit=100
```

## 2) Observability + Alerting
Create a log-based metric and alert policy:

```bash
cd "/Users/andrewhill/Documents/New project/firebase/functions"
PROJECT_ID=snapcall-1cefd npm run alerts:setup
```

Then add notification channels in Cloud Monitoring (email/SMS/Slack).

## 3) End-to-End Smoke Test
Required env vars:
- `SNAPCALL_PROJECT_ID`
- `SNAPCALL_WEB_API_KEY` (from Firebase Web app config)
- `SNAPCALL_TEST_EMAIL`
- `SNAPCALL_TEST_PASSWORD`
- `SNAPCALL_REGION` (optional, defaults to `us-central1`)

Run:

```bash
cd "/Users/andrewhill/Documents/New project/firebase/functions"
SNAPCALL_PROJECT_ID=snapcall-1cefd \
SNAPCALL_WEB_API_KEY=YOUR_WEB_API_KEY \
SNAPCALL_TEST_EMAIL=announcer@test.com \
SNAPCALL_TEST_PASSWORD=YOUR_PASSWORD \
npm run smoke:e2e
```

The script validates:
- pending submission -> approved play
- game -> ended
- announcer history -> ended
- CSV output includes footer line `Created with SnapCall`

The generated smoke CSV is written in `firebase/functions/` as `smoke_<gameCode>.csv`.
