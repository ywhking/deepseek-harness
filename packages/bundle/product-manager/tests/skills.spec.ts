/** Bundled PM skills: every advertised skill parses, loads, and stays recoverable beside one malformed sibling. */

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
  'competitive-analysis',
  'feedback-synthesis',
  'metrics-and-experiments',
  'prd-writing',
  'prioritization',
  'prototype',
  'requirement-analysis',
  'roadmap-planning',
  'user-research',
  'user-stories',
  'ux-review',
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

describe('bundled product-manager skills', () => {
  it('lists all 11 skills with model and user invocation', async () => {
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

  it('gives PRD, prototype, and companion deliverable conventions', async () => {
    const ctx = await mount()
    const prd = await ctx.skills.get('prd-writing')
    expect(prd?.content).toContain('docs/prd/<slug>.md')
    expect(prd?.content).toContain('docs/flows/<slug>-flows.md')
    expect(prd?.content).toContain('docs/prd/<slug>-feature-list.md')
    expect(prd?.content).toContain('present')
    expect(prd?.content).toContain('Data model')
    expect(prd?.content).toContain('Acceptance criteria')
    expect(prd?.content).toContain('exception')
    expect(prd?.content).toContain('project working path')
    expect(prd?.content).toContain('working main branch')
    expect(prd?.content).toContain('docs/prd/<slug>-requirements/')
    expect(prd?.content).toContain('first-level requirements')
    expect(prd?.content).toContain('dependency')
    expect(prd?.content).toContain('detailed requirement document')
    expect(prd?.content).toContain('at most three layers')
    expect(prd?.content).toContain('third-layer')
    expect(prd?.content).toContain('Functional requirements')
    expect(prd?.content).toContain('Non-functional requirements')
    expect(prd?.content).toContain('maintainability')
    expect(prd?.content).toContain('testability')
    const prototype = await ctx.skills.get('prototype')
    expect(prototype?.content).toContain('prototypes/<slug>/index.html')
    expect(prototype?.content).toContain('prototypes/<slug>/interaction-spec.md')
    expect(prototype?.content).toContain('present')
    expect(prototype?.content).toContain('no-permission')
    expect(prototype?.content).toContain('empty')
    expect(prototype?.content).toContain('error')
    expect(prototype?.content).toContain('project working path')
    expect(prototype?.content).toContain('working main branch')
    expect(prototype?.content).toContain('inline')
    expect(prototype?.content).toContain('styles.css')
    expect(prototype?.content).toContain('app.js')
    expect(prototype?.content).toContain('fetch')
    expect(prototype?.content).toContain('url()')
    expect(prototype?.content).toContain('@import')
    expect(prototype?.content).toContain('module')
  })

  it('keeps all durable output paths under the fixed project layout', async () => {
    const ctx = await mount()
    for (const skill of await ctx.skills.list()) {
      const content = (await ctx.skills.get(skill.name))?.content ?? ''
      expect(content).not.toMatch(/docs\/(?:research|metrics|roadmap)\//u)
    }
    for (const name of ['user-research', 'competitive-analysis', 'feedback-synthesis', 'metrics-and-experiments', 'roadmap-planning']) {
      expect((await ctx.skills.get(name))?.content).toContain('docs/prd/')
    }
  })

  it('keeps valid siblings discoverable when one skill file is malformed', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'pm-skills-'))
    tempDirs.push(copy)
    await cp(SKILLS_DIR, copy, { recursive: true })
    await writeFile(join(copy, 'prd-writing', 'SKILL.md'), '---\nname: prd-writing\nno-description: true\n---\n\nBroken.\n')
    const ctx = await mount(copy)
    expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(EXPECTED.filter(name => name !== 'prd-writing'))
  })

  it('stores each skill body in its own directory with matching frontmatter name', async () => {
    for (const name of EXPECTED) {
      const raw = await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8')
      expect(raw.startsWith('---\n')).toBe(true)
      expect(raw).toMatch(new RegExp(`^---\\r?\\nname: ${name}\\r?\\n`, 'u'))
    }
  })
})
