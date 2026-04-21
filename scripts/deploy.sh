#!/usr/bin/env bash
set -e

echo "Deploy started at $(date)"

cd /root/NomNom

git pull origin master
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm prisma:deploy
pnpm build
pm2 restart nomnom || pm2 start dist/index.js --name nomnom
pm2 save