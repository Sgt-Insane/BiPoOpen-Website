#!/usr/bin/env bash
# Sicherungen von Prod (Datenbank und Bilder), verschluesselt ausserhalb des Servers. Zugangsdaten: .env.backup
#   backup.sh save                       sichern, laeuft jede Nacht (bipo-backup.timer) und vor jedem Update
#   backup.sh list                       vorhandene Sicherungen zeigen
#   backup.sh restore staging [Kennung]  zurueckspielen, ohne Kennung die neueste. Zum Testen nach staging, im Notfall nach prod
set -euo pipefail
cd "$(dirname "$0")"
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
compose() { docker compose -f "docker-compose-$stage.yml" --env-file ".env.$stage" "$@"; }
restic() {
  docker run --rm --hostname bipoopen --env-file .env.backup \
    -v "$folder:/backup/db" -v "bipoopen-${stage}_media:/backup/media$media_mode" -v bipoopen-restic-cache:/root/.cache/restic \
    restic/restic:0.20.0 --quiet "$@"
}

case ${1:-} in
  save)
    stage=prod media_mode=:ro
    # Erst in eine Datei: Bricht der Abzug ab, entsteht keine halbe Sicherung
    compose exec -T db sh -c 'pg_dump --format custom --username "$POSTGRES_USER" "$POSTGRES_DB"' > "$folder/bipo.dump"
    restic cat config > /dev/null 2>&1 || restic init
    # pieces: Szenen, die der Worker gerade zu einem Highlight-Video schneidet
    restic backup --exclude /backup/media/pieces /backup
    restic forget --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune
    echo "Gesichert: $(du -h "$folder/bipo.dump" | cut -f 1) Datenbank, alle Bilder und Highlight-Videos"
    # Optional: Ein Dienst wie healthchecks.io meldet sich, wenn dieser Aufruf ausbleibt
    ping_url=$(sed -n 's/^PING_URL=//p' .env.backup)
    [[ -z $ping_url ]] || curl --fail --silent --show-error --max-time 10 --output /dev/null "$ping_url"
    ;;
  list)
    stage=prod media_mode=:ro
    restic snapshots
    ;;
  restore)
    stage=${2:?staging oder prod} media_mode=
    [[ $stage == staging || $stage == prod ]] || { echo "Unbekannt: $stage"; exit 1; }
    read -rp "Alle Daten in $stage werden ersetzt. Zum Bestaetigen \"$stage\" eingeben: " answer
    [[ $answer == "$stage" ]] || exit 1
    # Zuerst holen: Fehlt die Sicherung, bleibt alles, wie es ist
    restic restore "${3:-latest}" --target / --include /backup/db
    [[ -s $folder/bipo.dump ]]
    compose stop api
    compose exec -T db sh -c 'dropdb --force --username "$POSTGRES_USER" "$POSTGRES_DB" && createdb --username "$POSTGRES_USER" "$POSTGRES_DB"'
    compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner --username "$POSTGRES_USER" --dbname "$POSTGRES_DB"' < "$folder/bipo.dump"
    restic restore "${3:-latest}" --target / --include /backup/media
    compose up --detach --wait
    echo "Zurueckgespielt nach $stage"
    ;;
  *)
    sed -n '2,5s/^# *//p' "$0"
    exit 1
    ;;
esac
