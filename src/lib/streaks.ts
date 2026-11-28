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
  | 'certified'

export interface Badge {
  id: BadgeId
  label: string
  description: string
  earned: boolean
}

// The top badge: earned by having a certificate issued, and it levels up with
// the number of certificates (1 = Certified, 2 = Silver, 3 or more = Gold).
export type CertTier = 0 | 1 | 2 | 3

export function certificateTier(count: number): { tier: CertTier; label: string; hint: string } {
  if (count >= 3) return { tier: 3, label: 'Gold Certified', hint: 'Top level reached. Well done!' }
  if (count === 2) return { tier: 2, label: 'Silver Certified', hint: 'Earn 1 more certificate to reach Gold' }
  if (count === 1) return { tier: 1, label: 'Certified', hint: 'Earn 1 more certificate to reach Silver' }
  return { tier: 0, label: 'Certified', hint: 'Earn your first certificate to unlock this badge' }
}

export function computeBadges(enrollments: Enrollment[], streak: StreakInfo, certificatesIssued = 0): Badge[] {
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
    {
      id: 'certified',
      label: certificateTier(certificatesIssued).label,
      description: certificateTier(certificatesIssued).hint,
      earned: certificatesIssued >= 1,
    },
  ]
}

// How many different courses the learner has an issued certificate for.
export function countIssuedCertificates(certRequests: { courseId: string; status: string }[]): number {
  return new Set(certRequests.filter((r) => r.status === 'issued').map((r) => r.courseId)).size
}

// Ring colour around the learner's photo once they hold a certificate.
export const TIER_RING: Record<CertTier, string> = {
  0: '',
  1: 'ring-orange-400',
  2: 'ring-slate-400',
  3: 'ring-gold',
}

// How many courses a learner can have in progress at the same time.
// Without a certificate: 2. Each certificate level unlocks more.
export function activeCourseLimit(tier: CertTier): number {
  if (tier === 3) return Infinity
  if (tier === 2) return 6
  if (tier === 1) return 4
  return 2
}

export function activeCourseCount(enrollments: { completed: boolean }[]): number {
  return enrollments.filter((e) => !e.completed).length
}

export function describeLimit(limit: number): string {
  return limit === Infinity ? 'Study unlimited courses at once' : `Study up to ${limit} courses at once`
}
