import { useEffect, useState } from 'react'
import { fetchAppStats, type AppStats } from '../../lib/appAnalytics'
import { fetchRecentAppRatingsAdmin, type AdminAppRatingRow } from '../../lib/appRating'

// "App Overview" section at the top of Admin > Analytics: downloads, installs,
// active users and the overall app rating (course ratings stay further down).
export default function AppInsights() {
  // undefined = still loading, null = not available (SQL not run yet)
  const [stats, setStats] = useState<AppStats | null | undefined>(undefined)
  const [comments, setComments] = useState<AdminAppRatingRow[]>([])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchAppStats(), fetchRecentAppRatingsAdmin()]).then(([s, c]) => {
      if (cancelled) return
      setStats(s)
      setComments(c)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (stats === undefined) return <p className="text-sm text-gray-400 text-center">Loading app overview…</p>

  if (stats === null) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        <h3 className="text-sm font-semibold text-navy">App Overview</h3>
        <p className="text-xs text-gray-500 mt-1">
          App analytics aren't set up yet. Run <span className="font-mono">add-app-analytics.sql</span> once in the
          Supabase SQL Editor, then reload this page.
        </p>
      </div>
    )
  }

  const maxBar = Math.max(1, ...Object.values(stats.ratingBreakdown))

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-navy -mb-1">App Overview</h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Box label="Downloads" value={String(stats.downloadsTotal)} />
        <Box label="Downloads (30 days)" value={String(stats.downloads30d)} />
        <Box label="Android Installs" value={String(stats.installsAndroid)} />
        <Box label="Website Users" value={String(stats.installsWeb)} />
        <Box label="Active Learners (7 days)" value={String(stats.active7d)} />
        <Box label="Active Learners (30 days)" value={String(stats.active30d)} />
        <Box label="Opened Once, Never Back" value={String(stats.notReturned)} />
        <Box
          label={`App Rating${stats.ratingCount ? ` (${stats.ratingCount})` : ''}`}
          value={stats.ratingCount ? `★ ${stats.ratingAvg.toFixed(1)}` : '—'}
        />
      </div>

      <p className="text-[11px] text-gray-400">
        Downloads count taps on the website's download button. Installs and Website Users count devices (the app and
        the website on the same phone are separate devices). Active Learners counts each person once.
      </p>

      <div>
        <h3 className="text-sm font-semibold text-navy mb-2">App Rating Breakdown</h3>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2">
          {([5, 4, 3, 2, 1] as const).map((n) => {
            const count = stats.ratingBreakdown[n]
            return (
              <div key={n} className="flex items-center gap-2 text-xs">
                <span className="w-6 text-gold font-semibold shrink-0">{n} ★</span>
                <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-gold rounded-full" style={{ width: `${(count / maxBar) * 100}%` }} />
                </div>
                <span className="w-8 text-right text-gray-500 shrink-0">{count}</span>
              </div>
            )
          })}
          {stats.ratingCount === 0 && (
            <p className="text-sm text-gray-400 text-center pt-1">No app ratings yet.</p>
          )}
        </div>
      </div>

      {stats.versions.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-navy mb-2">Android App Versions</h3>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
            {stats.versions.map((v) => (
              <div key={v.version || 'unknown'} className="flex items-center justify-between px-4 py-2.5">
                <p className="text-sm text-navy">{v.version || 'Unknown'}</p>
                <p className="text-xs text-gray-500">
                  {v.count} device{v.count === 1 ? '' : 's'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-navy mb-2">Recent App Comments</h3>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          {comments.map((c) => (
            <div key={c.learnerId} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-navy">{c.learnerName}</p>
                <p className="text-xs text-gold shrink-0">
                  {'★'.repeat(c.rating)}
                  <span className="text-gray-300">{'★'.repeat(5 - c.rating)}</span>
                </p>
              </div>
              <p className="text-sm text-gray-700 mt-1 whitespace-pre-wrap">{c.comment}</p>
            </div>
          ))}
          {comments.length === 0 && <p className="text-sm text-gray-400 text-center py-6">No comments yet.</p>}
        </div>
      </div>
    </div>
  )
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm text-center">
      <p className="text-2xl font-bold text-navy">{value}</p>
      <p className="text-xs text-gray-500 mt-0.5">{label}</p>
    </div>
  )
}
