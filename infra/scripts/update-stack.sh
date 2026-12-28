#!/usr/bin/env bash
# Laeuft auf dem Server im Ordner mit den Compose-Dateien: update-stack.sh <staging|prod>
set -euo pipefail
compose() { docker compose -f "docker-compose-$stage.yml" --env-file ".env.$stage" "$@" < /dev/null; }
stage=$1

compose pull --quiet
# --wait: Schlaegt fehl, wenn ein Dienst nicht hochkommt
compose up -d --wait --wait-timeout 180 --remove-orphans
docker image prune --force > /dev/null
compose ps
