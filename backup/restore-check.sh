#!/bin/sh
# Load a Whist dump into a THROWAWAY Postgres container and print what it holds.
# It never connects to the live stack: the container has its own random password and no network but its own.
#   backup/restore-check.sh <dump file> [--keep]
# --keep leaves the container running so you can look around with psql (the command is printed);
# without it the container is removed when the check ends. Needs Docker on the host.
set -eu

DUMP="${1:-}"
[ -f "$DUMP" ] || { echo "usage: $0 <dump file> [--keep]" >&2; exit 2; }
KEEP=0; [ "${2:-}" = "--keep" ] && KEEP=1

NAME="whist-restore-check-$$"
PW=$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')
cleanup() { [ "$KEEP" = 1 ] || docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$NAME" -e POSTGRES_PASSWORD="$PW" -e POSTGRES_USER=whist -e POSTGRES_DB=whist_check \
  postgres:16-alpine >/dev/null
echo "restore-check: waiting for $NAME ..."
i=0
# the image restarts once after init, so require two answers in a row
ok=0
while [ "$ok" -lt 2 ]; do
  if docker exec "$NAME" pg_isready -U whist -d whist_check -q 2>/dev/null; then ok=$((ok + 1)); else ok=0; fi
  i=$((i + 1)); [ "$i" -gt 60 ] && { echo "restore-check: database did not start" >&2; exit 1; }
  sleep 1
done

docker exec -i "$NAME" pg_restore -U whist -d whist_check --no-owner --no-privileges --exit-on-error < "$DUMP"
echo "restore-check: restored $DUMP into throwaway database whist_check. Row counts:"
docker exec "$NAME" psql -U whist -d whist_check -At -F ' = ' -c "
  SELECT 'players', count(*) FROM players UNION ALL
  SELECT 'games', count(*) FROM games UNION ALL
  SELECT 'game_players', count(*) FROM game_players UNION ALL
  SELECT 'rounds', count(*) FROM rounds UNION ALL
  SELECT 'round_entries', count(*) FROM round_entries UNION ALL
  SELECT 'sum of scores', coalesce(sum(score), 0) FROM round_entries"
if [ "$KEEP" = 1 ]; then
  echo "restore-check: kept. Look around: docker exec -it $NAME psql -U whist -d whist_check"
  echo "restore-check: remove it: docker rm -f $NAME"
fi
