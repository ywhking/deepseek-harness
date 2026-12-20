/** Launcher environment setup for isolated `--instance` invocations. */
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { resolveInstance, type ResolvedInstance } from '@deepseek-ai/dsh-app-boot'

/**
 * Point the launcher process environment at the named instance home.
 *
 * The base home is resolved from the inherited environment before `DSH_HOME` is rewritten.
 * A blank or absent `DSH_AGENTS_HOME` defaults to the instance's agents root; a non-blank
 * inherited value is preserved so one agents root can be shared deliberately.
 * @param name - instance name from `--instance <name>`.
 * @param env - environment mapping to read and update; defaults to `process.env`.
 * @returns the resolved instance name, home, and default agents root.
 * @throws when the instance name is invalid, leaving `env` unchanged.
 */
export function enterInstance(name: string, env: NodeJS.ProcessEnv = process.env): ResolvedInstance {
  const instance = resolveInstance(name, resolveDshHome(undefined, env))
  env.DSH_HOME = instance.home
  if ((env.DSH_AGENTS_HOME ?? '').trim() === '') env.DSH_AGENTS_HOME = instance.agentsHome
  return instance
}
