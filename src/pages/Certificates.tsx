import { Link, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import TopBar from '../components/TopBar'
import { toDriveDownloadUrl } from '../lib/driveLink'
import { useApp } from '../context/AppContext'
import { DEMO_MODE } from '../lib/supabase'
import { normalizeCertRef, BAD_REF_MESSAGE } from '../lib/certRef'
import { fetchContinueCourse } from '../lib/supabaseApi'
import { pickContinueCourse, type ContinueCourse } from '../lib/continueCourse'
import { ArrowRight, Award, BookOpen, Clock, Download, Eye, Lock, Phone } from 'lucide-react'

export default function Certificates() {
  const location = useLocation()
  const { enrollments, certRequests, requestCertificate, courses, refreshLearner } = useApp()
  const preselectCourseId = (location.state as { courseId?: string } | null)?.courseId

  // Always show current data: re-fetch the learner's enrollments and
  // certificate requests whenever this page opens and whenever they come back
  // to the app, instead of relying on what was loaded at login.
  const refreshRef = useRef(refreshLearner)
  refreshRef.current = refreshLearner
  useEffect(() => {
    refreshRef.current()
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshRef.current()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const [popup, setPopup] = useState('')
  const [showPayFor, setShowPayFor] = useState<string | null>(preselectCourseId || null)
  const [txnRef, setTxnRef] = useState('')
  const [txnError, setTxnError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const completed = enrollments.filter((e) => e.completed)

  // Bottom call to action: the open course with the highest progress, decided
  // by the server (get_continue_course) so it isn't just an app-side check.
  // Falls back to the same rule computed locally in demo mode or if the
  // server call fails.
  const localPick = pickContinueCourse(enrollments, courses)
  const [serverPick, setServerPick] = useState<{ value: ContinueCourse | null } | null>(null)
  useEffect(() => {
    if (DEMO_MODE || completed.length > 0) return
    let cancelled = false
    fetchContinueCourse()
      .then((value) => !cancelled && setServerPick({ value }))
      .catch(() => !cancelled && setServerPick(null))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollments.length, completed.length])
  const cta = DEMO_MODE || !serverPick ? localPick : serverPick.value
  const ctaCourse = cta ? courses.find((c) => c.id === cta.courseId) : undefined
  const ctaEnrollment = cta ? enrollments.find((e) => e.courseId === cta.courseId) : undefined
  const ctaNextIndex =
    ctaCourse && ctaEnrollment
      ? ctaCourse.lessons.findIndex((l) => !ctaEnrollment.completedLessonIds.includes(l.id))
      : -1
  const ctaLink = !ctaCourse
    ? '/courses'
    : ctaNextIndex >= 0
      ? `/courses/${ctaCourse.id}/lessons/${ctaCourse.lessons[ctaNextIndex].id}`
      : `/courses/${ctaCourse.id}/final-assessment`

  function latestRequestFor(courseId: string) {
    const reqs = certRequests.filter((r) => r.courseId === courseId)
    return reqs[reqs.length - 1]
  }

  async function handleRequest(courseId: string) {
    const trimmed = txnRef.trim()
    if (!trimmed) {
      setTxnError('Enter your transaction reference before submitting.')
      return
    }
    if (!normalizeCertRef(trimmed)) {
      setTxnError(BAD_REF_MESSAGE)
      return
    }
    setSubmitting(true)
    const res = await requestCertificate(courseId, trimmed)
    setSubmitting(false)
    if (!res.ok) {
      // Reference problems get a popup; everything else stays inline.
      if (res.code === 'ref_rejected' || res.code === 'ref_used') {
        setPopup(res.error || 'Please check your reference and try again.')
        return
      }
      setTxnError(res.error || 'Could not submit your request.')
      return
    }
    setShowPayFor(null)
    setTxnRef('')
    setTxnError('')
  }

  return (
    <div className="pb-24">
      <TopBar title="Certificates" />
      <div className="px-4 py-4 space-y-3">
        {completed.length === 0 && (
          <div className="flex flex-col min-h-[calc(100dvh-9.5rem)] -my-4 py-4">
            <div className="text-center pt-4">
              <h2 className="text-lg font-bold text-navy">No certificates yet</h2>
              <p className="text-sm text-gray-500 mt-1">
                Complete a course to become eligible for a certificate.
              </p>
            </div>

            {/* Locked certificate preview */}
            <div className="relative mt-6 mx-auto w-full">
              <div className="rounded-2xl bg-white border-2 border-gold/40 shadow-lg p-5 text-center opacity-60 blur-[1.5px] select-none">
                <div className="border border-gold/40 rounded-xl py-6 px-3">
                  <Award size={36} className="text-gold mx-auto" />
                  <p className="text-[10px] tracking-[0.25em] text-gray-400 mt-3">
                    CERTIFICATE OF COMPLETION
                  </p>
                  <p className="text-xs text-gray-400 mt-3">This is to certify that</p>
                  <p className="text-lg font-semibold text-navy mt-1">Your Name Here</p>
                  <div className="h-px bg-gray-200 w-2/3 mx-auto mt-2" />
                  <p className="text-xs text-gray-400 mt-3">has successfully completed</p>
                  <p className="text-sm font-medium text-navy mt-1">Your Course Title</p>
                  <div className="flex justify-between items-end mt-6 px-4">
                    <div className="h-px bg-gray-300 w-16" />
                    <div className="h-8 w-8 rounded-full border-2 border-gold/60" />
                    <div className="h-px bg-gray-300 w-16" />
                  </div>
                </div>
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="bg-navy text-white rounded-full p-4 shadow-xl">
                  <Lock size={26} />
                </div>
                <p className="mt-3 text-xs font-semibold text-navy bg-white/90 rounded-full px-3 py-1 shadow">
                  Locked — finish a course to unlock
                </p>
              </div>
            </div>

            {/* Call to action pinned to the bottom */}
            <div className="mt-auto pt-6">
              {cta && ctaCourse ? (
                <Link
                  to={ctaLink}
                  className="block bg-white border border-gray-100 rounded-2xl p-4 shadow-md active:scale-[0.98] transition-transform"
                >
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">
                    Continue where you left off
                  </p>
                  <p className="font-semibold text-navy mt-1 truncate">{ctaCourse.title}</p>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-3">
                    <div
                      className="bg-brand-green h-2 rounded-full"
                      style={{ width: `${cta.progressPct}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {cta.completedLessons} of {cta.totalLessons} lessons completed
                  </p>
                  <span className="mt-3 w-full bg-brand-green text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2">
                    {ctaNextIndex >= 0 ? `Continue Lesson ${ctaNextIndex + 1}` : 'Take Final Assessment'}
                    <ArrowRight size={16} />
                  </span>
                </Link>
              ) : (
                <Link
                  to="/courses"
                  className="w-full bg-brand-green text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform"
                >
                  <BookOpen size={18} />
                  Browse Courses
                </Link>
              )}
            </div>
          </div>
        )}

        {completed.map((e) => {
          const course = courses.find((c) => c.id === e.courseId)
          if (!course) return null
          const request = latestRequestFor(course.id)
          const status = request?.status || 'not_requested'

          return (
            <div key={course.id} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="bg-gold/15 rounded-xl p-2.5">
                  <Award size={20} className="text-gold" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-navy text-sm truncate">{course.title}</p>
                  <p className="text-xs text-gray-400">Final Score: {e.finalScore}%</p>
                </div>
              </div>

              <div className="mt-3">
                {status === 'rejected' && (
                  <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 text-xs text-red-700 mb-2">
                    Your certificate request could not be approved. Please contact TeachPro Admin
                    on +231 88 852 4563.
                  </div>
                )}
                {(status === 'not_requested' || status === 'rejected') && (
                  <button
                    onClick={() => setShowPayFor(course.id)}
                    className="w-full bg-gold text-navy font-semibold py-2.5 rounded-lg text-sm"
                  >
                    Request Certificate
                  </button>
                )}
                {status === 'pending' && (
                  <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 text-xs text-amber-700">
                    <Clock size={16} />
                    Payment submitted — pending admin confirmation. Your certificate will be
                    sent to you in the app once confirmed.
                  </div>
                )}
                {status === 'issued' && request?.certificateUrl && (
                  <div className="flex gap-2">
                    <a
                      href={request.certificateUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 bg-brand-green text-white font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2"
                    >
                      <Eye size={16} />
                      View
                    </a>
                    <a
                      href={toDriveDownloadUrl(request.certificateUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 bg-navy text-white font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2"
                    >
                      <Download size={16} />
                      Download
                    </a>
                  </div>
                )}
                {status === 'issued' && !request?.certificateUrl && (
                  <p className="text-xs text-gray-400 text-center py-2">
                    Marked issued, but no certificate link was attached yet — check back soon.
                  </p>
                )}
              </div>

              {showPayFor === course.id && (status === 'not_requested' || status === 'rejected') && (
                <div className="mt-3 bg-gray-50 border border-gray-200 rounded-xl p-3">
                  <p className="text-xs font-semibold text-navy mb-1">How to pay</p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Certificates are issued after manual payment confirmation. Send your
                    certificate fee via Mobile Money to the number below, then enter your
                    transaction reference so an admin can confirm it.
                  </p>
                  <div className="flex items-center gap-2 mt-2 text-sm font-medium text-navy">
                    <Phone size={14} />
                    +231 88 852 4563 (TeachPro)
                  </div>
                  <input
                    value={txnRef}
                    onChange={(e) => {
                      setTxnRef(e.target.value)
                      if (txnError) setTxnError('')
                    }}
                    placeholder="Transaction reference"
                    inputMode="numeric"
                    className="input mt-2"
                  />
                  {txnError && <p className="text-xs text-red-600 mt-1">{txnError}</p>}
                  <button
                    onClick={() => handleRequest(course.id)}
                    disabled={!txnRef.trim() || submitting}
                    className="w-full bg-brand-green text-white font-semibold py-2.5 rounded-lg text-sm mt-2 disabled:opacity-40"
                  >
                    {submitting ? 'Submitting…' : "I've Sent Payment — Submit"}
                  </button>
                  <p className="text-[10px] text-gray-400 mt-2">
                    An admin will manually confirm your payment and send your certificate
                    through the app. No online verification is required.
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {popup && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center px-6">
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl">
            <p className="text-sm text-navy font-medium leading-relaxed">{popup}</p>
            <button
              onClick={() => setPopup('')}
              className="w-full bg-navy text-white font-semibold py-2.5 rounded-lg text-sm mt-4"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
