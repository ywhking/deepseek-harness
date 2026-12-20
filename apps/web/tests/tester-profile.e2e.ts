/** Tester profile: one tester preset, bundled testing skills, and configured project context in the real Web composition. */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { fixtureUserPrompts, launchWebScaffold, workspaceMainDirectory } from './scaffold.ts'

const FIXTURE = fileURLToPath(new URL('../../../snapshots/web/tester-profile/session.v4.jsonl', import.meta.url))
const TESTER_BUNDLE_DIR = fileURLToPath(new URL('../../../packages/bundle/tester', import.meta.url))
const TESTER_OVERLAY = fileURLToPath(new URL('./fixtures/tester-profile.overlay.yml', import.meta.url))
const TESTER_SKILLS = [
  'architecture-verification', 'defect-reporting', 'e2e-execution', 'e2e-test-authoring', 'regression-testing',
  'test-case-design', 'test-planning', 'test-report', 'test-traceability',
]

it('boots the tester preset with bundled skills and project context', async () => {
  const scaffold = await launchWebScaffold({
    replayFixture: FIXTURE,
    compareReplaySession: true,
    paceMs: 10,
    firstUse: true,
    profile: { packages: [{ dir: TESTER_BUNDLE_DIR, enabled: true }] },
    extraOverlayPath: TESTER_OVERLAY,
    agentPresets: { default: 'tester' },
  })
  try {
    await expect.poll(() => scaffold.ctx.workspaceRegistry.list().map(workspace => workspaceMainDirectory(scaffold, workspace)))
      .toContain(scaffold.workspaceCwd)
    const prompts = fixtureUserPrompts(await readFile(FIXTURE, 'utf8'))
    expect(prompts).toHaveLength(1)
    const promptText = prompts[0]
    if (promptText === undefined) throw new Error('tester fixture has no user prompt')
    const handle = await scaffold.ctx.agents.create({
      sessionId: brandString<SessionId>('tester-profile'),
      meta: { cwd: scaffold.workspaceCwd, agentPreset: 'tester' },
      agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
      setup: agentCtx => scaffold.ctx.agentPresets.mount(agentCtx, 'tester').then(() => undefined),
    })
    try {
      handle.agent.followup(createUserMessage({
        content: [{ type: 'text', text: promptText }],
        source: { kind: 'user' },
      }))
      await handle.agent.whenIdle()

      const session = handle.agent.session
      expect(session.header.agentPreset).toBe('tester')
      const system = session.deriveMessages().find(message => message.role === 'system')
      if (system === undefined) throw new Error('tester request has no system prompt')
      const prompt = system.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n\n')
      expect(prompt).toContain('You are a tester assistant powered by the deepseek-v4-flash model.')
      expect(prompt).toContain('strictly according to the product requirement documents (PRDs) under `docs/prd/`')
      expect(prompt).toContain('architecture design documents under `docs/architecture/`')
      expect(prompt).toContain('do not modify production code')
      expect(prompt).toContain('never weaken documented expectations or skip, rewrite, or delete failing tests')
      expect(prompt).toContain('docs/testing/<slug>-plan.md')
      expect(prompt).toContain('docs/testing/<slug>-cases.md')
      expect(prompt).toContain('docs/testing/<slug>-traceability.md')
      expect(prompt).toContain('docs/testing/<slug>-defects.md')
      expect(prompt).toContain('docs/testing/<slug>-report.md')
      expect(prompt).toContain('testing/<slug>')
      expect(prompt).toContain('push the updated mainline to the configured remote')
      expect(prompt).toContain('stop and ask the user')
      expect(prompt).toContain('Before starting any testing task, check the required environment resources')
      expect(prompt).toContain('working main branch')
      expect(prompt).toContain('never save testing documents outside this layout')
      expect(prompt).toContain('Do not modify PRD or architecture documents unless the user explicitly asks')
      expect(prompt).not.toContain('DeepSeek Harness implementation checkout')

      const events = session.snapshotEvents()
      const catalog = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'skill-catalog'
        ? event.data.source.entries.map(entry => entry.name) : [])
      for (const name of TESTER_SKILLS) expect(catalog).toContain(name)
      expect(catalog).not.toContain('dsh-doc')
      expect(catalog).not.toContain('prd-writing')
      expect(catalog).not.toContain('architecture-design')
      expect(catalog).not.toContain('code-implementation')

      const runtime = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'runtime-context'
        ? [event.data.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('')] : []).join('\n')
      expect(runtime).toContain('Project context for this session (configured in Project settings):')
      expect(runtime).toContain('Project: Checkout revamp')
      expect(runtime).toContain('Summary: A sample project for the tester profile.')
      expect(runtime).toContain(`Project path: ${scaffold.workspaceCwd}`)
      expect(runtime).toContain('- Code repository: Example repository — https://git.example/checkout (Main web repository)')
      expect(runtime).toContain('- Product document: Architecture description — docs/architecture/checkout.md (Module boundaries and interfaces)')
      expect(runtime).toContain('Relative resource locations resolve from the project path')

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
