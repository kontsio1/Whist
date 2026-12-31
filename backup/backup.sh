#!/bin/sh
# Daily Postgres dump for the Whist stack. Runs inside the `backup` compose service
# (postgres:16-alpine, so pg_dump matches the server). Also usable once: `backup.sh once`.
#   BACKUP_DIR (default /backups)   where dumps go
#   BACKUP_KEEP_DAYS (default 14)   dumps older than this are deleted
#   BACKUP_HOUR (default 3)         hour of day (container time, UTC) for the daily run
#   PGHOST/PGUSER/PGDATABASE/PGPASSWORD are read by pg_dump itself.
set -eu

DIR="${BACKUP_DIR:-/backups}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
HOUR="${BACKUP_HOUR:-3}"
HOUR="${HOUR#0}"; HOUR="${HOUR:-0}"   # "03" would be read as octal by sh arithmetic

backup_once() {
  mkdir -p "$DIR"
  # one file per run (date and time), so a restart or a safety dump never replaces an earlier good dump
  out="$DIR/whist-$(date +%Y-%m-%d-%H%M%S).dump"
  # write to a temp name first so a failed dump never leaves a half file that looks real
  if pg_dump -Fc -f "$out.tmp"; then
    mv "$out.tmp" "$out"
    echo "backup: wrote $out ($(wc -c < "$out") bytes)"
  else
    rm -f "$out.tmp"
    echo "backup: pg_dump FAILED" >&2
    return 1
  fi
  # retention: remove dumps (and .tmp leftovers of killed runs) older than KEEP days; only whist-* files
  find "$DIR" -maxdepth 1 \( -name 'whist-*.dump' -o -name 'whist-*.dump.tmp' \) -mmin "+$((KEEP * 1440))" -print -delete |
    sed 's/^/backup: removed old file /'
}

[ "${1:-}" = "once" ] && { backup_once; exit; }

# First run at start-up, then once a day at BACKUP_HOUR:00.
backup_once || true
while :; do
  now=$(( $(date +%-H) * 3600 + $(date +%-M) * 60 + $(date +%-S) ))
  wait=$(( HOUR * 3600 - now ))
  [ "$wait" -le 0 ] && wait=$(( wait + 86400 ))
  echo "backup: next run in ${wait}s"
  sleep "$wait"
  backup_once || true
done
