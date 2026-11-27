import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { BookOpen, CheckCircle2, ListChecks, Award } from 'lucide-react'

export default function Dashboard() {
  const { currentUser, enrollments, courses } = useApp()

  const coursesEnrolled = enrollments.length
  const coursesCompleted = enrollments.filter((e) => e.completed).length
  const lessonsCompleted = enrollments.reduce((sum, e) => sum + e.completedLessonIds.length, 0)
  const certificatesCount = enrollments.filter((e) => e.completed).length

  const pctOf = (done: number, total: number) => (total > 0 ? Math.round((done / total) * 100) : 0)

  // "Continue Learning" = the one in-progress course the learner touched most
  // recently, pointing straight at its next unfinished lesson.
  const lastActivity = (e: (typeof enrollments)[number]) =>
    Math.max(
      new Date(e.enrolledAt).getTime() || 0,
      ...Object.values(e.lessonCompletedAt || {}).map((t) => new Date(t).getTime() || 0)
    )
  const inProgress = enrollments
    .filter((e) => !e.completed && courses.some((c) => c.id === e.courseId))
    .sort((a, b) => lastActivity(b) - lastActivity(a))
  const continueItem = inProgress[0]
  const continueCourse = continueItem ? courses.find((c) => c.id === continueItem.courseId) : null
  const nextLessonIndex = continueCourse
    ? continueCourse.lessons.findIndex((l) => !continueItem!.completedLessonIds.includes(l.id))
    : -1
  const nextLesson = continueCourse && nextLessonIndex >= 0 ? continueCourse.lessons[nextLessonIndex] : null
  const continueDone = continueItem?.completedLessonIds.length || 0
  const continueTotal = continueCourse?.lessons.length || 0
  const continueLink = !continueCourse
    ? '/courses'
    : nextLesson
      ? `/courses/${continueCourse.id}/lessons/${nextLesson.id}`
      : `/courses/${continueCourse.id}/final-assessment`

  // "Other Courses" = everything else the learner is enrolled in, so the same
  // course is never shown twice on this screen.
  const otherEnrollments = enrollments.filter((e) => e.courseId !== continueCourse?.id)

  return (
    <div className="pb-24">
      <div className="bg-navy text-white px-5 pt-6 pb-8 rounded-b-3xl">
        <p className="text-gray-300 text-sm">Welcome back,</p>
        <h1 className="text-xl font-bold">{currentUser?.fullName || 'Teacher'}!</h1>
      </div>

      <div className="px-4 -mt-5 grid grid-cols-2 gap-3">
        <StatCard icon={BookOpen} label="Courses Enrolled" value={coursesEnrolled} color="text-brand-green" />
        <StatCard icon={CheckCircle2} label="Courses Completed" value={coursesCompleted} color="text-navy" />
        <StatCard icon={ListChecks} label="Lessons Completed" value={lessonsCompleted} color="text-brand-green" />
        <StatCard icon={Award} label="Certificates" value={certificatesCount} color="text-gold" />
      </div>

      <div className="px-4 mt-6">
        <h2 className="font-semibold text-navy mb-2">Continue Learning</h2>
        {continueCourse ? (
          <Link
            to={continueLink}
            className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100"
          >
            <p className="text-[11px] uppercase tracking-wide text-gray-400">{continueCourse.title}</p>
            <p className="font-semibold text-navy mt-1">
              {nextLesson
                ? `Up next: Lesson ${nextLessonIndex + 1} — ${nextLesson.title}`
                : 'All lessons done — take the final assessment'}
            </p>
            <div className="w-full bg-gray-100 rounded-full h-2 mt-3">
              <div
                className="bg-brand-green h-2 rounded-full"
                style={{ width: `${pctOf(continueDone, continueTotal)}%` }}
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {continueDone} of {continueTotal} lessons completed
            </p>
            <span className="inline-block mt-3 bg-brand-green text-white text-sm font-medium px-4 py-2 rounded-lg">
              {nextLesson ? `Continue Lesson ${nextLessonIndex + 1}` : 'Take Final Assessment'}
            </span>
          </Link>
        ) : (
          <Link
            to="/courses"
            className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-center text-gray-500 text-sm"
          >
            You haven't enrolled in a course yet. Tap to browse courses →
          </Link>
        )}
      </div>

      {otherEnrollments.length > 0 && (
        <div className="px-4 mt-6">
          <h2 className="font-semibold text-navy mb-2">
            {continueCourse ? 'Other Courses' : 'My Courses'}
          </h2>
          <div className="space-y-3">
            {otherEnrollments.map((e) => {
              const c = courses.find((c) => c.id === e.courseId)
              if (!c) return null
              const done = e.completedLessonIds.length
              return (
                <Link
                  key={c.id}
                  to={`/courses/${c.id}`}
                  className="flex items-center justify-between gap-3 bg-white rounded-xl p-3 shadow-sm border border-gray-100"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy truncate">{c.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {done} of {c.lessons.length} lessons
                    </p>
                  </div>
                  {e.completed ? (
                    <span className="text-[11px] font-semibold text-brand-green shrink-0">
                      Completed · {e.finalScore}%
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-navy shrink-0">
                      {pctOf(done, c.lessons.length)}%
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof BookOpen
  label: string
  value: number
  color: string
}) {
  return (
    <div className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100">
      <Icon size={18} className={color} />
      <p className="text-xl font-bold text-navy mt-1">{value}</p>
      <p className="text-[11px] text-gray-500 leading-tight">{label}</p>
    </div>
  )
}
