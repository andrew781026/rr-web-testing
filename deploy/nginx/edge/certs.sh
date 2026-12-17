#!/bin/sh
# Runs inside the edge container. For each domain in EDGE_DOMAINS, points
# /etc/nginx/certs/<domain> at its Let's Encrypt certificate once certbot has issued it;
# until then uses a self-signed one so nginx can start (and answer the HTTP challenge
# that gets the real certificate). Also makes the self-signed certificate of the
# catch-all server (_default), which never gets a real one.
set -e
selfsigned() {
  command -v openssl >/dev/null || apk add --no-cache openssl >/dev/null
  mkdir -p "$2"
  openssl req -x509 -nodes -newkey rsa:2048 -days "$3" -subj "/CN=$1" \
    -keyout "$2/privkey.pem" -out "$2/fullchain.pem" 2>/dev/null
}

[ -f /etc/nginx/certs/_default/fullchain.pem ] || selfsigned invalid /etc/nginx/certs/_default 3650

for d in $EDGE_DOMAINS; do
  link="/etc/nginx/certs/$d"
  live="/etc/letsencrypt/live/$d"
  if [ -f "$live/fullchain.pem" ]; then
    if [ "$(readlink "$link" 2>/dev/null)" != "$live" ]; then
      rm -rf "$link"
      ln -s "$live" "$link"
    fi
  elif [ ! -f "$link/fullchain.pem" ]; then
    selfsigned "$d" "$link" 30
    echo "certs.sh: self-signed certificate for $d until Let's Encrypt issues one"
  fi
done
