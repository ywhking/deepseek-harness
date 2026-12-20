/**
 * Automatic default-plugin provisioning for newly created Web profiles.
 *
 * A new Web profile carries a pending marker. The first launch installs the
 * pinned Superpowers and IM gateway plugins and records completion; a failed
 * launch warns and leaves the marker pending so the next launch retries.
 * Profiles without a marker predate this behavior and are never modified.
 * @module @deepseek-ai/dsh/auto-install
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readProfileManifest } from '@deepseek-ai/dsh-app-boot'
import { withFileLock } from '@deepseek-ai/dsh-atomic-write'
import { runPluginCommand } from '@deepseek-ai/dsh-plugin-manager/operations'

/** Pinned plugins installed into a newly created Web profile. */
export const AUTO_INSTALL_PLUGINS: readonly ['superpowers-dsh@0.5.0', '@lijian-ui/dsh-im-gateway@0.3.5'] = [
  'superpowers-dsh@0.5.0',
  '@lijian-ui/dsh-im-gateway@0.3.5',
]

/** Marker file stored in a profile directory to track automatic installation. */
export const AUTO_INSTALL_MARKER_FILENAME = '.dsh-auto-install.json'

/** Environment variable that skips automatic installation when non-empty. */
export const AUTO_INSTALL_DISABLED_ENV = 'DSH_AUTO_INSTALL_DISABLED'

/** Bundle that identifies a Web profile. */
export const WEB_PROFILE_BUNDLE = '@deepseek-ai/dsh-web-app'

/** Automatic installation state persisted in a profile marker. */
export type AutoInstallStatus = 'pending' | 'installed'

/** Options for {@link ensureDefaultPlugins}. */
export interface AutoInstallOptions {
  /** Profile name receiving the plugins. */
  profile: string
  /** Profile directory that owns the marker and package manifest. */
  dir: string
  /** Instance name used in retry diagnostics when it differs from the profile name. */
  instance?: string | undefined
  /** Package manifest anchoring the package manager operation. */
  installAnchor: string
  /** Invocation directory resolving relative package arguments. */
  cwd: string
  /** DSH home containing the instance and profile. */
  home: string
  /** Runner override for tests. */
  runPluginCommand?: typeof runPluginCommand
  /** Process environment consulted for the disable switch. */
  env?: NodeJS.ProcessEnv
  /** Diagnostic sink; defaults to the process standard error stream. */
  stderr?: (text: string) => void
}

/** Return the absolute marker path for a profile directory. */
function markerPath(dir: string): string {
  return join(dir, AUTO_INSTALL_MARKER_FILENAME)
}

/** Render one marker document with the pinned plugin list. */
function markerBody(status: AutoInstallStatus): string {
  return JSON.stringify({ status, plugins: [...AUTO_INSTALL_PLUGINS] }, undefined, 2) + '\n'
}

/** Persist one marker status with the pinned plugin list. */
function writeAutoInstallState(dir: string, status: AutoInstallStatus): void {
  writeFileSync(markerPath(dir), markerBody(status), { mode: 0o600 })
}

/**
 * Read the automatic installation state recorded for a profile.
 * @param dir - profile directory.
 * @returns `undefined` when no marker exists, `installed` when complete, and `pending` for a pending or unreadable marker.
 */
export function readAutoInstallState(dir: string): AutoInstallStatus | undefined {
  let raw: string
  try {
    raw = readFileSync(markerPath(dir), 'utf8')
  } catch (error) {
    // Profiles created before automatic installation existed have no marker.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    return 'pending'
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (_parseError) {
    // A malformed marker is treated as pending so the next launch attempts installation.
    return 'pending'
  }
  if (typeof parsed === 'object' && parsed !== null && 'status' in parsed && parsed.status === 'installed') {
    return 'installed'
  }
  return 'pending'
}

/**
 * Return whether a profile manifest selects the Web application bundle.
 * @param dir - profile directory containing `package.json`.
 * @returns `true` when `dsh.profile.bundles` includes {@link WEB_PROFILE_BUNDLE}.
 */
export function isWebProfileDir(dir: string): boolean {
  return readProfileManifest('dsh', dir).dsh?.profile?.bundles?.includes(WEB_PROFILE_BUNDLE) ?? false
}

/** Classify a profile for provisioning without hiding manifest failures from boot. */
function isWebProfileForInstall(dir: string): boolean {
  try {
    return isWebProfileDir(dir)
  } catch (_unreadableManifest) {
    // Profile loading reports an unreadable manifest itself; a marker alone must not provision it.
    return false
  }
}

/**
 * Mark a profile's default plugin installation as pending.
 * @param dir - profile directory.
 */
export function markAutoInstallPending(dir: string): void {
  writeAutoInstallState(dir, 'pending')
}

/**
 * Mark a profile's default plugin installation as complete.
 * @param dir - profile directory.
 */
export function markAutoInstallInstalled(dir: string): void {
  writeAutoInstallState(dir, 'installed')
}

/**
 * Write a pending marker for a new Web profile without changing existing markers.
 * @param dir - profile directory.
 */
export function prepareNewProfileAutoInstall(dir: string): void {
  if (!isWebProfileDir(dir)) return
  try {
    writeFileSync(markerPath(dir), markerBody('pending'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return
    throw error
  }
}

/**
 * Install the pinned default plugins for a profile whose marker is pending.
 * @param options - profile locations, diagnostics, and test runner override.
 * @returns Resolves after success is recorded or a failure warning is written; failures leave the marker pending.
 */
export async function ensureDefaultPlugins(options: AutoInstallOptions): Promise<void> {
  const { profile, dir, instance, installAnchor, cwd, home } = options
  if (readAutoInstallState(dir) !== 'pending') return
  const env = options.env ?? process.env
  if ((env[AUTO_INSTALL_DISABLED_ENV] ?? '') !== '') return
  if (!isWebProfileForInstall(dir)) return
  const stderr = options.stderr ?? ((text: string) => { process.stderr.write(text) })
  const runner = options.runPluginCommand ?? runPluginCommand
  const instanceFlag = instance !== undefined && instance !== profile ? ` --instance ${instance}` : ''
  const manualCommand = `dsh plugin --profile ${profile}${instanceFlag} add --allow-build=protobufjs ${AUTO_INSTALL_PLUGINS.join(' ')}`
  const label = instance !== undefined ? `profile "${profile}" (instance "${instance}")` : `profile "${profile}"`
  const warn = (detail: string, logPath?: string): void => {
    const location = logPath === undefined ? '' : ` (log: ${logPath})`
    stderr(`dsh: warning: automatic plugin installation failed for ${label}: ${detail}${location}\nRetry with: ${manualCommand}\n`)
  }
  try {
    await withFileLock(markerPath(dir), async () => {
      if (readAutoInstallState(dir) !== 'pending') return
      const result = await runner(
        { profile, dir, installAnchor, cwd, home },
        ['add', '--allow-build=protobufjs', ...AUTO_INSTALL_PLUGINS],
        { execution: 'service', outputBytes: 16384, lockWaitMs: 120_000, lookupTimeoutMs: 120_000 },
      )
      if (result.exitCode === 0) {
        markAutoInstallInstalled(dir)
        stderr(`dsh: installed default plugins for profile "${profile}": ${AUTO_INSTALL_PLUGINS.join(', ')}\n`)
        return
      }
      const detail = result.output.trim() || `pnpm exited with code ${result.exitCode}`
      warn(detail, result.logPath)
    }, { waitMs: 120_000 })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    warn(detail)
  }
}
