/** Staged project settings: validation, atomic saves, conflicts, and directory picking. */

import { describe, expect, it, vi } from 'vitest'
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import { stubConfigForm, type StubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import {
  ProjectSettingsController,
  type ProjectSettings, type ProjectSettingsFace,
} from '../src/client/project-settings-controller.ts'

const ABSOLUTE = process.platform === 'win32' ? 'C:\\tmp\\project' : '/tmp/project'

/** Make the stub behave like a Host that accepts every write and mirrors it back. */
function acceptWrites(host: StubConfigForm<ProjectSettings>): void {
  host.mutate.mockImplementation((ops: readonly SettingsPathOpView[]) => {
    const value = { ...host.scope.getSnapshot().value }
    for (const op of ops) {
      const field = op.path[0] as keyof ProjectSettings
      if (op.op === 'set') (value as Record<string, unknown>)[field] = op.value
      else Reflect.deleteProperty(value, field)
    }
    host.publish({
      status: 'ready',
      writable: true,
      value,
      base: {},
      user: value,
      revision: (host.scope.getSnapshot().revision ?? 0) + 1,
    })
    return Promise.resolve(true)
  })
}

async function ready(
  value: ProjectSettings = {},
  options: { pick?: () => Promise<string | null> } = {},
): Promise<{
  host: StubConfigForm<ProjectSettings>
  face: ProjectSettingsFace
  pick: ReturnType<typeof vi.fn>
  controller: ProjectSettingsController
}> {
  const host = stubConfigForm<ProjectSettings>()
  acceptWrites(host)
  host.publish({ status: 'ready', writable: true, value, base: {}, user: {}, revision: 7 })
  const pick = vi.fn(options.pick ?? (async () => null))
  const controller = new ProjectSettingsController(host.scope, pick)
  return { host, face: controller.inject(), pick, controller }
}

async function flush(times = 6): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve()
}

describe('ProjectSettingsController projection', () => {
  it('shows empty fields for an empty configuration and populated fields for a saved one', async () => {
    const empty = await ready()
    expect(empty.face.hooks.projectSettings.getSnapshot()).toMatchObject({
      available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false,
      projectName: '', projectSummary: '', projectPath: '', pathInvalid: false,
      resources: [], resourceErrors: [], pickFailed: false,
    })

    const populated = await ready({
      projectName: 'Checkout',
      projectSummary: 'Faster checkout.',
      projectPath: ABSOLUTE,
      resources: [{ kind: 'repository', name: 'Web', location: 'https://git.example/web', note: 'Main' }],
    })
    expect(populated.face.hooks.projectSettings.getSnapshot()).toMatchObject({
      projectName: 'Checkout', projectSummary: 'Faster checkout.', projectPath: ABSOLUTE,
      resources: [{ kind: 'repository', name: 'Web', location: 'https://git.example/web', note: 'Main' }],
      resourceErrors: [{ name: false, location: false }],
      dirty: false, invalid: false,
    })
  })

  it('marks the form unavailable until the Host serves a ready value', async () => {
    const host = stubConfigForm<ProjectSettings>()
    const controller = new ProjectSettingsController(host.scope, async () => null)
    const face = controller.inject()
    expect(face.hooks.projectSettings.getSnapshot().available).toBe(false)
    host.publish({ status: 'ready', writable: true, value: {}, base: {}, user: {}, revision: 1 })
    expect(face.hooks.projectSettings.getSnapshot().available).toBe(true)
    controller.dispose()
    expect(host.listenerCount()).toBe(0)
  })
})

