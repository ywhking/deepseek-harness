/** Project settings context rendering, validation, live updates, and best-effort workspace registration. */

import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt, { renderContextSnapshot } from '@deepseek-ai/dsh-system-prompt'
import { liveConfig } from '../../../settings/settings/tests/live-config.ts'
import * as ProjectContext from '../src/index.ts'

const CONTEXT_HEADER = 'Current runtime context. This snapshot supersedes earlier runtime-context snapshots.'

/** An absolute path in this host's spelling. */
function absolute(name: string): string {
  return process.platform === 'win32' ? `C:\\${name}` : `/tmp/${name}`
}
const PROJECT_PATH = absolute('project')

/** A context with the prompt registry and projection service this plugin needs. */
async function baseContext(): Promise<Context> {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(MemorySessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt)
  return ctx
}

/** Assemble the current runtime context text. */
async function contextText(ctx: Context): Promise<string> {
  return renderContextSnapshot(await ctx.systemPrompt.assemble())
}

/** Wait for one async side effect without relying on the registry's own scheduling. */
async function settled(times = 4): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve()
}

describe('project-context schema', () => {
  it('accepts an empty or absolute project path and plain string values', () => {
    const config = ProjectContext.Config({
      projectName: '  Checkout revamp  ',
      projectSummary: '  Faster checkout.  ',
      projectPath: PROJECT_PATH,
      resources: [{ kind: 'repository', name: '  Web  ', location: '  https://git.example/web  ', note: '  Frontend  ' }],
    })
    expect(config.projectName.get()).toBe('  Checkout revamp  ')
    expect(config.projectSummary.get()).toBe('  Faster checkout.  ')
    expect(config.projectPath.get()).toBe(PROJECT_PATH)
    expect(config.resources.get()).toEqual([{ kind: 'repository', name: '  Web  ', location: '  https://git.example/web  ', note: '  Frontend  ' }])
    expect(ProjectContext.Config({ projectPath: '' }).projectPath.get()).toBe('')
    expect(ProjectContext.Config({ projectPath: 'C:\\project' }).projectPath.get()).toBe('C:\\project')
    expect(ProjectContext.Config({ projectPath: '\\\\server\\share' }).projectPath.get()).toBe('\\\\server\\share')
  })

  it('rejects missing, null, and incomplete resource fields while normalizing optional nulls', () => {
    expect(() => ProjectContext.Config({ resources: [{}] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', location: 'https://x' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: 'Repo' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: null, location: 'https://x' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: 'Repo', location: null }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: null, name: 'Repo', location: 'https://x' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [null as never] })).toThrow()
    const normalized = ProjectContext.Config({
      projectName: null as never,
      projectSummary: null as never,
      projectPath: null as never,
      resources: null as never,
    })
    expect(normalized.projectName.get()).toBe('')
    expect(normalized.projectSummary.get()).toBe('')
    expect(normalized.projectPath.get()).toBe('')
    expect(normalized.resources.get()).toEqual([])
    expect(ProjectContext.Config({
      resources: [{ kind: 'repository', name: 'Repo', location: 'https://x', note: null }],
    }).resources.get()).toEqual([{ kind: 'repository', name: 'Repo', location: 'https://x', note: '' }])
  })

  it('rejects oversized, blank, unknown, and relative values', () => {
    expect(() => ProjectContext.Config({ projectName: 'x'.repeat(121) })).toThrow()
    expect(() => ProjectContext.Config({ projectSummary: 'x'.repeat(2001) })).toThrow()
    expect(() => ProjectContext.Config({ projectPath: 'relative/dir' })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: '   ', location: 'https://x' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: 'Repo', location: '' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'bogus' as never, name: 'Repo', location: 'https://x' }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: [{ kind: 'repository', name: 'Repo', location: 'https://x', note: 'x'.repeat(501) }] })).toThrow()
    expect(() => ProjectContext.Config({ resources: Array.from({ length: 51 }, () => ({ kind: 'other', name: 'x', location: 'y' })) })).toThrow()
  })
})

