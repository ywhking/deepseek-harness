/** Staged project settings over the `project-context` namespace. */

import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsFormScope, SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Profile entry id owning the project settings. */
export const PROJECT_CONTEXT_NS = 'project-context'

/** Field length and resource-count limits mirrored from the Host schema. */
export const PROJECT_LIMITS = {
  projectName: 120,
  projectSummary: 2000,
  projectPath: 4096,
  resources: 50,
  resourceName: 120,
  resourceLocation: 500,
  resourceNote: 500,
} as const

/** Resource categories selectable on the project settings page. */
export const PROJECT_RESOURCE_KINDS = [
  'repository', 'document', 'design', 'tracker', 'analytics', 'feedback', 'communication', 'research', 'other',
] as const

/** One selectable project resource category. */
export type ProjectResourceKind = typeof PROJECT_RESOURCE_KINDS[number]

/** One saved project resource. */
export interface ProjectResource {
  /** Resource category. */
  kind: ProjectResourceKind
  /** Display name. */
  name: string
  /** URL, absolute path, or project-relative path. */
  location: string
  /** Optional note. */
  note?: string
}

/** Saved project settings section. */
export interface ProjectSettings {
  /** Project display name. */
  projectName?: string
  /** Short project description. */
  projectSummary?: string
  /** Absolute project directory. */
  projectPath?: string
  /** Configured resources. */
  resources?: ProjectResource[]
}

/** Editable resource row. */
export interface ProjectResourceDraft {
  /** Resource category. */
  kind: ProjectResourceKind
  /** Raw name draft. */
  name: string
  /** Raw location draft. */
  location: string
  /** Raw note draft. */
  note: string
}

/** Validation flags for one resource row. */
export interface ProjectResourceError {
  /** The trimmed name is blank. */
  name: boolean
  /** The trimmed location is blank. */
  location: boolean
  /** The trimmed name exceeds the length limit. */
  nameTooLong: boolean
  /** The trimmed location exceeds the length limit. */
  locationTooLong: boolean
  /** The trimmed note exceeds the length limit. */
  noteTooLong: boolean
}

/** Resource row field edited by the page. */
export type ProjectResourceField = 'kind' | 'name' | 'location' | 'note'

/** What the project settings page renders. */
export interface ProjectSettingsState extends SettingsFormShell {
  /** Raw project name draft. */
  projectName: string
  /** Raw project summary draft. */
  projectSummary: string
  /** Raw project path draft. */
  projectPath: string
  /** The non-empty path is not absolute. */
  pathInvalid: boolean
  /** The trimmed project name exceeds the length limit. */
  projectNameTooLong: boolean
  /** The trimmed project summary exceeds the length limit. */
  projectSummaryTooLong: boolean
  /** The trimmed project path exceeds the length limit. */
  projectPathTooLong: boolean
  /** The resource list is at or above the 50-row limit. */
  resourceLimitReached: boolean
  /** The composed native directory picker is available. */
  pickerAvailable: boolean
  /** Resource rows in display order. */
  resources: readonly ProjectResourceDraft[]
  /** Per-row validation flags aligned with {@link resources}. */
  resourceErrors: readonly ProjectResourceError[]
  /** The last directory pick failed. */
  pickFailed: boolean
}

/** The face the slot registration injects. */
export interface ProjectSettingsFace {
  hooks: {
    /** Page snapshot bound by the renderer as useProjectSettings. */
    projectSettings: SnapshotStore<ProjectSettingsState>
  }
  /** Stage a project name edit. */
  editName(text: string): void
  /** Stage a project summary edit. */
  editSummary(text: string): void
  /** Stage a project path edit. */
  editPath(text: string): void
  /** Append a blank resource row. */
  addResource(): void
  /** Remove one resource row by index. */
  removeResource(index: number): void
  /** Stage one resource field. */
  editResource(index: number, field: ProjectResourceField, value: string): void
  /** Open the composed directory picker and stage the picked path. */
  pickPath(): Promise<void>
  /** Write every staged edit as one revision-fenced mutation. */
  save(): void
  /** Drop staged edits and errors. */
  discard(): void
}

const ABSOLUTE_PATH = /^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\])/

