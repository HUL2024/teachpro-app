import { Capacitor } from '@capacitor/core'
import { DEMO_MODE, supabase } from './supabase'
import { APP_VERSION } from './version'

// App-level analytics (installs and active users). Needs add-app-analytics.sql;
// until that has been run, every call here fails quietly and the app is
// unaffected.

const DEVICE_KEY = 'teachpro_device_id'
const PING_KEY = 'teachpro_last_open_ping'

// A random ID that stays on this phone/browser until the app's data is
// cleared or the app is uninstalled. It holds no personal information.
function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return ''
  }
}

// Called after a learner signs in. Records this device and refreshes its
// "last seen" time, at most once a day per learner and app version, so it
// costs the database almost nothing.
export async function recordAppOpen(learnerId: string): Promise<void> {
  if (DEMO_MODE || !learnerId) return
  try {
    const deviceId = getDeviceId()
    if (!deviceId) return
    const today = new Date().toISOString().slice(0, 10)
    const stamp = `${learnerId}|${today}|${APP_VERSION}`
    if (localStorage.getItem(PING_KEY) === stamp) return

    const { error } = await supabase!.rpc('record_app_open', {
      p_device_id: deviceId,
      p_platform: Capacitor.isNativePlatform() ? 'android' : 'web',
      p_version: APP_VERSION,
    })
    if (!error) localStorage.setItem(PING_KEY, stamp)
  } catch {
    // Analytics must never get in the way of using the app.
  }
}

export interface AppStats {
  downloadsTotal: number
  downloads30d: number
  installsAndroid: number
  installsWeb: number
  active7d: number
  active30d: number
  notReturned: number
  ratingCount: number
  ratingAvg: number
  ratingBreakdown: Record<1 | 2 | 3 | 4 | 5, number>
  versions: { version: string; count: number }[]
}

// Admin only. Returns null when the SQL hasn't been run yet (or on error).
export async function fetchAppStats(): Promise<AppStats | null> {
  if (DEMO_MODE) return null
  try {
    const { data, error } = await supabase!.rpc('admin_app_stats')
    if (error || !data) return null
    const d = data as any
    const b = d.rating_breakdown || {}
    return {
      downloadsTotal: Number(d.downloads_total) || 0,
      downloads30d: Number(d.downloads_30d) || 0,
      installsAndroid: Number(d.installs_android) || 0,
      installsWeb: Number(d.installs_web) || 0,
      active7d: Number(d.active_7d) || 0,
      active30d: Number(d.active_30d) || 0,
      notReturned: Number(d.not_returned) || 0,
      ratingCount: Number(d.rating_count) || 0,
      ratingAvg: Number(d.rating_avg) || 0,
      ratingBreakdown: {
        1: Number(b['1']) || 0,
        2: Number(b['2']) || 0,
        3: Number(b['3']) || 0,
        4: Number(b['4']) || 0,
        5: Number(b['5']) || 0,
      },
      versions: ((d.versions as any[]) || []).map((v) => ({
        version: String(v.version || ''),
        count: Number(v.count) || 0,
      })),
    }
  } catch {
    return null
  }
}
