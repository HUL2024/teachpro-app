import { Capacitor } from '@capacitor/core'
import { APP_VERSION, GITHUB_REPO } from './version'
import { compareVersions } from './compareVersions'

// Injected at build time by vite.config.ts (versionFilePlugin). Declared here,
// not in a separate .d.ts, so the build never depends on that extra file.
declare const __BUILD_ID__: string | undefined
const BUILD_ID = typeof __BUILD_ID__ === 'undefined' ? '' : __BUILD_ID__

export type UpdateCheckResult =
  | { status: 'up_to_date'; current: string }
  // Installed Android app: a newer APK is published on GitHub.
  | { status: 'available'; current: string; version: string; downloadUrl: string; notes: string }
  // Web app: a newer build has been deployed; reloading loads it.
  | { status: 'reload' }
  // Web app: the Android app is available to download.
  | { status: 'download'; downloadUrl: string; version?: string }
  | { status: 'error'; message: string }

// Web app: asks the server which build is live and compares it with the build
// this tab is running. Returns null when it can't tell (offline, local dev
// where /version.json doesn't exist, ...) so callers never show a false alarm.
export async function isWebBuildOutdated(): Promise<boolean | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.build || !BUILD_ID) return null
    return String(data.build) !== BUILD_ID
  } catch {
    return null
  }
}

async function checkGithubRelease(): Promise<UpdateCheckResult> {
  if (!GITHUB_REPO) return { status: 'error', message: 'Updates are not set up yet.' }
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
    // 404 = no release has been published yet (or the repo is private):
    // nothing newer exists as far as the app can tell.
    if (res.status === 404) return { status: 'up_to_date', current: APP_VERSION }
    if (res.status === 403 || res.status === 429) {
      return { status: 'error', message: 'Too many update checks right now. Try again in a few minutes.' }
    }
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

// Manual "Check for Updates". The installed Android app can only update by
// installing a new APK (GitHub release); the web app updates by reloading
// onto the latest deployment.
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  if (Capacitor.isNativePlatform()) return checkGithubRelease()
  const outdated = await isWebBuildOutdated()
  if (outdated) return { status: 'reload' }
  // The web app has no version number of its own to show.
  return { status: 'up_to_date', current: '' }
}

// The website's download button goes through this Vercel function (see
// api/download.js), which counts the download and then redirects to the APK.
const DOWNLOAD_ENDPOINT = '/api/download'

// Web app: lets people who don't have the Android app get it. The website
// updates itself, so this is what its menu button is for. Uses the newest
// release's version number; the download itself always goes through
// DOWNLOAD_ENDPOINT so it is counted, even if GitHub's API can't be read.
export async function getApkDownload(): Promise<UpdateCheckResult> {
  if (!GITHUB_REPO) return { status: 'error', message: 'Downloads are not set up yet.' }
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
    if (res.ok) {
      const data = await res.json()
      const apk = (data.assets || []).find((a: { name?: string }) => a.name?.endsWith('.apk'))
      if (apk) {
        return {
          status: 'download',
          downloadUrl: DOWNLOAD_ENDPOINT,
          version: String(data.tag_name || '').replace(/^v/i, '') || undefined,
        }
      }
      return { status: 'error', message: 'The Android app has not been published yet. Check back soon.' }
    }
    if (res.status === 404) {
      return { status: 'error', message: 'The Android app has not been published yet. Check back soon.' }
    }
    return { status: 'download', downloadUrl: DOWNLOAD_ENDPOINT }
  } catch {
    return { status: 'error', message: 'No internet connection. Check your network and try again.' }
  }
}
