# Whist database backups

The `backup` service in `docker-compose.yml` takes one `pg_dump` of the Whist database a day and keeps 14 days of them in a
folder on the host, outside the Docker volume. Copies leave the machine only if you do that yourself (not covered here).
No encryption, no monitoring: the dumps hold player names and scores, so keep the folder private.

## What it does
- `backup` is a `postgres:16-alpine` container (same major version as `db`, so `pg_dump` matches) on the `internal` network only, so the `edge` / `EDGE_NETWORK` setup for the tunnel is unchanged.
  It reads `DB_PASSWORD` from the same `.env` as the rest of the stack; nothing secret is in the repo.
- It dumps once when it starts, then every day at `BACKUP_HOUR` (default 3, i.e. 03:00 **UTC**, container time).
- File name: `whist-YYYY-MM-DD-HHMMSS.dump` (pg_dump custom format, compressed), one file per run, so a restart or an extra
  dump never replaces an earlier good one (a restart adds one more file for that day). A dump is written as `.tmp` and renamed
  when complete, so a failed dump never leaves a half file.
- The same run deletes `whist-*.dump` files (and stale `.tmp` leftovers) older than `BACKUP_KEEP_DAYS` (default 14) days. Other files in the folder are left alone.
- Dumps go to `./backups` next to `docker-compose.yml` (git-ignored), or to `BACKUP_DIR` if set.

## Set up
Optional lines in `.env` (all have defaults):
```
BACKUP_DIR=/home/<user>/hosting/whist/backups   # default ./backups
BACKUP_KEEP_DAYS=14
BACKUP_HOUR=3                                   # 0-23, no leading zero needed but fine
```
Then `docker compose up -d` starts it with the rest of the stack (`restart: unless-stopped`, so it survives reboots). Make the
folder yourself first (`mkdir -p backups`) if you want it owned by your user rather than root.

## Run, schedule, check
- **Schedule:** the service is the scheduler; no cron needed. If you prefer cron, run one dump from the host with
  `docker compose exec -T backup sh /backup.sh once`.
- **Run now:** `docker compose exec -T backup sh /backup.sh once`
- **Check:** `ls -l backups/` (a fresh `whist-<today>-<time>.dump` of more than a few KB), and `docker compose logs --tail 20 backup`
  (`backup: wrote ...`, `backup: next run in ...s`; `pg_dump FAILED` means the dump failed and the old files are kept).

## Check a dump without touching live data
```
backup/restore-check.sh backups/whist-2026-12-31-030000.dump
```
This starts a throwaway `postgres:16-alpine` container with a random password and no link to the stack, restores the dump into
it, prints row counts (players, games, game_players, rounds, round_entries, sum of scores) and removes the container. Compare the
counts with the live database:
```
docker compose exec -T db psql -U whist -d whist -At -F ' = ' -c "
  SELECT 'players', count(*) FROM players UNION ALL SELECT 'games', count(*) FROM games UNION ALL
  SELECT 'game_players', count(*) FROM game_players UNION ALL SELECT 'rounds', count(*) FROM rounds UNION ALL
  SELECT 'round_entries', count(*) FROM round_entries UNION ALL SELECT 'sum of scores', coalesce(sum(score), 0) FROM round_entries"
```
Add `--keep` to leave the container running and look around with the `psql` command it prints (remove it afterwards with
`docker rm -f <name>`). It exits non-zero and cleans up if the dump is not a valid archive.

## Restore for real (replaces the live data)
This replaces the live data. First pick the file (`ls -l backups/`: check the date and that its size looks right) and run
`restore-check.sh` on **that exact file**. Then, from the stack folder:
```
ls -l backups/whist-2026-12-31-030000.dump                      # the file you are about to restore
docker compose exec -T backup sh /backup.sh once                # safety dump of what is there now (its own new file)
docker compose stop server                                      # nothing writes while restoring
docker compose exec -T db pg_restore -U whist -d whist --clean --if-exists --no-owner --exit-on-error < backups/whist-2026-12-31-030000.dump
docker compose start server
```
`--clean --if-exists` drops and re-creates the tables from the dump, so everything written after the dump was taken is lost
(that is what the safety dump is for). Restoring onto an empty new volume works the same way: start `db` only, then run the
`pg_restore` line, then start the rest.

## Open point
Where copies go besides the hosting laptop (another machine, cloud storage) is decided later. Until then a dead disk loses the dumps
along with the live data.
