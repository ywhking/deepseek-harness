/** Architect profile: one architect preset and bundled architecture skills in the real Web composition. */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { fixtureUserPrompts, launchWebScaffold } from './scaffold.ts'

const FIXTURE = fileURLToPath(new URL('../../../snapshots/web/architect-profile/session.v4.jsonl', import.meta.url))
const ARCHITECT_BUNDLE_DIR = fileURLToPath(new URL('../../../packages/bundle/architect', import.meta.url))
const ARCHITECT_SKILLS = [
  'adr-writing', 'architecture-conformance', 'architecture-design', 'architecture-review',
  'code-structure-maintenance', 'dependency-analysis', 'interface-design', 'module-decomposition',
]

it('boots the architect preset with bundled skills and no project context', async () => {
  const scaffold = await launchWebScaffold({
    replayFixture: FIXTURE,
    compareReplaySession: true,
    paceMs: 10,
    firstUse: true,
    profile: { packages: [{ dir: ARCHITECT_BUNDLE_DIR, enabled: true }] },
    agentPresets: { default: 'architect' },
  })
  try {
    const prompts = fixtureUserPrompts(await readFile(FIXTURE, 'utf8'))
    expect(prompts).toHaveLength(1)
    const promptText = prompts[0]
    if (promptText === undefined) throw new Error('architect fixture has no user prompt')
    const handle = await scaffold.ctx.agents.create({
      sessionId: brandString<SessionId>('architect-profile'),
      meta: { cwd: scaffold.workspaceCwd, agentPreset: 'architect' },
      agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
      setup: agentCtx => scaffold.ctx.agentPresets.mount(agentCtx, 'architect').then(() => undefined),
    })
    try {
      handle.agent.followup(createUserMessage({
        content: [{ type: 'text', text: promptText }],
        source: { kind: 'user' },
      }))
      await handle.agent.whenIdle()

      const session = handle.agent.session
      expect(session.header.agentPreset).toBe('architect')
      const system = session.deriveMessages().find(message => message.role === 'system')
      if (system === undefined) throw new Error('architect request has no system prompt')
      const prompt = system.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n\n')
      expect(prompt).toContain('You are an architect assistant powered by the deepseek-v4-flash model.')
      expect(prompt).toContain('You are responsible for architecture design and code-structure maintenance')
      expect(prompt).toContain('You do not implement product features or own feature delivery')
      expect(prompt).toContain('restrict code changes to structural maintenance required to preserve module boundaries and interfaces')
      expect(prompt).toContain('clone the configured Git repository if it is absent')
      expect(prompt).toContain('create a dedicated architecture branch')
      expect(prompt).toContain('push the updated mainline to the configured remote')
      expect(prompt).toContain('docs/architecture/<slug>.md')
      expect(prompt).toContain('docs/architecture/<slug>-modules.md')
      expect(prompt).toContain('docs/architecture/<slug>-dependencies.md')
      expect(prompt).toContain('docs/architecture/<slug>-interfaces.md')
      expect(prompt).toContain('docs/architecture/adr/<nnnn>-<slug>.md')
      expect(prompt).toContain('module decomposition')
      expect(prompt).toContain('module dependency relationships')
      expect(prompt).toContain('module interfaces')
      expect(prompt).toContain('Before starting any architecture task, check the required environment resources')
      expect(prompt).toContain('working main branch')
      expect(prompt).toContain('never save architecture deliverables outside this layout')
      expect(prompt).not.toContain('DeepSeek Harness implementation checkout')

      const events = session.snapshotEvents()
      const catalog = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'skill-catalog'
        ? event.data.source.entries.map(entry => entry.name) : [])
      for (const name of ARCHITECT_SKILLS) expect(catalog).toContain(name)
      expect(catalog).not.toContain('dsh-doc')

      const runtime = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'runtime-context'
        ? [event.data.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('')] : []).join('\n')
      expect(runtime).toContain(`Current working directory: "${scaffold.workspaceCwd}"`)
      expect(runtime).not.toContain('Project context for this session')

      const tools = scaffold.ctx.tools.getAll(handle.agent).map(tool => tool.name)
      for (const name of ['bash', 'read', 'write', 'edit', 'glob', 'grep', 'web_search', 'web_fetch', 'skill', 'ask_user_question', 'todo_write', 'present', 'job_list']) {
        expect(tools).toContain(name)
      }
      for (const name of ['run_code', 'workflow', 'subagent', 'cordis_inspect']) expect(tools).not.toContain(name)
      expect(events.filter(event => event.type === 'tool/call')).toEqual([])
    } finally {
      await handle.dispose()
    }
  } finally {
    await scaffold.close()
  }
})
