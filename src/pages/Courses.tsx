import { Link } from 'react-router-dom'
import TopBar from '../components/TopBar'
import { stripLessonMarkup } from '../components/LessonContent'
import { useApp } from '../context/AppContext'
import { useCertificateStatus } from '../lib/useCertificateStatus'

export default function Courses() {
  const { enrollments, courses } = useApp()
  const status = useCertificateStatus()

  // Courses the learner is already enrolled in live under My Learning, so
  // this page only offers the ones they haven't started. Order is set by admins.
  const notEnrolled = courses.filter((c) => !enrollments.some((e) => e.courseId === c.id))
  // A course with no final assessment yet is unfinished, so it can't be
  // enrolled in. It still shows (at the bottom) as "Coming soon".
  const available = notEnrolled.filter((c) => c.finalAssessment.length > 0)
  const comingSoon = notEnrolled.filter((c) => c.finalAssessment.length === 0)

  return (
    <div className="pb-24">
      <TopBar title="Courses" />
      <div className="px-4 py-4 space-y-3">
        {status.atLimit && available.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
            You're studying {status.active} course{status.active === 1 ? '' : 's'}, the most you can do at once.
            Finish one, or{' '}
            <Link to="/certificates" className="font-semibold underline">
              {status.tier === 0 ? 'earn a certificate' : 'earn another certificate'}
            </Link>{' '}
            to study more at the same time.
          </div>
        )}
        {courses.length === 0 && (
          <p className="text-sm text-gray-400 text-center mt-10">No courses available yet.</p>
        )}
        {courses.length > 0 && notEnrolled.length === 0 && (
          <p className="text-sm text-gray-400 text-center mt-10">
            You're enrolled in every available course. Find them under My Learning.
          </p>
        )}
        {available.map((c) => {
          return (
            <Link
              key={c.id}
              to={`/courses/${c.id}`}
              className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wide text-brand-green font-semibold">
                    {c.category}
                  </span>
                  <p className="font-semibold text-navy mt-0.5">{c.title}</p>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{stripLessonMarkup(c.description)}</p>
                </div>
                {c.isDemo && (
                  <span className="text-[9px] bg-gold/20 text-gold border border-gold/40 rounded-full px-2 py-0.5 whitespace-nowrap">
                    Demo
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between mt-3">
                <span className="text-xs text-gray-400">{c.lessons.length} lessons · Free</span>
              </div>
            </Link>
          )
        })}

        {comingSoon.map((c) => (
          <div
            key={c.id}
            className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100 opacity-60"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-wide text-gray-400 font-semibold">
                  {c.category}
                </span>
                <p className="font-semibold text-navy mt-0.5">{c.title}</p>
                <p className="text-xs text-gray-500 mt-1 line-clamp-2">{stripLessonMarkup(c.description)}</p>
              </div>
              <span className="text-[10px] bg-gray-100 text-gray-500 border border-gray-200 rounded-full px-2 py-0.5 whitespace-nowrap font-semibold">
                Coming soon
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
