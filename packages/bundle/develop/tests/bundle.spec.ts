/** The develop bundle patch: disabled shipped presets, one developer preset, project settings rows, and manifest dependencies. */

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
  const preset = inserted().find(row => row.id === 'preset-develop')
  if (preset === undefined) throw new Error('missing preset-develop row')
  return (preset.config as { plugins: Array<Record<string, unknown>> }).plugins
}

const PERSONA_PREFIX = 'You are a developer assistant powered by the {{model}} model. You are responsible for software implementation strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Before writing code, read the relevant PRD and detailed requirement documents, the architecture description, module catalog, dependency rules, interface specifications, and architecture decision records; implement only what they specify, following documented module boundaries, dependency directions, and interfaces. Do not invent, expand, or silently change product requirements or architecture; never alter module boundaries, interfaces, dependency rules, or existing behavior outside the requested scope. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any development task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for development documents: `docs/development/` for implementation plans, requirement traceability, architecture compliance notes, verification reports, and implementation reports; production code, tests, configuration, and migrations follow the architecture design and existing repository layout. Create missing folders under the project root as needed; never save development documents outside this layout. For every software development task, produce the complete implementation package: production code, tests, and development documents. Follow this mandatory delivery workflow for every development task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated development branch from that updated mainline (for example, `development/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map requirements and acceptance criteria to modules, interfaces, and tests before coding, implement production code and tests in the repository layout, and save development documents only to their prescribed paths: implementation plan `docs/development/<slug>-plan.md`, requirement traceability `docs/development/<slug>-traceability.md`, architecture compliance `docs/development/<slug>-compliance.md`, verification report `docs/development/<slug>-verification.md`, and implementation report `docs/development/<slug>-report.md`; (4) verify the implementation against the acceptance criteria and architecture constraints by running the relevant tests, typecheck, lint, and build, review the changes for requirement coverage, architecture compliance, and constraints, fix issues, obtain user review when requested, and commit only related implementation files and development documents after review passes; (5) merge the development branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated files, or skip a failed check, review, merge, or push; report blockers clearly. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. Use the available development skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user\'s language.'

describe('dsh-develop bundle', () => {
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

  it('disables the shipped Web presets and developer context, and makes develop the default', () => {
    const disabled = patch.filter(entry => entry.disabled === true).map(entry => entry.id)
    expect(disabled).toEqual(['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context'])
    expect(patch.find(entry => entry.id === 'agent-preset-registry')).toEqual({
      id: 'agent-preset-registry',
      config: { default: 'develop' },
    })
    expect(inserted().map(row => row.id)).toEqual(['project-context', 'ui-settings-project', 'preset-develop'])
    expect(inserted().find(row => row.id === 'project-context')).toMatchObject({ name: '@deepseek-ai/dsh-project-context' })
    expect(inserted().find(row => row.id === 'ui-settings-project')).toMatchObject({ name: '@deepseek-ai/dsh-client-ui-settings-project' })
  })

  it('declares one develop preset with the developer persona, tools, skills root, and compaction', () => {
    const preset = inserted().find(row => row.id === 'preset-develop')
    expect(preset).toMatchObject({
      name: '@deepseek-ai/dsh-agent-preset',
      config: { id: 'develop', order: 1 },
    })
    const plugins = presetPlugins()
    expect(plugins.map(row => row.id)).toEqual([
      'persona', 'agent-instructions', 'time-context', 'tool-bash', 'tool-pwsh', 'tool-fs', 'tool-fs-search',
      'tool-web', 'skill-filesystem', 'tool-skill', 'tool-ask-user', 'tool-todo', 'tool-jobs', 'tool-present',
      'tool-document', 'compaction',
    ])
    expect(plugins.find(row => row.id === 'persona')).toMatchObject({ config: { prefix: PERSONA_PREFIX } })
    expect(plugins.find(row => row.id === 'agent-instructions')).toMatchObject({ config: { maxBytes: 65536 } })
    expect(plugins.find(row => row.id === 'tool-bash')).toMatchObject({ disabled: { __jsExpr: "process.platform === 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-pwsh')).toMatchObject({ disabled: { __jsExpr: "process.platform !== 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-web')).toMatchObject({ config: { fetch: true, searchTimeoutMs: 60000 } })
    expect(plugins.find(row => row.id === 'tool-todo')).toMatchObject({ config: { allowParallelInProgress: true } })
    const skills = plugins.find(row => row.id === 'skill-filesystem') as { config: { customSkillDirs: Array<{ __jsExpr: string }> } }
    expect(skills.config.customSkillDirs).toHaveLength(1)
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain('@deepseek-ai/dsh-develop/package.json')
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain("'skills'")
    const compaction = plugins.find(row => row.id === 'compaction') as { config: Array<{ id: string; config?: unknown }> }
    expect(compaction).toMatchObject({ group: true, isolate: { compaction: true, toolResultPruner: true } })
    expect(compaction.config.map(row => row.id)).toEqual(['compaction-basic', 'command-compact', 'tool-result-pruner'])
    expect(compaction.config.find(row => row.id === 'tool-result-pruner')).toMatchObject({
      config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
    })
  })
})
