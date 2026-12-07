#!/usr/bin/env bash
#
# Load the bundled dsh image and deploy the service to a target directory.
#
#   ./install.sh [<path>]           default /opt/dsh
#
# An existing .env is kept, so re-running upgrades the compose file and the
# control scripts in place.

set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

die() { printf 'install: %s\n' "$*" >&2; exit 1; }
say() { printf 'install: %s\n' "$*"; }

target=${1:-/opt/dsh}
[ "$#" -le 1 ] || die 'install.sh takes at most one target path'
case "$target" in
    -*) die "unknown option $target" ;;
esac

command -v docker >/dev/null 2>&1 || die 'docker is required'

tarball="$script_dir/dsh-image.tar.gz"
[ -f "$tarball" ] || die "missing $tarball; run install.sh from the bundle directory"

if [ -f "$tarball.sha256" ]; then
    say 'verifying the image archive'
    ( cd "$script_dir" && sha256sum --check dsh-image.tar.gz.sha256 ) || die 'image archive checksum mismatch'
fi

say 'loading the image'
docker load --input "$tarball"

say "installing into $target"
if ! mkdir -p "$target" 2>/dev/null; then
    die "cannot create $target; run with sudo or pass a writable path"
fi
for file in compose.yaml Caddyfile config.sh start.sh stop.sh env.example; do
    install -m 0644 "$script_dir/$file" "$target/$file"
done
chmod 0755 "$target"/*.sh

if [ -f "$target/.env" ]; then
    say 'kept the existing .env'
else
    install -m 0600 "$script_dir/env.example" "$target/.env"
    say 'wrote .env with defaults'
fi

say "next: cd $target && ./config.sh && ./start.sh"
