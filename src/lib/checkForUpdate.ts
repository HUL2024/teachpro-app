import { APP_VERSION, GITHUB_REPO } from './version'
import { compareVersions } from './compareVersions'

export type UpdateCheckResult =
  | { status: 'up_to_date'; current: string }
  | { status: 'available'; current: string; version: string; downloadUrl: string; notes: string }
  | { status: 'error'; message: string }

// Manual "Check for Updates" -- same source as the launch-time UpdateChecker
// (the repo's latest public GitHub release), but reports every outcome so the
// learner gets an answer even when they're already up to date or offline.
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  if (!GITHUB_REPO) return { status: 'error', message: 'Updates are not set up yet.' }
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
    if (!res.ok) return { status: 'error', message: 'Could not reach the update server. Try again later.' }
    const data = await res.json()
    const latest = String(data.tag_name || '').replace(/^v/i, '')
    if (!latest || compareVersions(latest, APP_VERSION) <= 0) {
      return { status: 'up_to_date', current: APP_VERSION }
    }
    const apk = (data.assets || []).find((a: { name?: string }) => a.name?.endsWith('.apk'))
    if (!apk) return { status: 'up_to_date', current: APP_VERSION }
    return {
      status: 'available',
      current: APP_VERSION,
      version: latest,
      downloadUrl: apk.browser_download_url,
      notes: data.body || 'Important improvements are available.',
    }
  } catch {
    return { status: 'error', message: 'No internet connection. Check your network and try again.' }
  }
}
