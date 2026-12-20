# CLI Instance Launch Design

Date: 2026-12-20 · Status: Approved

## 1. Intent

Let one machine run several DeepSeek Harness instances concurrently through `dsh <profile>`, with each instance isolated from the others. A person can launch the same profile more than once, for example `dsh web --instance alpha --port 3081` and `dsh web --instance beta --port 3082`, and each instance keeps its own Harness home, profiles, plugins, credentials, sessions, settings, logs, and cache.

Before this change every `dsh <profile>` invocation shared `$DSH_HOME` (default `~/.dsh`), and profile directories lived under `$DSH_HOME/profiles/<profile>`. Two Web profiles also defaulted to listener port 3080. The change makes every profile launch run in an instance: the instance name defaults to the profile name, and `--instance [name]` overrides it, selecting an isolated Harness home under `$DSH_HOME/instances/<name>`. Concurrent Web instances rely on the existing Web `--port` flag for distinct listening ports.

## 2. Goals

- `dsh <profile>` boots the profile inside an isolated instance home at `$DSH_HOME/instances/<name>`, where `$DSH_HOME` is the base Harness home resolved from the inherited environment or `~/.dsh`; the default instance name is the profile name. `--instance <name>` overrides the name, and `--instance` without a value also uses the profile name.
- The launcher sets `DSH_HOME` to the instance home before environment loading, profile resolution, plugin boot, and startup diagnostics, so every home-derived location is isolated without per-plugin changes.
- A defaulted `DSH_AGENTS_HOME` is isolated to `<instanceHome>/agents`; an inherited non-blank `DSH_AGENTS_HOME` remains authoritative and can intentionally share one agents root.
- The same profile can run in multiple instances at once because each instance has its own profile tree, locks, and plugin state.
- `--instance` works for profile boot, the three config dumps, and `dsh plugin`, so an instance's profiles and plugins can be inspected and managed.
- Omitting `--instance` or passing it without a value uses the profile name; the base home is the parent of `instances/`, not itself the profile home. The Desktop-managed `desktop` profile keeps its base-home `profiles/desktop` location for Desktop's installed carrier.
- Web listening ports remain user-specified through the existing Web app `--port` flag; omitting it keeps the existing default 3080 and existing `EADDRINUSE` startup failure.

## 3. Non-goals

- No automatic port allocation, persisted port registry, or launcher-level port flag. Concurrent Web instances must pass distinct `--port` values, or set a port in their profile configuration; a missing port falls back to 3080.
- No copying, inheriting, or linking of profiles, plugins, credentials, settings, or base-home patch files into a new instance. Shipped profiles auto-initialize inside an instance exactly as they do in a home; custom profiles are initialized inside the instance.
- No `dsh instance list/remove` commands. Removing an instance means deleting its directory after stopping its processes.
- No mutual exclusion between two processes started with the same instance name. They share one instance home and its state; Web port conflicts still surface as the existing bind error.
- No isolation of the operating-system home (`HOME`/`USERPROFILE`), OS temporary directories, project/workspace directories, the shared Python SDK resource cache (`DSH_RESOURCE_CACHE`), read-only installation artifacts, or bundled skill files.
- No override or restriction of explicit absolute paths configured in profile patches or plugin configuration, such as a credentials `path`, storage root, attachment root, or workspace path. The isolation guarantee covers locations derived from `DSH_HOME` and the defaulted `DSH_AGENTS_HOME`; an explicitly configured absolute path is honored as written, even when it points into the base home or another shared directory.
- No changes to Desktop, the Python/TypeScript SDK launchers, profile composition, session formats, persistence types, or the Web startup flags. SDK callers already choose a home through their own `dshHome` option.
- No new model-visible input, prompt content, tool, or Session event.

## 4. Approaches considered

### Instance home isolation

- **Chosen: full isolated instance home.** Each instance name maps to `$DSH_HOME/instances/<name>`, and the launcher points `DSH_HOME` there. Profiles, plugins, credentials, sessions, settings, attachments, logs, and caches are all instance-local. The user asked for instances to be mutually isolated; full isolation leaves no profile, plugin-installation, or configuration coupling between instances.
- **Rejected: isolated data home with shared profile definitions.** Keep profiles and plugins at the base `$DSH_HOME/profiles` while placing only runtime data in the instance home. This avoids reinstalling plugins per instance, but profile patches, plugin selections, and config-editor writes would leak across instances, contradicting the isolation goal.
- **Rejected: profile name as instance identity.** Treat `dsh web` and `dsh product-manager` as isolated instances automatically. This cannot run the same profile twice concurrently, which the user requires.

