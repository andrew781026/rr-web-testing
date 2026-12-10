#!/bin/bash
# User data for a Droplet created by .github/workflows/release.yml.
# Runs once as root on first boot: installs Docker (with the Compose plugin) and
# creates the deploy user. The workflow replaces __DEPLOY_USER__ before sending it.
set -euo pipefail

DEPLOY_USER="__DEPLOY_USER__"

curl -fsSL https://get.docker.com | sh
systemctl enable --now docker

# DigitalOcean puts the SSH key chosen at creation into root's authorized_keys;
# give the deploy user the same key. Created after Docker, so once the workflow
# can log in as this user, Docker is ready.
if [ "$DEPLOY_USER" != "root" ] && ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  useradd -m -s /bin/bash -G docker "$DEPLOY_USER"
  install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
  install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /root/.ssh/authorized_keys "/home/$DEPLOY_USER/.ssh/authorized_keys"
fi