describe('ProjectSettingsController saves', () => {
  it('trims values and writes one ordered atomic mutation with the revision read before editing', async () => {
    const { host, face } = await ready({}, {})
    face.editName('  Checkout  ')
    face.editSummary('  Faster checkout.  ')
    face.editPath(ABSOLUTE)
    face.addResource()
    face.editResource(0, 'name', '  Web  ')
    face.editResource(0, 'location', '  https://git.example/web  ')
    face.editResource(0, 'note', '  Frontend  ')
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ dirty: true, invalid: false })

    face.save()
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledTimes(1) })
    expect(host.mutate.mock.calls[0]).toEqual([
      [
        { op: 'set', path: ['projectName'], value: 'Checkout' },
        { op: 'set', path: ['projectSummary'], value: 'Faster checkout.' },
        { op: 'set', path: ['projectPath'], value: ABSOLUTE },
        { op: 'set', path: ['resources'], value: [{ kind: 'repository', name: 'Web', location: 'https://git.example/web', note: 'Frontend' }] },
      ],
      7,
    ])
    await vi.waitFor(() => {
      expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ dirty: false, saving: false, failed: false, projectName: 'Checkout' })
    })
  })

  it('unsets cleared scalars and resources', async () => {
    const { host, face } = await ready({
      projectName: 'Old', projectSummary: 'Old summary', projectPath: ABSOLUTE,
      resources: [{ kind: 'other', name: 'Deck', location: 'deck.md' }],
    })
    face.editName('   ')
    face.editSummary('')
    face.editPath('')
    face.removeResource(0)
    expect(face.hooks.projectSettings.getSnapshot().dirty).toBe(true)
    face.save()
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledTimes(1) })
    expect(host.mutate.mock.calls[0]?.[0]).toEqual([
      { op: 'unset', path: ['projectName'] },
      { op: 'unset', path: ['projectSummary'] },
      { op: 'unset', path: ['projectPath'] },
      { op: 'unset', path: ['resources'] },
    ])
  })

  it('blocks invalid paths and blank resources before writing', async () => {
    const { host, face } = await ready()
    face.editPath('relative/path')
    face.addResource()
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({
      dirty: true, invalid: true, pathInvalid: true,
      resourceErrors: [{ name: true, location: true }],
    })
    face.save()
    await Promise.resolve()
    expect(host.mutate).not.toHaveBeenCalled()

    face.editPath(ABSOLUTE)
    face.editResource(0, 'name', 'Web')
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({
      invalid: true, pathInvalid: false, resourceErrors: [{ name: false, location: true }],
    })
    face.editResource(0, 'location', 'https://git.example/web')
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ invalid: false, dirty: true })
    face.save()
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledTimes(1) })
  })

  it('keeps drafts and reports failure when the Host refuses or rejects a write, and discard restores Host values', async () => {
    const { host, face } = await ready({ projectName: 'Initial' })
    host.mutate.mockResolvedValueOnce(false)
    face.editName('Draft')
    face.save()
    await vi.waitFor(() => { expect(face.hooks.projectSettings.getSnapshot().failed).toBe(true) })
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ projectName: 'Draft', dirty: true, saving: false })

    face.editName('Retry')
    expect(face.hooks.projectSettings.getSnapshot().failed).toBe(false)
    host.mutate.mockRejectedValueOnce(new Error('transport down'))
    face.save()
    await vi.waitFor(() => { expect(face.hooks.projectSettings.getSnapshot().failed).toBe(true) })
    expect(face.hooks.projectSettings.getSnapshot().projectName).toBe('Retry')

    face.discard()
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ projectName: 'Initial', dirty: false, failed: false })
  })

  it('never writes while read-only and ignores edits while saving', async () => {
    const { host, face } = await ready({ projectName: 'Initial' })
    host.publish({ writable: false })
    face.editName('Blocked')
    face.save()
    expect(face.hooks.projectSettings.getSnapshot().projectName).toBe('Initial')
    expect(host.mutate).not.toHaveBeenCalled()

    host.publish({ writable: true })
    const gate = Promise.withResolvers<boolean>()
    host.mutate.mockReturnValueOnce(gate.promise)
    face.editName('First')
    face.save()
    await vi.waitFor(() => { expect(face.hooks.projectSettings.getSnapshot().saving).toBe(true) })
    face.editName('Second')
    expect(face.hooks.projectSettings.getSnapshot().projectName).toBe('First')
    gate.resolve(true)
    await vi.waitFor(() => { expect(face.hooks.projectSettings.getSnapshot().saving).toBe(false) })
  })
})

