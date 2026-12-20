/** What the browser half registers, when, and that it leaves with the fiber. */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import Schema from '@deepseek-ai/schemastery'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { RemoteError, TestRemote } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply as settingsApply, inject as settingsInject } from '@deepseek-ai/dsh-client-ui-settings/client'
import { apply, inject, NS, PROJECT_CONTEXT_NS, type ProjectSettingsFace } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'

const PROJECT_SCHEMA = Schema.object({
  projectName: Schema.string(),
  projectSummary: Schema.string(),
  projectPath: Schema.string(),
  resources: Schema.array(Schema.object({
    kind: Schema.string(), name: Schema.string(), location: Schema.string(), note: Schema.string(),
  })).default([]),
}).toJSON()

/** One Host view of a served namespace. */
function view(ns: string, revision = 0, value: Record<string, unknown> = {}) {
  return { ns, schema: PROJECT_SCHEMA, value, applies: 'live', secrets: [], revision }
}

type PickerCapability = { ok: true; value: string } | { ok: false; error: RemoteError }

type BenchOptions = {
  value?: Record<string, unknown>
  pickResult?: { ok: true; value: string | null } | { ok: false; error: RemoteError }
  pickerCapability?: PickerCapability | 'reject'
}

/** Build the client runtime with a scripted settings mirror and directory picker. */
async function bench(served?: string[], options: BenchOptions = {}) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('zh')
  ctx.provide('locale', locale)
  const describeSettings = vi.fn(() => Promise.resolve(served === undefined
    ? { ok: false as const, error: new RemoteError('gateway/internal', 'no provider', {}) }
    : { ok: true as const, value: { writable: true, hasDocument: true, namespaces: served.map(ns => view(ns, 1, options.value ?? {})) } }))
  const pick = vi.fn(async () => options.pickResult ?? { ok: true as const, value: '/tmp/picked' })
  const capability = vi.fn(async () => {
    if (options.pickerCapability === 'reject') throw new Error('transport down')
    return options.pickerCapability ?? { ok: true as const, value: 'native' }
  })
  const remote = new TestRemote(ctx, {
    settings: { describe: describeSettings },
    directoryPicker: { capability, pick },
  })
  await ctx.plugin({ inject: [...settingsInject], apply: settingsApply }).await()
  return { ctx, slots: ctx.get('slots') as SlotRegistry, locale, describeSettings, remote, pick, capability }
}

/** Declare the settings section list a settings-shell owner provides at runtime. */
function declareRoot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: { 'settings.section': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('ui-settings-project apply', () => {
  it('keeps the host Loader entry inert and declares the services it uses', () => {
    expect(hostApply).not.toThrow()
    expect(inject).toEqual(['slots', 'locale', 'remote', 'configForms'])
  })

  it('registers the project section while the Host serves the namespace, with localized copy and working actions', async () => {
    const { ctx, slots, locale, pick } = await bench([PROJECT_CONTEXT_NS])
    declareRoot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    expect(entry.options).toMatchObject({ id: 'project', order: 15 })
    expect(resolveSlotLabel(entry.options.label)).toBe('项目')
    expect(entry.locale).toBe(NS)
    const face = (entry.inject as () => ProjectSettingsFace & Record<string, unknown>)()
    expect(Object.keys(face.hooks)).toEqual(['projectSettings'])
    expect(typeof face.editName).toBe('function')
    expect(typeof face.pickPath).toBe('function')
    await vi.waitFor(() => {
      expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ available: true, pickerAvailable: true })
    })
    await face.pickPath()
    expect(pick).toHaveBeenCalledOnce()
    expect(face.hooks.projectSettings.getSnapshot().projectPath).toBe('/tmp/picked')

    locale.setLocale('en')
    expect(resolveSlotLabel(entry.options.label)).toBe('Project')
    await ctx.fiber.dispose()
  })

  it('reports a Remote picker error through the controller', async () => {
    const { ctx, slots } = await bench([PROJECT_CONTEXT_NS], {
      pickResult: { ok: false, error: new RemoteError('directory-picker/unavailable', 'no native picker', { capability: 'native' }) },
    })
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    const face = (entry.inject as () => ProjectSettingsFace & Record<string, unknown>)()
    await face.pickPath()
    expect(face.hooks.projectSettings.getSnapshot().pickFailed).toBe(true)
    await ctx.fiber.dispose()
  })

  it('hides native picking for browse backends, failed capability checks, and transport rejections', async () => {
    for (const pickerCapability of [
      { ok: true as const, value: 'browse' },
      { ok: false as const, error: new RemoteError('gateway/internal', 'unavailable', {}) },
      'reject' as const,
    ]) {
      const { ctx, slots } = await bench([PROJECT_CONTEXT_NS], { pickerCapability })
      declareRoot(slots)
      await ctx.plugin({ inject: [...inject], apply }).await()
      await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
      const face = (slots.entries('settings.section')[0]!.inject as () => ProjectSettingsFace & Record<string, unknown>)()
      await vi.waitFor(() => {
        expect(face.hooks.projectSettings.getSnapshot()).toMatchObject({ available: true, pickerAvailable: false })
      })
      await ctx.fiber.dispose()
    }
  })

  it('registers nothing while the namespace is not served, and follows the Host when that changes', async () => {
    const { ctx, slots, describeSettings, remote } = await bench(['agent-loop'])
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(describeSettings).toHaveBeenCalled() })
    expect(slots.entries('settings.section')).toHaveLength(0)

    describeSettings.mockResolvedValue({
      ok: true, value: { writable: true, hasDocument: true, namespaces: [view(PROJECT_CONTEXT_NS, 2)] },
    })
    remote.emit('settings/document-updated', [PROJECT_CONTEXT_NS, 2])
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })

    describeSettings.mockResolvedValue({
      ok: true, value: { writable: true, hasDocument: true, namespaces: [] },
    })
    remote.emit('settings/document-updated', [PROJECT_CONTEXT_NS, 3])
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(0) })
    await ctx.fiber.dispose()
  })

  it('registers into a declaration that arrives after apply', async () => {
    const { ctx, slots } = await bench([PROJECT_CONTEXT_NS])
    await ctx.plugin({ inject: [...inject], apply }).await()
    declareRoot(slots)
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    await ctx.fiber.dispose()
  })

  it('collapses the page on teardown', async () => {
    const { ctx, slots } = await bench([PROJECT_CONTEXT_NS])
    declareRoot(slots)
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    await fiber.dispose()
    expect(slots.entries('settings.section')).toHaveLength(0)
    await ctx.fiber.dispose()
  })
})
