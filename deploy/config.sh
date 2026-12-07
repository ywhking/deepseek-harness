#!/usr/bin/env bash
#
# Configure the deployment interactively and write .env next to this script.
# An empty answer keeps the value shown in brackets.

set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
cd "$script_dir"
env_file=$script_dir/.env

die() { printf 'config: %s\n' "$*" >&2; exit 1; }

current() { # name: the value already in .env, if any
    [ -f "$env_file" ] || return 0
    local line
    line=$(grep -E "^$1=" "$env_file" | tail -n 1 || true)
    [ -n "$line" ] || return 0
    printf '%s' "${line#*=}"
}

example() { # name: the value shipped in env.example, if any
    [ -f "$script_dir/env.example" ] || return 0
    local line
    line=$(grep -E "^$1=" "$script_dir/env.example" | tail -n 1 || true)
    [ -n "$line" ] || return 0
    printf '%s' "${line#*=}"
}

pick() { # name default: the current value, else the default
    local value
    value=$(current "$1")
    if [ -n "$value" ]; then printf '%s' "$value"; else printf '%s' "$2"; fi
}

ask() { # label default: the prompt goes to stderr so callers can capture the answer
    local value
    printf '%s [%s]: ' "$1" "$2" >&2
    IFS= read -r value || value=''
    if [ -n "$value" ]; then printf '%s' "$value"; else printf '%s' "$2"; fi
}

resolve() { # path: absolute location, whether or not it exists yet
    ( cd -- "$1" 2>/dev/null && pwd -P ) || printf '%s' "$1"
}

image=$(pick DSH_IMAGE "$(example DSH_IMAGE)")
[ -n "$image" ] || image=dsh:local
public_host=$(pick DSH_TRUSTED_HOST localhost)
proxy_port=$(pick DSH_PROXY_PORT 8080)
home_dir=$(pick DSH_HOME_DIR ./.dsh)
work_dir=$(pick DSH_WORKSPACE_DIR ./workspace)
key=$(current DEEPSEEK_API_KEY)

printf 'Configure the dsh deployment. An empty answer keeps the bracketed default.\n'
image=$(ask 'Image' "$image")
public_host=$(ask 'Public host or IP (no scheme, no port)' "$public_host")
case "$public_host" in
    ''|*[!A-Za-z0-9.-]*) die 'the public host must be a hostname or IPv4 address without a scheme or port' ;;
esac
proxy_port=$(ask 'Proxy port' "$proxy_port")
case "$proxy_port" in
    ''|*[!0-9]*) die 'the proxy port must be a number' ;;
esac
if [ "$proxy_port" -lt 1 ] || [ "$proxy_port" -gt 65535 ]; then
    die 'the proxy port must be between 1 and 65535'
fi
home_dir=$(ask 'Host home directory' "$home_dir")
work_dir=$(ask 'Host workspace directory' "$work_dir")

if [ "$(resolve "$work_dir")" = "$(pwd -P)" ]; then
    die 'the workspace must not be the install directory: dsh would read its .env as the launch environment'
fi

if [ -t 0 ]; then
    prompt='DeepSeek API key'
    if [ -n "$key" ]; then prompt="$prompt [keep current]"; else prompt="$prompt [empty]"; fi
    printf '%s: ' "$prompt" >&2
    IFS= read -r -s new_key || new_key=''
    printf '\n' >&2
    if [ -n "$new_key" ]; then key=$new_key; fi
fi

if [ "$proxy_port" -eq 80 ]; then
    public_url="http://$public_host/"
else
    public_url="http://$public_host:$proxy_port/"
fi

# Keep keys this script does not manage instead of dropping them on rewrite.
extra=''
if [ -f "$env_file" ]; then
    extra=$(grep -Ev '^[[:space:]]*(#|$)' "$env_file" 2>/dev/null \
        | grep -Ev '^(DSH_IMAGE|DSH_PROXY_PORT|DSH_TRUSTED_HOST|DSH_PUBLIC_URL|DSH_HOME_DIR|DSH_WORKSPACE_DIR|DSH_CONTAINER_HOME|DSH_CONTAINER_WORKSPACE|DEEPSEEK_API_KEY)=' || true)
fi

tmp=$(mktemp "$script_dir/.env.XXXXXX")
{
    printf '%s\n' '# Written by config.sh; docker compose reads it for interpolation.'
    printf '%s\n' '# dsh never reads this file; keep DSH_* names out of the workspace .env.'
    printf 'DSH_IMAGE=%s\n' "$image"
    printf 'DSH_PROXY_PORT=%s\n' "$proxy_port"
    printf 'DSH_TRUSTED_HOST=%s\n' "$public_host"
    printf 'DSH_PUBLIC_URL=%s\n' "$public_url"
    printf 'DSH_HOME_DIR=%s\n' "$home_dir"
    printf 'DSH_WORKSPACE_DIR=%s\n' "$work_dir"
    printf 'DEEPSEEK_API_KEY=%s\n' "$key"
    if [ -n "$extra" ]; then printf '%s\n' "$extra"; fi
} > "$tmp"
chmod 0600 "$tmp"
mv "$tmp" "$env_file"

created=()
for dir in "$home_dir" "$work_dir"; do
    if [ ! -d "$dir" ]; then
        mkdir -p "$dir"
        created+=("$dir")
    fi
done
if [ "$(id -u)" -eq 0 ] && [ "${#created[@]}" -gt 0 ]; then
    # The dsh container runs as the image's node user (uid 1000) and must write
    # both; directories that already existed keep their ownership.
    chown -R 1000:1000 "${created[@]}"
fi

printf 'config: wrote %s\n' "$env_file"
printf 'config: the Web UI will be at %s\n' "$public_url"
printf 'config: next, run ./start.sh\n'
