# `@deepseek-ai/dsh`

English | [中文](README.zh.md)

The `dsh` command is the sole supported Node application launcher: profiles are ordered stacks of plugin-bundle patch layers under the user's own overrides. SDK and ACP are profiles, not separate public bins. The Python runtime wheel packages this same command; the SDK defaults to `sdk`, and the minimal example selects `sdk-minimal`. [`src/args.ts`](src/args.ts) owns the command grammar, and [`src/bin.ts`](src/bin.ts) loads only the selected runner. Invalid commands, options from another mode, and fatal configuration or boot failures exit nonzero.

## Entry modes

| Command | Purpose |
|---|---|
| `dsh <name>` / `dsh --profile <name>` | Boot the named profile in its default instance home under `$DSH_HOME/instances/<name>`; profile files live at `instances/<name>/profiles/<name>`. |
| `dsh <name> --instance [instance]` | Boot the profile in a named instance home under `$DSH_HOME/instances/<instance>`; omit the name to use the profile name. The same profile can run in several instances. |
| `dsh --profile <name> --from-default-profile <template>` | Replace a custom profile with a fresh copy of a shipped template, then boot it. |
| `dsh --profile <name> --help` | Print the selected profile's command-line options via its mounted app plugin. |
| `dsh plugin --profile <name> <pnpm args>` | Manage a profile's plugins by forwarding to pnpm in the profile directory. |

