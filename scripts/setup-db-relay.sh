#!/usr/bin/env bash
# Sets up a small database relay (PgBouncer) on your droplet, so the app on Vercel can reach the
# bhw_intelligence database without changing the cluster's Network Access list.
#
#   Vercel ──TLS──> droplet:6432 (PgBouncer) ──TLS──> DigitalOcean cluster (the droplet is a trusted source)
#
# The relay only knows the bhw_intelligence database and only the bhw_app user, so it can't be used to
# reach any other database in the cluster. Run it once as root on the droplet:
#
#   bash setup-db-relay.sh
#
# It asks for the cluster's doadmin password (used once, to create bhw_app; it isn't stored).
# Running it again is safe: it gives bhw_app a new password and prints new settings.

set -euo pipefail

DB_HOST="${DB_HOST:-db-pgsql-blr1-21837-do-user-13768985-0.i.db.ondigitalocean.com}"
DB_PORT="${DB_PORT:-25060}"
DB_NAME="${DB_NAME:-bhw_intelligence}"
ADMIN_USER="${ADMIN_USER:-doadmin}"
APP_USER="${APP_USER:-bhw_app}"
RELAY_PORT="${RELAY_PORT:-6432}"
DIR=/etc/pgbouncer

if [ "$(id -u)" -ne 0 ]; then echo "Run this as root (or with sudo)."; exit 1; fi

PUBLIC_IP="${PUBLIC_IP:-$(curl -fsS --max-time 5 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address || true)}"
if [ -z "$PUBLIC_IP" ]; then read -rp "This droplet's public IP address: " PUBLIC_IP; fi

echo "== Installing PgBouncer and the Postgres client"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq pgbouncer postgresql-client openssl >/dev/null

read -rsp "Password of the cluster's $ADMIN_USER user: " ADMIN_PASS; echo
APP_PASS="$(openssl rand -hex 24)"

echo "== Creating the $APP_USER database user (access to $DB_NAME only)"
PGPASSWORD="$ADMIN_PASS" psql "host=$DB_HOST port=$DB_PORT dbname=$DB_NAME user=$ADMIN_USER sslmode=require" \
  -v ON_ERROR_STOP=1 -v app="$APP_USER" -v pw="$APP_PASS" -v db="$DB_NAME" -q <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'app') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app') \gexec
ALTER ROLE :"app" WITH LOGIN PASSWORD :'pw';
-- doadmin keeps full access (it becomes a member of the app user) and can hand objects over.
GRANT :"app" TO CURRENT_USER;
GRANT CONNECT, TEMPORARY ON DATABASE :"db" TO :"app";
-- The app user owns this database's tables, so migrations run from Vercel can change them.
GRANT USAGE, CREATE ON SCHEMA public TO :"app";
SELECT format('ALTER TABLE public.%I OWNER TO %I', tablename, :'app') FROM pg_tables WHERE schemaname = 'public' \gexec
SELECT format('ALTER VIEW public.%I OWNER TO %I', viewname, :'app') FROM pg_views WHERE schemaname = 'public' \gexec
SQL

echo "== Writing the relay settings"
install -d -o postgres -g postgres -m 750 "$DIR"
if [ ! -f "$DIR/relay.crt" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$PUBLIC_IP" \
    -addext "subjectAltName=IP:$PUBLIC_IP" -keyout "$DIR/relay.key" -out "$DIR/relay.crt" 2>/dev/null
  chown postgres:postgres "$DIR/relay.key" "$DIR/relay.crt"; chmod 600 "$DIR/relay.key"
fi

cat > "$DIR/pgbouncer.ini" <<INI
; Database relay for BHW Intelligence (written by setup-db-relay.sh)
[databases]
; Normal queries from the app (pooled per transaction)
$DB_NAME = host=$DB_HOST port=$DB_PORT dbname=$DB_NAME
; Database changes (prisma migrate) need one connection for the whole run
${DB_NAME}_direct = host=$DB_HOST port=$DB_PORT dbname=$DB_NAME pool_mode=session

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = $RELAY_PORT
auth_type = scram-sha-256
auth_file = $DIR/userlist.txt
pool_mode = transaction
default_pool_size = 5
max_client_conn = 200
ignore_startup_parameters = extra_float_digits,options
client_tls_sslmode = require
client_tls_key_file = $DIR/relay.key
client_tls_cert_file = $DIR/relay.crt
server_tls_sslmode = require
admin_users =
stats_users =
logfile = /var/log/postgresql/pgbouncer.log
pidfile = /var/run/postgresql/pgbouncer.pid
unix_socket_dir = /var/run/postgresql
INI

printf '"%s" "%s"\n' "$APP_USER" "$APP_PASS" > "$DIR/userlist.txt"
chown postgres:postgres "$DIR/pgbouncer.ini" "$DIR/userlist.txt"; chmod 640 "$DIR/pgbouncer.ini" "$DIR/userlist.txt"

echo "== Starting the relay"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow "$RELAY_PORT/tcp" >/dev/null; fi
systemctl enable pgbouncer >/dev/null 2>&1
systemctl restart pgbouncer
sleep 2

echo "== Checking it works"
PGPASSWORD="$APP_PASS" psql "host=127.0.0.1 port=$RELAY_PORT dbname=$DB_NAME user=$APP_USER sslmode=require" -tAc \
  "select count(*) || ' threads in the database' from \"Thread\"" || { echo "The relay didn't answer: see /var/log/postgresql/pgbouncer.log"; exit 1; }

cat <<OUT

==========================================================================================
Done. Put these in Vercel > your project > Settings > Environment Variables
(replace the old values), then Deployments > ... > Redeploy.

DATABASE_URL
postgresql://$APP_USER:$APP_PASS@$PUBLIC_IP:$RELAY_PORT/$DB_NAME?sslmode=require

DIRECT_URL
postgresql://$APP_USER:$APP_PASS@$PUBLIC_IP:$RELAY_PORT/${DB_NAME}_direct?sslmode=require

DATABASE_CA_CERT  (paste all lines, BEGIN to END)
$(cat "$DIR/relay.crt")

On your PC, use the same user in .env (a direct connection, no relay needed):
DATABASE_URL / DIRECT_URL
postgresql://$APP_USER:$APP_PASS@$DB_HOST:$DB_PORT/$DB_NAME?sslmode=require

If the droplet has a DigitalOcean Cloud Firewall, allow inbound TCP $RELAY_PORT in it.
==========================================================================================
OUT
