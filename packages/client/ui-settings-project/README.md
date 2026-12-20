---
description: "Project settings section of the dsh web client: the project name, summary, local path, and product resource list over the project-context namespace."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-project

English | [中文](README.zh.md)

## Summary

Use this browser plugin to add a **Project** section to the dsh Web client's Settings panel. It edits the `project-context` profile settings that the [`dsh-project-context`](../../context/project-context/README.md) Host plugin renders into model context: project name, summary, absolute local path, and a list of product resources. The form stages edits, validates paths and resource rows, saves one revision-fenced mutation, and offers a directory-picker action where the composed picker supports it. The section appears only while the Host serves the `project-context` namespace.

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

Mount the plugin row beside the Host `project-context` row in a Web profile; the [`product-manager`](../../bundle/product-manager/README.md), [`develop`](../../bundle/develop/README.md), and [`tester`](../../bundle/tester/README.md) bundles do this for the shipped Product Manager, Develop, and Tester profiles. Open **Settings → Project** to edit the project configuration.

The page provides:

- **Project name** and **Project summary** inputs used in the model context.
- **Project path** with manual entry and, while the composed directory picker reports the native capability, a **Choose directory** button that calls `remote.directoryPicker.pick()`. A cancelled picker leaves the draft unchanged; a failed picker displays an inline message. Browse-only deployments hide the button and keep manual entry available.
- Field length and 50-resource limits shown inline, with matching input `maxLength` attributes and a disabled **Add resource** action at the cap.
- **Project resources**: repeatable rows with a kind selector (code repository, product document, design, requirement tracker, analytics, user feedback, communication, research, other), name, location, note, and remove control; **Add resource** appends a row.
- **Save** writes all staged changes in one mutation fenced by the revision read at the first edit; **Discard** restores Host values. Invalid paths or blank resource names/locations block saving and show inline messages.

The page follows the shared Settings section layout and design tokens, with labels associated to controls and keyboard-reachable actions.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The Host half is an inert `apply` row so the browser half is served. The browser plugin injects `slots`, `locale`, `remote`, `remote.directoryPicker`, and `configForms`, registers its `settings.project` dictionaries, creates one `ProjectSettingsController` over the shared `project-context` configuration form, and registers the `ProjectSection` entry (`id: 'project'`, order 15) through `ctx.configForms.whileServed(['project-context'], ...)` onto the `settings.section` ledger. The controller keeps drafts, computes trim-normalized path ops, compares resources structurally, and calls `scope.mutate(ops, editRevision)` once per save.

### Source map

| File | Role |
|---|---|
| [`src/client/project-settings-controller.ts`](src/client/project-settings-controller.ts) | Staged project settings model, validation, picker handling, and atomic save |
| [`src/client/ProjectSection.tsx`](src/client/ProjectSection.tsx) | Project settings section composition and accessible controls |
| [`src/client/index.ts`](src/client/index.ts) | Browser plugin registration and exports |
| [`src/client/locales.ts`](src/client/locales.ts) | Locale dictionaries |
| [`src/index.ts`](src/index.ts) | Inert Host half |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [project-context](../../context/project-context/README.md) — the Host plugin that owns the namespace and renders model context.
- [Product-manager bundle](../../bundle/product-manager/README.md) — the shipped Product Manager profile that mounts this page.
- [Develop bundle](../../bundle/develop/README.md) — the shipped Develop profile that mounts this page.
- [Tester bundle](../../bundle/tester/README.md) — the shipped Tester profile that mounts this page.
- [ui-settings](../ui-settings/README.md) — shared configuration forms and the served-namespace watch.
- [ui-settings-general](../ui-settings-general/README.md) — the Settings panel shell and section navigation.
- [ui-primitives](../ui-primitives/README.md) — shared controls used by the page.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser-side settings surface that registers no model surface.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One project per profile** — the page edits one `project-context` configuration; it does not manage multiple project records.
- **Directory picking needs the native picker** — the **Choose directory** action is hidden when the composed picker reports a browse or unknown capability; enter the project path manually in those deployments.
- **No secret fields** — resource locations and notes are plain settings values; credentials remain in connectors, MCP servers, or the credentials store.
- **No automatic title sync** — editing the project name does not rename an existing Workspace.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
