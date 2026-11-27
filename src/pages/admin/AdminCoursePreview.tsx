import { useParams, Link } from 'react-router-dom'
import { ClipboardList, ChevronRight } from 'lucide-react'
import TopBar from '../../components/TopBar'
import PreviewBanner from '../../components/PreviewBanner'
import { useApp } from '../../context/AppContext'

export default function AdminCoursePreview() {
  const { courseId } = useParams()
  const { courses } = useApp()
  const course = courses.find((c) => c.id === courseId)

  if (!course) return <p className="p-4">Course not found.</p>

  const base = `/admin/preview/${course.id}`

  return (
    <div className="pb-10">
      <TopBar title="Course Preview" />
      <PreviewBanner />
      <div className="px-4 py-4">
        <span className="text-[10px] uppercase tracking-wide text-brand-green font-semibold">
          {course.category}
        </span>
        <h1 className="text-lg font-bold text-navy mt-0.5">{course.title}</h1>
        <p className="text-sm text-gray-600 mt-2">{course.description}</p>

        <h3 className="text-xs font-semibold text-gray-500 mt-5 mb-2">LESSONS</h3>
        {course.lessons.length === 0 && (
          <p className="text-sm text-gray-400">This course has no lessons yet.</p>
        )}
        <div className="space-y-2">
          {course.lessons.map((l, i) => (
            <Link
              key={l.id}
              to={`${base}/lessons/${l.id}`}
              className="flex items-center gap-3 bg-white rounded-xl border border-gray-100 shadow-sm px-3 py-3"
            >
              <span className="w-7 h-7 rounded-full bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-navy truncate">{l.title}</p>
                <p className="text-[11px] text-gray-400">
                  {l.quizzes.length} quiz question{l.quizzes.length === 1 ? '' : 's'}
                </p>
              </div>
              <ChevronRight size={16} className="text-gray-300 shrink-0" />
            </Link>
          ))}
        </div>

        {course.finalAssessment.length > 0 && (
          <Link
            to={`${base}/final-assessment`}
            className="mt-4 w-full bg-navy text-white font-semibold py-3 rounded-lg text-sm flex items-center justify-center gap-2"
          >
            <ClipboardList size={16} />
            Final Assessment ({course.finalAssessment.length} questions)
          </Link>
        )}
      </div>
    </div>
  )
}
