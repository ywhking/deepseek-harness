/**
 * REAL-composition tier: shipped headless profile plus a test overlay mounting
 * the Langfuse plugin against a local OTLP capture server and a deterministic
 * model adapter. Verifies retry/failure, failed tool, subagent nesting,
 * standalone auxiliary tracing, and disposal flush.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LOADER_SMOKE_TEST_TIMEOUT_MS, runLoaderSmoke } from '@deepseek-ai/dsh-loader-smoke'

const driver = fileURLToPath(new URL('./fixtures/driver.ts', import.meta.url))
const configPath = fileURLToPath(new URL('./fixtures/langfuse.patch.yml', import.meta.url))
const repoTsconfig = fileURLToPath(new URL('../../../../tsconfig.json', import.meta.url))

interface OtlpAttribute {
  key: string
  value: { stringValue?: string; boolValue?: boolean; intValue?: string | number; doubleValue?: number }
}

interface OtlpSpan {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  attributes?: OtlpAttribute[]
}

interface OtlpCapture {
  resourceSpans: {
    resource?: { attributes?: OtlpAttribute[] }
    scopeSpans?: { scope?: { name?: string }; spans?: OtlpSpan[] }[]
  }[]
}

function attributes(attrs: OtlpAttribute[] | undefined): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const { key, value } of attrs ?? []) {
    result[key] = value.stringValue ?? value.boolValue ?? value.intValue ?? value.doubleValue
  }
  return result
}

function allSpans(captures: OtlpCapture[]): OtlpSpan[] {
  return captures.flatMap(capture => capture.resourceSpans.flatMap(resource =>
    resource.scopeSpans?.flatMap(scope => scope.spans ?? []) ?? []))
}

function jsonAttr(attrs: Record<string, unknown>, key: string): unknown {
  const value = attrs[key]
  return typeof value === 'string' ? JSON.parse(value) : value
}

describe('Langfuse tracing through the production headless profile', () => {
  it('captures the full turn, tool, subagent, auxiliary, retry, and flush behavior', async () => {
    let captures!: OtlpCapture[]
    const { stderr } = await runLoaderSmoke({
      label: 'langfuse tracing loader smoke',
      tempDirPrefix: 'langfuse-e2e-',
      binScript: driver,
      libBinScript: driver,
      configPath,
      tsconfigPath: repoTsconfig,
      inspect: async (cwd) => {
        captures = JSON.parse(await readFile(join(cwd, 'otlp-captures.json'), 'utf8')) as OtlpCapture[]
      },
    })
    expect(stderr).not.toContain('UNHANDLED')
    expect(captures.length).toBeGreaterThan(0)

    const resourceSpans = captures.flatMap(capture => capture.resourceSpans)
    const resourceNames = resourceSpans.map(resource =>
      attributes(resource.resource?.attributes)['service.name'])
    expect(resourceNames.every(name => name === 'deepseek-harness')).toBe(true)

    const spans = allSpans(captures)
    const byId = new Map(spans.map(span => [span.spanId, span]))
    const attrsOf = (span: OtlpSpan): Record<string, unknown> => attributes(span.attributes)
    const typeOf = (span: OtlpSpan): unknown => attrsOf(span)['langfuse.observation.type']
    const meta = (span: OtlpSpan, key: string): unknown => {
      const raw = attrsOf(span)[`langfuse.observation.metadata.${key}`]
      return typeof raw === 'string' ? JSON.parse(raw) : raw
    }

    const turnRoots = spans.filter(span => span.name === 'agent-turn' && typeOf(span) === 'agent')
    expect(turnRoots.length).toBeGreaterThanOrEqual(1)
    const primaryTurn = turnRoots.find(span => attrsOf(span)['langfuse.internal.is_app_root'] === true)
    expect(primaryTurn).toBeDefined()
    const primaryAttrs = attrsOf(primaryTurn!)
    expect(primaryAttrs['session.id']).toBeTypeOf('string')
    expect(primaryAttrs['langfuse.trace.name']).toBe('agent-turn')

    const generations = spans.filter(span => typeOf(span) === 'generation')
    const failedGeneration = generations.find(span =>
      span.parentSpanId === primaryTurn!.spanId
      && attrsOf(span)['langfuse.observation.level'] === 'ERROR'
      && meta(span, 'finish_reason') === 'error')
    expect(failedGeneration).toBeDefined()
    const retryGeneration = generations.find(span =>
      span.parentSpanId === primaryTurn!.spanId
      && meta(span, 'finish_reason') === 'tool-calls')
    expect(retryGeneration).toBeDefined()
    const primaryGenerationInput = JSON.stringify(jsonAttr(attrsOf(retryGeneration!), 'langfuse.observation.input'))
    expect(primaryGenerationInput).toContain('trace this turn')

    const failedTool = spans.find(span =>
      typeOf(span) === 'tool'
      && span.name === 'read'
      && span.parentSpanId === primaryTurn!.spanId
      && attrsOf(span)['langfuse.observation.level'] === 'ERROR')
    expect(failedTool).toBeDefined()
    expect(attrsOf(failedTool!)['langfuse.observation.output']).toBeTypeOf('string')

    expect(spans.filter(span => typeOf(span) === 'tool' && span.name === 'subagent')).toHaveLength(0)

    const subagentSpan = spans.find(span =>
      span.name === 'subagent-turn:worker' && typeOf(span) === 'agent')
    expect(subagentSpan).toBeDefined()
    expect(subagentSpan!.parentSpanId).toBe(primaryTurn!.spanId)
    expect(subagentSpan!.traceId).toBe(primaryTurn!.traceId)
    const subagentAttrs = attrsOf(subagentSpan!)
    expect(subagentAttrs['session.id']).toBe(primaryAttrs['session.id'])
    expect(meta(subagentSpan!, 'agent_path')).toBe('worker')
    expect(meta(subagentSpan!, 'subagent_provider')).toBe('spawn')
    expect(meta(subagentSpan!, 'subagent_local')).toBe(true)
    const childGeneration = generations.find(span => span.parentSpanId === subagentSpan!.spanId)
    expect(childGeneration).toBeDefined()
    expect(JSON.stringify(jsonAttr(attrsOf(childGeneration!), 'langfuse.observation.output'))).toContain('Child complete.')

    const standalone = spans.find(span =>
      span.name === 'generate-session-title'
      && typeOf(span) === 'generation'
      && span.parentSpanId === undefined)
    expect(standalone).toBeDefined()
    expect(standalone!.parentSpanId).toBeUndefined()
    expect(attrsOf(standalone!)['session.id']).toBe(primaryAttrs['session.id'])
    expect(meta(standalone!, 'purpose')).toBe('session-title')
    expect(meta(standalone!, 'attempt')).toBeUndefined()
    expect(meta(standalone!, 'turn')).toBeUndefined()
    expect(standalone!.traceId).not.toBe(primaryTurn!.traceId)

    for (const span of spans) {
      if (span.parentSpanId !== undefined) expect(byId.has(span.parentSpanId)).toBe(true)
    }
  }, LOADER_SMOKE_TEST_TIMEOUT_MS)
})
