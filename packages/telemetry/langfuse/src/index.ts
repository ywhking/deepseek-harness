/**
 * Opt-in Langfuse tracing plugin entry.
 * @module @deepseek-ai/dsh-langfuse
 */

import type {} from '@deepseek-ai/dsh-agent'
import { Context, Service } from '@deepseek-ai/cordis'
import { LangfuseBackend } from './backend.ts'
import { ConfigSchema, resolveLangfuseConfig, type Config } from './config.ts'
import { TraceController } from './controller.ts'
import { wireTracing } from './wiring.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    langfuseTracing: LangfuseTracing
  }
}

export type { Config } from './config.ts'

/** Langfuse tracing service; owns the isolated tracer provider and trace controller. */
export default class LangfuseTracing extends Service {
  static Config = ConfigSchema

  /**
   * @param ctx - owning Cordis context.
   * @param config - validated Langfuse tracing configuration.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'langfuseTracing')
    const resolved = resolveLangfuseConfig(config)
    const log = (message: string): void => { ctx.logger.warn(message) }
    const backend = new LangfuseBackend(resolved, { warn: log })
    const controller = new TraceController({
      backend,
      log,
      ...resolved.userId === undefined ? {} : { userId: resolved.userId },
      currentSession: () => ctx.get('agents')?.currentInitiator()?.session.id,
    })
    ctx.effect(() => async () => {
      controller.dispose()
      await backend.shutdown(resolved.shutdownTimeoutMillis)
    }, 'langfuse tracing')
    wireTracing(ctx, controller)
  }
}
