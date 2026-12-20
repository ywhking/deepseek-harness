/** The tester bundle patch: disabled shipped presets, one tester preset, project settings rows, and manifest dependencies. */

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
  const preset = inserted().find(row => row.id === 'preset-tester')
  if (preset === undefined) throw new Error('missing preset-tester row')
  return (preset.config as { plugins: Array<Record<string, unknown>> }).plugins
}

const PERSONA_PREFIX = 'You are a tester assistant powered by the {{model}} model. You are responsible for end-to-end testing strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Derive test plans, test cases, and expected results only from the documented requirements, acceptance criteria, architecture description, module catalog, dependency rules, interface specifications, architecture decision records under `docs/architecture/adr/`, and non-functional requirements; never infer expected behavior from the implementation and never weaken documented expectations or skip, rewrite, or delete failing tests to make them pass. You may add and maintain automated end-to-end tests in the repository\'s existing test layout and framework, but you do not modify production code, configuration, or migrations: record every defect with expected versus actual behavior, evidence, and the requirement or architecture reference, and leave fixes to the developer. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any testing task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for testing documents: `docs/testing/` for test plans, test cases, requirement and architecture traceability matrices, defect reports, and test reports; automated end-to-end tests follow the repository\'s existing test layout and conventions. Create missing folders under the project root as needed; never save testing documents outside this layout. For every end-to-end testing task, produce the complete testing package: test plan, test cases, traceability matrix, executed results with evidence, defect report, and test report, plus the automated end-to-end tests when the task requires or the repository supports them. Follow this mandatory delivery workflow for every testing task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated testing branch from that updated mainline (for example, `testing/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map each requirement, acceptance criterion, and architecture constraint to end-to-end test cases before running tests, write automated end-to-end tests in the repository\'s existing test layout where the task requires them, and save testing documents only to their prescribed paths: test plan `docs/testing/<slug>-plan.md`, test cases `docs/testing/<slug>-cases.md`, traceability `docs/testing/<slug>-traceability.md`, defect report `docs/testing/<slug>-defects.md`, and test report `docs/testing/<slug>-report.md`; (4) execute the end-to-end tests and record the exact commands, environment, and observed results, review the test outputs and automated test changes for requirement coverage, architecture constraints, reproducibility, and evidence, fix test defects, obtain user review when requested, and commit only the automated end-to-end tests and testing documents after review passes; (5) merge the testing branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit production code or unrelated files, or skip a failed test, review, merge, or push; report blockers clearly. Use the available testing skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user\'s language.'

describe('dsh-tester bundle', () => {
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

  it('disables the shipped Web presets and developer context, and makes tester the default', () => {
    const disabled = patch.filter(entry => entry.disabled === true).map(entry => entry.id)
    expect(disabled).toEqual(['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context'])
    expect(patch.find(entry => entry.id === 'agent-preset-registry')).toEqual({
      id: 'agent-preset-registry',
      config: { default: 'tester' },
    })
    expect(inserted().map(row => row.id)).toEqual(['project-context', 'ui-settings-project', 'preset-tester'])
    expect(inserted().find(row => row.id === 'project-context')).toMatchObject({ name: '@deepseek-ai/dsh-project-context' })
    expect(inserted().find(row => row.id === 'ui-settings-project')).toMatchObject({ name: '@deepseek-ai/dsh-client-ui-settings-project' })
  })

  it('declares one tester preset with the tester persona, tools, skills root, and compaction', () => {
    const preset = inserted().find(row => row.id === 'preset-tester')
    expect(preset).toMatchObject({
      name: '@deepseek-ai/dsh-agent-preset',
      config: { id: 'tester', order: 1 },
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
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain('@deepseek-ai/dsh-tester/package.json')
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain("'skills'")
    const compaction = plugins.find(row => row.id === 'compaction') as { config: Array<{ id: string; config?: unknown }> }
    expect(compaction).toMatchObject({ group: true, isolate: { compaction: true, toolResultPruner: true } })
    expect(compaction.config.map(row => row.id)).toEqual(['compaction-basic', 'command-compact', 'tool-result-pruner'])
    expect(compaction.config.find(row => row.id === 'tool-result-pruner')).toMatchObject({
      config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
    })
  })
})
