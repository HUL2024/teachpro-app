import { useEffect, useState } from 'react'
import { APP_VERSION, GITHUB_REPO } from '../lib/version'
import { compareVersions } from '../lib/compareVersions'
import { Sparkles } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { isWebBuildOutdated } from '../lib/checkForUpdate'

interface ReleaseInfo {
  version: string
  downloadUrl: string
  notes: string
}

// There's no Play Store to push updates through, so the app checks GitHub's
// public Releases API itself on launch. No login or token needed -- it's a
// public, unauthenticated endpoint. This only works once GITHUB_REPO (in
// src/lib/version.ts) is filled in and at least one release tag (e.g. v1.1)
// has been pushed -- see the README section on cutting a new release.
export default function UpdateChecker() {
  const [release, setRelease] = useState<ReleaseInfo | null>(null)
  const [dismissed, setDismissed] = useState(false)

  // Web app only: a tab that stays open keeps running the code it loaded, even
  // after a newer version is deployed. Check on open and whenever the learner
  // comes back to the tab, and offer a reload when the server has a newer build.
  const [webStale, setWebStale] = useState(false)
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return
    let active = true
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      if ((await isWebBuildOutdated()) && active) setWebStale(true)
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  useEffect(() => {
    // APK updates only make sense inside the installed Android app. On the
    // website, updating just means reloading (handled by the banner above).
    if (!GITHUB_REPO || !Capacitor.isNativePlatform()) return
    let active = true

    fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return
        const latestVersion = String(data.tag_name || '').replace(/^v/i, '')
        if (!latestVersion) return
        if (compareVersions(latestVersion, APP_VERSION) <= 0) return

        const apkAsset = (data.assets || []).find((a: any) => a.name?.endsWith('.apk'))
        if (!apkAsset) return

        setRelease({
          version: latestVersion,
          downloadUrl: apkAsset.browser_download_url,
          notes: data.body || 'Important improvements are available.',
        })
      })
      .catch(() => {
        // Silently ignore -- no internet, rate-limited, or repo not public
        // yet. An update check failing should never block using the app.
      })

    return () => {
      active = false
    }
  }, [])

  if (webStale) {
    return (
      <div className="fixed bottom-20 left-4 right-4 z-50 max-w-md mx-auto bg-navy text-white rounded-xl shadow-xl px-4 py-3 flex items-center gap-3">
        <p className="text-sm flex-1">A new version of TeachPro is available.</p>
        <button
          onClick={() => window.location.reload()}
          className="bg-brand-green text-white text-sm font-semibold px-3 py-1.5 rounded-lg"
        >
          Reload
        </button>
      </div>
    )
  }

  if (!release || dismissed) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 text-center shadow-xl">
        <div className="bg-gold/15 rounded-full w-14 h-14 flex items-center justify-center mx-auto mb-3">
          <Sparkles size={26} className="text-gold" />
        </div>
        <p className="text-xs text-gray-400 mb-1">
          Current version: {APP_VERSION} · Latest version: {release.version}
        </p>
        <h2 className="text-lg font-bold text-navy mb-1">NEW UPDATE AVAILABLE</h2>
        <p className="text-sm text-gray-500 mb-5">{release.notes}</p>
        <a
          href={release.downloadUrl}
          className="block w-full bg-brand-green text-white font-semibold py-3 rounded-lg text-sm"
        >
          UPDATE NOW
        </a>
        <button
          onClick={() => setDismissed(true)}
          className="mt-3 text-xs text-gray-400 font-medium"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
