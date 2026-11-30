import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, X } from 'lucide-react'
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
  // Search and category filter. Searching only kicks in once enough has been
  // typed (the threshold is intentionally not shown anywhere in the UI).
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const categories = ['All', ...Array.from(new Set(notEnrolled.map((c) => c.category).filter(Boolean)))]
  const needle = query.trim().toLowerCase()
  const searching = needle.length >= 3
  const matches = (c: (typeof notEnrolled)[number]) => {
    if (category !== 'All' && c.category !== category) return false
    if (!searching) return true
    return (
      c.title.toLowerCase().includes(needle) ||
      c.category.toLowerCase().includes(needle) ||
      stripLessonMarkup(c.description).toLowerCase().includes(needle)
    )
  }
  const filtered = notEnrolled.filter(matches)
  const filtering = searching || category !== 'All'
  const available = filtered.filter((c) => c.finalAssessment.length > 0)
  const comingSoon = filtered.filter((c) => c.finalAssessment.length === 0)

  // When nothing matches, suggest similar courses instead of leaving the page
  // empty: courses sharing the start of any word the learner typed, best match
  // first. If none are similar, suggest every course they can start.
  const noMatch = filtering && notEnrolled.length > 0 && filtered.length === 0
  const startable = notEnrolled.filter((c) => c.finalAssessment.length > 0)
  const queryStems = needle
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .map((w) => w.slice(0, 3))
  const score = (c: (typeof notEnrolled)[number]) => {
    const hay = `${c.title} ${c.category} ${stripLessonMarkup(c.description)}`.toLowerCase()
    return queryStems.filter((stem) => hay.includes(stem)).length
  }
  const scored = startable
    .map((c) => ({ c, n: score(c) }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n)
  const similar = scored.length > 0 ? scored.map((x) => x.c) : startable

  const renderAvailable = (c: (typeof notEnrolled)[number]) => (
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
        {notEnrolled.length > 0 && (
          <div className="space-y-2">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search courses"
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-sm text-navy focus:outline-none focus:border-brand-green"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {categories.length > 2 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`whitespace-nowrap text-xs font-semibold px-3 py-1.5 rounded-full border ${
                      category === cat
                        ? 'bg-brand-green text-white border-brand-green'
                        : 'bg-white text-gray-600 border-gray-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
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
        {noMatch && (
          <>
            <p className="text-sm text-gray-400 text-center mt-6">No courses match your search.</p>
            {similar.length > 0 && (
              <>
                <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold pt-2">
                  Courses similar to your search:
                </p>
                {similar.map(renderAvailable)}
              </>
            )}
          </>
        )}
        {available.map(renderAvailable)}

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
