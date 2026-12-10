#!/bin/sh
# Runs inside the nginx container. Points /etc/nginx/certs/<domain> at the Let's Encrypt
# certificate once certbot has issued it; until then uses a self-signed one so nginx can
# start (and answer the HTTP challenge that gets the real certificate).
set -e
for d in "$MOCK_SENTRY_DOMAIN" "$HUARONGDAO_DOMAIN"; do
  link="/etc/nginx/certs/$d"
  live="/etc/letsencrypt/live/$d"
  if [ -f "$live/fullchain.pem" ]; then
    if [ "$(readlink "$link" 2>/dev/null)" != "$live" ]; then
      rm -rf "$link"
      ln -s "$live" "$link"
    fi
  elif [ ! -f "$link/fullchain.pem" ]; then
    command -v openssl >/dev/null || apk add --no-cache openssl >/dev/null
    mkdir -p "$link"
    openssl req -x509 -nodes -newkey rsa:2048 -days 30 -subj "/CN=$d" \
      -keyout "$link/privkey.pem" -out "$link/fullchain.pem" 2>/dev/null
    echo "certs.sh: self-signed certificate for $d until Let's Encrypt issues one"
  fi
done
