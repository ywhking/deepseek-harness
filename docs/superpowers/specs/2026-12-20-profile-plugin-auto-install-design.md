# Profile Default Plugin Auto-Install Design

Date: 2026-12-20 · Status: Proposed

## 1. Intent

Make every newly created Web-profile instance available with the community IM gateway and Superpowers plugins already installed, instead of requiring a manual `dsh plugin add`. Docker deployments keep their build-time seeds, and the Docker image seeds all five Web profiles; host and other non-pre-seeded installs provision new Web-profile instances automatically on first boot.

## 2. Scope

- **Web profiles:** profiles whose initialized manifest bundles include `@deepseek-ai/dsh-web-app` — the shipped `web`, `product-manager`, `architect`, `develop`, and `tester` profiles, plus custom profiles created from a Web template with `--from-default-profile`.
- **Newly created only:** a profile that did not exist before this launcher invocation, or was replaced by `--from-default-profile` during it. Existing profiles, including older profiles and pre-seeded Docker instance homes, are never modified automatically.
- **Plugins:** `superpowers-dsh@0.5.0` and `@lijian-ui/dsh-im-gateway@0.3.5`, matching the Dockerfile default build args, installed with pnpm's `--allow-build=protobufjs` allowance needed by the IM gateway dependency tree.

## 3. Design

### 3.1 Auto-install state

A newly created Web profile gets a marker file `.dsh-auto-install.json` in its profile directory with `status: "pending"`. A profile counts as needing provisioning when this marker says `pending`. On a successful install the marker becomes `status: "installed"`; a failed attempt leaves it `pending` so the next boot retries. Profiles without the marker are treated as pre-existing and are skipped forever (so a later user removal of the plugins is honored).

The marker is written when the launcher (profile boot or config dump) creates a Web profile from its template or replaces it with `--from-default-profile`. `dsh plugin` initialization is explicit plugin management and does not write the marker. Existing profiles have no marker.

### 3.2 Boot flow

During `runProfile`, after profile directory resolution/initialization and before loading the profile layers:

1. If the profile is newly created or replaced, initialize it, classify its bundles, and write the pending marker when it is a Web profile.
2. If the marker is pending and `DSH_AUTO_INSTALL_DISABLED` is empty/unset, run the equivalent of `dsh plugin --profile <profile> add --allow-build=protobufjs superpowers-dsh@0.5.0 @lijian-ui/dsh-im-gateway@0.3.5` against that profile through the plugin manager's package-operation path, using the profile lock and normal compatibility checks. Output is captured.
3. On success, write `status: "installed"` and print one concise stderr line naming the profile and installed plugins. On failure, print a warning with the error/log location and a manual retry command (including `--instance` when it differs from the profile), leave the marker pending, and continue booting the profile without the plugins.
4. Load the profile and its runtime resolution as usual, so a successful install is active in the same boot.

Config dumps initialize missing profiles as before and write a pending marker for newly created Web profiles, but never install; a subsequent boot performs the install. Help invocations go through profile boot and follow the same rule.

If `DSH_AUTO_INSTALL_DISABLED` is non-empty, no install is attempted and no warning is printed; the pending marker remains so a later boot without the variable can install. Tests set this variable by default and enable the path explicitly in dedicated tests.

### 3.3 Docker unification

- Extend the Dockerfile seed loop to `web`, `product-manager`, `architect`, `develop`, and `tester`, all using the existing pinned build args (`DSH_SUPERPOWERS_VERSION`, `DSH_IM_GATEWAY_VERSION`), `--allow-build=protobufjs`, cleanup, and version assertions.
- The entrypoint continues copying each seed instance home into `DSH_HOME/instances/<name>` only when that instance does not exist. Pre-seeded instances contain the plugins and no auto-install marker, so containers never need runtime installation for the five shipped Web profiles.
- A custom Web profile in a container (or any host instance) is provisioned by the launcher path; offline failure warns and continues.

## 4. Verification

- Unit tests for marker creation/inspection, Web-profile classification, disabled env, success/failure/retry transitions, and existing-profile skipping.
- Launcher integration tests with a fake `pnpm` on PATH: fresh Web profile gets both plugins in its manifest/bundles and loads them; second boot does not reinstall; failed install warns, keeps booting, and retries on next boot; non-Web profile and pre-existing profile never invoke install.
- Existing test suites run with `DSH_AUTO_INSTALL_DISABLED=1` by default through test setup/helpers, with dedicated tests opting back in.
- Dockerfile/entrypoint specs and documentation updated; `docker-entrypoint.spec.ts`, CLI unit tests, built-bin/Web e2e, docs gates, build, and lint run for the changed surfaces.
