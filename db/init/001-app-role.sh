#!/bin/sh
# Create the least-privilege role that the lead API uses.
# Runs once, on an empty data volume, via the postgres image entrypoint.
set -eu

: "${APP_PASSWORD:?APP_PASSWORD must be set}"

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v app_password="$APP_PASSWORD" <<'SQL'
CREATE ROLE nabz_app LOGIN PASSWORD :'app_password';
ALTER ROLE nabz_app SET statement_timeout = '5s';
SQL
