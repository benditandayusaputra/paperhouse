#!/bin/sh
set -eu

export PGUSER="${POSTGRES_USER:?}" PGPASSWORD="${POSTGRES_PASSWORD:?}"
dir="${BACKUP_DIR:-/backups}"
file="${1:-$(ls -1 "$dir"/paperhouse-*.dump | sort | tail -n 1)}"
scratch="paperhouse_restore_drill"

[ -f "$file" ] || { echo "no backup found in $dir" >&2; exit 1; }
echo "restoring $file into $scratch"
dropdb --if-exists "$scratch"
createdb "$scratch"
trap 'dropdb --if-exists "$scratch"' EXIT
pg_restore --no-owner --exit-on-error --dbname="$scratch" "$file"

psql --dbname="$scratch" --no-align --tuples-only --set ON_ERROR_STOP=1 <<'SQL'
SELECT 'users ' || count(*) FROM users;
SELECT 'projects ' || count(*) FROM projects;
SELECT 'verified entry versions ' || count(*) FROM log_entry_versions WHERE status = 'verified';
SELECT 'portfolio snapshots ' || count(*) FROM portfolio_snapshots;
SELECT 'signing keys ' || count(*) FROM signing_keys;
SELECT 'audit events ' || count(*) FROM audit_events;
SELECT 'latest audit event ' || COALESCE(max(at)::text, 'none') FROM audit_events;
SQL
echo "restore drill ok: $file restored and checked; $scratch dropped"
