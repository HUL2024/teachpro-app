import { Link } from 'react-router-dom'
import { Footprints, BookOpen, GraduationCap, Flame, Star, Trophy, Medal, ArrowRight } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCertificateStatus } from '../lib/useCertificateStatus'
import {
  computeStreak,
  computeBadges,
  activeCourseLimit,
  describeLimit,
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
  certified: Star, // drawn as a medallion below instead
}

// Colours for the certificate medallion and its card at each level.
const MEDAL: Record<CertTier, { from: string; to: string; ribbon: string }> = {
  0: { from: '#e5e7eb', to: '#cbd5e1', ribbon: '#cbd5e1' },
  1: { from: '#eaa862', to: '#b8692a', ribbon: '#9a4f1c' },
  2: { from: '#e2e8f0', to: '#94a3b8', ribbon: '#64748b' },
  3: { from: '#f7d36a', to: '#d4a017', ribbon: '#b45309' },
}
const CARD: Record<CertTier, string> = {
  0: 'border-gray-200 bg-gray-50',
  1: 'border-orange-300 bg-gradient-to-br from-orange-50 to-white',
  2: 'border-slate-300 bg-gradient-to-br from-slate-50 to-white',
  3: 'border-gold bg-gradient-to-br from-amber-50 to-white',
}
const BAR: Record<CertTier, string> = {
  0: 'bg-gray-200',
  1: 'bg-orange-400',
  2: 'bg-slate-400',
  3: 'bg-gold',
}

// A medal with a ribbon: a star in the tier colour, or a padlock while locked.
function CertificateMedal({ tier }: { tier: CertTier }) {
  const c = MEDAL[tier]
  const id = `medal-grad-${tier}`
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = (-90 + i * 36) * (Math.PI / 180)
    const r = i % 2 === 0 ? 14 : 6
    return `${(36 + r * Math.cos(angle)).toFixed(1)},${(34 + r * Math.sin(angle)).toFixed(1)}`
  }).join(' ')

  return (
    <svg width="76" height="92" viewBox="0 0 72 88" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.from} />
          <stop offset="1" stopColor={c.to} />
        </linearGradient>
      </defs>
      <path d="M22 50 L14 84 L26 77 L32 86 L38 54 Z" fill={c.ribbon} />
      <path d="M50 50 L58 84 L46 77 L40 86 L34 54 Z" fill={c.ribbon} opacity="0.85" />
      <circle cx="36" cy="34" r="30" fill={`url(#${id})`} />
      <circle cx="36" cy="34" r="24" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" />
      {tier > 0 ? (
        <polygon points={star} fill="#fff" />
      ) : (
        <g>
          <rect x="27" y="33" width="18" height="14" rx="3" fill="#94a3b8" />
          <path d="M30 33 v-5 a6 6 0 0 1 12 0 v5" fill="none" stroke="#94a3b8" strokeWidth="3" />
        </g>
      )}
      {tier > 0 && (
        <ellipse cx="26" cy="21" rx="14" ry="7" fill="#fff" opacity="0.28" transform="rotate(-30 26 21)" />
      )}
    </svg>
  )
}

// Badge shelf for the Profile page: the certificate medal on top, then the
// rest. Earned badges are in colour, the others greyed out.
export default function BadgesGrid() {
  const { enrollments } = useApp()
  const cert = useCertificateStatus()
  const streak = computeStreak(enrollments)
  const badges = computeBadges(enrollments, streak, cert.count)
  const earned = badges.filter((b) => b.earned).length
  const regular = badges.filter((b) => b.id !== 'certified')
  const nextLimit = cert.tier < 3 ? describeLimit(activeCourseLimit((cert.tier + 1) as CertTier)) : null

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-navy text-sm">Badges</h2>
        <span className="text-xs text-gray-400">
          {earned} of {badges.length} earned
        </span>
      </div>

      <div className={`rounded-2xl border-2 p-4 mb-3 ${CARD[cert.tier]}`}>
        <div className="flex items-center gap-4">
          <CertificateMedal tier={cert.tier} />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wide text-gray-400">Highest badge</p>
            <p className={`text-lg font-bold leading-tight ${cert.tier === 0 ? 'text-gray-400' : 'text-navy'}`}>
              {cert.label}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {cert.count > 0
                ? `${cert.count} certificate${cert.count === 1 ? '' : 's'} earned`
                : 'No certificate yet'}
            </p>
            <div className="flex gap-1.5 mt-2">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={`h-2 flex-1 rounded-full ${cert.tier >= n ? BAR[cert.tier] : 'bg-gray-200'}`}
                />
              ))}
            </div>
            <div className="flex justify-between text-[9px] text-gray-400 mt-0.5">
              <span>Certified</span>
              <span>Silver</span>
              <span>Gold</span>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-black/5 text-[11px] text-gray-600 space-y-1">
          <p>
            <span className="font-semibold text-navy">Your perk:</span> {describeLimit(cert.limit)}
          </p>
          {nextLimit && (
            <p className="text-gray-500">
              {cert.tier === 0 ? 'Unlock' : 'Next level'}: {nextLimit.toLowerCase()}.
            </p>
          )}
        </div>

        {cert.tier < 3 && (
          <Link
            to="/certificates"
            className="mt-3 flex items-center justify-center gap-1.5 bg-navy text-white text-xs font-semibold py-2.5 rounded-lg"
          >
            {cert.tier === 0 ? 'Get your certificate' : 'Earn another certificate'}
            <ArrowRight size={14} />
          </Link>
        )}
      </div>

      <p className="text-[10px] text-gray-400 mb-3 text-center">
        Courses at once: no certificate 2 · Certified 4 · Silver 6 · Gold unlimited
      </p>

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