describe('project-context model context', () => {
  it('contributes nothing when no project fields are configured', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, {})
    expect(await contextText(ctx)).toBe('')
  })

  it('renders configured fields, resources, and the relative-location rule literally', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, {
      projectName: 'Checkout revamp {{model}}',
      projectSummary: 'Faster checkout.',
      projectPath: PROJECT_PATH,
      resources: [
        { kind: 'repository', name: 'Web', location: 'https://git.example/web', note: 'Frontend' },
        { kind: 'design', name: 'Figma', location: 'design/checkout.fig' },
      ],
    })
    expect(await contextText(ctx)).toBe(`${CONTEXT_HEADER}\n\n`
      + 'Project context for this session (configured in Project settings):\n'
      + 'Project: Checkout revamp {{model}}\n'
      + 'Summary: Faster checkout.\n'
      + `Project path: ${PROJECT_PATH}\n`
      + 'Resources:\n'
      + '- Code repository: Web — https://git.example/web (Frontend)\n'
      + '- Design: Figma — design/checkout.fig\n'
      + 'Relative resource locations resolve from the project path (or the session working directory when no project path is configured).\n'
      + 'Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.')
  })

  it('trims configured values when rendering the context', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, {
      projectName: '  Spaced  ',
      projectSummary: '  Summary  ',
      projectPath: PROJECT_PATH,
      resources: [{ kind: 'repository', name: '  Web  ', location: '  https://git.example/web  ', note: '  Note  ' }],
    })
    expect(await contextText(ctx)).toContain('Project: Spaced\nSummary: Summary\nProject path: ' + PROJECT_PATH)
    expect(await contextText(ctx)).toContain('- Code repository: Web — https://git.example/web (Note)')
  })

  it('omits the relative-location line when only scalar project fields are set', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, { projectName: 'Solo', resources: [] })
    expect(await contextText(ctx)).toBe(`${CONTEXT_HEADER}\n\n`
      + 'Project context for this session (configured in Project settings):\n'
      + 'Project: Solo\n'
      + 'Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.')
  })

  it('renders safely when raw config fields are malformed', async () => {
    const ctx = await baseContext()
    ProjectContext.apply(ctx, {
      projectName: { get: () => null },
      projectSummary: { get: () => undefined },
      projectPath: { get: () => 42 },
      resources: { get: () => [{ kind: 'bogus', name: undefined, location: null, note: null }] },
    } as never)
    const text = await contextText(ctx)
    expect(text).toContain('- Other:  — ')
  })

  it('updates the context on a live volatile edit without remounting', async () => {
    const ctx = await baseContext()
    const live = await liveConfig(ctx, ProjectContext, { projectName: 'Before' })
    expect(await contextText(ctx)).toContain('Project: Before')
    await live.update({ projectName: 'After', projectSummary: 'Updated.' })
    expect(await contextText(ctx)).toContain('Project: After\nSummary: Updated.')
    expect(live.entry.fiber).toBeDefined()
  })

  it('marks its context required so runtime-context suppression keeps project facts', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, { projectName: 'Required project' })
    ctx.systemPrompt.suppressRuntimeContext()
    expect(await contextText(ctx)).toContain('Project: Required project')
  })
})

describe('project-context settings policy', () => {
  it('marks its generated settings page off while injected with settings', async () => {
    const ctx = await baseContext()
    const release = vi.fn()
    const configure = vi.fn((_policy: unknown, _owner: unknown) => release)
    ctx.provide('settings', { configure } as never)
    const fiber = await ctx.plugin(ProjectContext, {})
    await ctx.fiber.await()
    expect(configure).toHaveBeenCalledOnce()
    expect(configure.mock.calls[0]![0]).toEqual({ auto: false })
    expect(Object.is(configure.mock.calls[0]![1], fiber)).toBe(true)
    await fiber.dispose()
    expect(release).toHaveBeenCalledOnce()
  })
})

