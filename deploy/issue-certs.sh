#!/bin/sh
# Runs on the Droplet after `docker compose up` (called by the release workflow).
# Requests Let's Encrypt certificates for each domain in EDGE_DOMAINS over HTTP (port 80), skipping
# ones that are still valid, then switches the edge nginx over to them. A domain whose DNS
# doesn't point at this Droplet yet keeps its self-signed certificate.
cd "$(dirname "$0")"
set -a; . ./.env; set +a

if [ -n "$LETSENCRYPT_EMAIL" ]; then
  contact="--email $LETSENCRYPT_EMAIL"
else
  contact="--register-unsafely-without-email"
fi

for d in $EDGE_DOMAINS; do
  docker compose run --rm --entrypoint certbot certbot certonly \
    --webroot -w /var/www/certbot -d "$d" \
    --agree-tos --non-interactive --keep-until-expiring $contact \
    || echo "::warning::No Let's Encrypt certificate for $d (does its DNS A record point at this Droplet?); keeping the self-signed one"
done

docker compose exec -T edge sh -c 'sh /opt/certs.sh && nginx -s reload'
