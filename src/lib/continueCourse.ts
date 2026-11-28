import type { Course, Enrollment } from './types'

export interface ContinueCourse {
  courseId: string
  completedLessons: number
  totalLessons: number
  progressPct: number
}

// Local version of the server's get_continue_course() (see
// add-continue-course.sql). Used in demo mode and as a fallback if the
// server can't be reached. Same rule: of the open (not completed) courses,
// pick the one with the highest completed-lessons / total-lessons ratio;
// ties go to the most recently studied.
export function pickContinueCourse(
  enrollments: Enrollment[],
  courses: Course[]
): ContinueCourse | null {
  const lastActivity = (e: Enrollment) =>
    Math.max(
      new Date(e.enrolledAt).getTime() || 0,
      ...Object.values(e.lessonCompletedAt || {}).map((t) => new Date(t).getTime() || 0)
    )

  let best: (ContinueCourse & { ratio: number; activity: number }) | null = null
  for (const e of enrollments) {
    if (e.completed) continue
    const course = courses.find((c) => c.id === e.courseId)
    if (!course) continue
    const total = course.lessons.length
    const done = course.lessons.filter((l) => e.completedLessonIds.includes(l.id)).length
    const ratio = total > 0 ? done / total : 0
    const activity = lastActivity(e)
    if (!best || ratio > best.ratio || (ratio === best.ratio && activity > best.activity)) {
      best = {
        courseId: course.id,
        completedLessons: done,
        totalLessons: total,
        progressPct: Math.round(ratio * 100),
        ratio,
        activity,
      }
    }
  }
  return best
}
