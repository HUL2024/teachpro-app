import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import {
  loadMyAppRating,
  saveAppRating,
  snoozeAppRatingPrompt,
  APP_COMMENT_MAX_LENGTH,
} from '../lib/appRating'

// "Rate TeachPro" card for the whole app (the per-course card is RateCourse).
// Used on the Profile page, and as a dismissible prompt on Home (prompt mode).
export default function AppRating({ prompt = false, onDone }: { prompt?: boolean; onDone?: () => void }) {
  const { currentUser } = useApp()
  const uid = currentUser?.id
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [hadRating, setHadRating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    loadMyAppRating(uid).then((mine) => {
      if (cancelled || !mine) return
      setRating(mine.rating)
      setComment(mine.comment)
      setHadRating(true)
    })
    return () => {
      cancelled = true
    }
  }, [uid])

  if (!uid) return null

  async function handleSubmit() {
    setSaving(true)
    setMessage(null)
    const res = await saveAppRating(uid!, rating, comment)
    setSaving(false)
    if (res.ok) {
      setHadRating(true)
      setMessage({ ok: true, text: 'Thank you for rating TeachPro!' })
      if (prompt && onDone) setTimeout(onDone, 1800)
    } else {
      setMessage({ ok: false, text: res.error || 'Could not save your rating.' })
    }
  }

  function handleLater() {
    snoozeAppRatingPrompt(uid!)
    onDone?.()
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <h2 className="font-semibold text-navy text-sm">
        {hadRating ? 'Your rating of TeachPro' : prompt ? 'Enjoying TeachPro?' : 'Rate TeachPro'}
      </h2>
      <p className="text-xs text-gray-500 mt-0.5">
        {prompt
          ? 'You finished a course. How would you rate the app?'
          : 'How would you rate the app as a whole? Your feedback helps us improve.'}
      </p>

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
        maxLength={APP_COMMENT_MAX_LENGTH}
        rows={3}
        placeholder="Anything you'd like to tell us about the app? (optional)"
        className="input mt-3"
      />

      <button
        onClick={handleSubmit}
        disabled={saving || rating === 0}
        className="mt-3 w-full bg-navy text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-40"
      >
        {saving ? 'Saving…' : hadRating ? 'Update Rating' : 'Submit Rating'}
      </button>
      {prompt && !hadRating && (
        <button onClick={handleLater} className="mt-2 w-full text-xs text-gray-400 font-medium py-1">
          Maybe later
        </button>
      )}
      {message && (
        <p className={`text-xs mt-2 text-center ${message.ok ? 'text-brand-green' : 'text-red-500'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