### Port assignment

- **Chosen: explicit Web `--port`, default 3080.** The existing Web app owns `--port`; the launcher only adds instances. A user runs concurrent Web instances with distinct `--port` values, and an omitted port keeps today's 3080 fallback and `EADDRINUSE` diagnostic. This matches the user's selection: port specification stays explicit, with the existing default.
- **Rejected: persistent automatic port allocation.** Assign each instance the lowest free port and store it in the instance home. It removes the need to pass a port, but hides the port decision and adds a registry and locking surface the user did not choose.
- **Rejected: OS-assigned port (`--port 0`) as the default for named instances.** It guarantees distinct ports, but the port changes across restarts, breaking bookmarked URLs and existing browser cookies.

### Command-line surface

- **Chosen: launcher flag `--instance [name]`.** It fits the existing launcher-owned flag boundary and pairs with `--profile`; omitting the value or the flag defaults to the profile name. The flag is accepted on profile boot, config dumps, and the `plugin` command.
- **Rejected: `DSH_INSTANCE` environment variable only.** Environment variables cannot express an instance alongside a per-invocation plugin command, are easy to leave set accidentally, and have no existing profile analogue.
- **Rejected: qualify the profile argument as `<instance>/<profile>`.** It overloads the profile name grammar and makes `dsh <profile>` no longer a plain profile name.

## 5. Design

### 5.1 Command-line surface

Launcher options remain `dsh <profile> [launcher options] [app args...]`, with the existing rule that the first token the launcher does not recognize starts the app's arguments. Every profile command runs in an instance; the default instance name is the profile name. Add an optional-value `--instance [name]` launcher option:

```sh
dsh web --instance alpha --port 3081
dsh --profile web --instance beta --port 3082
dsh web                                       # instance web: $DSH_HOME/instances/web
dsh web --instance                            # bare flag also uses instance web
dsh web --instance alpha --no-open            # no --port: Web default 3080 applies
dsh web --instance alpha --dump-config        # compose the instance's profile tree
dsh web --instance alpha --from-default-profile web
dsh plugin --profile web --instance alpha add <package>
dsh plugin --instance alpha --profile web why <package>
```

