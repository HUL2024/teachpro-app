import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { BookOpen, CheckCircle2, ListChecks, Award } from 'lucide-react'
import AccountNotice from '../components/AccountNotice'
import StreakCard from '../components/StreakCard'
import AppRatingPrompt from '../components/AppRatingPrompt'
import Avatar from '../components/Avatar'
import { useCertificateStatus } from '../lib/useCertificateStatus'

export default function Dashboard() {
  const { currentUser, enrollments, courses } = useApp()
  const cert = useCertificateStatus()

  const coursesEnrolled = enrollments.length
  const coursesCompleted = enrollments.filter((e) => e.completed).length
  const lessonsCompleted = enrollments.reduce((sum, e) => sum + e.completedLessonIds.length, 0)
  const certificatesCount = enrollments.filter((e) => e.completed).length


  const pctOf = (done: number, total: number) => (total > 0 ? Math.round((done / total) * 100) : 0)

  // "Continue Learning" = the 3 in-progress courses the learner studied most
  // recently, most recent first. Each card points at that course's next lesson.
  const lastActivity = (e: (typeof enrollments)[number]) =>
    Math.max(
      new Date(e.enrolledAt).getTime() || 0,
      ...Object.values(e.lessonCompletedAt || {}).map((t) => new Date(t).getTime() || 0)
    )
  const recentCourses = enrollments
    .filter((e) => !e.completed)
    .sort((a, b) => lastActivity(b) - lastActivity(a))
    .map((e) => ({ enrollment: e, course: courses.find((c) => c.id === e.courseId) }))
    .filter((x): x is { enrollment: (typeof enrollments)[number]; course: (typeof courses)[number] } => !!x.course)
    .slice(0, 3)


  return (
    <div className="pb-24">
      <div className="bg-navy text-white px-5 pt-5 pb-8 rounded-b-3xl">
        <div className="flex items-center gap-4">
          <Link to="/profile" aria-label="Open your profile" className="shrink-0">
            <Avatar size={64} tierRing className="ring-2 ring-white/40" />
          </Link>
          <div className="min-w-0">
            <p className="text-gray-300 text-sm">Welcome back,</p>
            <h1 className="text-xl font-bold leading-tight break-words">
              {currentUser?.fullName || 'Teacher'}!
            </h1>
            {cert.tier > 0 && (
              <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-semibold bg-white/15 rounded-full px-2 py-0.5">
                <Award
                  size={12}
                  className={cert.tier === 1 ? 'text-orange-300' : cert.tier === 2 ? 'text-slate-200' : 'text-gold'}
                />
                {cert.label}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 -mt-5 grid grid-cols-2 gap-3">
        <StatCard icon={BookOpen} label="Courses Enrolled" value={coursesEnrolled} color="text-brand-green" />
        <StatCard icon={CheckCircle2} label="Courses Completed" value={coursesCompleted} color="text-navy" />
        <StatCard icon={ListChecks} label="Lessons Completed" value={lessonsCompleted} color="text-brand-green" />
        <StatCard icon={Award} label="Certificates" value={certificatesCount} color="text-gold" />
      </div>

      <AccountNotice />

      <div className="px-4 mt-4">
        <StreakCard />
      </div>

      <AppRatingPrompt />

      <div className="px-4 mt-6">
        <h2 className="font-semibold text-navy mb-2">Continue Learning</h2>
        {recentCourses.length > 0 ? (
          <div className="space-y-3">
            {recentCourses.map(({ enrollment, course }) => {
              const nextIndex = course.lessons.findIndex((l) => !enrollment.completedLessonIds.includes(l.id))
              const next = nextIndex >= 0 ? course.lessons[nextIndex] : null
              const done = enrollment.completedLessonIds.length
              const total = course.lessons.length
              const link = next
                ? `/courses/${course.id}/lessons/${next.id}`
                : `/courses/${course.id}/final-assessment`
              return (
                <Link
                  key={course.id}
                  to={link}
                  className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100"
                >
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">{course.title}</p>
                  <p className="font-semibold text-navy mt-1">
                    {next
                      ? `Up next: Lesson ${nextIndex + 1} — ${next.title}`
                      : 'All lessons done — take the final assessment'}
                  </p>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-3">
                    <div
                      className="bg-brand-green h-2 rounded-full"
                      style={{ width: `${pctOf(done, total)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {done} of {total} lessons completed
                  </p>
                  <span className="inline-block mt-3 bg-brand-green text-white text-sm font-medium px-4 py-2 rounded-lg">
                    {next ? `Continue Lesson ${nextIndex + 1}` : 'Take Final Assessment'}
                  </span>
                </Link>
              )
            })}
          </div>
        ) : (
          <Link
            to="/courses"
            className="block bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-center text-gray-500 text-sm"
          >
            {enrollments.length === 0
              ? "You haven't enrolled in a course yet. Tap to browse courses →"
              : 'No courses in progress. Tap to browse more courses →'}
          </Link>
        )}
      </div>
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
