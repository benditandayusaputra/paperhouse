#!/bin/sh
set -eu

dir="${BACKUP_DIR:-/backups}"
dest="${RCLONE_DEST:?}"
keep="${REMOTE_KEEP_DAYS:-30}"
run_at_utc=$((19 * 3600 + 30 * 60))

seconds_until_next_run() {
  now=$(($(date -u +%s) % 86400))
  wait=$(((run_at_utc - now + 86400) % 86400))
  [ "$wait" -eq 0 ] && wait=86400
  echo "$wait"
}

copy() {
  rclone copy "$dir" "$dest" --include 'paperhouse-*.dump' --immutable
  rclone delete "$dest" --include 'paperhouse-*.dump' --min-age "${keep}d"
  echo "offsite ok $(rclone lsf "$dest" --include 'paperhouse-*.dump' | wc -l) files at $dest"
}

if [ "${1:-}" = "now" ]; then
  copy
  exit 0
fi

while true; do
  sleep "$(seconds_until_next_run)"
  copy || echo "offsite copy failed" >&2
done
