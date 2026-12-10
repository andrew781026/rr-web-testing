#!/bin/sh
# Writes the runtime config read by index.html, then starts nginx.
set -eu
cat > /usr/share/nginx/html/config.js <<CONFIG
window.__HUARONGDAO_CONFIG__ = { sentryDsn: "${SENTRY_DSN:-}" }
CONFIG
exec nginx -g 'daemon off;'
