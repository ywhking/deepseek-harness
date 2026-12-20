# Publish the Web UI behind a reverse proxy

English | [中文](public-deployments.zh.md)

`dsh --profile web` serves the GUI on a loopback port, so a browser on another machine cannot reach it, and the process knows nothing about the address you do use. A reverse proxy in front of it owns that external leg — the public host name, TLS, and the path prefix it strips before forwarding to the listener — and `--public-url` tells DSH which address browsers use:

```sh
dsh --profile web --public-url https://app.example/ui/ --trusted-host app.example
```

## What `--public-url` advertises

`--public-url` accepts an `http://` or `https://` root with an optional mount prefix and normalizes it to end in `/`. It supplies the printed and opened startup URL, `DSH_WEB_URL`, and the Web GUI URL in the agent's runtime context. The webserver keeps serving origin-root routes and never learns the mount. The `publicUrl` config field publishes the same advertisement.

## What the proxy must do

- **Preserve the browser-facing `Host`.** The fence compares the received `Host` against the accepted authorities, so the proxy forwards it unchanged instead of rewriting it to the listener's address.
- **Strip the mount prefix.** The listener answers origin-root routes, so a request for `/ui/api/...` must arrive as `/api/...`.
- **Forward upgrades.** Every request and WebSocket upgrade the page opens must reach the listener with its `Upgrade` and `Connection` headers intact; TLS terminates on the proxy's external leg when it serves HTTPS.
- **Rewrite cookie scope.** A backend serving plain HTTP issues host-only `Path=/` cookies without `Secure`; the proxy then rewrites `Path` to the mount (`/ui/`) and adds `Secure` on its HTTPS leg. A backend listener serving its own TLS already marks the cookie `Secure`, so the proxy only rewrites `Path`.
- **Redirect the bare mount.** `/ui/` is the only entry: it alone exchanges the launch token for the session cookie, and it or `/ui/index.html` serves the document to a browser that already holds that cookie, because the served document resolves URLs against its own directory. A request to `/ui` must arrive as `/ui/`, and the stripped backend cannot reconstruct that external path.

## Trust the authority browsers use

The fence accepts loopback, the listener's own bind address, and every authority `--trusted-host` names. A browser that reaches the deployment under any other authority gets 403 for every API call, however correct the proxy is, so name the browser-visible authority with `--trusted-host`; advertising it with `--public-url` is display only and does not admit it. An entry without a port matches any port, which suits a tunnel that binds a different one each time. The fence only admits the request; the launch token in the printed URL and the signed session cookie authenticate it. TLS, wherever it terminates, changes none of this: the certificate identifies the server to the browser, not the browser to the server.

Neither the advertised URL nor the fence protects the listening port itself, so restrict the port to the trusted proxy or network.

## Secure the external leg

Terminate TLS at the proxy, on the listener itself, or on both; `--public-url` remains an advertisement. An `http://` browser-facing root exposes the launch token in plaintext. An `https://` proxy root protects the browser-to-proxy leg; encryption between proxy and listener depends on the listener's TLS configuration.

To terminate on the listener, pass `--tls-cert` and `--tls-key`, each a path resolved against the process working directory: the certificate file holds the full chain and the key file an unencrypted PEM private key. DSH never obtains, renews, or watches certificates, and the carrier reads the files once, so replace them and reload the listener or restart the process to change them; startup fails on a missing or invalid pair and never falls back to HTTP. The browser applies its own trust store and name checks, so the certificate must cover the hostname or IP you open. The default port stays 3080. Native TLS needs no proxy, but proxy deployments and `--public-url` remain supported independently. A TLS listener marks session cookies `Secure`; keep the public browser-facing leg HTTPS so browsers can return those cookies.

The printed URL carries a process credential, so share it only with intended users.

