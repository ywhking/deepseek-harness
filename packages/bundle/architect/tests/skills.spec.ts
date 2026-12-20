/** Bundled architecture skills: every advertised skill parses, loads, and stays recoverable beside one malformed sibling. */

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
  'adr-writing',
  'architecture-conformance',
  'architecture-design',
  'architecture-review',
  'code-structure-maintenance',
  'dependency-analysis',
  'interface-design',
  'module-decomposition',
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

describe('bundled architect skills', () => {
  it('lists all 8 skills with model and user invocation', async () => {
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

  it('gives the architecture description document its module, dependency, and interface requirements', async () => {
    const ctx = await mount()
    const design = await ctx.skills.get('architecture-design')
    expect(design?.content).toContain('docs/architecture/<slug>.md')
    expect(design?.content).toContain('docs/architecture/<slug>-modules.md')
    expect(design?.content).toContain('docs/architecture/<slug>-dependencies.md')
    expect(design?.content).toContain('docs/architecture/<slug>-interfaces.md')
    expect(design?.content).toContain('docs/architecture/adr/<nnnn>-<slug>.md')
    expect(design?.content).toContain('Module decomposition')
    expect(design?.content).toContain('Module dependency relationships')
    expect(design?.content).toContain('Module interfaces')
    expect(design?.content).toContain('Mermaid')
    expect(design?.content).toContain('present')
    expect(design?.content).toContain('project working path')
    expect(design?.content).toContain('working main branch')

    const maintenance = await ctx.skills.get('code-structure-maintenance')
    expect(maintenance?.content).toContain('behavior-preservation')
    expect(maintenance?.content).toContain('docs/architecture/')
    expect(maintenance?.content).toContain('never discard local changes or force-push')

    const dependencies = await ctx.skills.get('dependency-analysis')
    expect(dependencies?.content).toContain('cycles')
    expect(dependencies?.content).toContain('layering')
    expect(dependencies?.content).toContain('Mermaid')

    const interfaces = await ctx.skills.get('interface-design')
    expect(interfaces?.content).toContain('compatibility')
    expect(interfaces?.content).toContain('Errors')
  })

  it('keeps all durable output paths under the fixed architecture layout', async () => {
    const ctx = await mount()
    for (const skill of await ctx.skills.list()) {
      const content = (await ctx.skills.get(skill.name))?.content ?? ''
      expect(content).not.toMatch(/docs\/(?:prd|flows|research|metrics|roadmap)\//u)
      expect(content).toContain('docs/architecture/')
    }
  })

  it('keeps valid siblings discoverable when one skill file is malformed', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'architect-skills-'))
    tempDirs.push(copy)
    await cp(SKILLS_DIR, copy, { recursive: true })
    await writeFile(join(copy, 'architecture-design', 'SKILL.md'), '---\nname: architecture-design\nno-description: true\n---\n\nBroken.\n')
    const ctx = await mount(copy)
    expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(EXPECTED.filter(name => name !== 'architecture-design'))
  })

  it('stores each skill body in its own directory with matching frontmatter name', async () => {
    for (const name of EXPECTED) {
      const raw = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8')
      expect(raw.startsWith('---\n')).toBe(true)
      expect(raw).toMatch(new RegExp(`^---\\r?\\nname: ${name}\\r?\\n`, 'u'))
    }
  })
})
