#!/bin/bash
# One-time setup for the FirstOffer server (Oracle Cloud, Ubuntu 24.04, ARM).
# Run as root:  sudo bash server-setup.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring \
  apt-transport-https iptables-persistent netfilter-persistent

# Node.js 22 + PM2
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
npm install -g pm2

# Caddy (reverse proxy + automatic HTTPS)
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' -o /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y
apt-get install -y caddy

# Oracle's Ubuntu images reject everything except SSH in iptables: open 80/443.
iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
netfilter-persistent save

# 4 GB swap so `next build` never runs out of memory
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Server clock in IST so logs read naturally (cron lines below are written for IST)
timedatectl set-timezone Asia/Kolkata

mkdir -p /opt/firstoffer /var/log/firstoffer
chown -R ubuntu:ubuntu /opt/firstoffer /var/log/firstoffer
echo "Setup done. Next: clone the repo into /opt/firstoffer/app as the ubuntu user."
