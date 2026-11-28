import { DEMO_MODE, supabase } from './supabase'

// Notes & bookmarks. Every change is written to the phone first (so it works
// with no signal) and then sent to Supabase. If the send fails, the note is
// marked "dirty" and retried the next time the app syncs. Each row is tiny,
// and the app syncs only once per app session, which keeps free-plan usage low.

export interface LessonNote {
  lessonId: string
  courseId: string
  note: string
  bookmarked: boolean
  updatedAt: string
}

interface StoredNote extends LessonNote {
  dirty?: boolean
}

export const NOTE_MAX_LENGTH = 2000

const localKey = (uid: string) => `teachpro_notes_${uid}`

function readLocal(uid: string): Record<string, StoredNote> {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) || '{}')
  } catch {
    return {}
  }
}

function writeLocal(uid: string, map: Record<string, StoredNote>) {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(map))
  } catch {
    // Storage full or blocked -- notes simply won't be cached on this phone.
  }
}

function toRow(uid: string, n: LessonNote) {
  return {
    learner_id: uid,
    lesson_id: n.lessonId,
    course_id: n.courseId,
    note: n.note,
    bookmarked: n.bookmarked,
    updated_at: n.updatedAt,
  }
}

let syncing: { uid: string; promise: Promise<void> } | null = null

// Sends any unsent changes, then pulls the learner's notes down once per app
// session. Safe to call from many screens -- it only runs once per learner.
export function syncNotes(uid: string, force = false): Promise<void> {
  if (DEMO_MODE) return Promise.resolve()
  if (!force && syncing && syncing.uid === uid) return syncing.promise
  const promise = (async () => {
    try {
      const local = readLocal(uid)
      const dirty = Object.values(local).filter((n) => n.dirty)
      for (const n of dirty) {
        const { error } = await supabase!
          .from('lesson_notes')
          .upsert(toRow(uid, n), { onConflict: 'learner_id,lesson_id' })
        if (!error) delete n.dirty
      }

      const { data, error } = await supabase!
        .from('lesson_notes')
        .select('lesson_id, course_id, note, bookmarked, updated_at')
        .eq('learner_id', uid)
      if (error || !data) {
        writeLocal(uid, local)
        return
      }

      // Server copy wins, except for changes that still haven't been sent.
      const merged: Record<string, StoredNote> = {}
      for (const row of data as any[]) {
        merged[row.lesson_id] = {
          lessonId: row.lesson_id,
          courseId: row.course_id,
          note: row.note,
          bookmarked: row.bookmarked,
          updatedAt: row.updated_at,
        }
      }
      for (const n of Object.values(local)) {
        if (n.dirty) merged[n.lessonId] = n
      }
      writeLocal(uid, merged)
    } catch {
      // Offline: keep using the copy on this phone.
    }
  })()
  syncing = { uid, promise }
  return promise
}

export function getLocalNote(uid: string, lessonId: string): LessonNote | null {
  return readLocal(uid)[lessonId] || null
}

export async function loadNotes(uid: string): Promise<LessonNote[]> {
  await syncNotes(uid)
  return Object.values(readLocal(uid)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

// Returns 'saved' once the server has it, or 'offline' if it is only on this
// phone for now (it will be sent automatically on the next sync).
export async function saveNote(
  uid: string,
  courseId: string,
  lessonId: string,
  patch: { note: string; bookmarked: boolean }
): Promise<'saved' | 'offline'> {
  const map = readLocal(uid)
  const empty = !patch.note.trim() && !patch.bookmarked
  const updatedAt = new Date().toISOString()

  if (empty) {
    delete map[lessonId]
  } else {
    map[lessonId] = { lessonId, courseId, note: patch.note, bookmarked: patch.bookmarked, updatedAt, dirty: !DEMO_MODE }
  }
  writeLocal(uid, map)
  if (DEMO_MODE) return 'saved'

  try {
    const { error } = empty
      ? await supabase!.from('lesson_notes').delete().eq('learner_id', uid).eq('lesson_id', lessonId)
      : await supabase!
          .from('lesson_notes')
          .upsert(toRow(uid, { lessonId, courseId, ...patch, updatedAt }), { onConflict: 'learner_id,lesson_id' })
    if (error) return 'offline'
    if (!empty) {
      // Clear "dirty" only if nothing newer was typed while this was sending.
      const latest = readLocal(uid)
      if (latest[lessonId] && latest[lessonId].updatedAt === updatedAt) {
        delete latest[lessonId].dirty
        writeLocal(uid, latest)
      }
    }
    return 'saved'
  } catch {
    return 'offline'
  }
}
