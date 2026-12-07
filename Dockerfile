#
# Deployable dsh image built from this checkout.
#
#   docker build -t dsh .
#   docker run --rm -p 3080:3080 -v dsh-home:/home/node/.dsh dsh
#
# The default command starts the Web GUI on this container's own address.
# Arguments after the image name replace that command and reach `dsh` verbatim,
# so every other surface works the same way:
#
#   docker run --rm dsh --profile headless "summarize the checkout"
#
# The builder compiles the repository, builds the static Landlock launcher that
# the Linux workspace-write sandbox runs commands under, and then reinstalls the
# production dependency closure that the runtime stage keeps. Profiles, sessions,
# and logs live under DSH_HOME; the agent's working directory is DSH_WORKSPACE;
# the Web listener port is DSH_PORT. The first two are environment variables, so
# host directories can be bound over them:
#
#   docker run --rm -p 3080:3080 \
#     -e DSH_HOME=/dsh -v "$HOME/dsh-home:/dsh" \
#     -e DSH_WORKSPACE=/work -v "$HOME/projects:/work" \
#     dsh web
#
#   docker run --rm -p 8080:8080 -e DSH_PORT=8080 dsh web
#
# The Web listener rejects wildcard bind addresses (a process exposed on every
# interface is remote code execution for anyone who reaches the port). A Web
# invocation that names no --host is given this container's own address, so its
# remaining listener flags suffice:
#
#   docker run --rm -p 3080:3080 dsh web --public-url https://app.example/ --trusted-host app.example

ARG NODE_IMAGE=node:24.22.3-bookworm-slim

FROM ${NODE_IMAGE} AS builder

# Point apt and npm at another mirror when the defaults are slow or blocked,
# for example:
#
#   --build-arg APT_MIRROR=mirrors.aliyun.com
#   --build-arg NPM_REGISTRY=https://registry.npmmirror.com
#
# Empty APT_MIRROR keeps the base image's sources; NPM_REGISTRY defaults to the
# registry that wrote pnpm-lock.yaml.
ARG APT_MIRROR=
ARG NPM_REGISTRY=https://registry.npmjs.org

# git stamps the client build with its commit; node-pty compiles against the
# Node headers; the Landlock launcher is a static musl binary, which the release
# build compiles with musl-gcc.
RUN if [ -n "${APT_MIRROR}" ]; then \
        sed -i "s|deb.debian.org|${APT_MIRROR}|g" /etc/apt/sources.list /etc/apt/sources.list.d/*.sources 2>/dev/null || true; \
    fi \
    && apt-get update \
    && apt-get install -y --no-install-recommends g++ git make musl-tools python3 \
    && rm -rf /var/lib/apt/lists/*

# pnpm is pinned to the version that wrote pnpm-lock.yaml.
ARG PNPM_VERSION=11.28.5
RUN npm install --global "pnpm@${PNPM_VERSION}" \
    && pnpm config set registry "${NPM_REGISTRY}" --global

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH

WORKDIR /src
COPY . .

# One shared store for both installs, so the production reinstall runs offline.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store

RUN pnpm run build:artifacts
# The host-only native step inside build:artifacts skips the static Landlock
# launcher, so build both it and the flock addon here.
RUN pnpm exec tsx native/system/scripts/build.ts

# Replace the development install with the production dependency closure. The
# virtual store keeps unreferenced packages, so node_modules is removed first;
# the build output under each package's lib/ and dist/ stays. The history only
# supplied the commit stamped into the client build, so it goes too.
RUN rm -rf .git \
    && find . -maxdepth 6 -type d -name node_modules -prune -exec rm -rf '{}' +
# Harness packages declare the vendored framework as a peer and provide it
# through devDependencies, which a production install drops. A hoisted layout
# resolves those peers from one flat node_modules, as an npm install does.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --prod --ignore-scripts --store-dir /pnpm-store --config.node-linker=hoisted
# --ignore-scripts skips the builds the runtime needs (node-pty's addon, koffi,
# the subprocess install script); this step runs those pending builds. The root
# project's own postinstall installs developer Git hooks and is left out.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm rebuild --pending --filter '!@deepseek-ai/dsh-root' --store-dir /pnpm-store

FROM ${NODE_IMAGE} AS runtime

ARG APT_MIRROR=

# git serves the agent's version-control tools and the Workspace Changes view.
RUN if [ -n "${APT_MIRROR}" ]; then \
        sed -i "s|deb.debian.org|${APT_MIRROR}|g" /etc/apt/sources.list /etc/apt/sources.list.d/*.sources 2>/dev/null || true; \
    fi \
    && apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

# `dsh plugin` forwards to pnpm, which must be on PATH for profile installations
# and reads the registry this build used.
ARG NPM_REGISTRY=https://registry.npmjs.org
ARG PNPM_VERSION=11.28.5
RUN npm install --global "pnpm@${PNPM_VERSION}" \
    && printf 'registry=%s\n' "${NPM_REGISTRY}" > /home/node/.npmrc \
    && chown node:node /home/node/.npmrc

# Host-mountable state: profiles, sessions, and logs live under DSH_HOME, and
# the agent starts in DSH_WORKSPACE. The entrypoint validates both, fails with
# an actionable message when either is not writable, and changes into the
# workspace.
ENV DSH_HOME=/home/node/.dsh \
    DSH_WORKSPACE=/workspace
WORKDIR /workspace

COPY --from=builder /src /opt/dsh
COPY docker/entrypoint.sh /usr/local/bin/dsh-entrypoint

RUN ln --symbolic /opt/dsh/apps/cli/lib/bin.js /usr/local/bin/dsh \
    && chmod 0755 /opt/dsh/apps/cli/lib/bin.js /usr/local/bin/dsh-entrypoint \
    && mkdir --parents "$DSH_HOME" /workspace \
    && chown node:node "$DSH_HOME" /workspace

USER node

# The default Web port. DSH_PORT or --port moves the listener, and the published
# port must match it.
EXPOSE 3080

ENTRYPOINT ["/usr/local/bin/dsh-entrypoint"]
