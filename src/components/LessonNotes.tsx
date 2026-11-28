import { useEffect, useRef, useState } from 'react'
import { Bookmark, BookmarkCheck, NotebookPen } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getLocalNote, saveNote, syncNotes, NOTE_MAX_LENGTH } from '../lib/notes'

type Status = 'idle' | 'saving' | 'saved' | 'offline'

// "My Notes" card at the bottom of a lesson: a private note plus a bookmark
// toggle. Saves automatically a moment after typing stops, and again when the
// learner leaves the lesson.
export default function LessonNotes({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { currentUser } = useApp()
  const uid = currentUser?.id
  const [note, setNote] = useState('')
  const [bookmarked, setBookmarked] = useState(false)
  const [status, setStatus] = useState<Status>('idle')

  // Always-current copy of what's on screen, so saving on leave isn't stale.
  const latest = useRef({ note: '', bookmarked: false, pending: false })

  function persist() {
    if (!uid || !latest.current.pending) return
    latest.current.pending = false
    setStatus('saving')
    saveNote(uid, courseId, lessonId, {
      note: latest.current.note,
      bookmarked: latest.current.bookmarked,
    }).then(setStatus)
  }

  // Load: show the copy on this phone straight away, then refresh from the
  // server once (unless the learner has already started typing).
  useEffect(() => {
    if (!uid) return
    latest.current = { note: '', bookmarked: false, pending: false }
    const local = getLocalNote(uid, lessonId)
    setNote(local?.note || '')
    setBookmarked(local?.bookmarked || false)
    setStatus('idle')
    let cancelled = false
    syncNotes(uid).then(() => {
      if (cancelled || latest.current.pending) return
      const fresh = getLocalNote(uid, lessonId)
      setNote(fresh?.note || '')
      setBookmarked(fresh?.bookmarked || false)
      latest.current.note = fresh?.note || ''
      latest.current.bookmarked = fresh?.bookmarked || false
    })
    return () => {
      cancelled = true
      persist() // save anything unsaved when leaving this lesson
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, courseId, lessonId])

  // Autosave about a second after the learner stops typing.
  useEffect(() => {
    if (!latest.current.pending) return
    const t = setTimeout(persist, 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note])

  if (!uid) return null

  function handleChange(value: string) {
    setNote(value)
    latest.current.note = value
    latest.current.pending = true
    setStatus('idle')
  }

  function toggleBookmark() {
    const next = !bookmarked
    setBookmarked(next)
    latest.current.bookmarked = next
    latest.current.note = note
    latest.current.pending = true
    persist()
  }

  return (
    <div className="mt-5 bg-white border border-gray-100 rounded-2xl shadow-sm p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-navy flex items-center gap-1.5">
          <NotebookPen size={15} className="text-gray-400" />
          My Notes
        </h3>
        <button
          onClick={toggleBookmark}
          className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${
            bookmarked ? 'bg-gold/20 border-gold text-navy' : 'border-gray-200 text-gray-500'
          }`}
        >
          {bookmarked ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
          {bookmarked ? 'Bookmarked' : 'Bookmark'}
        </button>
      </div>
      <textarea
        value={note}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={persist}
        maxLength={NOTE_MAX_LENGTH}
        rows={4}
        placeholder="Write your own notes for this lesson. Only you can see them."
        className="input"
      />
      <p className="text-[11px] text-gray-400 mt-1 h-4">
        {status === 'saving' && 'Saving…'}
        {status === 'saved' && 'Saved ✓'}
        {status === 'offline' && 'Saved on this phone. It will sync when you are back online.'}
      </p>
    </div>
  )
}
