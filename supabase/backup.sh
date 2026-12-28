#!/usr/bin/env bash
# NOVA AI PostgreSQL Backup Script
# Usage: DATABASE_URL="postgres://..." ./supabase/backup.sh
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL before running backup}"
mkdir -p ./backups
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT="./backups/nova_ai_${STAMP}.sql.gz"
pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip > "$OUT"
echo "✅ Backup saved to $OUT"
