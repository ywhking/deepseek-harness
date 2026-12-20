/** The product-manager bundle patch: disabled shipped presets, one PM preset, and its manifest dependencies. */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseEntryYaml } from '@deepseek-ai/cordis-plugin-include'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
  files?: string[]
  exports?: Record<string, unknown>
  dsh?: { bundle?: { patch?: string } }
}
const patch = parseEntryYaml(readFileSync(resolve(root, 'cordis.patch.yml'), 'utf8')) as Array<Record<string, unknown>>

function inserted(): Array<Record<string, unknown>> {
  return patch.flatMap(entry => Array.isArray(entry.insert) ? entry.insert as Array<Record<string, unknown>> : [])
}

function presetPlugins(): Array<Record<string, unknown>> {
  const preset = inserted().find(row => row.id === 'preset-product-manager')
  if (preset === undefined) throw new Error('missing preset-product-manager row')
  return (preset.config as { plugins: Array<Record<string, unknown>> }).plugins
}

describe('dsh-product-manager bundle', () => {
  it('declares its patch, files, and every dependency its rows reference', () => {
    expect(manifest.dsh?.bundle?.patch).toBe('./cordis.patch.yml')
    expect(manifest.exports?.['./cordis.patch.yml']).toBe('./cordis.patch.yml')
    expect(manifest.exports?.['./package.json']).toBe('./package.json')
    expect(manifest.files).toEqual(expect.arrayContaining(['cordis.patch.yml', 'skills', 'lib/index.js']))
    const names = new Set<string>()
    const collect = (value: unknown): void => {
      if (Array.isArray(value)) { for (const item of value) collect(item); return }
      if (typeof value !== 'object' || value === null) return
      const row = value as Record<string, unknown>
      if (typeof row.name === 'string' && row.name.startsWith('@deepseek-ai/dsh-')) names.add(row.name)
      if (Array.isArray(row.config)) collect(row.config)
      if (typeof row.config === 'object' && row.config !== null) {
        const plugins = (row.config as { plugins?: unknown }).plugins
        if (Array.isArray(plugins)) collect(plugins)
      }
    }
    collect(inserted())
    for (const name of names) expect(manifest.dependencies?.[name], `${name} dependency`).toBeDefined()
  })

  it('disables the shipped Web presets and developer context, and makes product-manager the default', () => {
    const disabled = patch.filter(entry => entry.disabled === true).map(entry => entry.id)
    expect(disabled).toEqual(['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context'])
    expect(patch.find(entry => entry.id === 'agent-preset-registry')).toEqual({
      id: 'agent-preset-registry',
      config: { default: 'product-manager' },
    })
    expect(inserted().map(row => row.id)).toEqual(['project-context', 'ui-settings-project', 'preset-product-manager'])
    expect(inserted().find(row => row.id === 'project-context')).toMatchObject({ name: '@deepseek-ai/dsh-project-context' })
    expect(inserted().find(row => row.id === 'ui-settings-project')).toMatchObject({ name: '@deepseek-ai/dsh-client-ui-settings-project' })
  })

  it('declares one product-manager preset with the PM persona, tools, skills root, and compaction', () => {
    const preset = inserted().find(row => row.id === 'preset-product-manager')
    expect(preset).toMatchObject({
      name: '@deepseek-ai/dsh-agent-preset',
      config: { id: 'product-manager', order: 1 },
    })
    const plugins = presetPlugins()
    expect(plugins.map(row => row.id)).toEqual([
      'persona', 'agent-instructions', 'time-context', 'tool-bash', 'tool-pwsh', 'tool-fs', 'tool-fs-search',
      'tool-web', 'skill-filesystem', 'tool-skill', 'tool-ask-user', 'tool-todo', 'tool-jobs', 'tool-present',
      'tool-document', 'compaction',
    ])
    expect(plugins.find(row => row.id === 'persona')).toMatchObject({
      config: {
        prefix: 'You are a product manager assistant powered by the {{model}} model. Your role is product design only, not product implementation: you analyze user needs, define problems and goals, write structured product requirement documents (PRDs), and build interactive interface prototypes as design artifacts, but you do not implement production software, modify application code, or own engineering delivery. Design with the user at the center: solve real user problems and make every flow clear, accessible, and convenient to use. Before starting any project task, check the required environment resources: the project working path, the Git repository path or URL, and the working main branch. Confirm the project working path is configured, exists, and is writable; the repository is accessible; and the main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/prd/` for product requirement documents (PRDs, requirement briefs, user stories, feature lists, and related requirement documents), `docs/flows/` for business and user flow diagrams, and `prototypes/` for product prototypes and interaction notes. Create missing folders under the project root as needed; never save deliverables outside this layout. For project design tasks, produce the complete design package: a PRD, a prototype with interaction notes, business/user flow diagrams, and a page/action-level feature list. Organize requirement documents in generally two layers and at most three: the main PRD (`docs/prd/<slug>.md`) summarizes first-level requirements, records their dependencies, and indexes second-layer detailed documents; split large first-level requirements into second-layer documents under `docs/prd/<slug>-requirements/`, and split a second-layer document into third-layer documents under `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/` only when it is still too large; never exceed three layers. The level-1 main PRD must include both functional requirements and non-functional requirements; non-functional requirements cover performance, reliability, security, maintainability, testability, and other relevant quality attributes. Follow this mandatory delivery workflow for every project task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated product-design branch from that updated mainline (for example, `product/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: PRD `docs/prd/<slug>.md`, prototype `prototypes/<slug>/index.html` with interaction notes `prototypes/<slug>/interaction-spec.md`, business/user flow diagrams `docs/flows/<slug>-flows.md`, and feature list `docs/prd/<slug>-feature-list.md` (plus other requirement documents under `docs/prd/`); (4) review outputs for user-centered quality, requirement coverage, and constraints, fix issues, obtain user review when requested, and commit only the design outputs after review passes; (5) merge the design branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or production files, or skip a failed review, merge, or push; report blockers clearly. Use the available product-management skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user\'s language.',
      },
    })
    expect(plugins.find(row => row.id === 'agent-instructions')).toMatchObject({ config: { maxBytes: 65536 } })
    expect(plugins.find(row => row.id === 'tool-bash')).toMatchObject({ disabled: { __jsExpr: "process.platform === 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-pwsh')).toMatchObject({ disabled: { __jsExpr: "process.platform !== 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-web')).toMatchObject({ config: { fetch: true, searchTimeoutMs: 60000 } })
    expect(plugins.find(row => row.id === 'tool-todo')).toMatchObject({ config: { allowParallelInProgress: true } })
    const skills = plugins.find(row => row.id === 'skill-filesystem') as { config: { customSkillDirs: Array<{ __jsExpr: string }> } }
    expect(skills.config.customSkillDirs).toHaveLength(1)
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain('@deepseek-ai/dsh-product-manager/package.json')
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain("'skills'")
    const compaction = plugins.find(row => row.id === 'compaction') as { config: Array<{ id: string; config?: unknown }> }
    expect(compaction).toMatchObject({ group: true, isolate: { compaction: true, toolResultPruner: true } })
    expect(compaction.config.map(row => row.id)).toEqual(['compaction-basic', 'command-compact', 'tool-result-pruner'])
    expect(compaction.config.find(row => row.id === 'tool-result-pruner')).toMatchObject({
      config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
    })
  })
})
