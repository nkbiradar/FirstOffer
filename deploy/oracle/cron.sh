#!/bin/bash
# Calls a FirstOffer cron route with the CRON_SECRET from the env file.
# Usage: cron.sh email-digest | google-indexing | checkout-recovery
set -euo pipefail
SECRET=$(grep -E '^CRON_SECRET=' /opt/firstoffer/app/.env.production.local | cut -d= -f2- | tr -d '"')
curl -fsS -m 300 -H "Authorization: Bearer ${SECRET}" "http://127.0.0.1:3000/api/cron/$1" >/dev/null