describe('project-context workspace registration', () => {
  it('creates a workspace for a configured path with the trimmed project name', async () => {
    const ctx = await baseContext()
    const create = vi.fn(async () => {})
    ctx.provide('workspaceRegistry', { create } as never)
    await liveConfig(ctx, ProjectContext, { projectPath: PROJECT_PATH, projectName: '  Checkout  ' })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledWith(PROJECT_PATH, 'Checkout') })
  })

  it('re-ensures only when projectPath or projectName changes', async () => {
    const ctx = await baseContext()
    const create = vi.fn(async () => {})
    ctx.provide('workspaceRegistry', { create } as never)
    const live = await liveConfig(ctx, ProjectContext, { projectPath: absolute('a'), projectName: 'A' })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })
    create.mockClear()

    await live.update({ resources: [{ kind: 'other', name: 'Deck', location: 'deck.md' }] })
    await settled()
    expect(create).not.toHaveBeenCalled()

    await live.update({ projectPath: absolute('b') })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledWith(absolute('b'), 'A') })

    create.mockClear()
    await live.update({ projectName: 'B' })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledWith(absolute('b'), 'B') })
  })

  it('allows an unconfigured path and passes no title when projectName is absent', async () => {
    const ctx = await baseContext()
    const create = vi.fn(async () => {})
    ctx.provide('workspaceRegistry', { create } as never)
    const live = await liveConfig(ctx, ProjectContext, { projectPath: '' })
    await settled()
    expect(create).not.toHaveBeenCalled()
    await live.update({ projectPath: absolute('plain') })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledWith(absolute('plain'), undefined) })
  })

  it('logs a rejected registration without failing the plugin or context', async () => {
    const ctx = await baseContext()
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => {})
    const create = vi.fn(async () => { throw new Error('missing directory') })
    ctx.provide('workspaceRegistry', { create } as never)
    await liveConfig(ctx, ProjectContext, { projectPath: absolute('missing'), projectName: 'Missing' })
    await vi.waitFor(() => { expect(warn).toHaveBeenCalled() })
    expect(String(warn.mock.calls[0]![0])).toContain('project-context')
    expect(await contextText(ctx)).toContain(`Project path: ${absolute('missing')}`)
  })

  it('logs non-Error rejections without failing the plugin', async () => {
    const ctx = await baseContext()
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => {})
    const create = vi.fn(async () => { throw 'offline' })
    ctx.provide('workspaceRegistry', { create } as never)
    await liveConfig(ctx, ProjectContext, { projectPath: absolute('offline') })
    await vi.waitFor(() => { expect(warn).toHaveBeenCalled() })
    expect(String(warn.mock.calls[0]![0])).toContain('offline')
  })

  it('suppresses late registration warnings after disposal', async () => {
    const ctx = await baseContext()
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => {})
    const gate = Promise.withResolvers<undefined>()
    const create = vi.fn(async () => { await gate.promise; throw new Error('late failure') })
    ctx.provide('workspaceRegistry', { create } as never)
    const live = await liveConfig(ctx, ProjectContext, { projectPath: absolute('late') })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })
    const disposal = live.fiber.dispose()
    gate.resolve(undefined)
    await disposal
    expect(warn).not.toHaveBeenCalled()
  })

  it('registers when the workspace registry becomes available after apply', async () => {
    const ctx = await baseContext()
    const create = vi.fn(async () => {})
    await ctx.plugin(ProjectContext, { projectPath: absolute('late-registry'), projectName: ' Late ' })
    await settled()
    expect(create).not.toHaveBeenCalled()
    ctx.provide('workspaceRegistry', { create } as never)
    await vi.waitFor(() => { expect(create).toHaveBeenCalledWith(absolute('late-registry'), 'Late') })
  })

  it('does nothing when no workspace registry is composed', async () => {
    const ctx = await baseContext()
    await ctx.plugin(ProjectContext, { projectPath: absolute('no-registry') })
    await settled()
    expect(await contextText(ctx)).toContain(`Project path: ${absolute('no-registry')}`)
  })

  it('ignores queued work after disposal', async () => {
    const ctx = await baseContext()
    const gate = Promise.withResolvers<undefined>()
    const create = vi.fn(async () => { await gate.promise })
    ctx.provide('workspaceRegistry', { create } as never)
    const live = await liveConfig(ctx, ProjectContext, { projectPath: absolute('a') })
    await vi.waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })
    live.fiber.ctx.emit('loader/volatile-update', [['projectPath']])
    const disposal = live.fiber.dispose()
    gate.resolve(undefined)
    await disposal
    expect(create).toHaveBeenCalledTimes(1)
  })
})