describe('ProjectSettingsController edge actions', () => {
  it('ignores missing or unknown resource rows, kinds, and out-of-range removals', async () => {
    const { face } = await ready()
    face.addResource()
    face.removeResource(5)
    face.removeResource(-1)
    face.editResource(5, 'name', 'Ghost')
    face.editResource(0, 'kind', 'bogus')
    let snapshot = face.hooks.projectSettings.getSnapshot()
    expect(snapshot.resources).toHaveLength(1)
    expect(snapshot.resources[0]).toMatchObject({ kind: 'repository', name: '' })
    face.editResource(0, 'kind', 'design')
    snapshot = face.hooks.projectSettings.getSnapshot()
    expect(snapshot.resources[0]?.kind).toBe('design')
  })

  it('no-ops save without a draft and discard when clean or only a picker failed', async () => {
    const clean = await ready()
    clean.face.save()
    clean.face.discard()
    await flush()
    expect(clean.host.mutate).not.toHaveBeenCalled()

    const failed = await ready({ projectPath: ABSOLUTE }, { pick: async () => { throw new Error('no native picker') } })
    await failed.face.pickPath()
    expect(failed.face.hooks.projectSettings.getSnapshot().pickFailed).toBe(true)
    failed.face.discard()
    expect(failed.face.hooks.projectSettings.getSnapshot().pickFailed).toBe(false)
  })

  it('falls back to the current scope revision when editing began without a revision', async () => {
    const host = stubConfigForm<ProjectSettings>()
    acceptWrites(host)
    host.publish({ status: 'ready', writable: true, value: {}, base: {}, user: {} })
    const controller = new ProjectSettingsController(host.scope, async () => null)
    const face = controller.inject()
    face.editName('Checkout')
    host.publish({ revision: 12 })
    face.save()
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledTimes(1) })
    expect(host.mutate.mock.calls[0]?.[1]).toBe(12)
  })

  it('ignores late picker resolutions and rejections after disposal', async () => {
    const resolveGate = Promise.withResolvers<string | null>()
    const resolving = await ready({ projectPath: ABSOLUTE }, { pick: () => resolveGate.promise })
    const resolvingPick = resolving.face.pickPath()
    await vi.waitFor(() => { expect(resolving.pick).toHaveBeenCalledOnce() })
    resolving.controller.dispose()
    resolveGate.resolve('/tmp/late')
    await resolvingPick
    expect(resolving.face.hooks.projectSettings.getSnapshot().projectPath).toBe(ABSOLUTE)

    const rejectGate = Promise.withResolvers<string | null>()
    const rejecting = await ready({ projectPath: ABSOLUTE }, { pick: () => rejectGate.promise })
    const rejectingPick = rejecting.face.pickPath()
    await vi.waitFor(() => { expect(rejecting.pick).toHaveBeenCalledOnce() })
    rejecting.controller.dispose()
    rejectGate.reject(new Error('late picker failure'))
    await rejectingPick
    expect(rejecting.face.hooks.projectSettings.getSnapshot().pickFailed).toBe(false)
  })

  it('suppresses late save settlement after disposal', async () => {
    const accepted = await ready({ projectName: 'Initial' })
    const acceptGate = Promise.withResolvers<boolean>()
    accepted.host.mutate.mockReturnValueOnce(acceptGate.promise)
    accepted.face.editName('Pending')
    accepted.face.save()
    await vi.waitFor(() => { expect(accepted.host.mutate).toHaveBeenCalledTimes(1) })
    accepted.controller.dispose()
    acceptGate.resolve(true)
    await flush()
    expect(accepted.face.hooks.projectSettings.getSnapshot().saving).toBe(true)

    const rejected = await ready({ projectName: 'Initial' })
    const rejectGate = Promise.withResolvers<boolean>()
    rejected.host.mutate.mockImplementationOnce(async () => { await rejectGate.promise; throw new Error('late failure') })
    rejected.face.editName('Pending')
    rejected.face.save()
    await vi.waitFor(() => { expect(rejected.host.mutate).toHaveBeenCalledTimes(1) })
    rejected.controller.dispose()
    rejectGate.resolve(true)
    await flush()
    expect(rejected.face.hooks.projectSettings.getSnapshot().failed).toBe(false)
  })
})

