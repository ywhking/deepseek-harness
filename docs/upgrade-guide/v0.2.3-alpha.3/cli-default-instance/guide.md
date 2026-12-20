---
kind: upgrade-guide
description: "dsh profile launches now use an instance named after the profile under $DSH_HOME/instances/<profile>."
---
# CLI profile launches default to a profile-named instance

English | [中文](guide.zh.md)

## Change

Previously `dsh <profile>` and `dsh --profile <profile>` used the base Harness home directly: profiles at `$DSH_HOME/profiles/<profile>`, credentials at `$DSH_HOME/.credentials.yaml`, sessions at `$DSH_HOME/sessions`, and the shared agents root defaulted to `~/.agents`. Every profile launch now runs in an instance; omitting `--instance`, or passing it without a name, uses the profile name as the instance name. The launcher points the process's `DSH_HOME` at `$DSH_HOME/instances/<profile>` and keeps profiles, plugins, sessions, storages, attachments, credentials, settings, logs, and caches there, and it defaults `DSH_AGENTS_HOME` to that instance's `agents/` directory unless the variable is explicitly set. This affects `dsh` profiles and SDK launches that start the dsh CLI. The Desktop application keeps its reserved `$DSH_HOME/profiles/desktop` and base-home data, and base-home data is not migrated automatically.

## Migration

1. Stop running DSH processes. For each profile other than `desktop`, create `$DSH_HOME/instances/<profile>/profiles` and move `$DSH_HOME/profiles/<profile>` to `$DSH_HOME/instances/<profile>/profiles/<profile>`.
2. Move the home data that profile should keep into `$DSH_HOME/instances/<profile>/`: `.credentials.yaml`, `.env`, `cordis.patch.yml`, `AGENTS.md`, `skills/`, `sessions/`, `storages/`, `attachments/`, and `llm-deepseek/`. When several profiles need the same data, copy it into each instance; files are never merged automatically.
3. If you used `~/.agents` for user-global instructions or skills, copy it to `$DSH_HOME/instances/<profile>/agents`, or export `DSH_AGENTS_HOME=~/.agents` to share that root explicitly.
4. Start your profile, for example `dsh web`, and confirm its profile, sessions, credentials, and settings appear under `$DSH_HOME/instances/web/`.
