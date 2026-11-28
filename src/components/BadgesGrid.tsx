import { Footprints, BookOpen, GraduationCap, Flame, Star, Trophy, Medal, Award } from 'lucide-react'
import { useApp } from '../context/AppContext'
import {
  computeStreak,
  computeBadges,
  certificateTier,
  countIssuedCertificates,
  type BadgeId,
  type CertTier,
} from '../lib/streaks'

const ICONS: Record<BadgeId, typeof Star> = {
  'first-lesson': Footprints,
  'five-lessons': BookOpen,
  'ten-lessons': GraduationCap,
  'streak-3': Flame,
  'streak-7': Medal,
  'quiz-star': Star,
  'first-course': Trophy,
  certified: Award,
}

// Colours for the top certificate badge at each level.
const TIER_STYLES: Record<CertTier, { card: string; icon: string }> = {
  0: { card: 'border-gray-100 bg-gray-50', icon: 'bg-gray-200 text-gray-400' },
  1: { card: 'border-orange-300 bg-orange-50', icon: 'bg-orange-400 text-white' },
  2: { card: 'border-slate-300 bg-slate-50', icon: 'bg-slate-400 text-white' },
  3: { card: 'border-gold bg-amber-50', icon: 'bg-gold text-navy' },
}

// Badge shelf for the Profile page: the certificate badge on top, then the
// rest. Earned badges are in colour, the others greyed out.
export default function BadgesGrid() {
  const { enrollments, certRequests } = useApp()
  const streak = computeStreak(enrollments)
  const certCount = countIssuedCertificates(certRequests)
  const badges = computeBadges(enrollments, streak, certCount)
  const earned = badges.filter((b) => b.earned).length
  const cert = certificateTier(certCount)
  const tierStyle = TIER_STYLES[cert.tier]
  const regular = badges.filter((b) => b.id !== 'certified')

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-navy text-sm">Badges</h2>
        <span className="text-xs text-gray-400">
          {earned} of {badges.length} earned
        </span>
      </div>

      <div className={`flex items-center gap-3 rounded-xl border-2 p-3 mb-3 ${tierStyle.card}`}>
        <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${tierStyle.icon}`}>
          <Award size={24} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wide text-gray-400">Highest badge</p>
          <p className={`text-sm font-bold leading-tight ${cert.tier === 0 ? 'text-gray-400' : 'text-navy'}`}>
            {cert.label}
          </p>
          <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
            {certCount > 0 && `${certCount} certificate${certCount === 1 ? '' : 's'} earned. `}
            {cert.hint}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {regular.map((b) => {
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
