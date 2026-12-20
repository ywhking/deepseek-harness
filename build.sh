#!/usr/bin/env bash
#
# Build the dsh container image and assemble a transferable deployment bundle
# under dist/.
#
# Run it from the repository root as ./build.sh. This script is build-machine
# only and never enters the bundle; deploy/ holds the files that do: the deploy
# compose file, the environment template, and the install/config/start/stop
# scripts.
#
# Environment overrides:
#   DSH_IMAGE      image tag to build (default dsh:<build date>, for example
#                  dsh:2026.12.06)
#   NODE_IMAGE     base image for the Dockerfile
#   APT_MIRROR     Debian mirror for the image build
#   NPM_REGISTRY   npm registry for the image build
#   DSH_SUPERPOWERS_VERSION  superpowers-dsh version baked into the seeded profiles
#   DSH_IM_GATEWAY_VERSION   @lijian-ui/dsh-im-gateway version baked into the seeded profiles
#   DOCKER_BUILD_FLAGS  extra flags for docker build, for example --network=host
#
# Copy dist/ to the target and run install.sh there.

set -euo pipefail

die() { printf 'build: %s\n' "$*" >&2; exit 1; }
say() { printf 'build: %s\n' "$*"; }

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
deploy_dir=$root/deploy
dist=$root/dist

[ -f "$root/package.json" ] || die "build.sh must sit at the repository root (no package.json in $root)"
for file in compose.yaml Caddyfile config.sh install.sh start.sh stop.sh env.example; do
    [ -f "$deploy_dir/$file" ] || die "missing deploy/$file; run build.sh from the repository root"
done

command -v docker >/dev/null 2>&1 || die 'docker is required'

version=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$root/package.json" | head -n 1)
[ -n "$version" ] || die "cannot read the version from $root/package.json"
image=${DSH_IMAGE:-dsh:$(date +%Y.%m.%d)}

say "building $image from $root"
build_args=(--tag "$image")
if [ -n "${DOCKER_BUILD_FLAGS:-}" ]; then
    # Intentional word splitting: the value is a flag list, not one argument.
    build_args+=(${DOCKER_BUILD_FLAGS})
fi
if [ -n "${NODE_IMAGE:-}" ]; then
    build_args+=(--build-arg "NODE_IMAGE=$NODE_IMAGE")
fi
if [ -n "${APT_MIRROR:-}" ]; then
    build_args+=(--build-arg "APT_MIRROR=$APT_MIRROR")
fi
if [ -n "${NPM_REGISTRY:-}" ]; then
    build_args+=(--build-arg "NPM_REGISTRY=$NPM_REGISTRY")
fi
if [ -n "${DSH_SUPERPOWERS_VERSION:-}" ]; then
    build_args+=(--build-arg "DSH_SUPERPOWERS_VERSION=$DSH_SUPERPOWERS_VERSION")
fi
if [ -n "${DSH_IM_GATEWAY_VERSION:-}" ]; then
    build_args+=(--build-arg "DSH_IM_GATEWAY_VERSION=$DSH_IM_GATEWAY_VERSION")
fi
docker build "${build_args[@]}" "$root"

mkdir -p "$dist"
# Drop bundle files from an earlier build so a removed file cannot ship stale.
find "$dist" -maxdepth 1 -type f ! -name 'dsh-image.tar.gz' ! -name 'dsh-image.tar.gz.sha256' -delete
rm -f "$dist/dsh-image.tar.gz" "$dist/dsh-image.tar.gz.sha256"
say 'saving the image (the archive is several hundred megabytes)'
docker save "$image" | gzip > "$dist/dsh-image.tar.gz"
( cd "$dist" && sha256sum dsh-image.tar.gz > dsh-image.tar.gz.sha256 )

for file in compose.yaml Caddyfile config.sh install.sh start.sh stop.sh env.example; do
    install -m 0644 "$deploy_dir/$file" "$dist/$file"
done
chmod 0755 "$dist"/*.sh
sed "s|__DSH_IMAGE__|$image|g" "$deploy_dir/env.example" > "$dist/env.example"
chmod 0644 "$dist/env.example"

cat > "$dist/README.md" <<EOF
# dsh deployment bundle

Image: \`$image\` (dsh $version).

## Install

    ./install.sh /opt/dsh     # load the image and copy this bundle there
    cd /opt/dsh
    ./config.sh               # write .env with the deployment settings
    ./start.sh                # start the Web UI and print its URL
    ./stop.sh                 # stop it

The install directory holds \`compose.yaml\`, \`Caddyfile\`, the control scripts,
and \`.env\`. The Harness home and the agent workspace live in the directories
\`.env\` names, and the workspace must not be the install directory: dsh reads
\`<workspace>/.env\` as its launch environment and rejects \`DSH_*\` names there.
The workspace is mounted at the container home, so the Web UI's folder picker
starts inside it; create or choose the first Workspace there.

Only the Caddy proxy publishes a port; browsers open
\`http://<public host>:<proxy port>/\` and dsh admits that host through
\`--trusted-host\`. Replace \`:8080\` in \`Caddyfile\` with a domain and publish
ports 80 and 443 for automatic HTTPS.
EOF

say "image:  $image"
say "bundle: $dist"
say 'next: copy dist/ to the target and run ./install.sh <path>'
ls -lh "$dist"
