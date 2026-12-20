/** Resolution of named CLI instance homes beneath a base Harness home. */
import { join, resolve } from 'node:path'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { assertHomeEntryName } from './entry-name.ts'

/** Directory under the base Harness home holding named instance homes. */
export const INSTANCES_DIR = 'instances'

/** Directory under an instance home used as its default shared agents root. */
export const INSTANCE_AGENTS_DIR = 'agents'

/** An instance's resolved name, isolated Harness home, and default agents root. */
export interface ResolvedInstance {
  /** Instance name from `dsh --instance <name>`. */
  readonly name: string
  /** Absolute isolated Harness home at `<baseHome>/instances/<name>`. */
  readonly home: string
  /** Default shared agents root at `<home>/agents`. */
  readonly agentsHome: string
}

/**
 * Resolve an isolated instance home and its default agents root beneath a base Harness home.
 * @param name - instance name; validated with the profile name rule.
 * @param baseHome - base Harness home; defaults to {@link resolveDshHome}.
 * @returns the resolved name, instance home, and default agents root.
 * @throws when the name is empty, path-shaped, or a reserved directory name.
 */
export function resolveInstance(name: string, baseHome: string = resolveDshHome()): ResolvedInstance {
  assertHomeEntryName('instance', name)
  const home = join(resolve(baseHome), INSTANCES_DIR, name)
  return { name, home, agentsHome: join(home, INSTANCE_AGENTS_DIR) }
}
