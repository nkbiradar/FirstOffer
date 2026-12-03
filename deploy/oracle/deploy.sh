#!/bin/bash
# Pull the latest main, rebuild and restart with no downtime.
# Usage (as ubuntu):  bash /opt/firstoffer/app/deploy/oracle/deploy.sh [--if-changed]
set -euo pipefail
cd /opt/firstoffer/app
git fetch -q origin main
if [ "${1:-}" = "--if-changed" ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then
  exit 0
fi
git reset -q --hard origin/main
npm ci --no-audit --no-fund
npm run build
pm2 startOrReload deploy/oracle/ecosystem.config.cjs --update-env
pm2 save
echo "Deployed $(git rev-parse --short HEAD) at $(date)"
