import { DEMO_MODE, supabase } from './supabase'

// Overall app rating (1-5 stars) with an optional short comment -- separate
// from the per-course ratings in feedback.ts. One row per learner; rating
// again simply updates it. Needs add-app-analytics.sql.

export interface AppRatingValue {
  rating: number
  comment: string
  updatedAt: string
}

export const APP_COMMENT_MAX_LENGTH = 500

const localKey = (uid: string) => `teachpro_app_rating_${uid}`
const snoozeKey = (uid: string) => `teachpro_app_rating_snooze_${uid}`

export async function loadMyAppRating(uid: string): Promise<AppRatingValue | null> {
  if (DEMO_MODE) {
    try {
      return JSON.parse(localStorage.getItem(localKey(uid)) || 'null')
    } catch {
      return null
    }
  }
  const { data, error } = await supabase!
    .from('app_ratings')
    .select('rating, comment, updated_at')
    .eq('learner_id', uid)
    .maybeSingle()
  if (error || !data) return null
  return { rating: data.rating, comment: data.comment, updatedAt: data.updated_at }
}

export async function saveAppRating(
  uid: string,
  rating: number,
  comment: string
): Promise<{ ok: boolean; error?: string }> {
  if (rating < 1 || rating > 5) return { ok: false, error: 'Please choose a star rating first.' }
  const trimmed = comment.trim().slice(0, APP_COMMENT_MAX_LENGTH)
  const updatedAt = new Date().toISOString()

  if (DEMO_MODE) {
    localStorage.setItem(localKey(uid), JSON.stringify({ rating, comment: trimmed, updatedAt }))
    return { ok: true }
  }

  try {
    const { error } = await supabase!
      .from('app_ratings')
      .upsert(
        { learner_id: uid, rating, comment: trimmed, updated_at: updatedAt },
        { onConflict: 'learner_id' }
      )
    if (error) return { ok: false, error: 'Could not save your rating. Check your connection and try again.' }
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not save your rating. Check your connection and try again.' }
  }
}

// "Maybe later" on the home-screen prompt hides it for a while.
export function isAppRatingSnoozed(uid: string): boolean {
  try {
    return Number(localStorage.getItem(snoozeKey(uid)) || 0) > Date.now()
  } catch {
    return false
  }
}

export function snoozeAppRatingPrompt(uid: string, days = 14) {
  try {
    localStorage.setItem(snoozeKey(uid), String(Date.now() + days * 24 * 60 * 60 * 1000))
  } catch {
    // ignore
  }
}

export interface AdminAppRatingRow {
  learnerId: string
  learnerName: string
  rating: number
  comment: string
  updatedAt: string
}

// Latest 20 comments only, so the admin screen stays light on the free plan.
export async function fetchRecentAppRatingsAdmin(): Promise<AdminAppRatingRow[]> {
  if (DEMO_MODE) return []
  const { data, error } = await supabase!
    .from('app_ratings')
    .select('learner_id, rating, comment, updated_at, learners(full_name)')
    .neq('comment', '')
    .order('updated_at', { ascending: false })
    .limit(20)
  if (error || !data) return []
  return (data as any[]).map((r) => ({
    learnerId: r.learner_id,
    learnerName: r.learners?.full_name || 'Learner',
    rating: r.rating,
    comment: r.comment,
    updatedAt: r.updated_at,
  }))
}
