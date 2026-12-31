#!/usr/bin/env bash
# Richtet einen Server mit Debian oder Ubuntu ein. Laesst sich gefahrlos wiederholen, vorhandene .env-Dateien bleiben:
#   curl -fsSL https://raw.githubusercontent.com/SweckEUW/BiPoOpen-Website/main/infra/scripts/setup-server.sh | sudo bash
set -euo pipefail
folder=/opt/bipoopen
infra=${SOURCE_URL:-https://raw.githubusercontent.com/SweckEUW/BiPoOpen-Website}/${BRANCH:-main}/infra
[[ $EUID == 0 ]] || { echo "Bitte mit sudo starten"; exit 1; }

echo "Pakete ..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -qqy curl openssl unattended-upgrades > /dev/null
timedatectl set-timezone Europe/Berlin
command -v docker > /dev/null || curl -fsSL https://get.docker.com | sh > /dev/null

# Sicherheitsupdates laufen von selbst, ein noetiger Neustart kommt nachts nach der Sicherung
cat > /etc/apt/apt.conf.d/20auto-upgrades << 'END'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
END
cat > /etc/apt/apt.conf.d/52bipoopen << 'END'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "05:00";
END
# Der Rechner darf nie schlafen gehen
systemctl mask --quiet sleep.target suspend.target hibernate.target hybrid-sleep.target

# Protokolle enthalten Adressen von Besuchern: nach 14 Tagen loeschen (steht so in der Datenschutzerklaerung)
mkdir -p /etc/systemd/journald.conf.d /etc/docker
printf '[Journal]\nMaxRetentionSec=14day\nMaxFileSec=1day\nSystemMaxUse=2G\n' > /etc/systemd/journald.conf.d/bipoopen.conf
systemctl restart systemd-journald
if [[ ! -f /etc/docker/daemon.json ]]; then
  echo '{ "log-driver": "journald" }' > /etc/docker/daemon.json
  systemctl restart docker
fi
systemctl enable --quiet --now docker

echo "Dateien in $folder ..."
install -d -m 700 "$folder"
cd "$folder"
for script in update-stack.sh backup.sh; do
  curl -fsSL "$infra/scripts/$script" -o "$script.tmp"
  chmod 755 "$script.tmp"
  mv "$script.tmp" "$script"
done
umask 077
curl -fsSL "$infra/.env.example" -o .env.example
for stage in staging prod; do
  [[ -f .env.$stage ]] && continue
  port=8080
  [[ $stage == staging ]] || port=8081
  sed -e "s/^TAG=.*/TAG=$stage/" -e "s/^HTTP_PORT=.*/HTTP_PORT=$port/" \
    -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(openssl rand -hex 10)/" \
    .env.example > ".env.$stage"
done
[[ -f .env.backup ]] || cat > .env.backup << END
# Ohne dieses Passwort ist jede Sicherung wertlos: unbedingt auch ausserhalb des Servers aufheben
RESTIC_PASSWORD=$(openssl rand -hex 24)
# Cloudflare R2: s3:https://<Konto-ID>.r2.cloudflarestorage.com/<Bucket>
RESTIC_REPOSITORY=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=auto
# Optional: Adresse von healthchecks.io, meldet ausbleibende Sicherungen
PING_URL=
END

cat > /etc/systemd/system/bipo-update@.service << END
[Unit]
Description=BiPo Open: %i aktualisieren
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$folder/update-stack.sh %i
END
cat > /etc/systemd/system/bipo-update@.timer << 'END'
[Unit]
Description=BiPo Open: regelmaessig nach einer neuen Version fuer %i sehen

[Timer]
OnBootSec=1min
OnActiveSec=1s
OnUnitInactiveSec=2min

[Install]
WantedBy=timers.target
END
cat > /etc/systemd/system/bipo-backup.service << END
[Unit]
Description=BiPo Open: Sicherung
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$folder/backup.sh save
END
cat > /etc/systemd/system/bipo-backup.timer << 'END'
[Unit]
Description=BiPo Open: jede Nacht sichern

[Timer]
OnCalendar=*-*-* 04:00
# War der Rechner aus, wird das beim naechsten Start nachgeholt
Persistent=true

[Install]
WantedBy=timers.target
END
systemctl daemon-reload

cat << END

Fertig. Zuerst in $folder/.env.staging und .env.prod bei ADMIN_EMAIL deine Adresse eintragen (leer: admin@example.com).
Damit und mit ADMIN_PASSWORD meldest du dich auf der Seite als Super-Admin an.

Staging einschalten, danach laeuft es auf http://127.0.0.1:8080:
  sudo systemctl enable --now bipo-update@staging.timer
  sudo journalctl -fu bipo-update@staging
Prod genauso mit "prod" auf http://127.0.0.1:8081, dazu $folder/.env.backup ausfuellen und:
  sudo systemctl enable --now bipo-backup.timer
END
