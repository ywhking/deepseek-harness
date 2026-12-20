/** Tester profile composition: one preset, packaged testing skills, and project settings rows. */

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { composeEntries, loadProfile } from '@deepseek-ai/dsh-app-boot'

const installAnchor = fileURLToPath(new URL('../../package.json', import.meta.url))
const EXPECTED_SKILLS = [
  'architecture-verification', 'defect-reporting', 'e2e-execution', 'e2e-test-authoring', 'regression-testing',
  'test-case-design', 'test-planning', 'test-report', 'test-traceability',
]

function composedRows() {
  const home = mkdtempSync(join(tmpdir(), 'dsh-tester-profile-'))
  try {
    const profile = loadProfile('dsh', 'tester', installAnchor, home)
    const skipped = profile.skippedBundles.map(bundle => bundle.packageName)
    const rows = composeEntries([...profile.layers.map(layer => layer.patches), profile.patches])
    return { profile, rows, skipped }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}

describe('tester profile composition', () => {
  it('loads the shipped bundles without skipped layers and disables the other presets', () => {
    const { profile, rows, skipped } = composedRows()
    expect(skipped).toEqual([])
    expect(profile.layers.map(layer => layer.packageName)).toEqual([
      '@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-tester',
    ])
    for (const id of ['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context']) {
      expect(rows.find(row => row.id === id)).toMatchObject({ disabled: true })
    }
    const activePresets = rows.filter(row => typeof row.id === 'string' && row.id.startsWith('preset-') && row.disabled !== true)
    expect(activePresets.map(row => row.id)).toEqual(['preset-tester'])
    expect(rows.find(row => row.id === 'agent-preset-registry')?.config).toEqual({ default: 'tester' })
  })

  it('mounts the project settings rows and resolves the packaged skills directory', () => {
    const { rows } = composedRows()
    expect(rows.find(row => row.id === 'project-context')).toMatchObject({ name: '@deepseek-ai/dsh-project-context' })
    expect(rows.find(row => row.id === 'ui-settings-project')).toMatchObject({ name: '@deepseek-ai/dsh-client-ui-settings-project' })
    const bundleManifest = createRequire(installAnchor).resolve('@deepseek-ai/dsh-tester/package.json')
    const skillsDir = join(dirname(bundleManifest), 'skills')
    expect(existsSync(skillsDir)).toBe(true)
    for (const name of EXPECTED_SKILLS) {
      const file = join(skillsDir, name, 'SKILL.md')
      expect(existsSync(file), file).toBe(true)
      expect(readFileSync(file, 'utf8')).toContain(`name: ${name}`)
    }
  })
})