interface Draft {
  projectName: string
  projectSummary: string
  projectPath: string
  resources: ProjectResourceDraft[]
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function kindOf(value: unknown): ProjectResourceKind {
  return typeof value === 'string' && (PROJECT_RESOURCE_KINDS as readonly string[]).includes(value)
    ? value as ProjectResourceKind
    : 'repository'
}

function savedResourceList(value: ProjectSettings | undefined): readonly unknown[] {
  return Array.isArray(value?.resources) ? value.resources : []
}

function resourceField(resource: unknown, field: string): unknown {
  return typeof resource === 'object' && resource !== null ? Reflect.get(resource, field) : undefined
}

function emptyDraft(value: ProjectSettings | undefined): Draft {
  return {
    projectName: textOf(value?.projectName),
    projectSummary: textOf(value?.projectSummary),
    projectPath: textOf(value?.projectPath),
    resources: savedResourceList(value).map(resource => ({
      kind: kindOf(resourceField(resource, 'kind')),
      name: textOf(resourceField(resource, 'name')),
      location: textOf(resourceField(resource, 'location')),
      note: textOf(resourceField(resource, 'note')),
    })),
  }
}

function savedResources(value: ProjectSettings | undefined): ProjectResource[] {
  return savedResourceList(value).map((resource) => {
    const note = textOf(resourceField(resource, 'note'))
    return {
      kind: kindOf(resourceField(resource, 'kind')),
      name: textOf(resourceField(resource, 'name')),
      location: textOf(resourceField(resource, 'location')),
      ...note === '' ? {} : { note },
    }
  })
}

function pathError(path: string): boolean {
  const trimmed = path.trim()
  return trimmed !== '' && !ABSOLUTE_PATH.test(trimmed)
}

/** Bridges the `project-context` configuration form onto staged project settings. */
export class ProjectSettingsController {
  private readonly store: SnapshotStore<ProjectSettingsState>
  private readonly unsubscribe: () => void
  private draft: Draft | undefined
  private editRevision: number | undefined
  private saving = false
  private failed = false
  private pickFailed = false
  private pickerAvailable = false
  private disposed = false

  /**
   * @param scope - Shared configuration form for the `project-context` entry.
   * @param pickDirectory - Composed directory picker; returns null on cancel and rejects on failure.
   */
  constructor(
    private readonly scope: SettingsFormScope<ProjectSettings>,
    private readonly pickDirectory: () => Promise<string | null>,
  ) {
    this.store = createSnapshotStore(this.projection())
    this.unsubscribe = scope.subscribe(() => { this.publish() })
  }

  /**
   * Build the face the slot registration injects.
   * @returns Snapshot store and staged-form actions.
   */
  inject(): ProjectSettingsFace {
    return {
      hooks: { projectSettings: this.store },
      editName: (text) => { this.edit((draft) => { draft.projectName = text }) },
      editSummary: (text) => { this.edit((draft) => { draft.projectSummary = text }) },
      editPath: (text) => { this.edit((draft) => { draft.projectPath = text }) },
      addResource: () => {
        this.edit((draft) => {
          if (draft.resources.length < PROJECT_LIMITS.resources) {
            draft.resources.push({ kind: 'repository', name: '', location: '', note: '' })
          }
        })
      },
      removeResource: (index) => {
        this.edit((draft) => {
          if (index >= 0 && index < draft.resources.length) draft.resources.splice(index, 1)
        })
      },
      editResource: (index, field, value) => {
        this.edit((draft) => {
          const row = draft.resources[index]
          if (row === undefined) return
          if (field === 'kind') {
            if ((PROJECT_RESOURCE_KINDS as readonly string[]).includes(value)) row.kind = value as ProjectResourceKind
          } else row[field] = value
        })
      },
      pickPath: () => this.pickPath(),
      save: () => { void this.save() },
      discard: () => { this.discard() },
    }
  }

  /**
   * Update whether the composed native directory picker is available.
   * @param available - whether the native picker capability can be opened.
   */
  setPickerAvailable(available: boolean): void {
    if (this.pickerAvailable === available) return
    this.pickerAvailable = available
    this.publish()
  }

  /** Release the settings subscription. */
  dispose(): void {
    this.disposed = true
    this.unsubscribe()
  }

