import { Link } from 'react-router-dom'
import { Flame, ChevronRight } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { computeStreak, computeBadges, countIssuedCertificates } from '../lib/streaks'

// Home-screen summary of the learner's study streak and badge progress.
export default function StreakCard() {
  const { enrollments, certRequests } = useApp()
  const streak = computeStreak(enrollments)
  const badges = computeBadges(enrollments, streak, countIssuedCertificates(certRequests))
  const earned = badges.filter((b) => b.earned).length
  const active = streak.current > 0

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center gap-3">
      <div
        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
          active ? 'bg-orange-100' : 'bg-gray-100'
        }`}
      >
        <Flame size={22} className={active ? 'text-orange-500' : 'text-gray-300'} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-navy text-sm">
          {active ? `${streak.current}-day streak` : 'Start your streak'}
        </p>
        <p className="text-xs text-gray-500">
          {streak.studiedToday
            ? "You've studied today. Great work!"
            : active
              ? 'Complete a lesson today to keep it going.'
              : 'Complete a lesson today to begin.'}
          {streak.longest > 1 && ` Best: ${streak.longest} days.`}
        </p>
      </div>
      <Link to="/profile" className="text-[11px] font-semibold text-navy flex items-center shrink-0">
        {earned}/{badges.length} badges
        <ChevronRight size={14} className="text-gray-400" />
      </Link>
    </div>
  )
}
