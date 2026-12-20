#!/bin/sh
#
# Start dsh in a container. With no arguments this runs the `web` profile on the
# container's own non-loopback address, which Docker's published ports and
# Kubernetes pod networking address; the Web listener rejects wildcard binds.
# Any argument replaces the default command and reaches `dsh` unchanged, except
# that a Web profile invocation without --host is given the container address,
# so the other listener flags stay enough on their own. The selected profile may
# be passed as the shorthand `dsh <profile>`, `--profile <profile>`, or
# `--profile=<profile>`; `web`, `product-manager`, `architect`, `develop`, `tester`, existing profiles
# bundling `dsh-web-app`, `dsh-product-manager`, `dsh-architect`, `dsh-develop`, or `dsh-tester`, and custom
# profiles created from any of those shipped templates receive the Web defaults.
# Non-Web profiles pass through.

set -eu

if [ "$#" -eq 0 ]; then
    set -- web
fi

# DSH_HOME holds instances (each with its profiles, sessions, and logs); DSH_WORKSPACE is the working
# directory the agent starts in. Both are configurable so a deployment can
# mount host directories over them, and both must be writable: the default
# permission preset writes sessions and workspace files.
: "${DSH_HOME:=/home/node/.dsh}"
: "${DSH_WORKSPACE:=/workspace}"
: "${DSH_PROFILE_SEED:=/opt/dsh-seed/instances}"
export DSH_HOME DSH_WORKSPACE

# Docker initializes a fresh named volume from the image, but a host bind mount
# starts empty and hides the image's own DSH_HOME; copy the seed instance homes
# into a home that has none so the bundled plugins are present on first start. An
# existing instance is never touched.
seed_profiles() {
    [ -d "$DSH_PROFILE_SEED" ] || return 0
    for seed in "$DSH_PROFILE_SEED"/*; do
        [ -d "$seed" ] || continue
        name=${seed##*/}
        target="$DSH_HOME/instances/$name"
        if [ -e "$target" ]; then
            continue
        fi
        if ! mkdir -p "$DSH_HOME/instances" || ! cp -a "$seed" "$target"; then
            echo "dsh: cannot seed instance $name into $target; make DSH_HOME writable" >&2
            exit 1
        fi
    done
}

if ! mkdir -p "$DSH_HOME" 2>/dev/null || [ ! -w "$DSH_HOME" ]; then
    echo "dsh: DSH_HOME=$DSH_HOME is not writable by uid $(id -u); bind-mount it or run with --user <uid>:<gid>" >&2
    exit 1
fi
seed_profiles
if [ ! -d "$DSH_WORKSPACE" ]; then
    echo "dsh: DSH_WORKSPACE=$DSH_WORKSPACE is not a directory; bind-mount the workspace there" >&2
    exit 1
fi
if [ ! -w "$DSH_WORKSPACE" ]; then
    echo "dsh: DSH_WORKSPACE=$DSH_WORKSPACE is not writable by uid $(id -u); the workspace needs write access" >&2
    exit 1
fi
cd "$DSH_WORKSPACE"

is_web_profile() {
    case "$1" in
        web|product-manager|architect|develop|tester) return 0 ;;
    esac
    manifest="$DSH_HOME/instances/$1/profiles/$1/package.json"
    if [ -f "$manifest" ] \
        && grep -q -e '"@deepseek-ai/dsh-web-app"' \
            -e '"@deepseek-ai/dsh-product-manager"' \
            -e '"@deepseek-ai/dsh-architect"' \
            -e '"@deepseek-ai/dsh-develop"' \
            -e '"@deepseek-ai/dsh-tester"' "$manifest" 2>/dev/null; then
        return 0
    fi
    return 1
}

profile=''
template=''
expect=''
first=1
for argument in "$@"; do
    if [ -n "$expect" ]; then
        case "$expect" in
            profile) profile=$argument; expect='' ;;
            template) template=$argument; expect='' ;;
            patch) expect='' ;;
        esac
        continue
    fi
    if [ "$first" -eq 1 ]; then
        first=0
        case "$argument" in
            plugin) break ;;
            -*) ;;
            *) profile=$argument; continue ;;
        esac
    fi
    case "$argument" in
        --profile) expect=profile ;;
        --profile=*) profile=${argument#--profile=} ;;
        --from-default-profile) expect=template ;;
        --from-default-profile=*) template=${argument#--from-default-profile=} ;;
        --patch) expect=patch ;;
        --patch=*) ;;
        --dump-config|--dump-config-schema|--dump-default-config) ;;
        -h|--help|-V|--version) break ;;
        -*) break ;;
        *) break ;;
    esac
done

web=0
if [ -n "$profile" ] && is_web_profile "$profile"; then
    web=1
elif [ "$web" -eq 0 ] && [ -n "$template" ]; then
    case "$template" in
        web|product-manager|architect|develop|tester) web=1 ;;
    esac
fi

if [ "$web" -eq 1 ]; then
    host=0
    port=0
    dump=0
    no_open=0
    for argument in "$@"; do
        case "$argument" in
            --host|--host=*) host=1 ;;
            --port|--port=*) port=1 ;;
            --dump-config|--dump-config-schema|--dump-default-config) dump=1 ;;
            --no-open) no_open=1 ;;
        esac
    done
    # Dump modes reject the app arguments below, so they pass through untouched.
    if [ "$dump" -eq 0 ]; then
        if [ "$host" -eq 0 ]; then
            address=$(hostname -i 2>/dev/null | awk 'NF { print $1; exit }' || true)
            if [ -z "$address" ]; then
                echo 'dsh: no non-loopback address found; pass --host or run another surface' >&2
                exit 1
            fi
            set -- "$@" --host "$address"
        fi
        if [ "$no_open" -eq 0 ]; then
            set -- "$@" --no-open
        fi
        if [ "$port" -eq 0 ] && [ -n "${DSH_PORT:-}" ]; then
            case "$DSH_PORT" in
                *[!0-9]*)
                    echo "dsh: DSH_PORT must be a decimal port number, got $DSH_PORT" >&2
                    exit 1
                    ;;
            esac
            set -- "$@" --port "$DSH_PORT"
        fi
    fi
fi

exec dsh "$@"
