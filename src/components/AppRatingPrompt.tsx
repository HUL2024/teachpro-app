import { useEffect, useState } from 'react'
import { useApp } from '../context/AppContext'
import { isAppRatingSnoozed, loadMyAppRating } from '../lib/appRating'
import AppRating from './AppRating'

// Home-screen nudge: shown once a learner has completed a course, until they
// rate the app or tap "Maybe later" (which hides it for two weeks).
export default function AppRatingPrompt() {
  const { currentUser, enrollments } = useApp()
  const uid = currentUser?.id
  const finishedACourse = enrollments.some((e) => e.completed)
  const [needsRating, setNeedsRating] = useState(false)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    if (!uid || !finishedACourse) return
    let cancelled = false
    loadMyAppRating(uid).then((mine) => {
      if (!cancelled) setNeedsRating(!mine)
    })
    return () => {
      cancelled = true
    }
  }, [uid, finishedACourse])

  if (!uid || !finishedACourse || hidden || !needsRating || isAppRatingSnoozed(uid)) return null
  return (
    <div className="px-4 mt-4">
      <AppRating prompt onDone={() => setHidden(true)} />
    </div>
  )
}
