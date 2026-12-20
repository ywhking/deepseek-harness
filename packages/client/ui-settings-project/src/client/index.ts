/**
 * Project settings page, browser half: project basics, local path, and
 * product resources edited through the `project-context` namespace and
 * rendered as a Settings section.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the ctx.configForms Context merge and the settings.section slot declaration.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only: pulls ctx.slots and the SlotMap declaration.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// Type-only: pulls ctx.remote and the directoryPicker Remote namespace.
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { ProjectSection } from './ProjectSection.tsx'
import {
  PROJECT_CONTEXT_NS, PROJECT_RESOURCE_KINDS, ProjectSettingsController,
  type ProjectResource, type ProjectResourceDraft, type ProjectResourceError, type ProjectResourceField, type ProjectResourceKind,
  type ProjectSettings, type ProjectSettingsFace, type ProjectSettingsState,
} from './project-settings-controller.ts'
import { en, ja, es, fr, de, ru, pt, zh, type ProjectSettingsLocaleKey } from './locales.ts'

export type { ProjectSectionProps } from './ProjectSection.tsx'
export { PROJECT_CONTEXT_NS, PROJECT_RESOURCE_KINDS, ProjectSettingsController }
export type {
  ProjectResource, ProjectResourceDraft, ProjectResourceError, ProjectResourceField, ProjectResourceKind,
  ProjectSettings, ProjectSettingsFace, ProjectSettingsState,
}
export type { ProjectSettingsLocaleKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Project settings page copy. */
    'settings.project': ProjectSettingsLocaleKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.project'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale', 'remote', 'configForms']

/**
 * Mount the project settings section while the Host serves the `project-context` namespace.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-settings-project: dictionaries')
  const pickDirectory = async (): Promise<string | null> => {
    const result = await ctx.remote.directoryPicker.pick()
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  const controller = new ProjectSettingsController(ctx.configForms.get(PROJECT_CONTEXT_NS), pickDirectory)
  ctx.effect(() => () => { controller.dispose() }, 'ui-settings-project: form subscription')
  ctx.inject(['remote.directoryPicker'], (scope) => {
    const checkCapability = async (): Promise<void> => {
      try {
        const result = await scope.remote.directoryPicker.capability()
        controller.setPickerAvailable(result.ok && result.value === 'native')
      } catch (_error: unknown) {
        // Transport failure hides the optional native picker; manual path entry remains usable.
        controller.setPickerAvailable(false)
      }
    }
    scope.effect(() => {
      void checkCapability()
      return () => { controller.setPickerAvailable(false) }
    }, 'ui-settings-project: picker capability')
  })
  ctx.effect(() => ctx.configForms.whileServed([PROJECT_CONTEXT_NS], () => ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'project',
    order: 15,
    label: () => t('nav'),
    locale: NS,
    inject: () => controller.inject(),
  }, ProjectSection))), 'ui-settings-project: page')
}
