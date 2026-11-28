import type { Enrollment } from './types'

// Streaks and badges are worked out from data the app already saves (the
// time each lesson was completed), so they need no extra database tables.

const DAY_MS = 86_400_000

// A whole-number "day index" in the phone's own timezone, so a lesson done
// at 11pm and another at 1am count as two different days.
function dayNumber(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
}

export interface StreakInfo {
  current: number
  longest: number
  studiedToday: boolean
  totalDays: number
}

export function computeStreak(enrollments: Enrollment[], now: Date = new Date()): StreakInfo {
  const days = new Set<number>()
  for (const e of enrollments) {
    for (const ts of Object.values(e.lessonCompletedAt || {})) {
      const d = new Date(ts)
      if (!isNaN(d.getTime())) days.add(dayNumber(d))
    }
  }

  const sorted = [...days].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  let prev = -Infinity
  for (const n of sorted) {
    run = n === prev + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = n
  }

  // The streak is still alive if the learner studied today OR yesterday
  // (they still have today to keep it going).
  const today = dayNumber(now)
  const studiedToday = days.has(today)
  let cursor: number | null = studiedToday ? today : days.has(today - 1) ? today - 1 : null
  let current = 0
  while (cursor !== null && days.has(cursor)) {
    current++
    cursor--
  }

  return { current, longest, studiedToday, totalDays: days.size }
}

export type BadgeId =
  | 'first-lesson'
  | 'five-lessons'
  | 'ten-lessons'
  | 'streak-3'
  | 'streak-7'
  | 'quiz-star'
  | 'first-course'

export interface Badge {
  id: BadgeId
  label: string
  description: string
  earned: boolean
}

export function computeBadges(enrollments: Enrollment[], streak: StreakInfo): Badge[] {
  const lessons = enrollments.reduce((sum, e) => sum + e.completedLessonIds.length, 0)
  const perfectQuiz = enrollments.some((e) => Object.values(e.quizScores || {}).some((s) => s >= 100))
  const finishedCourse = enrollments.some((e) => e.completed)

  return [
    { id: 'first-lesson', label: 'First Step', description: 'Complete your first lesson', earned: lessons >= 1 },
    { id: 'five-lessons', label: 'Getting Going', description: 'Complete 5 lessons', earned: lessons >= 5 },
    { id: 'ten-lessons', label: 'Dedicated', description: 'Complete 10 lessons', earned: lessons >= 10 },
    { id: 'streak-3', label: '3-Day Streak', description: 'Study 3 days in a row', earned: streak.longest >= 3 },
    { id: 'streak-7', label: '7-Day Streak', description: 'Study 7 days in a row', earned: streak.longest >= 7 },
    { id: 'quiz-star', label: 'Quiz Star', description: 'Score 100% on a lesson quiz', earned: perfectQuiz },
    { id: 'first-course', label: 'Course Complete', description: 'Finish a whole course', earned: finishedCourse },
  ]
}
