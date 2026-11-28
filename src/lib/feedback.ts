import { DEMO_MODE, supabase } from './supabase'

// Course ratings (1-5 stars) with an optional short comment. One row per
// learner per course; rating again simply updates it.

export interface CourseFeedback {
  courseId: string
  rating: number
  comment: string
  updatedAt: string
}

export const COMMENT_MAX_LENGTH = 500

const localKey = (uid: string) => `teachpro_feedback_${uid}`

function readLocal(uid: string): Record<string, CourseFeedback> {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) || '{}')
  } catch {
    return {}
  }
}

export async function loadMyFeedback(uid: string): Promise<Record<string, CourseFeedback>> {
  if (DEMO_MODE) return readLocal(uid)
  const { data, error } = await supabase!
    .from('course_feedback')
    .select('course_id, rating, comment, updated_at')
    .eq('learner_id', uid)
  if (error || !data) return {}
  const out: Record<string, CourseFeedback> = {}
  for (const r of data as any[]) {
    out[r.course_id] = { courseId: r.course_id, rating: r.rating, comment: r.comment, updatedAt: r.updated_at }
  }
  return out
}

export async function saveFeedback(
  uid: string,
  courseId: string,
  rating: number,
  comment: string
): Promise<{ ok: boolean; error?: string }> {
  if (rating < 1 || rating > 5) return { ok: false, error: 'Please choose a star rating first.' }
  const trimmed = comment.trim().slice(0, COMMENT_MAX_LENGTH)
  const updatedAt = new Date().toISOString()

  if (DEMO_MODE) {
    const map = readLocal(uid)
    map[courseId] = { courseId, rating, comment: trimmed, updatedAt }
    localStorage.setItem(localKey(uid), JSON.stringify(map))
    return { ok: true }
  }

  try {
    const { error } = await supabase!
      .from('course_feedback')
      .upsert(
        { learner_id: uid, course_id: courseId, rating, comment: trimmed, updated_at: updatedAt },
        { onConflict: 'learner_id,course_id' }
      )
    if (error) return { ok: false, error: 'Could not save your feedback. Check your connection and try again.' }
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not save your feedback. Check your connection and try again.' }
  }
}

export interface AdminFeedbackRow {
  learnerId: string
  courseId: string
  rating: number
  comment: string
  updatedAt: string
}

// Latest 300 ratings only, so the admin screen stays light on the free plan.
export async function fetchAllFeedbackAdmin(): Promise<AdminFeedbackRow[]> {
  const { data, error } = await supabase!
    .from('course_feedback')
    .select('learner_id, course_id, rating, comment, updated_at')
    .order('updated_at', { ascending: false })
    .limit(300)
  if (error || !data) return []
  return (data as any[]).map((r) => ({
    learnerId: r.learner_id,
    courseId: r.course_id,
    rating: r.rating,
    comment: r.comment,
    updatedAt: r.updated_at,
  }))
}
