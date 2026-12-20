/** Environment isolation for SDK profile child processes. */
import { describe, expect, it } from 'vitest'
import { profileEnvironment } from './fixtures/profile-environment.ts'

describe('profileEnvironment', () => {
  it('disables default plugin auto-install for spawned profile processes', () => {
    expect(profileEnvironment('/tmp/profile-root', 'http://127.0.0.1:9').DSH_AUTO_INSTALL_DISABLED).toBe('1')
  })
})
