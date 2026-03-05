#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${PROJECT_ID:-}" ]]; then
  echo "PROJECT_ID env var is required."
  echo "Example: PROJECT_ID=snapcall-1cefd bash scripts/setup_alerting.sh"
  exit 1
fi

if ! command -v gcloud >/dev/null 2>&1; then
  echo "gcloud CLI is required."
  exit 1
fi

gcloud config set project "${PROJECT_ID}" >/dev/null

echo "Creating log-based metric snapcall_function_errors (safe if already exists)..."
gcloud logging metrics create snapcall_function_errors \
  --description="Count of SnapCall Cloud Function error logs" \
  --log-filter='resource.type="cloud_run_revision" severity>=ERROR labels."deployment-callable"="true"' \
  || true

cat > /tmp/snapcall-alert-policy.json <<'JSON'
{
  "displayName": "SnapCall Function Errors",
  "combiner": "OR",
  "conditions": [
    {
      "displayName": "Callable function errors > 0 in 5m",
      "conditionThreshold": {
        "filter": "metric.type=\"logging.googleapis.com/user/snapcall_function_errors\" resource.type=\"global\"",
        "comparison": "COMPARISON_GT",
        "thresholdValue": 0,
        "duration": "300s",
        "aggregations": [
          {
            "alignmentPeriod": "300s",
            "perSeriesAligner": "ALIGN_SUM"
          }
        ]
      }
    }
  ],
  "alertStrategy": {
    "autoClose": "1800s"
  },
  "enabled": true,
  "documentation": {
    "content": "SnapCall callable Cloud Function errors detected. Check Cloud Run logs and recent deploys."
  }
}
JSON

echo "Creating alert policy (safe if a similar policy already exists)..."
gcloud alpha monitoring policies create --policy-from-file=/tmp/snapcall-alert-policy.json || true

echo "Done. Add notification channels in Cloud Monitoring UI to receive alerts."