describe('ProjectSettingsController bounds and malformed values', () => {
  it('validates field and resource length limits before saving', async () => {
    const { host, face } = await ready()
    face.editName('x'.repeat(121))
    face.editSummary('x'.repeat(2001))
    face.editPath(`/${'x'.repeat(4096)}`)
    face.addResource()
    face.editResource(0, 'name', 'x'.repeat(121))
    face.editResource(0, 'location', 'x'.repeat(501))
    face.editResource(0, 'note', 'x'.repeat(501))
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({
      projectNameTooLong: true,
      projectSummaryTooLong: true,
      projectPathTooLong: true,
      resourceErrors: [{ name: false, location: false, nameTooLong: true, locationTooLong: true, noteTooLong: true }],
      invalid: true,
    })
    face.save()
    await flush()
    expect(host.mutate).not.toHaveBeenCalled()
  })

  it('caps Add resource at 50 and marks a persisted over-limit list invalid', async () => {
    const { face } = await ready({
      resources: Array.from({ length: 49 }, (_value, index) => ({
        kind: 'other', name: `Resource ${String(index)}`, location: `https://example.test/${String(index)}`,
      })),
    })
    face.addResource()
    face.editResource(49, 'name', 'Final')
    face.editResource(49, 'location', 'https://example.test/final')
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ resourceLimitReached: true, invalid: false })
    face.addResource()
    expect(face.hooks.projectSettings.getSnapshot().resources).toHaveLength(50)

    const over = await ready({
      resources: Array.from({ length: 51 }, (_value, index) => ({
        kind: 'other', name: `Resource ${String(index)}`, location: `https://example.test/${String(index)}`,
      })),
    })
    over.face.editName('Over')
    expect(over.face.hooks.projectSettings.getSnapshot()).toMatchObject({ resourceLimitReached: true, invalid: true })
    over.face.save()
    await flush()
    expect(over.host.mutate).not.toHaveBeenCalled()
  })

  it('normalizes malformed saved resources instead of throwing', async () => {
    const malformed = {
      projectName: null,
      projectSummary: 5,
      projectPath: null,
      resources: [
        { kind: 'bogus', name: null, location: null, note: null },
        null,
        'not-a-resource',
      ],
    }
    const { face } = await ready(malformed as never)
    expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({
      projectName: '', projectSummary: '', projectPath: '',
      resources: [
        { kind: 'repository', name: '', location: '', note: '' },
        { kind: 'repository', name: '', location: '', note: '' },
        { kind: 'repository', name: '', location: '', note: '' },
      ],
    })
    face.editName('Next')
    expect(face.hooks.projectSettings.getSnapshot().resources).toHaveLength(3)
  })
})

describe('ProjectSettingsController directory picker', () => {
  it('sets the picked path, keeps the current path on cancel, and reports a picker failure until the next edit', async () => {
    const picked = await ready({ projectPath: ABSOLUTE }, { pick: async () => '/tmp/picked' })
    await picked.face.pickPath()
    expect(picked.face.hooks.projectSettings.getSnapshot()).toMatchObject({ projectPath: '/tmp/picked', dirty: true, pickFailed: false })

    const cancelled = await ready({ projectPath: ABSOLUTE }, { pick: async () => null })
    await cancelled.face.pickPath()
    expect(cancelled.face.hooks.projectSettings.getSnapshot()).toMatchObject({ projectPath: ABSOLUTE, dirty: false, pickFailed: false })

    const failed = await ready({ projectPath: ABSOLUTE }, { pick: async () => { throw new Error('cancelled by host') } })
    await failed.face.pickPath()
    expect(failed.face.hooks.projectSettings.getSnapshot().pickFailed).toBe(true)
    failed.face.editName('Next')
    expect(failed.face.hooks.projectSettings.getSnapshot().pickFailed).toBe(false)
  })

  it('tracks native picker availability in the projected state', async () => {
    const { face, controller } = await ready()
    expect(face.hooks.projectSettings.getSnapshot().pickerAvailable).toBe(false)
    controller.setPickerAvailable(true)
    expect(face.hooks.projectSettings.getSnapshot().pickerAvailable).toBe(true)
    controller.setPickerAvailable(true)
    expect(face.hooks.projectSettings.getSnapshot().pickerAvailable).toBe(true)
    controller.setPickerAvailable(false)
    expect(face.hooks.projectSettings.getSnapshot().pickerAvailable).toBe(false)
  })

  it('ignores picking while read-only', async () => {
    const { host, face, pick } = await ready({}, {})
    host.publish({ writable: false })
    await face.pickPath()
    expect(pick).not.toHaveBeenCalled()
  })
})