- `--instance` must appear before app arguments because it is a launcher option. `--port`, `--host`, `--no-open`, and the other Web flags remain app arguments forwarded verbatim after the launcher flag boundary. The launcher does not reserve or scan for the spelling after that boundary: a later `--instance` belongs to the booted app exactly like a later `--profile` or `--patch`, and the app owns whether it accepts, rejects, or defines that flag. The Web app's own argument parser rejects it as an unknown option; the launcher makes no failure guarantee for flags beyond its boundary.
- The option is accepted by profile boot, `--dump-config`, `--dump-default-config`, `--dump-config-schema`, and the `plugin` subcommand. Each invocation type carries the resolved instance name; the Desktop-managed `desktop` profile keeps base-home behavior for Desktop's carrier. The plugin subcommand accepts `--instance` and `--profile` in either order before forwarded pnpm arguments.
- Selecting `--instance` more than once fails as a usage error, matching repeated `--profile`. An omitted or empty `--instance` value resolves to the profile name.
- Instance names use the same rule as profile names: non-empty, not `.` or `..`, without `/` or `\`, and not `node_modules`. An explicit invalid name fails before any filesystem write with `dsh: invalid instance name <json>` and a nonzero exit; a defaulted profile name follows the same validation.
- Launcher help and examples document `--instance`, the `dsh <profile> --instance <name> --port <port>` Web form, and the `dsh plugin --instance ...` form.

### 5.2 Instance home and environment

Resolve the base Harness home exactly as today (`resolveDshHome`: explicit override, `$DSH_HOME`, then `~/.dsh`) before applying the instance, with the instance name defaulting to the profile name, then derive:

```text
instanceName = --instance value, or the profile name when omitted/empty
baseHome     = resolveDshHome()              # inherited $DSH_HOME or ~/.dsh
instanceHome = <baseHome>/instances/<instanceName>
agentsHome   = <instanceHome>/agents
```

Immediately after argument parsing and before any environment layer, profile load, plugin import, or dump runs, the launcher updates its process environment:

1. `DSH_HOME = instanceHome`.
2. If inherited `DSH_AGENTS_HOME` is unset or whitespace-only, `DSH_AGENTS_HOME = agentsHome`. A non-blank inherited `DSH_AGENTS_HOME` is kept unchanged so the user can deliberately share one agents root across instances.

The launcher does not inspect or unwrap an instance home inherited as `DSH_HOME`. Because the base home is always the inherited resolved home, running `dsh --instance beta` from a process whose `DSH_HOME` already names an instance home (for example `$DSH_HOME/instances/alpha`) places beta at `<alpha>/instances/beta`. A user who wants a sibling instance beside alpha sets `DSH_HOME` to the original base home for that launch. The launcher sets `DSH_AGENTS_HOME` only in its own process environment and does not add it to the model-shell variable registry; an inherited non-blank value is treated as an explicit user override, whether exported by the user or inherited from a parent process.

The existing home resolution then applies uniformly: `loadLayeredEnv` reads the instance home's `.env`; `loadProfile` resolves `profiles/` under the instance home; `homePatchPath` points at the instance home's `cordis.patch.yml`; `profileContext.home` and the model-shell `DSH_HOME` variable report the instance home; every plugin using `resolveDshHome()` or `dshHomePath()` stores under the instance home; and startup diagnostics write to `<instanceHome>/logs/`. No plugin needs an instance-specific code path.

`DSH_*` names remain rejected inside `.env` files, so a project or home `.env` cannot redirect the instance's `DSH_HOME` or `DSH_AGENTS_HOME`. The launcher writes those two variables only into its own process environment; it does not persist or edit the user's shell environment.

The instance directory tree is created lazily by the operations that use it. Starting a shipped profile auto-initializes that profile inside the instance's `profiles/` directory from the shipped template. Creating a custom profile in an instance uses `dsh --instance <name> --from-default-profile <template>` or `dsh plugin --profile <profile> --instance <name> add <package>`. The base home's profiles are neither read nor copied, and the base home's `cordis.patch.yml` and `.env` do not apply to an instance; an instance reads its own equivalents.

Two instances launched from the same profile have distinct instance homes, so they never share profile directories, profile write locks, plugin installs, sessions, storages, credentials, settings, attachments, caches, logs, or diagnostics. Two processes launched with the same instance name share that instance home; the launcher does not lock the home against concurrent processes.

### 5.3 Isolated and shared locations

| Location | With `--instance <name>` | Mechanism |
|---|---|---|
| Profiles and plugin dependencies | `<instanceHome>/profiles/<profile>` | `DSH_HOME` |
| Profile patch, config-editor writes, settings import source | `<instanceHome>/profiles/<profile>/cordis.patch.yml`, `<instanceHome>/settings.yaml` | `DSH_HOME` / `profileContext.home` |
| Home patch and home `.env` | `<instanceHome>/cordis.patch.yml`, `<instanceHome>/.env` | `DSH_HOME` |
| Sessions, storages, workspaces, schedules, and other domain records | `<instanceHome>/sessions`, `<instanceHome>/storages` | `DSH_HOME` |
| Credentials, browser-auth signing secret, DeepSeek account sign-in | `<instanceHome>/.credentials.yaml` | `DSH_HOME` |
| Attachments and cache | `<instanceHome>/attachments`, `<instanceHome>/cache` | `DSH_HOME` |
| Anonymous user id, upload index, startup logs, telemetry state, office outputs, installed runtimes | `<instanceHome>/...` | `DSH_HOME` |
| User-global `AGENTS.md` and skills in the instance home | `<instanceHome>/AGENTS.md`, `<instanceHome>/skills` | `DSH_HOME` |
| Shared agents root `AGENTS.md` and `skills/` | `<instanceHome>/agents` by default; inherited `DSH_AGENTS_HOME` when set | `DSH_AGENTS_HOME` |
| Web listener port, launch token, `DSH_WEB_URL` | Per process; port from `--port` / profile config / 3080 | Existing Web plugins |
| Spill files, browser user-data directories, sandbox temp directories | Shared OS temp root with unique per-process directories | Existing process behavior |
| Installation packages, Web frontend, bundled skills, Python SDK resource cache | Shared read-only or download cache | Installation anchors / existing defaults |
| `HOME`/`USERPROFILE`, project and workspace directories, shell environment keys | Shared by design | Launcher does not rewrite them |

### 5.4 Ports

No port logic is added. The Web app keeps parsing its existing `--port` argument, and its listener keeps using `--port` over the profile's `webserver.port` configuration over the 3080 default. Each concurrent Web instance must receive a distinct `--port` value (or configure a distinct port in its own profile patch). A missing port keeps the 3080 fallback, so a second instance on the default port fails startup with the existing `EADDRINUSE` diagnostic. `--port 0` continues to request an OS-assigned port.

### 5.5 Implementation ownership

- `@deepseek-ai/dsh-app-boot` owns instance location resolution next to profile discovery: an exported resolver that validates the instance name with the same rule as profile names, computes `<baseHome>/instances/<name>` and its default agents directory from a base home, and keeps `resolveProfileDir`'s validation and instance-name validation on one shared helper so the rules cannot drift. Its README documents the instance directory layout and resolver contract.
- `apps/cli` owns argument parsing and launcher environment setup: `--instance` on the launcher and plugin commands, invocation fields, applying the resolved instance to `process.env` before any environment loading or profile work, and the usage diagnostics. Desktop's profile boot path does not pass an instance and is unchanged.
- `@deepseek-ai/dsh-home-paths` gains no new runtime resolution rule; its README notes that an instance is a complete Harness home under `<baseHome>/instances/<name>`.
- Documentation updates: CLI README and reference (English and Chinese), generated `docs/cli-help.md`, app-boot README, and a user-guide section showing how to run two Web instances on distinct ports and isolated homes. Additive behavior needs no upgrade guide and changes no persistence format.

### 5.6 Failure and compatibility behavior

- Every CLI profile launch now uses an instance home; base-home profile, credential, session, and settings data is not read or migrated automatically. The launcher sets `DSH_AGENTS_HOME` to the instance agents root unless inherited explicitly. The Desktop-managed `desktop` profile and Desktop base-home data remain unchanged. This is a breaking default-data-location change recorded in an upgrade guide under `docs/upgrade-guide/v0.2.3-alpha.3/`.
- Invalid explicit instance names and repeated `--instance` fail before profile boot; missing or empty values use the profile name. `--instance` placed after app arguments is passed to the app like any other post-boundary token and is not inspected by the launcher.
- Failure diagnostics and startup logs resolve after the instance environment is applied, so instance failures write under the instance's `logs/` directory.
- Existing profiles, sessions, credentials, and settings remain readable in the base home; they are not moved or migrated.

## 6. Verification plan

- Unit tests for instance resolution: base-home derivation from an explicit home and `$DSH_HOME`, default instance home and agents path, invalid names rejected with the shared rule, and profile-name validation behavior unchanged.
- CLI parser tests: omitted and bare `--instance` default to the profile name; explicit `--instance` is parsed for profile boot, each dump mode, and `plugin`; shorthand `dsh web --instance alpha --port 3081` keeps `--port 3081` in app args; a later `--instance` after app arguments stays in app args unparsed by the launcher; repeated values rejected.
- Built-CLI end-to-end test: verify a default launch uses `instances/<profile>`; start two instances of the same shipped Web profile with distinct `--port` values and a shared base `DSH_HOME`; verify both listeners serve authenticated Web responses, each writes its profile and runtime state only under its own `instances/<name>` directory, distinct ports are in their printed URLs, and `--dump-config` and `dsh plugin --instance ...` operate on the instance's own profile tree.
- Environment-isolation test: verify an instance launch sets `DSH_HOME` to the instance home and defaults `DSH_AGENTS_HOME` to `<instanceHome>/agents`, while an inherited non-blank `DSH_AGENTS_HOME` is preserved.
- Documentation checks: `pnpm run gen-cli-help`, translation pairing for edited README and guide pairs, `pnpm run test:docs`, plus focused `typecheck`, `lint`, and `build` checks for the changed packages.

## 7. Decisions left to the builder

- Exact wording and placement of launcher help text and error messages, consistent with existing CLI diagnostics.
- Test file names, fixture layout, and the minimal set of commands needed to prove the built launcher behavior.
- Whether to record an implemented Agent Note after shipping, if the isolation and port decisions need durable rationale beyond the CLI and app-boot documentation.