The [Web app reference](../../../packages/bundle/web-app/README.md#public-deployments) documents the `--public-url`, `--trusted-host`, and `--tls-cert`/`--tls-key` command-line options. In the Web profile, `publicUrl` configures the `web-runtime` row, `trustedHosts` configures the [Connection row](../../../packages/client/connection/README.md), and `tls` configures the [webserver row](../../../docs/subsystems/web-server.md#config).

## Run the Web GUI from a container

The repository's `Dockerfile` builds the same application into an image. Its default command starts `dsh web --no-open` on the container's own non-loopback address, because a wildcard bind is rejected; Docker's published ports and Kubernetes pod networking both reach that address:

```sh
docker build --tag dsh .
docker run --detach --publish 3080:3080 --volume dsh-home:/home/node/.dsh dsh
```

The build installs the workspace and compiles every artifact, so it needs network access to the npm registry, and it reads the checkout's Git commit to stamp the client build. A slow or blocked mirror is replaced with `--build-arg APT_MIRROR=<host>` or `--build-arg NPM_REGISTRY=<url>`; their defaults keep the base image's apt sources and the registry that produced `pnpm-lock.yaml`.

The image seeds its five Web profiles — `web`, `product-manager`, `architect`, `develop`, and `tester` — with two pinned community plugins: `superpowers-dsh` (default `0.5.0`, override with `--build-arg DSH_SUPERPOWERS_VERSION=<version>`) and `@lijian-ui/dsh-im-gateway` (default `0.3.5`, override with `--build-arg DSH_IM_GATEWAY_VERSION=<version>`). The entrypoint copies each seed instance home under `DSH_HOME/instances/<profile>` when that instance does not exist yet, so a fresh mounted home starts with both plugins in all five profiles and pre-seeded containers need no runtime install; existing instances are left unchanged. New custom profiles created from a Web template use the launcher's automatic plugin installation. `@lijian-ui/dsh-im-gateway` is the community fork whose DSH peer range covers 0.2.x; it adds the IM channel settings page to the Web GUI.

The tokenized startup URL is in the container log. Arguments after the image name replace the default command and are forwarded to `dsh`; a Web invocation that names no `--host` also receives the container's own address and `--no-open`, so its remaining listener flags suffice:

```sh
docker run --detach --publish 3080:3080 dsh web --public-url https://app.example/ --trusted-host app.example
docker run --rm dsh --profile headless "summarize this checkout"
```

`DSH_HOME` holds one instance home per profile under `instances/<profile>`, each with its profiles, installed plugins, sessions, and logs; `DSH_WORKSPACE` is the agent's working directory; `DSH_PORT` is the Web listener port (default `3080`), which an explicit `--port` argument overrides. The first two are container paths, so host directories are bound over them without changing the rest of the image:

```sh
docker run --detach --publish 3080:3080 \
  --env DSH_HOME=/dsh --volume "$HOME/dsh-home:/dsh" \
  --env DSH_WORKSPACE=/work --volume "$HOME/projects:/work" \
  dsh web
```

The image runs as the unprivileged `node` user (uid 1000), and the entrypoint fails with an actionable message when either directory is missing or not writable by that user. On a Linux host whose user has another uid, pass `--user "$(id -u):$(id -g)"` and bind directories that user owns. The container's working directory is not the Web UI's Session workspace: the UI registers a Workspace entity, and its first-use directory is `<Documents>/deepseek-harness/default-workspace`. The packaged deployment mounts the workspace at the container home, so the folder picker starts inside the host directory; choose or create the first Workspace there.

The repository's `compose.yaml` reads the host directories from `DSH_HOME_DIR` and `DSH_WORKSPACE_DIR`, and the container paths from `DSH_CONTAINER_HOME` and `DSH_CONTAINER_WORKSPACE`:

```sh
DSH_HOME_DIR=$HOME/dsh-home DSH_WORKSPACE_DIR=$HOME/projects DSH_PORT=3081 docker compose up --detach --build
```

`DSH_IMAGE` selects the image tag the service builds or runs (default `dsh:local`). The compose file listens on and publishes the same `DSH_PORT`; with `docker run`, the published port is chosen independently of the container port. Keep `DSH_*` names out of the repository's own `.env`: dsh reads that file as its launch environment and rejects launch-only variables there.

### Package a deployment

The repository's `build.sh` builds the image, tagged `dsh:<build date>` (for example `dsh:2026.12.06`; `DSH_IMAGE` overrides the tag), saves it as a gzipped archive with a checksum, and assembles a transferable bundle under `dist/`:

```sh
./build.sh
scp -r dist user@host:/tmp/dsh-bundle
```

On the target, `install.sh <path>` verifies and loads the archive, then copies the compose file, the Caddyfile, and the control scripts to that directory. `config.sh` writes `.env` interactively with defaults for the image, the public address browsers use, the proxy port, the home, and the workspace; `start.sh` starts dsh and its Caddy reverse proxy and prints the advertised URL; `stop.sh` stops both and keeps the data directories:

```sh
cd /tmp/dsh-bundle
sudo ./install.sh /opt/dsh
cd /opt/dsh
sudo ./config.sh
sudo ./start.sh
sudo ./stop.sh
```

The bundle binds `DSH_HOME_DIR` at `/dsh` and `DSH_WORKSPACE_DIR` at `/home/node`; those container paths are fixed, so only the host directories appear in `.env`, and the Web UI's folder picker starts inside the host workspace. Only the proxy publishes a port, and dsh admits the public address you configured through `--trusted-host`. The `Caddyfile` comment explains replacing `:8080` with a domain and publishing ports 80 and 443 for automatic HTTPS. The generated `dist/README.md` repeats these steps, and the proxy requirements above apply unchanged to this deployment.

The workspace-write sandbox runs commands under the bundled static Landlock launcher. A host kernel without Landlock, or a container runtime that blocks the Landlock system calls, leaves confinement unavailable: the sandbox fails closed with `SANDBOX_UNAVAILABLE` instead of running commands unconfined.
