/** Project settings section: project basics, local path, and product resources. */

import { useCallback } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  ProjectResourceDraft, ProjectResourceError, ProjectResourceField, ProjectResourceKind, ProjectSettingsFace,
} from './project-settings-controller.ts'
import { PROJECT_LIMITS, PROJECT_RESOURCE_KINDS } from './project-settings-controller.ts'
import css from './ProjectSection.module.css'

/** Props the renderer binds for the project settings section. */
export type ProjectSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'settings.project'>
  & InjectFace<ProjectSettingsFace>

const KIND_LABEL_KEYS: Record<ProjectResourceKind, Parameters<ProjectSectionProps['t']>[0]> = {
  repository: 'kindRepository',
  document: 'kindDocument',
  design: 'kindDesign',
  tracker: 'kindTracker',
  analytics: 'kindAnalytics',
  feedback: 'kindFeedback',
  communication: 'kindCommunication',
  research: 'kindResearch',
  other: 'kindOther',
}

function ResourceRow(props: {
  index: number
  resource: ProjectResourceDraft
  errors: ProjectResourceError | undefined
  disabled: boolean
  t: ProjectSectionProps['t']
  onEdit: (index: number, field: ProjectResourceField, value: string) => void
  onRemove: (index: number) => void
}) {
  const { index, resource, errors, disabled, t, onEdit, onRemove } = props
  const id = `project-settings-resource-${String(index)}`
  const remove = useCallback((): void => { onRemove(index) }, [index, onRemove])
  return (
    <fieldset className={css.resource}>
      <legend className={css.resourceLegend}>{t('resourceTitle', { index: index + 1 })}</legend>
      <div className={css.resourceGrid}>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-kind`}>{t('resourceKind')}</label>
          <select
            id={`${id}-kind`}
            className={css.input}
            value={resource.kind}
            disabled={disabled}
            onChange={(event) => { onEdit(index, 'kind', event.target.value) }}
          >
            {PROJECT_RESOURCE_KINDS.map(kind => (
              <option key={kind} value={kind}>{t(KIND_LABEL_KEYS[kind])}</option>
            ))}
          </select>
        </div>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-name`}>{t('resourceName')}</label>
          <input
            id={`${id}-name`}
            className={css.input}
            value={resource.name}
            disabled={disabled}
            maxLength={PROJECT_LIMITS.resourceName}
            aria-invalid={errors?.name === true || errors?.nameTooLong === true ? true : undefined}
            aria-describedby={errors?.name === true ? `${id}-name-error`
              : errors?.nameTooLong === true ? `${id}-name-too-long-error` : undefined}
            onChange={(event) => { onEdit(index, 'name', event.target.value) }}
          />
          {errors?.name === true && <p id={`${id}-name-error`} className={css.invalid}>{t('resourceNameInvalid')}</p>}
          {errors?.nameTooLong === true && (
            <p id={`${id}-name-too-long-error`} className={css.invalid}>{t('resourceNameTooLong')}</p>
          )}
        </div>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-location`}>{t('resourceLocation')}</label>
          <input
            id={`${id}-location`}
            className={css.input}
            value={resource.location}
            disabled={disabled}
            maxLength={PROJECT_LIMITS.resourceLocation}
            aria-invalid={errors?.location === true || errors?.locationTooLong === true ? true : undefined}
            aria-describedby={errors?.location === true ? `${id}-location-error`
              : errors?.locationTooLong === true ? `${id}-location-too-long-error` : `${id}-location-hint`}
            onChange={(event) => { onEdit(index, 'location', event.target.value) }}
          />
          {errors?.location === true
            ? <p id={`${id}-location-error`} className={css.invalid}>{t('resourceLocationInvalid')}</p>
            : errors?.locationTooLong === true
              ? <p id={`${id}-location-too-long-error`} className={css.invalid}>{t('resourceLocationTooLong')}</p>
              : <p id={`${id}-location-hint`} className={css.hint}>{t('resourceLocationHint')}</p>}
        </div>
        <div className={css.field}>
          <label className={css.label} htmlFor={`${id}-note`}>{t('resourceNote')}</label>
          <input
            id={`${id}-note`}
            className={css.input}
            value={resource.note}
            disabled={disabled}
            maxLength={PROJECT_LIMITS.resourceNote}
            aria-invalid={errors?.noteTooLong === true ? true : undefined}
            aria-describedby={errors?.noteTooLong === true ? `${id}-note-error` : undefined}
            onChange={(event) => { onEdit(index, 'note', event.target.value) }}
          />
          {errors?.noteTooLong === true && (
            <p id={`${id}-note-error`} className={css.invalid}>{t('resourceNoteTooLong')}</p>
          )}
        </div>
      </div>
      <div className={css.resourceFooter}>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={remove}
        >
          {t('removeResource', { index: index + 1 })}
        </Button>
      </div>
    </fieldset>
  )
}

/**
 * Render the project settings section.
 * @param props - Section runtime props, locale reader, snapshot hook, and staged actions.
 * @returns the project settings section.
 */
export function ProjectSection(props: ProjectSectionProps) {
  const { t, pickPath: pickPathAction, addResource, discard, save } = props
  const state = props.useProjectSettings(snapshot => snapshot)
  const disabled = !state.writable || state.saving
  const pickPath = useCallback((): void => { void pickPathAction() }, [pickPathAction])
  const add = useCallback((): void => { addResource() }, [addResource])
  const drop = useCallback((): void => { discard() }, [discard])
  const submit = useCallback((): void => { save() }, [save])
  if (!state.available) {
    return (
      <div className={css.section}>
        <h2 className={css.title}>{t('title')}</h2>
        <p className={css.status} role="status">{t('unavailable')}</p>
      </div>
    )
  }
  return (
    <div className={css.section}>
      <h2 className={css.title}>{t('title')}</h2>
      <p className={css.description}>{t('description')}</p>
      {!state.writable && <p className={css.status} role="status">{t('readOnly')}</p>}
      <section className={css.group} aria-labelledby="project-settings-basics">
        <h3 id="project-settings-basics" className={css.groupTitle}>{t('basicsTitle')}</h3>
        <div className={css.card}>
          <div className={css.field}>
            <label className={css.label} htmlFor="project-settings-name">{t('projectName')}</label>
            <input
              id="project-settings-name"
              className={css.input}
              value={state.projectName}
              disabled={disabled}
              maxLength={PROJECT_LIMITS.projectName}
              aria-invalid={state.projectNameTooLong ? true : undefined}
              aria-describedby={state.projectNameTooLong ? 'project-settings-name-error' : 'project-settings-name-hint'}
              onChange={(event) => { props.editName(event.target.value) }}
            />
            {state.projectNameTooLong
              ? <p id="project-settings-name-error" className={css.invalid}>{t('projectNameTooLong')}</p>
              : <p id="project-settings-name-hint" className={css.hint}>{t('projectNameHint')}</p>}
          </div>
          <div className={css.field}>
            <label className={css.label} htmlFor="project-settings-summary">{t('projectSummary')}</label>
            <textarea
              id="project-settings-summary"
              className={css.textarea}
              rows={3}
              value={state.projectSummary}
              disabled={disabled}
              maxLength={PROJECT_LIMITS.projectSummary}
              aria-invalid={state.projectSummaryTooLong ? true : undefined}
              aria-describedby={state.projectSummaryTooLong ? 'project-settings-summary-error' : 'project-settings-summary-hint'}
              onChange={(event) => { props.editSummary(event.target.value) }}
            />
            {state.projectSummaryTooLong
              ? <p id="project-settings-summary-error" className={css.invalid}>{t('projectSummaryTooLong')}</p>
              : <p id="project-settings-summary-hint" className={css.hint}>{t('projectSummaryHint')}</p>}
          </div>
        </div>
      </section>
      <section className={css.group} aria-labelledby="project-settings-path">
        <h3 id="project-settings-path" className={css.groupTitle}>{t('projectPath')}</h3>
        <div className={css.card}>
          <div className={css.field}>
            <label className={css.label} htmlFor="project-settings-project-path">{t('projectPath')}</label>
            <div className={css.pathRow}>
              <input
                id="project-settings-project-path"
                className={css.input}
                value={state.projectPath}
                disabled={disabled}
                maxLength={PROJECT_LIMITS.projectPath}
                aria-invalid={state.pathInvalid || state.projectPathTooLong || state.pickFailed ? true : undefined}
                aria-describedby={[state.pathInvalid ? 'project-settings-path-error' : '',
                  state.projectPathTooLong ? 'project-settings-path-too-long-error' : '',
                  state.pickFailed ? 'project-settings-pick-error' : '',
                  !state.pathInvalid && !state.projectPathTooLong && !state.pickFailed
                    ? 'project-settings-path-hint' : ''].filter(Boolean).join(' ')}
                onChange={(event) => { props.editPath(event.target.value) }}
              />
              {state.pickerAvailable && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={pickPath}
                >
                  {t('chooseDirectory')}
                </Button>
              )}
            </div>
            {state.pathInvalid && <p id="project-settings-path-error" className={css.invalid}>{t('projectPathInvalid')}</p>}
            {state.projectPathTooLong && (
              <p id="project-settings-path-too-long-error" className={css.invalid}>{t('projectPathTooLong')}</p>
            )}
            {state.pickFailed && <p id="project-settings-pick-error" className={css.invalid}>{t('pickFailed')}</p>}
            {!state.pathInvalid && !state.projectPathTooLong && !state.pickFailed && (
              <p id="project-settings-path-hint" className={css.hint}>{t('projectPathHint')}</p>
            )}
          </div>
        </div>
      </section>
      <section className={css.group} aria-labelledby="project-settings-resources">
        <h3 id="project-settings-resources" className={css.groupTitle}>{t('resourcesTitle')}</h3>
        <div className={css.card}>
          <div className={css.field}>
            <p className={css.hint}>{t('resourcesHint')}</p>
            {state.resources.map((resource, index) => (
              <ResourceRow
                key={index}
                index={index}
                resource={resource}
                errors={state.resourceErrors[index]}
                disabled={disabled}
                t={t}
                onEdit={props.editResource}
                onRemove={props.removeResource}
              />
            ))}
            {state.resourceLimitReached && <p className={css.invalid}>{t('resourcesLimitReached')}</p>}
            <div className={css.addRow}>
              <Button
                variant="outline"
                size="sm"
                disabled={disabled || state.resourceLimitReached}
                onClick={add}
              >
                {t('addResource')}
              </Button>
            </div>
          </div>
        </div>
      </section>
      <div className={css.footer}>
        {state.failed && <p className={css.failed} role="status">{t('saveFailed')}</p>}
        <Button
          variant="ghost"
          disabled={!state.dirty || state.saving}
          onClick={drop}
        >
          {t('discard')}
        </Button>
        <Button
          variant="primary"
          disabled={!state.dirty || state.invalid || state.saving}
          onClick={submit}
        >
          {state.saving ? t('saving') : t('save')}
        </Button>
      </div>
    </div>
  )
}
