import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { loadMyFeedback, saveFeedback, COMMENT_MAX_LENGTH } from '../lib/feedback'

// "Rate this course" card on the course page, for enrolled learners.
export default function RateCourse({ courseId }: { courseId: string }) {
  const { currentUser } = useApp()
  const uid = currentUser?.id
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [hadFeedback, setHadFeedback] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    loadMyFeedback(uid).then((all) => {
      if (cancelled) return
      const mine = all[courseId]
      setRating(mine?.rating || 0)
      setComment(mine?.comment || '')
      setHadFeedback(!!mine)
    })
    return () => {
      cancelled = true
    }
  }, [uid, courseId])

  if (!uid) return null

  async function handleSubmit() {
    setSaving(true)
    setMessage(null)
    const res = await saveFeedback(uid!, courseId, rating, comment)
    setSaving(false)
    if (res.ok) {
      setHadFeedback(true)
      setMessage({ ok: true, text: 'Thank you for your feedback!' })
    } else {
      setMessage({ ok: false, text: res.error || 'Could not save your feedback.' })
    }
  }

  return (
    <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <h2 className="font-semibold text-navy text-sm">
        {hadFeedback ? 'Your rating of this course' : 'How is this course going?'}
      </h2>
      <p className="text-xs text-gray-500 mt-0.5">Your feedback helps us improve TeachPro.</p>

      <div className="flex gap-1 mt-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setRating(n)} aria-label={`${n} star${n === 1 ? '' : 's'}`} className="p-0.5">
            <Star
              size={28}
              className={n <= rating ? 'text-gold' : 'text-gray-300'}
              fill={n <= rating ? 'currentColor' : 'none'}
            />
          </button>
        ))}
      </div>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={COMMENT_MAX_LENGTH}
        rows={3}
        placeholder="Anything you'd like to tell us? (optional)"
        className="input mt-3"
      />

      <button
        onClick={handleSubmit}
        disabled={saving || rating === 0}
        className="mt-3 w-full bg-navy text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-40"
      >
        {saving ? 'Saving…' : hadFeedback ? 'Update Feedback' : 'Submit Feedback'}
      </button>
      {message && (
        <p className={`text-xs mt-2 text-center ${message.ok ? 'text-brand-green' : 'text-red-500'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
