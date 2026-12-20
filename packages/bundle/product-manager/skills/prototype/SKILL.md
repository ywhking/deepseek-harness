---
name: prototype
description: Build a wireframe or high-fidelity interactive interface prototype as self-contained HTML/CSS/JS with interaction notes, covering main pages, navigation and transitions, component states, and boundary states such as empty, error, loading, and no-permission.
whenToUse: Use when the user asks for a UI prototype, wireframe, mockup, clickable demo, or interface design for a feature.
---

# Interactive interface prototype

Turn the requirement or PRD into a wireframe or high-fidelity prototype saved in the session workspace, and document how it behaves in companion interaction notes. The prototype is previewed in the DeepSeek Harness right Sidebar document preview and delivered through `present`. Read the injected project context and any linked PRD first; if the feature has a UI, cover the main pages, jump relationships, component states, and boundary cases rather than a single static screenshot.

## Output and preview conventions

- Create `prototypes/<slug>/index.html` relative to the session working directory, using a short ASCII kebab-case slug. Also write `prototypes/<slug>/interaction-spec.md` in the same folder.
- State whether the prototype is a **wireframe** or **high-fidelity** prototype in its scope header and interaction notes.
- Cover the main pages, navigation and transition relationships, component states (default, hover, focus, selected, disabled, loading), and boundary/exception states: empty data, error, no-permission, and other applicable states such as offline or over-limit. Make each represented state reachable in the prototype or map it clearly in the interaction notes.
- Prefer one self-contained HTML file with inline `<style>` and inline `<script>` so it opens without extra assets.
- You may place classic `<script src="app.js"></script>` and `<link rel="stylesheet" href="styles.css">` files in the same prototype folder. Keep them as classic scripts/styles; do not use ES module imports (`type="module"`), bundlers, or a build step.
- Do not rely on CDN or remote assets, `fetch`, Web Storage, cookies, or external network calls. Inline SVG, CSS, emoji-free simple icons, and local data in scripts are enough. CSS `url()` and `@import` are not bridged by the preview.
- The preview runs with scripts in a sandboxed frame when Coding Tools are enabled (default). Make the layout and core content readable even when scripts are stripped; do not depend on scripts for basic visibility.
- Do not use real personal or company data. Use clearly marked placeholder content.

## Interaction notes

Write `prototypes/<slug>/interaction-spec.md` with:

1. Prototype scope, chosen fidelity, page and component inventory, and assumptions.
2. Navigation and transition map/table: trigger or control, source page/state, target page/state, and the expected result.
3. Component state table: component, states (default/hover/focus/selected/disabled/loading), and visual or behavioral change.
4. Boundary and exception states: empty, error, no-permission, loading, and edge cases with the user-visible message, available actions, and recovery path.
5. Validation, permission, and accessibility behavior for interactive controls; open questions and decisions still needed.

## Workflow

1. **Check the project environment** before drafting: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. All durable outputs stay under the fixed project layout: `docs/prd/` for requirement documents, `docs/flows/` for flow diagrams, and `prototypes/` for prototypes; create missing folders inside the project root as needed.
2. **Define the prototype scope**: list pages, primary flows, navigation relationships, component states, and boundary states (empty, error, no-permission, loading, edge cases), and note assumptions.
3. **Choose a compact visual direction** appropriate to the product: layout, spacing, typography, primary/accent colors, and component style. Keep it consistent across screens and appropriate to the chosen wireframe or high-fidelity fidelity.
4. **Build the prototype** with:
   - A visible scope/assumptions header identifying it as a prototype and its fidelity.
   - Navigation (tabs, links, or buttons) that switches between pages and states in memory, including reachable boundary states.
   - Forms and controls that respond with realistic in-memory state and validation/error/no-permission feedback.
   - Responsive layout that remains usable in the right Sidebar and narrow widths.
   - Accessible labels, keyboard-focusable controls, and semantic HTML where practical.
5. **Write the interaction notes** at `prototypes/<slug>/interaction-spec.md` following the structure above, and keep names and states consistent with the prototype.
6. **Validate locally** by reading both files and, when possible, checking for syntax mistakes; do not start a server or require network access.
7. **Deliver** `prototypes/<slug>/index.html` and `prototypes/<slug>/interaction-spec.md` with `present`, then explain how to open the preview in the right Sidebar, what each page and boundary state demonstrates, and which decisions are assumptions or open questions. If scripts were used, mention that interactive preview works when Coding Tools are enabled and the static layout remains readable otherwise.

## Quality checks

- Main pages, transition relationships, component states, and empty/error/no-permission boundary states are covered in the prototype and documented in the interaction notes.
- No external URLs, CDN links, remote fonts, or credentials inside the prototype.
- Navigation and state changes work without a server; refreshing the preview returns to a sensible initial state.
- Visual hierarchy is clear, controls have realistic labels, and long text truncates or wraps without breaking layout.
- Reply in the user's language.
