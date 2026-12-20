---
description: "Profile-scoped project settings rendered as durable model context and best-effort Workspace registration, for users and maintainers of the product-manager, develop, and tester profiles."
kind: "package-reference"
---

# @deepseek-ai/dsh-project-context

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-project-context` owns the `project-context` profile settings entry used by the `product-manager`, `develop`, and `tester` profiles. Its volatile fields hold the project name, summary, local path, and a bounded list of project resources. The plugin renders those values into a required, non-interpolated runtime context on every prompt assembly and ensures an existing absolute project path is registered as a Workspace. Settings edits apply live through the settings service, and the [project settings page](../../client/ui-settings-project/README.md) edits this namespace. It registers no tools and exposes no service.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the plugin in a profile whose sessions should receive the configured project context. The [`product-manager`](../../bundle/product-manager/README.md), [`develop`](../../bundle/develop/README.md), and [`tester`](../../bundle/tester/README.md) bundles mount it as the `project-context` row; another composition can mount it directly:

```yaml
- name: '@deepseek-ai/dsh-project-context'
```

| Field | Default | Meaning |
|---|---|---|
| `projectName` | absent | Project display name; also used as the Workspace title when the plugin creates a new Workspace |
| `projectSummary` | absent | Short description of the product, its users, and its goals |
| `projectPath` | absent | Absolute host directory path; an empty value clears it |
| `resources` | `[]` | Ordered list of at most 50 resources, each with `kind`, `name`, `location`, and optional `note` |

Resource `kind` is one of `repository`, `document`, `design`, `tracker`, `analytics`, `feedback`, `communication`, `research`, or `other`. Names and locations must contain non-whitespace text and are bounded to 120 and 500 characters; notes are bounded to 500 characters; `projectName` is bounded to 120 and `projectSummary` to 2000. A non-empty `projectPath` must match an absolute POSIX, drive-letter, or UNC path pattern; an empty string clears it. Rendered context values and resource fields are trimmed. Every field is volatile and editable through the Settings service without remounting the plugin.

### Model context

The plugin registers one required runtime context named `project-context:project` at the `PROJECT_CONTEXT` order, with interpolation disabled. It returns no contribution while every field is empty. When configured, its text is:

```text
Project context for this session (configured in Project settings):
Project: <projectName>
Summary: <projectSummary>
Project path: <projectPath>
Resources:
- <Kind label>: <name> — <location> (<note>)
Relative resource locations resolve from the project path (or the session working directory when no project path is configured).
Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.
```

Lines for absent scalar fields and the resource section are omitted. The relative-location sentence appears only when resources are present. Values are inserted literally, so braces or URL characters cannot fail prompt-variable interpolation.

### Workspace registration

When `workspaceRegistry` is composed, the plugin waits for the service to become available, then calls `workspaceRegistry.create(path, projectName?)` for a non-empty `projectPath` and on every `loader/volatile-update` that changes `projectPath` or `projectName`. The registry ignores `projectName` for an existing Workspace, so changing the display name never renames a user-edited Workspace. Missing paths, files, and storage failures are logged as warnings and do not fail plugin load or settings writes. Changing or clearing `projectPath` never deletes or archives a Workspace; a still-configured path is ensured again on the next plugin start or project setting update.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The plugin reads each `Volatile` reference on every prompt assembly and every workspace ensure. Workspace ensures run serially on a promise tail and are skipped once the plugin is disposing; the effect disposer awaits the tail. The `settings` service is injected optionally only to call `settings.configure({ auto: false }, ctx.fiber)`, so the custom project settings section is the only generated UI for this entry.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Config schema, context rendering, workspace ensure, and settings page policy |
| [`locale/`](locale) | Plugin metadata translations |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Product-manager bundle](../../bundle/product-manager/README.md) — the Product Manager profile layer that mounts this row.
- [Develop bundle](../../bundle/develop/README.md) — the Develop profile layer that mounts this row.
- [Tester bundle](../../bundle/tester/README.md) — the Tester profile layer that mounts this row.
- [Project settings page](../../client/ui-settings-project/README.md) — the browser form that edits the `project-context` namespace.
- [Settings subsystem](../../../docs/subsystems/settings.md) — volatile fields and revision-fenced edits.
- [Working directory](../../session/working-directory/README.md) — how the Session working directory relates to the configured project path.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-project-context) — every accepted config field and its JSDoc.

-----

<a id="model-experience"></a>
## Model Experience

### Project context

#### What the model sees

A required runtime-context contribution named `project-context:project`, appended to the durable runtime-context snapshot with interpolation disabled. It renders nothing when no project setting is configured.

##### Configured project context

```markdown
Project context for this session (configured in Project settings):
Project: <projectName>
Summary: <projectSummary>
Project path: <projectPath>
Resources:
- <Kind label>: <name> — <location> (<note>)
Relative resource locations resolve from the project path (or the session working directory when no project path is configured).
Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.
```

#### Token effect

Zero tokens when nothing is configured. Otherwise one runtime-context contribution proportional to the configured summary and resource rows; each row adds one line and each scalar field adds one line. The contribution is a snapshot, so a changed setting appends a new snapshot after compaction instead of editing earlier history.

#### KV Cache effect

No system-prompt change; the context enters as a post-prefix runtime-context snapshot, so edits do not rewrite the cached system prompt. A later snapshot adds new content at the end of the conversation.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One project per profile** — the entry holds one project configuration; separate projects use separate profiles or edited settings.
- **No secret storage** — resources hold names, locations, and notes only; credentials for private systems stay in connectors, MCP configuration, or the credentials store.
- **Workspace ensure is best effort** — missing paths, non-directories, and registry errors are logged without failing boot, and the plugin never creates a project directory or starts a Session.
- **No title synchronization** — an existing Workspace keeps its title when `projectName` changes; rename it through the Workspace UI if needed.
- **Links are not fetched** — the model receives configured locations; it can open them only through tools it has access to.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