The invoking directory is the default workspace root. Shipped profiles listed in [`@deepseek-ai/dsh-official-bundles`](../../packages/util/official-bundles/README.md) auto-initialize on first use from their templates. Create or reset another profile at a non-shipped name with `--from-default-profile`, or initialize a base-backed profile through `dsh plugin`. The `desktop` name is reserved for the Electron-owned profile, so the CLI rejects boot and config-dump requests for it. The npm CLI also rejects its plugin-management requests; the [Desktop-installed command](../desktop/README.md#bundled-command-runtime) can manage the initialized Desktop profile using that installation’s runtime.

## App arguments

The launcher parses only its own flags and hands everything after them to the booted profile, where any injected app plugin may parse the shared immutable snapshot ([`dsh-cmdline`](../../packages/boot/cmdline/README.md)). The first token the launcher does not recognize starts the app's arguments:

```sh
dsh --profile web --port 8080       # --port belongs to the web app
dsh --profile tui --resume <id>     # example, assuming the tui profile is installed; --resume belongs to the terminal app
dsh --profile headless "run the tests"
dsh --profile web --help            # the web app's flags, not the launcher's
dsh --help                          # the launcher's own help
```

Every profile launch runs in an instance. `--instance [name]` is a launcher flag and must precede app arguments, as in `dsh web --instance alpha --port 3081`; omitting it, or writing `--instance` without a name, uses the profile name as the instance name, so `dsh web` boots instance `web`. The launcher resolves the base home from the inherited `$DSH_HOME` or `~/.dsh`, points the process's `DSH_HOME` at `<baseHome>/instances/<instance>` before boot, and keeps that instance's own profiles, plugins, credentials, sessions, settings, logs, and cache there. An explicit non-blank `DSH_AGENTS_HOME` stays shared; otherwise the launcher defaults it to `<instanceHome>/agents`. Concurrent Web instances need distinct `--port` values; without one, the existing 3080 default and port-conflict failure apply. `dsh plugin --instance <name> --profile <profile> ...` manages an instance's profile, and the config dumps accept the same flag.

<a id="profiles"></a>
## Profiles

A profile directory holds a `package.json` (out-of-tree plugin dependencies plus the profile manifest `dsh.profile` with its ordered `bundles` list) and a `cordis.patch.yml` (the user's own patch layer). The [profile-boot reference](reference/README.md#profile-boot) owns exact layer precedence, live-reload (`dsh-hmr`) defaults, and launcher flags; [`@deepseek-ai/dsh-official-bundles`](../../packages/util/official-bundles/README.md) owns the shipped profile list and in-box bundle tuples. [Plugin Manager](../../packages/boot/plugin-manager/README.md) shares package operations and the profile write lock with `dsh plugin`; package updates retain disabled bundle selections. CLI package commands inherit authentication variables and terminal descriptors, including interactive build approval; service calls retain their scrubbed environment and captured diagnostics.

Installation and profile startup enforce the declared `engines.dsh` range, or DSH peer ranges when it is absent, against the same runtime version shown by `dsh --version`. Incompatible plugins require an explicitly acknowledged exact-version exemption. The [plugin manager's compatibility reference](../../packages/boot/plugin-manager/README.md#version-compatibility-and-exemptions) documents `version-exemptions`, `allow-version`, `revoke-version`, persistence, and risks.

Bundles named in `dsh.profile.bundles` resolve from the dsh installation first, then from the profile's own `node_modules`, where pnpm installs out-of-tree plugins.

Use `--dump-default-config` and `--dump-config` to inspect the composed tree without booting it. `--dump-config-schema` imports the composed tree's declared plugin schemas and prints JSON Schema for entries and patches instead of configuration values; read the [schema-dump safety and scope](reference/README.md#config-schema-dump) before inspecting untrusted plugins.

The [CLI behavior reference](reference/README.md) owns exact layer precedence, flags, shutdown behavior, deployment defaults, and source execution. The [startup and reload failure table](../../packages/boot/app-boot/README.md#startup-and-reload-failures) compares optional and required plugin failures with configuration HMR.

## Default plugins for new Web profiles

A launch that creates a Web profile — any profile whose `dsh.profile.bundles` includes `@deepseek-ai/dsh-web-app`, covering the shipped `web`, `product-manager`, `architect`, `develop`, and `tester` profiles and custom profiles created or replaced from a Web template — installs the pinned plugins `superpowers-dsh@0.5.0` and `@lijian-ui/dsh-im-gateway@0.3.5` before loading profile layers. The install uses the same package-operation path as `dsh plugin` with `--allow-build=protobufjs` approved for the IM gateway dependency tree. A `.dsh-auto-install.json` marker in the profile directory records `pending` or `installed` plus the pinned plugin list: success writes `installed` and prints the installed plugins on stderr; failure warns with the reason, operation log path when available, and a manual `dsh plugin ... add` command, continues booting, and leaves `pending` so the next launch retries.

Profiles without the marker predate automatic installation and are left unchanged; config dumps write a `pending` marker for a newly created or replaced Web profile without installing, and `dsh plugin` initialization neither writes a marker nor triggers installation. A non-empty `DSH_AUTO_INSTALL_DISABLED` skips installation without a warning and leaves a pending marker for a later launch. The [behavior reference](reference/README.md#automatic-plugin-installation) defines the exact marker and command semantics. Docker images pre-seed the five Web profile instances with both plugins, so those containers need no runtime install; custom Web profiles in a container use this launcher path.

## Optional overlays

`config/examples/` ships opt-in overlays for GitHub review webhooks, memory MCP servers, [cross-Session messages](../../docs/user/session-control.md) in Web profiles, and runtime Cordis tools. They are never part of a default profile; the [user guides](../../docs/user/guide/index.md) and [developer practice guides](../../docs/user/develop/practice/index.md) own setup and safety instructions.

## Installed payload

The published tarball carries the bundled runtime under `lib/`, the TypeScript under `src/`, the declaration and JavaScript maps beside the files they describe, and the documentation under `docs/`. `docs/` is build output: a complete `pnpm run build` or `pnpm run build:official` stages it once as the last artifact step, and packing publishes that staged copy; the package declares no lifecycle script.

`docs/` holds the documentation website's pages plus every upgrade guide, with the assets those pages reference. `docs/upgrade-guide/README.md` is generated during staging: it groups the guides by the release each `v<T>` directory upgrades from and lists each guide's title, English and Chinese descriptions, and relative paths. The Desktop application carries the same `docs/` and `src/` inside its `app.asar`. The generated `persistence-changes/` records, the `i18n/` guidelines, and the `*.i18n.yaml` consistency records are not published. Its pages keep the repository's relative links, so a link into `../packages/**` or into the omitted `persistence-changes/` records resolves only in a checkout.

## Development

Production runs require built package and frontend artifacts. From the repository root, run `pnpm run build` separately, then use `pnpm dsh <args...>` to run the TypeScript entry and forward every argument; the [source-execution reference](reference/README.md#source-execution) owns the module-resolution contract.

The `@deepseek-ai/dsh/profile-boot` export provides the shared profile lifecycle to the Desktop host. A resolved application profile supplies its own installation anchor for runtime package resolution while retaining the Harness home patch, proxy environment, telemetry switch, patch reload, and bounded shutdown.

Packaged installations call the same `runCli()` entry with their package-manager executable. The Desktop carrier also enables plugin operations for its initialized profile; npm launches omit these options. Installation-owned package environments apply only to plugin package operations; the invoking directory, ordinary profile selection, and agent-shell PATH retain their CLI meanings.

The [Web failure matrix](tests/profiles/web/tests/web-failure-matrix.expected.e2e.ts) runs the built CLI through startup failures and native configuration HMR with `awaitWriteFinish` enabled in `test:expected`. It verifies authenticated HTTP responses, diagnostics, recovery, process exits, and disposal without model API calls; the [startup acceptance](tests/profiles/web/tests/web-best-effort-startup.expected.e2e.ts) also covers the shipped required Web dependencies and port conflicts.
