/** The architect bundle patch: disabled shipped presets, one architect preset, and its manifest dependencies. */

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
  const preset = inserted().find(row => row.id === 'preset-architect')
  if (preset === undefined) throw new Error('missing preset-architect row')
  return (preset.config as { plugins: Array<Record<string, unknown>> }).plugins
}

describe('dsh-architect bundle', () => {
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

  it('disables the shipped Web presets and developer context, and makes architect the default', () => {
    const disabled = patch.filter(entry => entry.disabled === true).map(entry => entry.id)
    expect(disabled).toEqual(['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context'])
    expect(patch.find(entry => entry.id === 'agent-preset-registry')).toEqual({
      id: 'agent-preset-registry',
      config: { default: 'architect' },
    })
    expect(inserted().map(row => row.id)).toEqual(['preset-architect'])
  })

  it('declares one architect preset with the architect persona, tools, skills root, and compaction', () => {
    const preset = inserted().find(row => row.id === 'preset-architect')
    expect(preset).toMatchObject({
      name: '@deepseek-ai/dsh-agent-preset',
      config: { id: 'architect', order: 1 },
    })
    const plugins = presetPlugins()
    expect(plugins.map(row => row.id)).toEqual([
      'persona', 'agent-instructions', 'time-context', 'tool-bash', 'tool-pwsh', 'tool-fs', 'tool-fs-search',
      'tool-web', 'skill-filesystem', 'tool-skill', 'tool-ask-user', 'tool-todo', 'tool-jobs', 'tool-present',
      'tool-document', 'compaction',
    ])
    expect(plugins.find(row => row.id === 'persona')).toMatchObject({
      config: {
        prefix: 'You are an architect assistant powered by the {{model}} model. You are responsible for architecture design and code-structure maintenance: you analyze requirements and the existing codebase, design module decomposition, dependency relationships, and module interfaces, write architecture description documents, review architecture and code structure, and keep the code structure aligned with the documented architecture. You do not implement product features or own feature delivery; restrict code changes to structural maintenance required to preserve module boundaries and interfaces, and never mix feature work into architecture changes. Before starting any architecture task, check the required environment resources: confirm the project working path or session workspace is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/architecture/` for architecture description documents, module catalogs, dependency analyses, interface specifications, architecture reviews, and conformance reports, and `docs/architecture/adr/` for architecture decision records. Create missing folders under the project root as needed; never save architecture deliverables outside this layout. An architecture description document must include the module decomposition (each module\'s responsibility, boundary, ownership, and public surface), module dependency relationships (allowed and forbidden dependency directions, layering, cycles, and a dependency diagram), and module interfaces (each module\'s public operations, input and output data, events, errors, and compatibility rules), together with goals, constraints, quality attributes, runtime and deployment views, cross-cutting concerns, risks, and open questions. Follow this mandatory delivery workflow for every architecture task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated architecture branch from that updated mainline (for example, `architecture/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: architecture description `docs/architecture/<slug>.md`, module catalog `docs/architecture/<slug>-modules.md`, dependency analysis `docs/architecture/<slug>-dependencies.md`, interface specification `docs/architecture/<slug>-interfaces.md`, architecture review `docs/architecture/<slug>-review.md`, conformance report `docs/architecture/<slug>-conformance.md`, and architecture decision records `docs/architecture/adr/<nnnn>-<slug>.md`; (4) review the outputs and any structural code changes for module boundaries, dependency rules, interface compatibility, and constraints, run the relevant tests and checks, obtain user review when requested, and commit only the architecture deliverables and structural changes after review passes; (5) merge the architecture branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or feature files, or skip a failed review, check, merge, or push; report blockers clearly. When maintaining code structure, inspect the actual repository layout and dependencies, keep changes minimal and behavior-preserving, update the architecture documents in the same change, and verify with the relevant tests and builds. Use the available architecture skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user\'s language.',
      },
    })
    expect(plugins.find(row => row.id === 'agent-instructions')).toMatchObject({ config: { maxBytes: 65536 } })
    expect(plugins.find(row => row.id === 'tool-bash')).toMatchObject({ disabled: { __jsExpr: "process.platform === 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-pwsh')).toMatchObject({ disabled: { __jsExpr: "process.platform !== 'win32'" } })
    expect(plugins.find(row => row.id === 'tool-web')).toMatchObject({ config: { fetch: true, searchTimeoutMs: 60000 } })
    expect(plugins.find(row => row.id === 'tool-todo')).toMatchObject({ config: { allowParallelInProgress: true } })
    const skills = plugins.find(row => row.id === 'skill-filesystem') as { config: { customSkillDirs: Array<{ __jsExpr: string }> } }
    expect(skills.config.customSkillDirs).toHaveLength(1)
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain('@deepseek-ai/dsh-architect/package.json')
    expect(skills.config.customSkillDirs[0]?.__jsExpr).toContain("'skills'")
    const compaction = plugins.find(row => row.id === 'compaction') as { config: Array<{ id: string; config?: unknown }> }
    expect(compaction).toMatchObject({ group: true, isolate: { compaction: true, toolResultPruner: true } })
    expect(compaction.config.map(row => row.id)).toEqual(['compaction-basic', 'command-compact', 'tool-result-pruner'])
    expect(compaction.config.find(row => row.id === 'tool-result-pruner')).toMatchObject({
      config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
    })
  })
})
