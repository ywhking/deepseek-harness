#!/usr/bin/env bash
#
# Start the deployed dsh service and print the Web URL.
#
#   ./start.sh
#
# The proxy is the only published entry; ./stop.sh stops the service.

set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
cd "$script_dir"

die() { printf 'start: %s\n' "$*" >&2; exit 1; }
say() { printf 'start: %s\n' "$*"; }

command -v docker >/dev/null 2>&1 || die 'docker is required'
docker compose version >/dev/null 2>&1 || die 'docker compose (v2) is required'
[ -f .env ] || die 'run ./config.sh first (install.sh creates .env with defaults)'

proxy_port=$(sed -n 's/^DSH_PROXY_PORT=//p' .env | tail -n 1)
[ -n "$proxy_port" ] || proxy_port=8080

say 'starting the service'
if ! docker compose up --detach; then
    die 'compose did not start the service; check DSH_IMAGE in .env and whether install.sh loaded that image'
fi

url=''
for _ in {1..30}; do
    url=$(docker compose logs --no-log-prefix dsh 2>/dev/null | grep -o 'http[s]*://[^ ]*token=[A-Za-z0-9_-]*' | tail -n 1 || true)
    [ -n "$url" ] && break
    [ -n "$(docker compose ps --quiet dsh 2>/dev/null)" ] || break
    sleep 1
done

if [ -z "$(docker compose ps --quiet dsh 2>/dev/null)" ]; then
    printf 'start: the dsh service did not stay up; recent logs:\n' >&2
    docker compose logs --no-log-prefix dsh 2>&1 | tail -n 40 >&2 || true
    exit 1
fi

if [ -n "$url" ]; then
    token=${url##*token=}
    printf 'start: dsh is running at %s\n' "$url"
    printf 'start: from this host: http://localhost:%s/?token=%s\n' "$proxy_port" "$token"
else
    printf 'start: dsh is running; read the tokenized URL with: docker compose logs --no-log-prefix dsh\n'
fi
