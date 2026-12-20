/** Architect profile composition: one preset and packaged architecture skills. */

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { composeEntries, loadProfile } from '@deepseek-ai/dsh-app-boot'

const installAnchor = fileURLToPath(new URL('../../package.json', import.meta.url))
const EXPECTED_SKILLS = [
  'adr-writing', 'architecture-conformance', 'architecture-design', 'architecture-review',
  'code-structure-maintenance', 'dependency-analysis', 'interface-design', 'module-decomposition',
]

function composedRows() {
  const home = mkdtempSync(join(tmpdir(), 'dsh-architect-profile-'))
  try {
    const profile = loadProfile('dsh', 'architect', installAnchor, home)
    const skipped = profile.skippedBundles.map(bundle => bundle.packageName)
    const rows = composeEntries([...profile.layers.map(layer => layer.patches), profile.patches])
    return { profile, rows, skipped }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}

describe('architect profile composition', () => {
  it('loads the shipped bundles without skipped layers and disables the other presets', () => {
    const { profile, rows, skipped } = composedRows()
    expect(skipped).toEqual([])
    expect(profile.layers.map(layer => layer.packageName)).toEqual([
      '@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-architect',
    ])
    for (const id of ['preset-standard', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'preset-chat', 'harness-dev-context']) {
      expect(rows.find(row => row.id === id)).toMatchObject({ disabled: true })
    }
    const activePresets = rows.filter(row => typeof row.id === 'string' && row.id.startsWith('preset-') && row.disabled !== true)
    expect(activePresets.map(row => row.id)).toEqual(['preset-architect'])
    expect(rows.find(row => row.id === 'agent-preset-registry')?.config).toEqual({ default: 'architect' })
  })

  it('resolves the packaged skills directory with all eight SKILL.md files', () => {
    const bundleManifest = createRequire(installAnchor).resolve('@deepseek-ai/dsh-architect/package.json')
    const skillsDir = join(dirname(bundleManifest), 'skills')
    expect(existsSync(skillsDir)).toBe(true)
    for (const name of EXPECTED_SKILLS) {
      const file = join(skillsDir, name, 'SKILL.md')
      expect(existsSync(file), file).toBe(true)
      expect(readFileSync(file, 'utf8')).toContain(`name: ${name}`)
    }
  })
})
