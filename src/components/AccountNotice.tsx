import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp, WELCOME_BACK_KEY } from '../context/AppContext'
import { CalendarClock, HeartHandshake } from 'lucide-react'

// Shown on the Dashboard:
//  - after a suspended account is reactivated by logging in, and
//  - while a permanent deletion is scheduled, with a one-tap way to cancel it.
export default function AccountNotice() {
  const { currentUser, cancelAccountDeletion } = useApp()
  const [welcomeBack, setWelcomeBack] = useState(() => {
    const flag = sessionStorage.getItem(WELCOME_BACK_KEY) === '1'
    if (flag) sessionStorage.removeItem(WELCOME_BACK_KEY)
    return flag
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!currentUser) return null

  async function handleCancel() {
    setBusy(true)
    setError('')
    const res = await cancelAccountDeletion()
    setBusy(false)
    if (!res.ok) setError(res.error || 'Could not cancel. Please try again.')
  }

  if (currentUser.accountStatus === 'pending_deletion' && currentUser.deletionScheduledFor) {
    const due = new Date(currentUser.deletionScheduledFor)
    const daysLeft = Math.max(
      0,
      Math.ceil((due.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
    )
    return (
      <div className="mx-4 mt-4 bg-red-50 border border-red-200 rounded-xl p-3 text-sm">
        <div className="flex items-start gap-2">
          <CalendarClock size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold text-red-700">Your account is scheduled for deletion</p>
            <p className="text-xs text-red-600 mt-0.5">
              All your data will be permanently erased on {due.toLocaleDateString()} (
              {daysLeft} day{daysLeft === 1 ? '' : 's'} left). Changed your mind? Cancel and
              everything stays exactly as it was.
            </p>
            {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
            <div className="flex gap-3 mt-2">
              <button
                onClick={handleCancel}
                disabled={busy}
                className="text-xs font-semibold bg-red-600 text-white rounded-lg px-3 py-1.5 disabled:opacity-50"
              >
                {busy ? 'Cancelling…' : 'Cancel deletion'}
              </button>
              <Link to="/account-settings" className="text-xs font-medium text-red-700 underline self-center">
                Account settings
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (welcomeBack) {
    return (
      <div className="mx-4 mt-4 bg-green-50 border border-green-200 rounded-xl p-3 text-sm flex items-start gap-2">
        <HeartHandshake size={18} className="text-brand-green shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-navy">Welcome back!</p>
          <p className="text-xs text-gray-600 mt-0.5">
            Your suspended account is active again, with all your courses, progress and
            certificates exactly as you left them.
          </p>
        </div>
        <button onClick={() => setWelcomeBack(false)} className="text-xs text-gray-400" aria-label="Dismiss">
          ✕
        </button>
      </div>
    )
  }

  return null
}
