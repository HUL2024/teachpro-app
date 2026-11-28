import { Footprints, BookOpen, GraduationCap, Flame, Star, Trophy, Medal } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { computeStreak, computeBadges, type BadgeId } from '../lib/streaks'

const ICONS: Record<BadgeId, typeof Star> = {
  'first-lesson': Footprints,
  'five-lessons': BookOpen,
  'ten-lessons': GraduationCap,
  'streak-3': Flame,
  'streak-7': Medal,
  'quiz-star': Star,
  'first-course': Trophy,
}

// Badge shelf for the Profile page: earned badges in gold, the rest greyed out.
export default function BadgesGrid() {
  const { enrollments } = useApp()
  const streak = computeStreak(enrollments)
  const badges = computeBadges(enrollments, streak)
  const earned = badges.filter((b) => b.earned).length

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-navy text-sm">Badges</h2>
        <span className="text-xs text-gray-400">
          {earned} of {badges.length} earned
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {badges.map((b) => {
          const Icon = ICONS[b.id]
          return (
            <div
              key={b.id}
              className={`flex items-center gap-2 rounded-xl border p-2 ${
                b.earned ? 'border-gold/50 bg-amber-50' : 'border-gray-100 bg-gray-50'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  b.earned ? 'bg-gold text-navy' : 'bg-gray-200 text-gray-400'
                }`}
              >
                <Icon size={16} />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-semibold leading-tight ${b.earned ? 'text-navy' : 'text-gray-400'}`}>
                  {b.label}
                </p>
                <p className="text-[10px] text-gray-400 leading-tight">{b.description}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