  private projection(): ProjectSettingsState {
    const snapshot = this.scope.getSnapshot()
    const value = snapshot.value
    const draft = this.draft
    const current = draft ?? emptyDraft(value)
    const pathInvalid = pathError(current.projectPath)
    const projectNameTooLong = current.projectName.trim().length > PROJECT_LIMITS.projectName
    const projectSummaryTooLong = current.projectSummary.trim().length > PROJECT_LIMITS.projectSummary
    const projectPathTooLong = current.projectPath.trim().length > PROJECT_LIMITS.projectPath
    const resourceLimitReached = current.resources.length >= PROJECT_LIMITS.resources
    const tooManyResources = current.resources.length > PROJECT_LIMITS.resources
    const resourceErrors = current.resources.map((resource) => {
      const name = resource.name.trim()
      const location = resource.location.trim()
      return {
        name: name === '',
        location: location === '',
        nameTooLong: name.length > PROJECT_LIMITS.resourceName,
        locationTooLong: location.length > PROJECT_LIMITS.resourceLocation,
        noteTooLong: resource.note.trim().length > PROJECT_LIMITS.resourceNote,
      }
    })
    const ops = draft === undefined ? [] : this.opsFor(draft, value)
    const available = snapshot.status === 'ready'
    return {
      available,
      writable: snapshot.writable,
      dirty: ops.length > 0,
      invalid: pathInvalid || projectNameTooLong || projectSummaryTooLong || projectPathTooLong || tooManyResources
        || resourceErrors.some(error => error.name || error.location || error.nameTooLong || error.locationTooLong || error.noteTooLong),
      saving: this.saving,
      failed: this.failed,
      projectName: current.projectName,
      projectSummary: current.projectSummary,
      projectPath: current.projectPath,
      pathInvalid,
      projectNameTooLong,
      projectSummaryTooLong,
      projectPathTooLong,
      resourceLimitReached,
      pickerAvailable: this.pickerAvailable,
      resources: current.resources.map(resource => ({ ...resource })),
      resourceErrors,
      pickFailed: this.pickFailed,
    }
  }

  private opsFor(draft: Draft, value: ProjectSettings | undefined): SettingsPathOpView[] {
    const ops: SettingsPathOpView[] = []
    for (const field of ['projectName', 'projectSummary', 'projectPath'] as const) {
      const next = draft[field].trim()
      const previous = value?.[field] ?? ''
      if (next === previous) continue
      ops.push(next === '' ? { op: 'unset', path: [field] } : { op: 'set', path: [field], value: next })
    }
    const saved = savedResources(value)
    const nextResources = draft.resources.map(resource => ({
      kind: resource.kind,
      name: resource.name.trim(),
      location: resource.location.trim(),
      ...resource.note.trim() === '' ? {} : { note: resource.note.trim() },
    }))
    if (JSON.stringify(saved) !== JSON.stringify(nextResources)) {
      ops.push(nextResources.length === 0
        ? { op: 'unset', path: ['resources'] }
        : { op: 'set', path: ['resources'], value: nextResources })
    }
    return ops
  }

  private editable(): boolean {
    if (this.disposed || this.saving) return false
    const snapshot = this.scope.getSnapshot()
    return snapshot.status === 'ready' && snapshot.writable
  }

  private ensureDraft(): Draft {
    if (this.draft === undefined) {
      this.draft = emptyDraft(this.scope.getSnapshot().value)
      this.editRevision = this.scope.getSnapshot().revision
    }
    return this.draft
  }

  private edit(change: (draft: Draft) => void): void {
    if (!this.editable()) return
    const draft = this.ensureDraft()
    change(draft)
    this.failed = false
    this.pickFailed = false
    this.publish()
  }

  private async pickPath(): Promise<void> {
    if (!this.editable()) return
    try {
      const picked = await this.pickDirectory()
      if (this.disposed) return
      this.pickFailed = false
      if (picked !== null) {
        const draft = this.ensureDraft()
        draft.projectPath = picked.trim()
        this.failed = false
      }
      this.publish()
    } catch (_error: unknown) {
      // Picker failures keep the existing draft path and are reported inline on the page.
      if (!this.disposed) {
        this.pickFailed = true
        this.publish()
      }
    }
  }

  private async save(): Promise<void> {
    if (!this.editable()) return
    const snapshot = this.scope.getSnapshot()
    const draft = this.draft
    if (draft === undefined) return
    const ops = this.opsFor(draft, snapshot.value)
    const state = this.projection()
    if (ops.length === 0 || state.invalid) return
    this.saving = true
    this.failed = false
    this.publish()
    try {
      const accepted = await this.scope.mutate(ops, this.editRevision ?? snapshot.revision)
      if (!this.disposed) {
        if (accepted) {
          this.draft = undefined
          this.editRevision = undefined
          this.failed = false
        } else {
          this.failed = true
        }
      }
    } catch (_error: unknown) {
      // Transport failure keeps the drafts for retry and reports the failed save.
      if (!this.disposed) this.failed = true
    } finally {
      this.saving = false
      if (!this.disposed) this.publish()
    }
  }

  private discard(): void {
    if (this.draft === undefined && !this.failed && !this.pickFailed) return
    this.draft = undefined
    this.editRevision = undefined
    this.failed = false
    this.pickFailed = false
    this.publish()
  }

  private publish(): void {
    this.store.set(this.projection())
  }
}
