import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, NotebookPen } from 'lucide-react'
import TopBar from '../components/TopBar'
import { useApp } from '../context/AppContext'
import { loadNotes, type LessonNote } from '../lib/notes'

type Filter = 'all' | 'bookmarks' | 'notes'

export default function Notes() {
  const { currentUser, courses } = useApp()
  const [items, setItems] = useState<LessonNote[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    if (!currentUser) return
    loadNotes(currentUser.id).then((n) => {
      setItems(n)
      setLoading(false)
    })
  }, [currentUser])

  // Match each saved note to its course and lesson, skipping any that were deleted.
  const rows = items
    .map((n) => {
      const course = courses.find((c) => c.id === n.courseId)
      const lesson = course?.lessons.find((l) => l.id === n.lessonId)
      return course && lesson ? { n, course, lesson, index: course.lessons.indexOf(lesson) } : null
    })
    .filter((r): r is NonNullable<typeof r> => !!r)
    .filter((r) =>
      filter === 'bookmarks' ? r.n.bookmarked : filter === 'notes' ? r.n.note.trim().length > 0 : true
    )

  const chip = (value: Filter, label: string) => (
    <button
      onClick={() => setFilter(value)}
      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
        filter === value ? 'bg-navy text-white border-navy' : 'bg-white text-gray-500 border-gray-200'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="pb-24">
      <TopBar title="Notes & Bookmarks" back />
      <div className="px-4 py-4">
        <div className="flex gap-2 mb-4">
          {chip('all', 'All')}
          {chip('bookmarks', 'Bookmarks')}
          {chip('notes', 'Notes')}
        </div>

        {loading && <p className="text-sm text-gray-400 text-center mt-10">Loading…</p>}

        {!loading && rows.length === 0 && (
          <p className="text-sm text-gray-400 text-center mt-10">
            {items.length === 0
              ? 'Nothing saved yet. Open any lesson to write a note or bookmark it.'
              : 'Nothing matches this filter.'}
          </p>
        )}

        <div className="space-y-2">
          {rows.map(({ n, course, lesson, index }) => (
            <Link
              key={n.lessonId}
              to={`/courses/${course.id}/lessons/${lesson.id}`}
              className="block bg-white rounded-xl p-3 shadow-sm border border-gray-100"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wide text-gray-400 truncate">{course.title}</p>
                  <p className="text-sm font-medium text-navy">
                    Lesson {index + 1} — {lesson.title}
                  </p>
                </div>
                {n.bookmarked && <Bookmark size={16} className="text-gold shrink-0" fill="currentColor" />}
              </div>
              {n.note.trim() && (
                <p className="text-xs text-gray-600 mt-2 bg-gray-50 rounded-lg p-2 whitespace-pre-wrap line-clamp-4 flex gap-1.5">
                  <NotebookPen size={12} className="text-gray-400 shrink-0 mt-0.5" />
                  <span>{n.note}</span>
                </p>
              )}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
