# Hosting FirstOffer on Oracle Cloud (Always Free)

Server: Ubuntu 24.04, VM.Standard.A1.Flex (2 OCPU / 12 GB), Hyderabad.
Stack: Caddy (HTTPS) → Next.js on 127.0.0.1:3000 (PM2). Supabase/Razorpay unchanged.

1. `sudo bash server-setup.sh`
2. As `ubuntu`: clone the repo to `/opt/firstoffer/app` (deploy key), copy secrets to
   `/opt/firstoffer/app/.env.production.local`
3. `bash deploy/oracle/deploy.sh`, then `pm2 startup` (run the command it prints)
4. `sudo cp deploy/oracle/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy`
5. `crontab deploy/oracle/crontab.txt`
6. Point DNS: A records for `firstoffer.online` and `www` → server public IP (remove the Vercel records).
7. Checkout-recovery keeps running from Supabase pg_cron (it calls the public URL).

Deploys: just `git push` to main — the server checks every 5 minutes and rebuilds.
Logs: `/var/log/firstoffer/`, `pm2 logs firstoffer`.
