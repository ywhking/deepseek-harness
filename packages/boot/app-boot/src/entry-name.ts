/** Shared validation for directory names directly under a Harness-home collection. */

/**
 * Reject a name that cannot be one safe directory entry under a Harness-home collection.
 * @param kind - collection kind used in the diagnostic.
 * @param name - candidate directory name.
 * @throws when the name is empty, path-shaped, or a reserved directory name.
 */
export function assertHomeEntryName(kind: 'profile' | 'instance', name: string): void {
  if (
    name === ''
    || name.includes('/')
    || name.includes('\\')
    || name === '.'
    || name === '..'
    // Node reserves this name for dependency lookup.
    || name === 'node_modules'
  ) {
    throw new Error(`dsh: invalid ${kind} name ${JSON.stringify(name)}`)
  }
}
