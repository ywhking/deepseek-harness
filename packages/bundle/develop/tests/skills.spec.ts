/** Bundled development skills: every advertised skill parses, loads, and stays recoverable beside one malformed sibling. */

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
  'architecture-compliance',
  'code-implementation',
  'code-review',
  'debugging',
  'implementation-planning',
  'implementation-report',
  'requirement-traceability',
  'test-authoring',
  'verification',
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

describe('bundled develop skills', () => {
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

  it('gives implementation documents, traceability, and verification conventions', async () => {
    const ctx = await mount()
    const planning = await ctx.skills.get('implementation-planning')
    expect(planning?.content).toContain('docs/development/<slug>-plan.md')
    expect(planning?.content).toContain('docs/prd/')
    expect(planning?.content).toContain('docs/architecture/')
    expect(planning?.content).toContain('acceptance criteria')
    expect(planning?.content).toContain('project working path')
    expect(planning?.content).toContain('present')

    const traceability = await ctx.skills.get('requirement-traceability')
    expect(traceability?.content).toContain('docs/development/<slug>-traceability.md')
    expect(traceability?.content).toContain('gap')
    expect(traceability?.content).toContain('contradict')

    const compliance = await ctx.skills.get('architecture-compliance')
    expect(compliance?.content).toContain('docs/development/<slug>-compliance.md')
    expect(compliance?.content).toContain('dependency')
    expect(compliance?.content).toContain('interfaces')

    const verification = await ctx.skills.get('verification')
    expect(verification?.content).toContain('docs/development/<slug>-verification.md')
    expect(verification?.content).toContain('typecheck')
    expect(verification?.content).toContain('lint')
    expect(verification?.content).toContain('build')

    const report = await ctx.skills.get('implementation-report')
    expect(report?.content).toContain('docs/development/<slug>-report.md')
    expect(report?.content).toContain('verification')

    const debugging = await ctx.skills.get('debugging')
    expect(debugging?.content).toContain('root cause')
    expect(debugging?.content).toContain('regression test')

    const implementation = await ctx.skills.get('code-implementation')
    expect(implementation?.content).toContain('module boundaries')
    expect(implementation?.content).toContain('interfaces')
  })

  it('keeps all durable development documents under the fixed development layout', async () => {
    const ctx = await mount()
    for (const skill of await ctx.skills.list()) {
      const content = (await ctx.skills.get(skill.name))?.content ?? ''
      expect(content).toContain('docs/development/')
      expect(content).not.toMatch(/docs\/(?:research|metrics|roadmap)\//u)
    }
  })

  it('keeps valid siblings discoverable when one skill file is malformed', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'develop-skills-'))
    tempDirs.push(copy)
    await cp(SKILLS_DIR, copy, { recursive: true })
    await writeFile(join(copy, 'code-implementation', 'SKILL.md'), '---\nname: code-implementation\nno-description: true\n---\n\nBroken.\n')
    const ctx = await mount(copy)
    expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(EXPECTED.filter(name => name !== 'code-implementation'))
  })

  it('stores each skill body in its own directory with matching frontmatter name', async () => {
    for (const name of EXPECTED) {
      const raw = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8')
      expect(raw.startsWith('---\n')).toBe(true)
      expect(raw).toMatch(new RegExp(`^---\\r?\\nname: ${name}\\r?\\n`, 'u'))
    }
  })
})
