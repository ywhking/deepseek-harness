// @vitest-environment jsdom
/** The project settings page: fields, resources, validation, picker, and save/discard controls. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ProjectSection, type ProjectSectionProps } from '../src/client/ProjectSection.tsx'
import type { ProjectSettingsState } from '../src/client/project-settings-controller.ts'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

const t = ((key: keyof typeof en, params?: Record<string, string | number>) =>
  en[key].replace(/\{(\w+)\}/gu, (_match, name: string) => String(params?.[name] ?? ''))) as ProjectSectionProps['t']

const settled: SettingsFormShell = { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }

function state(overrides: Partial<ProjectSettingsState> = {}): ProjectSettingsState {
  return {
    ...settled,
    projectName: '',
    projectSummary: '',
    projectPath: '',
    pathInvalid: false,
    projectNameTooLong: false,
    projectSummaryTooLong: false,
    projectPathTooLong: false,
    resourceLimitReached: false,
    pickerAvailable: true,
    resources: [],
    resourceErrors: [],
    pickFailed: false,
    ...overrides,
  }
}

function renderSection(overrides: Partial<ProjectSettingsState> = {}, actions?: Partial<ProjectSectionProps>) {
  const store = createSnapshotStore(state(overrides))
  const face = {
    editName: vi.fn(),
    editSummary: vi.fn(),
    editPath: vi.fn(),
    addResource: vi.fn(),
    removeResource: vi.fn(),
    editResource: vi.fn(),
    pickPath: vi.fn(async () => {}),
    save: vi.fn(),
    discard: vi.fn(),
  }
  const props = {
    id: 'project',
    close: vi.fn(),
    t,
    useProjectSettings: bindSnapshotSelector(store),
    ...face,
    ...actions,
  } as ProjectSectionProps
  render(<ProjectSection {...props} />)
  return face
}

describe('ProjectSection', () => {
  it('renders its title, description, basic fields, path field, and resources empty state', () => {
    renderSection()
    expect(screen.getByRole('heading', { name: en.title })).toBeTruthy()
    expect(screen.getByText(en.description)).toBeTruthy()
    expect(screen.getByLabelText(en.projectName)).toHaveProperty('value', '')
    expect(screen.getByLabelText(en.projectSummary)).toHaveProperty('value', '')
    expect(screen.getByRole('textbox', { name: en.projectPath })).toHaveProperty('value', '')
    expect(screen.getByRole('button', { name: en.chooseDirectory })).toBeTruthy()
    expect(screen.getByText(en.resourcesHint)).toBeTruthy()
    expect(screen.getByRole('button', { name: en.addResource })).toBeTruthy()
  })

  it('stages field edits and does not write directly', () => {
    const face = renderSection({ projectName: 'Checkout', projectSummary: 'Faster.', projectPath: '/tmp/p' })
    fireEvent.change(screen.getByLabelText(en.projectName), { target: { value: 'New' } })
    fireEvent.change(screen.getByLabelText(en.projectSummary), { target: { value: 'Updated' } })
    fireEvent.change(screen.getByRole('textbox', { name: en.projectPath }), { target: { value: '/tmp/q' } })
    expect(face.editName).toHaveBeenCalledWith('New')
    expect(face.editSummary).toHaveBeenCalledWith('Updated')
    expect(face.editPath).toHaveBeenCalledWith('/tmp/q')
    expect(face.save).not.toHaveBeenCalled()
  })

  it('calls the directory picker and shows picker and path errors inline', () => {
    const face = renderSection({ pathInvalid: true, pickFailed: true })
    expect(screen.getByText(en.projectPathInvalid)).toBeTruthy()
    expect(screen.getByText(en.pickFailed)).toBeTruthy()
    expect(screen.getByRole('textbox', { name: en.projectPath }).getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: en.chooseDirectory }))
    expect(face.pickPath).toHaveBeenCalledOnce()
  })

  it('renders resource rows with kind choices, validation, edit, remove, and add actions', () => {
    const face = renderSection({
      resources: [{ kind: 'repository', name: 'Web', location: 'https://git.example/web', note: 'Main' }],
      resourceErrors: [{ name: false, location: false, nameTooLong: false, locationTooLong: false, noteTooLong: false }],
    })
    expect(screen.getByRole('group', { name: 'Resource 1' })).toBeTruthy()
    const kind = screen.getByLabelText(en.resourceKind) as HTMLSelectElement
    expect(kind.value).toBe('repository')
    expect(screen.getByRole('option', { name: en.kindRepository })).toBeTruthy()
    expect(screen.getByRole('option', { name: en.kindOther })).toBeTruthy()
    fireEvent.change(kind, { target: { value: 'design' } })
    expect(face.editResource).toHaveBeenCalledWith(0, 'kind', 'design')
    fireEvent.change(screen.getByLabelText(en.resourceName), { target: { value: 'Figma' } })
    expect(face.editResource).toHaveBeenCalledWith(0, 'name', 'Figma')
    fireEvent.change(screen.getByLabelText(en.resourceLocation), { target: { value: 'design/figma.fig' } })
    expect(face.editResource).toHaveBeenCalledWith(0, 'location', 'design/figma.fig')
    fireEvent.change(screen.getByLabelText(en.resourceNote), { target: { value: 'Concept' } })
    expect(face.editResource).toHaveBeenCalledWith(0, 'note', 'Concept')
    fireEvent.click(screen.getByRole('button', { name: 'Remove resource 1' }))
    expect(face.removeResource).toHaveBeenCalledWith(0)
    fireEvent.click(screen.getByRole('button', { name: en.addResource }))
    expect(face.addResource).toHaveBeenCalledOnce()
  })

  it('shows resource validation messages and blocks save while invalid', () => {
    renderSection({
      resources: [{ kind: 'repository', name: '', location: '', note: '' }],
      resourceErrors: [{ name: true, location: true, nameTooLong: false, locationTooLong: false, noteTooLong: false }],
      dirty: true,
      invalid: true,
    })
    expect(screen.getByText(en.resourceNameInvalid)).toBeTruthy()
    expect(screen.getByText(en.resourceLocationInvalid)).toBeTruthy()
    expect(screen.getByRole('button', { name: en.save })).toHaveProperty('disabled', true)
  })

  it('shows length and resource-count validation inline and caps form inputs', () => {
    renderSection({
      projectNameTooLong: true,
      projectSummaryTooLong: true,
      projectPathTooLong: true,
      resourceLimitReached: true,
      resources: [{ kind: 'repository', name: 'x'.repeat(121), location: 'x'.repeat(501), note: 'x'.repeat(501) }],
      resourceErrors: [{ name: false, location: false, nameTooLong: true, locationTooLong: true, noteTooLong: true }],
    })
    expect(screen.getByLabelText(en.projectName)).toHaveProperty('maxLength', 120)
    expect(screen.getByLabelText(en.projectSummary)).toHaveProperty('maxLength', 2000)
    expect(screen.getByRole('textbox', { name: en.projectPath })).toHaveProperty('maxLength', 4096)
    expect(screen.getByLabelText(en.resourceName)).toHaveProperty('maxLength', 120)
    expect(screen.getByLabelText(en.resourceLocation)).toHaveProperty('maxLength', 500)
    expect(screen.getByLabelText(en.resourceNote)).toHaveProperty('maxLength', 500)
    expect(screen.getByText(en.projectNameTooLong)).toBeTruthy()
    expect(screen.getByText(en.projectSummaryTooLong)).toBeTruthy()
    expect(screen.getByText(en.projectPathTooLong)).toBeTruthy()
    expect(screen.getByText(en.resourceNameTooLong)).toBeTruthy()
    expect(screen.getByText(en.resourceLocationTooLong)).toBeTruthy()
    expect(screen.getByText(en.resourceNoteTooLong)).toBeTruthy()
    expect(screen.getByText(en.resourcesLimitReached)).toBeTruthy()
    expect(screen.getByRole('button', { name: en.addResource })).toHaveProperty('disabled', true)
  })

  it('hides the native directory picker action when it is unavailable', () => {
    renderSection({ pickerAvailable: false })
    expect(screen.queryByRole('button', { name: en.chooseDirectory })).toBeNull()
    expect(screen.getByRole('textbox', { name: en.projectPath })).toBeTruthy()
  })

  it('wires save and discard, including failed and saving states', () => {
    const face = renderSection({ dirty: true, projectName: 'Draft' })
    fireEvent.click(screen.getByRole('button', { name: en.discard }))
    expect(face.discard).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: en.save }))
    expect(face.save).toHaveBeenCalledOnce()
    cleanup()

    renderSection({ dirty: true, failed: true })
    expect(screen.getByText(en.saveFailed)).toBeTruthy()
    cleanup()

    renderSection({ dirty: true, saving: true })
    expect(screen.getByRole('button', { name: en.saving })).toHaveProperty('disabled', true)
  })

  it('shows unavailable and read-only states without active controls', () => {
    renderSection({ available: false })
    expect(screen.getByRole('status').textContent).toBe(en.unavailable)
    expect(screen.queryByLabelText(en.projectName)).toBeNull()
    cleanup()

    renderSection({ writable: false })
    expect(screen.getByRole('status').textContent).toBe(en.readOnly)
    expect(screen.getByLabelText(en.projectName)).toHaveProperty('disabled', true)
    expect(screen.getByLabelText(en.projectSummary)).toHaveProperty('disabled', true)
    expect(screen.getByRole('textbox', { name: en.projectPath })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.chooseDirectory })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.addResource })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.save })).toHaveProperty('disabled', true)
  })
})
