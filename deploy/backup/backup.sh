#!/bin/sh
set -eu

export PGUSER="${POSTGRES_USER:?}" PGPASSWORD="${POSTGRES_PASSWORD:?}" PGDATABASE="${POSTGRES_DB:?}"
dir="${BACKUP_DIR:-/backups}"
keep="${KEEP_DAYS:-14}"
run_at_utc=$((19 * 3600))

seconds_until_next_run() {
  now=$(($(date -u +%s) % 86400))
  wait=$(((run_at_utc - now + 86400) % 86400))
  [ "$wait" -eq 0 ] && wait=86400
  echo "$wait"
}

dump() {
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  file="$dir/paperhouse-$stamp.dump"
  pg_dump --format=custom --file="$file.partial"
  pg_restore --list "$file.partial" > /dev/null
  mv "$file.partial" "$file"
  find "$dir" -name 'paperhouse-*.dump' -mtime +"$((keep - 1))" -delete
  find "$dir" -name '*.partial' -mmin +60 -delete
  echo "backup ok $file $(wc -c < "$file") bytes"
}

if [ "${1:-}" = "now" ]; then
  dump
  exit 0
fi

while true; do
  sleep "$(seconds_until_next_run)"
  dump || echo "backup failed" >&2
done
