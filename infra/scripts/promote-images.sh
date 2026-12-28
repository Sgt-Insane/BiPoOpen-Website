#!/usr/bin/env bash
# Gibt schon gebauten Images weitere Tags, ohne neu zu bauen: promote-images.sh <vorhandener Tag> <neuer Tag>...
set -euo pipefail
source_tag=$1
shift

images=$(TAGS=$source_tag docker buildx bake -f infra/docker-bake.hcl --print 2>/dev/null | jq -r '.target[].tags[]')

# Kommt der Tag direkt nach dem Push auf main, laeuft der Bau noch
for image in $images; do
  tries=0
  until docker buildx imagetools inspect "$image" > /dev/null 2>&1; do
    if (( ++tries > ${MAX_TRIES:-60} )); then
      echo "::error::$image fehlt. Der Lauf \"Staging\" fuer diesen Commit muss erst erfolgreich sein"
      exit 1
    fi
    echo "Warte auf $image"
    sleep 30
  done
done

# Erst wenn alle da sind: Sonst zeigte der Tag auf einen gemischten Stand
for image in $images; do
  args=()
  for tag in "$@"; do args+=(--tag "${image%:*}:$tag"); done
  docker buildx imagetools create "${args[@]}" "$image"
done
