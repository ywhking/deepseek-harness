#!/usr/bin/env bash
#
# Stop the deployed dsh service. The Harness home, the workspace, and .env are
# kept, so ./start.sh resumes the same deployment.

set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
cd "$script_dir"

die() { printf 'stop: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || die 'docker is required'
docker compose version >/dev/null 2>&1 || die 'docker compose (v2) is required'
[ -f compose.yaml ] || die 'run stop.sh from the install directory'

printf 'stop: stopping the service\n'
docker compose down
printf 'stop: stopped; the Harness home and workspace directories are kept\n'
