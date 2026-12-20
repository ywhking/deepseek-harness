/** Bundled testing skills: every advertised skill parses, loads, and stays recoverable beside one malformed sibling. */

import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it } from 'vitest'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import * as SkillFileSystem from '@deepseek-ai/dsh-skill-filesystem'

const SKILLS_DIR = fileURLToPath(new URL('../skills', import.meta.url))
const EXPECTED = [
  'architecture-verification',
  'defect-reporting',
  'e2e-execution',
  'e2e-test-authoring',
  'regression-testing',
  'test-case-design',
  'test-planning',
  'test-report',
  'test-traceability',
]
const contexts: Context[] = []
const tempDirs: string[] = []

afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

async function mount(skillsDir = SKILLS_DIR): Promise<Context> {
  const ctx = new Context()
  contexts.push(ctx)
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(SkillFileSystem, {
    includeDefaultRoots: false,
    customSkillDirs: [skillsDir],
    watch: false,
  })
  return ctx
}

describe('bundled tester skills', () => {
  it('lists all 9 skills with model and user invocation', async () => {
    const ctx = await mount()
    const skills = await ctx.skills.list()
    expect(skills.map(skill => skill.name)).toEqual(EXPECTED)
    for (const skill of skills) {
      expect(skill.description.length).toBeGreaterThan(0)
      expect(skill.source).toBe('custom')
      expect(skill.invocation).toEqual({ modelInvocable: true, userInvocable: true })
      const loaded = await ctx.skills.get(skill.name)
      expect(loaded?.content).toContain('# ')
      expect(loaded?.resourceBase).toMatchObject({ kind: 'directory' })
    }
  })

  it('gives testing documents, traceability, defects, and reports their conventions', async () => {
    const ctx = await mount()
    const planning = await ctx.skills.get('test-planning')
    expect(planning?.content).toContain('docs/testing/<slug>-plan.md')
    expect(planning?.content).toContain('docs/prd/')
    expect(planning?.content).toContain('docs/architecture/')
    expect(planning?.content).toContain('acceptance criteria')
    expect(planning?.content).toContain('project working path')
    expect(planning?.content).toContain('present')

    const cases = await ctx.skills.get('test-case-design')
    expect(cases?.content).toContain('docs/testing/<slug>-cases.md')
    expect(cases?.content).toContain('expected result')
    expect(cases?.content).toContain('edge')

    const traceability = await ctx.skills.get('test-traceability')
    expect(traceability?.content).toContain('docs/testing/<slug>-traceability.md')
    expect(traceability?.content).toContain('gap')
    expect(traceability?.content).toContain('conflict')

    const authoring = await ctx.skills.get('e2e-test-authoring')
    expect(authoring?.content).toContain('docs/testing/')
    expect(authoring?.content).toContain('production code')

    const execution = await ctx.skills.get('e2e-execution')
    expect(execution?.content).toContain('docs/testing/')
    expect(execution?.content).toContain('command')
    expect(execution?.content).toContain('exit code')

    const defects = await ctx.skills.get('defect-reporting')
    expect(defects?.content).toContain('docs/testing/<slug>-defects.md')
    expect(defects?.content).toContain('expected')
    expect(defects?.content).toContain('actual')
    expect(defects?.content).toContain('evidence')

    const regression = await ctx.skills.get('regression-testing')
    expect(regression?.content).toContain('docs/testing/')
    expect(regression?.content).toContain('baseline')
    expect(regression?.content).toContain('regression')

    const architecture = await ctx.skills.get('architecture-verification')
    expect(architecture?.content).toContain('docs/testing/')
    expect(architecture?.content).toContain('dependency')
    expect(architecture?.content).toContain('interfaces')

    const report = await ctx.skills.get('test-report')
    expect(report?.content).toContain('docs/testing/<slug>-report.md')
    expect(report?.content).toContain('residual risk')
    expect(report?.content).toContain('release recommendation')
  })

  it('keeps all durable testing documents under the fixed testing layout', async () => {
    const ctx = await mount()
    for (const skill of await ctx.skills.list()) {
      const content = (await ctx.skills.get(skill.name))?.content ?? ''
      expect(content).toContain('docs/testing/')
      expect(content).not.toMatch(/docs\/(?:development|flows|research|metrics|roadmap)\//u)
    }
  })

  it('keeps valid siblings discoverable when one skill file is malformed', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'tester-skills-'))
    tempDirs.push(copy)
    await cp(SKILLS_DIR, copy, { recursive: true })
    await writeFile(join(copy, 'test-planning', 'SKILL.md'), '---\nname: test-planning\nno-description: true\n---\n\nBroken.\n')
    const ctx = await mount(copy)
    expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(EXPECTED.filter(name => name !== 'test-planning'))
  })

  it('stores each skill body in its own directory with matching frontmatter name', async () => {
    for (const name of EXPECTED) {
      const raw = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8')
      expect(raw.startsWith('---\n')).toBe(true)
      expect(raw).toMatch(new RegExp(`^---\\r?\\nname: ${name}\\r?\\n`, 'u'))
    }
  })
})
