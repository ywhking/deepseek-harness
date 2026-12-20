/** Product Manager profile: one PM preset, bundled PM skills, and configured project context in the real Web composition. */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { fixtureUserPrompts, launchWebScaffold, workspaceMainDirectory } from './scaffold.ts'

const FIXTURE = fileURLToPath(new URL('../../../snapshots/web/product-manager-profile/session.v4.jsonl', import.meta.url))
const PM_BUNDLE_DIR = fileURLToPath(new URL('../../../packages/bundle/product-manager', import.meta.url))
const PM_OVERLAY = fileURLToPath(new URL('./fixtures/product-manager-profile.overlay.yml', import.meta.url))
const PM_SKILLS = [
  'competitive-analysis', 'feedback-synthesis', 'metrics-and-experiments', 'prd-writing', 'prioritization',
  'prototype', 'requirement-analysis', 'roadmap-planning', 'user-research', 'user-stories', 'ux-review',
]

it('boots the product-manager preset with bundled skills and project context', async () => {
  const scaffold = await launchWebScaffold({
    replayFixture: FIXTURE,
    compareReplaySession: true,
    paceMs: 10,
    firstUse: true,
    profile: { packages: [{ dir: PM_BUNDLE_DIR, enabled: true }] },
    extraOverlayPath: PM_OVERLAY,
    agentPresets: { default: 'product-manager' },
  })
  try {
    await expect.poll(() => scaffold.ctx.workspaceRegistry.list().map(workspace => workspaceMainDirectory(scaffold, workspace)))
      .toContain(scaffold.workspaceCwd)
    const prompts = fixtureUserPrompts(await readFile(FIXTURE, 'utf8'))
    expect(prompts).toHaveLength(1)
    const promptText = prompts[0]
    if (promptText === undefined) throw new Error('product-manager fixture has no user prompt')
    const handle = await scaffold.ctx.agents.create({
      sessionId: brandString<SessionId>('product-manager-profile'),
      meta: { cwd: scaffold.workspaceCwd, agentPreset: 'product-manager' },
      agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
      setup: agentCtx => scaffold.ctx.agentPresets.mount(agentCtx, 'product-manager').then(() => undefined),
    })
    try {
      handle.agent.followup(createUserMessage({
        content: [{ type: 'text', text: promptText }],
        source: { kind: 'user' },
      }))
      await handle.agent.whenIdle()

      const session = handle.agent.session
      expect(session.header.agentPreset).toBe('product-manager')
      const system = session.deriveMessages().find(message => message.role === 'system')
      if (system === undefined) throw new Error('product-manager request has no system prompt')
      const prompt = system.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n\n')
      expect(prompt).toContain('You are a product manager assistant powered by the deepseek-v4-flash model.')
      expect(prompt).toContain('Your role is product design only, not product implementation')
      expect(prompt).toContain('Design with the user at the center')
      expect(prompt).toContain('clone the configured Git repository if it is absent')
      expect(prompt).toContain('create a dedicated product-design branch')
      expect(prompt).toContain('push the updated mainline to the configured remote')
      expect(prompt).toContain('prototypes/<slug>/interaction-spec.md')
      expect(prompt).toContain('docs/flows/<slug>-flows.md')
      expect(prompt).toContain('docs/prd/<slug>-feature-list.md')
      expect(prompt).toContain('Before starting any project task, check the required environment resources')
      expect(prompt).toContain('working main branch')
      expect(prompt).toContain('never save deliverables outside this layout')
      expect(prompt).toContain('Organize requirement documents in generally two layers and at most three')
      expect(prompt).toContain('never exceed three layers')
      expect(prompt).toContain('docs/prd/<slug>-requirements/')
      expect(prompt).toContain('functional requirements and non-functional requirements')
      expect(prompt).toContain('maintainability, testability')
      expect(prompt).toContain('records their dependencies')
      expect(prompt).toContain('Use this fixed output layout')
      expect(prompt).toContain('docs/prd/')
      expect(prompt).toContain('docs/flows/')
      expect(prompt).toContain('write structured product requirement documents (PRDs)')
      expect(prompt).not.toContain('DeepSeek Harness implementation checkout')

      const events = session.snapshotEvents()
      const catalog = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'skill-catalog'
        ? event.data.source.entries.map(entry => entry.name) : [])
      for (const name of PM_SKILLS) expect(catalog).toContain(name)
      expect(catalog).not.toContain('dsh-doc')

      const runtime = events.flatMap(event => event.type === 'user/message' && event.data.source.kind === 'runtime-context'
        ? [event.data.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('')] : []).join('\n')
      expect(runtime).toContain('Project context for this session (configured in Project settings):')
      expect(runtime).toContain('Project: Checkout revamp')
      expect(runtime).toContain('Summary: A sample product for the product-manager profile.')
      expect(runtime).toContain(`Project path: ${scaffold.workspaceCwd}`)
      expect(runtime).toContain('- Code repository: Example repository — https://git.example/checkout (Main web repository)')
      expect(runtime).toContain('- Design: Checkout flow — designs/checkout.fig')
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
