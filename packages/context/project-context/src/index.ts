/** Profile-scoped project settings rendered as durable model context and best-effort Workspace registration. */

import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-workspace'

/** Resource categories a product team can attach to the configured project. */
const PROJECT_RESOURCE_KINDS = [
  'repository', 'document', 'design', 'tracker', 'analytics', 'feedback', 'communication', 'research', 'other',
] as const

/** One selectable project resource category. */
export type ProjectResourceKind = typeof PROJECT_RESOURCE_KINDS[number]

/** One configured project resource: a named URL or path with an optional note. */
export interface ProjectResource {
  /** Resource category. */
  kind: ProjectResourceKind
  /** Display name, trimmed and non-empty. */
  name: string
  /** URL, absolute path, or path relative to the project path. */
  location: string
  /** Optional short description or access caveat. */
  note?: string
}

/** Live project settings projected to sessions and edited through Settings. */
export interface Config {
  /** Project display name. */
  projectName: Volatile<string | undefined>
  /** Short project description or positioning. */
  projectSummary: Volatile<string | undefined>
  /** Absolute host directory of the project. */
  projectPath: Volatile<string | undefined>
  /** Configured project resources in display order. */
  resources: Volatile<ProjectResource[]>
}

/** Stable Cordis plugin name. */
export const name = 'project-context'

/** The prompt registry this plugin contributes to. */
export const inject = ['systemPrompt']

const RESOURCE_KIND_LABELS: Readonly<Record<ProjectResourceKind, string>> = {
  repository: 'Code repository',
  document: 'Product document',
  design: 'Design',
  tracker: 'Requirement tracker',
  analytics: 'Analytics',
  feedback: 'User feedback',
  communication: 'Communication',
  research: 'Research',
  other: 'Other',
}

function nonBlankText(max: number) {
  return z.string().min(1).max(max).pattern(/\S/u).required()
}

const resourceSchema = z.object({
  kind: z.union(PROJECT_RESOURCE_KINDS).required(),
  name: nonBlankText(120),
  location: nonBlankText(500),
  note: z.string().max(500).default(''),
})

// Plain patterns survive Schema#toJSON for the browser settings form; transforms do not.
const PROJECT_PATH_PATTERN = /^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\])/u

const projectPathSchema = z.union([
  z.const(''),
  z.string().max(4096).pattern(PROJECT_PATH_PATTERN),
])

/** Live project settings schema; every field applies without remounting this plugin. */
export const Config = z.object({
  projectName: z.string().max(120).default('').volatile(),
  projectSummary: z.string().max(2000).default('').volatile(),
  projectPath: projectPathSchema.default('').volatile(),
  resources: z.array(resourceSchema).max(50).default([]).volatile(),
})

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function resourceKindOf(value: unknown): ProjectResourceKind {
  return typeof value === 'string' && (PROJECT_RESOURCE_KINDS as readonly string[]).includes(value)
    ? value as ProjectResourceKind
    : 'other'
}

function configuredText(value: unknown): string | undefined {
  const trimmed = textOf(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function renderProjectContext(config: Config): string {
  const projectName = configuredText(config.projectName.get())
  const projectSummary = configuredText(config.projectSummary.get())
  const projectPath = configuredText(config.projectPath.get())
  const resources = config.resources.get().map((resource) => {
    const name = textOf(resource.name).trim()
    const location = textOf(resource.location).trim()
    const note = textOf(resource.note).trim()
    return { kind: resourceKindOf(resource.kind), name, location, ...note === '' ? {} : { note } }
  })
  if (projectName === undefined && projectSummary === undefined && projectPath === undefined && resources.length === 0) return ''
  const lines = ['Project context for this session (configured in Project settings):']
  if (projectName !== undefined) lines.push(`Project: ${projectName}`)
  if (projectSummary !== undefined) lines.push(`Summary: ${projectSummary}`)
  if (projectPath !== undefined) lines.push(`Project path: ${projectPath}`)
  if (resources.length > 0) {
    lines.push('Resources:')
    for (const resource of resources) {
      const label = RESOURCE_KIND_LABELS[resource.kind]
      const note = resource.note === undefined ? '' : ` (${resource.note})`
      lines.push(`- ${label}: ${resource.name} — ${resource.location}${note}`)
    }
    lines.push('Relative resource locations resolve from the project path (or the session working directory when no project path is configured).')
  }
  lines.push('Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.')
  return lines.join('\n')
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Register live project context and best-effort Workspace registration for the configured project path.
 * @param ctx - Plugin context carrying the system prompt registry.
 * @param config - Validated volatile project settings.
 */
export function apply(ctx: Context, config: Config): void {
  ctx.systemPrompt.context({
    name: 'project-context:project',
    order: ctx.systemPrompt.getContextOrder('PROJECT_CONTEXT'),
    required: true,
    interpolate: false,
    text: () => renderProjectContext(config),
  })

  let disposed = false
  const isDisposed = (): boolean => disposed
  let registry: Context['workspaceRegistry'] | undefined
  let pending: Promise<void> = Promise.resolve()
  const ensureWorkspace = (): void => {
    pending = pending.then(async () => {
      if (isDisposed()) return
      const path = configuredText(config.projectPath.get())
      const activeRegistry = registry
      if (path === undefined || activeRegistry === undefined) return
      try {
        await activeRegistry.create(path, configuredText(config.projectName.get()))
      } catch (error) {
        if (!isDisposed()) {
          ctx.logger.warn(`project-context: could not register project workspace at ${JSON.stringify(path)}: ${errorMessage(error)}`)
        }
      }
    })
  }
  ctx.on('loader/volatile-update', (paths) => {
    if (paths.some(path => path[0] === 'projectPath' || path[0] === 'projectName')) ensureWorkspace()
  })
  ctx.effect(() => async () => {
    disposed = true
    await pending
  }, 'project-context: workspace registration')
  ctx.inject(['workspaceRegistry'], (scope) => {
    registry = scope.workspaceRegistry
    scope.effect(() => {
      ensureWorkspace()
      return () => { registry = undefined }
    }, 'project-context: workspace availability')
  })
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
}
