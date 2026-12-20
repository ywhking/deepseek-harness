/** Product Manager project settings page: edit, validate, pick, persist, reload, and inject context. */

import { fileURLToPath } from 'node:url'
import { chromium, type Browser, type Page } from 'playwright'
import { afterEach, describe, expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { renderContextSnapshot } from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { launchWebScaffold, workspaceMainDirectory, type WebScaffold } from './scaffold.ts'
import { newEnglishPage, openSettings } from './support.ts'

const PM_BUNDLE_DIR = fileURLToPath(new URL('../../../packages/bundle/product-manager', import.meta.url))
const PIN_PICKER = fileURLToPath(new URL('./pin-browse-picker.overlay.yml', import.meta.url))

let scaffold: WebScaffold | undefined
let browser: Browser | undefined
let page: Page | undefined

afterEach(async () => {
  const failures: unknown[] = []
  await page?.close().catch((error: unknown) => failures.push(error))
  await browser?.close().catch((error: unknown) => failures.push(error))
  await scaffold?.close().catch((error: unknown) => failures.push(error))
  page = undefined
  browser = undefined
  scaffold = undefined
  if (failures.length === 1) throw failures[0]
  if (failures.length > 1) throw new AggregateError(failures, 'product-manager settings teardown failed')
})

async function openProjectSettings(target: Page): Promise<ReturnType<Page['getByRole']>> {
  await openSettings(target, 'en')
  const dialog = target.getByRole('dialog', { name: 'Settings' })
  await dialog.waitFor()
  await dialog.getByRole('button', { name: 'Project', exact: true }).click()
  await dialog.getByRole('heading', { name: 'Project settings' }).waitFor()
  return dialog
}

async function createPmAgent(active: WebScaffold, id: string) {
  return await active.ctx.agents.create({
    sessionId: brandString<SessionId>(id),
    meta: { cwd: active.workspaceCwd, agentPreset: 'product-manager' },
    agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
    setup: agentCtx => active.ctx.agentPresets.mount(agentCtx, 'product-manager').then(() => undefined),
  })
}

describe('web e2e: product manager project settings', () => {
  it('saves, validates, picks, persists across reload, and feeds model context', async () => {
    scaffold = await launchWebScaffold({
      profile: { packages: [{ dir: PM_BUNDLE_DIR, enabled: true }] },
      extraOverlayPath: PIN_PICKER,
      agentPresets: { default: 'product-manager' },
    })
    browser = await chromium.launch()
    page = await newEnglishPage(browser)
    await page.goto(scaffold.authenticatedUrl, { waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    let dialog = await openProjectSettings(page)
    expect(await dialog.getByText('Configure the project path, code repositories, and product resources', { exact: false }).count()).toBe(1)
    // The pinned browse backend has no native chooser, so the picker action is hidden.
    expect(await dialog.getByRole('button', { name: 'Choose directory', exact: true }).count()).toBe(0)
    expect(await dialog.getByLabel('Project name', { exact: true }).getAttribute('maxlength')).toBe('120')
    expect(await dialog.getByRole('textbox', { name: 'Project path', exact: true }).getAttribute('maxlength')).toBe('4096')

    await dialog.getByLabel('Project name', { exact: true }).fill('Checkout')
    await dialog.getByRole('textbox', { name: 'Project path', exact: true }).fill(scaffold.workspaceCwd)
    await dialog.getByLabel('Project summary', { exact: true }).fill('Faster checkout.')
    await dialog.getByRole('button', { name: 'Add resource', exact: true }).click()
    await dialog.getByLabel('Resource type', { exact: true }).selectOption('design')
    await dialog.getByLabel('Name', { exact: true }).fill('Checkout flow')
    await dialog.getByLabel('Location', { exact: true }).fill('designs/checkout.fig')
    await dialog.getByLabel('Note (optional)', { exact: true }).fill('Concept')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(async () => await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled()).toBe(true)

    expect(scaffold.ctx.settings.describe().find(view => view.ns === 'project-context')?.value).toMatchObject({
      projectName: 'Checkout',
      projectSummary: 'Faster checkout.',
      projectPath: scaffold.workspaceCwd,
      resources: [{ kind: 'design', name: 'Checkout flow', location: 'designs/checkout.fig', note: 'Concept' }],
    })
    await expect.poll(async () => {
      const workspace = await scaffold!.ctx.workspaceRegistry.resolveByPath(scaffold!.workspaceCwd)
      return workspace === undefined ? undefined : workspaceMainDirectory(scaffold!, workspace)
    }).toBe(scaffold.workspaceCwd)

    const populated = await createPmAgent(scaffold, 'product-manager-context-populated')
    try {
      const snapshot = renderContextSnapshot(await scaffold.ctx.systemPrompt.assemble({ scope: populated.agent }))
      expect(snapshot).toContain('Project: Checkout')
      expect(snapshot).toContain(`Project path: ${scaffold.workspaceCwd}`)
      expect(snapshot).toContain('- Design: Checkout flow — designs/checkout.fig (Concept)')
    } finally {
      await populated.dispose()
    }

    // Reload keeps the Host-backed values and shows them in the form.
    await page.reload({ waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    dialog = await openProjectSettings(page)
    expect(await dialog.getByLabel('Project name', { exact: true }).inputValue()).toBe('Checkout')
    expect(await dialog.getByRole('textbox', { name: 'Project path', exact: true }).inputValue()).toBe(scaffold.workspaceCwd)

    // Invalid paths block saving and show inline validation.
    await dialog.getByRole('textbox', { name: 'Project path', exact: true }).fill('relative/path')
    await dialog.getByText('Enter an absolute path, or leave the field blank.', { exact: true }).waitFor()
    expect(await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled()).toBe(true)
    await dialog.getByRole('button', { name: 'Discard', exact: true }).click()
    expect(await dialog.getByRole('textbox', { name: 'Project path', exact: true }).inputValue()).toBe(scaffold.workspaceCwd)

    // Clearing all fields removes the project context contribution.
    await dialog.getByLabel('Project name', { exact: true }).fill('')
    await dialog.getByLabel('Project summary', { exact: true }).fill('')
    await dialog.getByRole('textbox', { name: 'Project path', exact: true }).fill('')
    await dialog.getByRole('button', { name: 'Remove resource 1', exact: true }).click()
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(async () => await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled()).toBe(true)
    const cleared = await createPmAgent(scaffold, 'product-manager-context-cleared')
    try {
      const snapshot = renderContextSnapshot(await scaffold.ctx.systemPrompt.assemble({ scope: cleared.agent }))
      expect(snapshot).not.toContain('Project context for this session')
    } finally {
      await cleared.dispose()
    }
  }, 120_000)

  it('shows no project section without the product-manager bundle', async () => {
    scaffold = await launchWebScaffold({ extraOverlayPath: PIN_PICKER })
    browser = await chromium.launch()
    page = await newEnglishPage(browser)
    await page.goto(scaffold.authenticatedUrl, { waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    await openSettings(page, 'en')
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await dialog.waitFor()
    expect(await dialog.getByRole('button', { name: 'Project', exact: true }).count()).toBe(0)
  }, 120_000)
})
