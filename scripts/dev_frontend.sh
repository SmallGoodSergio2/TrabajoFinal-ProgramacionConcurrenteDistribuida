#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${PC4_FRONTEND_DIR:-/home/aal1x/repo/pc4-frontend}"
API_URL="${API_URL:-http://127.0.0.1:8080}"

mkdir -p "$DEST"
rsync -a --delete \
  --exclude node_modules \
  --exclude .next \
  --exclude README.md \
  "$ROOT/frontend/" "$DEST/"

cd "$DEST"
if [[ ! -d node_modules ]]; then
  npm install
fi
TOKEN="${NEXT_PUBLIC_MAPBOX_TOKEN:-}"
if [[ -z "$TOKEN" && -f .env.local ]]; then
  # keep previous token if present
  TOKEN="$(sed -n 's/^NEXT_PUBLIC_MAPBOX_TOKEN=//p' .env.local | tail -1)"
fi
{
  echo "API_URL=$API_URL"
  echo "NEXT_PUBLIC_MAPBOX_TOKEN=${TOKEN}"
} > .env.local
echo "Front Next.js → http://localhost:3000  (API $API_URL)"
if [[ -z "$TOKEN" ]]; then
  echo "Aviso: falta NEXT_PUBLIC_MAPBOX_TOKEN (mapa Mapbox)."
fi
echo "Nota: se sincroniza desde $ROOT/frontend (ruta con ??? rompe webpack)."
npm run dev -- --port 3000
