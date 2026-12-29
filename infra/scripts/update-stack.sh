#!/usr/bin/env bash
# Bringt einen Stack auf den neuesten Stand: update-stack.sh <staging|prod>
# Laeuft auf dem Server alle zwei Minuten (bipo-update@.timer) und startet dabei auch, was nicht laeuft.
# Anhalten: systemctl disable --now bipo-update@staging.timer
set -euo pipefail
cd "$(dirname "$0")"
# Images nacheinander laden: Sie teilen sich Dateien, und gleichzeitig scheitert Docker daran ("failed commit on ref")
export COMPOSE_PARALLEL_LIMIT=1
stage=$1
source_url=${SOURCE_URL:-https://raw.githubusercontent.com/SweckEUW/BiPoOpen-Website}
setting() { sed -n "s/^$1=//p" ".env.$stage" | tail -n 1; }
compose() { docker compose -f "docker-compose-$stage.yml" --env-file ".env.$stage" "$@" < /dev/null; }

# In den Images steht, aus welchem Commit sie sind. Von dort kommt auch die Compose-Datei, beide passen so immer zusammen
proxy="$(setting REGISTRY)/proxy:$(setting TAG)"
docker pull --quiet "$proxy" > /dev/null
revision=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$proxy")
if [[ $revision != "$(cat ".revision.$stage" 2> /dev/null || true)" ]]; then
  echo "Neue Version: $revision"
  # Eine neue Version kann die Datenbank umbauen. Ohne frische Sicherung gibt es deshalb kein Update
  if [[ $stage == prod && -f docker-compose-prod.yml && -n $(compose ps --quiet db) ]]; then ./backup.sh save; fi
  curl --fail --silent --show-error "$source_url/$revision/infra/docker-compose-$stage.yml" --output ".compose.$stage.tmp"
  mv ".compose.$stage.tmp" "docker-compose-$stage.yml"
fi

compose pull --quiet
# --wait: Schlaegt fehl, wenn ein Dienst nicht hochkommt
compose up --detach --wait --wait-timeout 300 --remove-orphans --quiet-pull
echo "$revision" > ".revision.$stage"
docker image prune --force > /dev/null
