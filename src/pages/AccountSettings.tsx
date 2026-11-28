import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import TopBar from '../components/TopBar'
import { useApp } from '../context/AppContext'
import { PauseCircle, Trash2, ChevronRight, X, Shield } from 'lucide-react'

type Sheet = null | 'choose' | 'suspend' | 'delete'

export default function AccountSettings() {
  const { currentUser, suspendAccount, requestAccountDeletion, cancelAccountDeletion } = useApp()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<Sheet>(null)
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!currentUser) return null
  const pendingDeletion = currentUser.accountStatus === 'pending_deletion'

  function close() {
    setSheet(null)
    setConfirmText('')
    setError('')
  }

  async function handleSuspend() {
    setBusy(true)
    setError('')
    const res = await suspendAccount()
    setBusy(false)
    if (!res.ok) {
      setError(res.error || 'Could not suspend your account. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  async function handleDelete() {
    setBusy(true)
    setError('')
    const res = await requestAccountDeletion()
    setBusy(false)
    if (!res.ok) {
      setError(res.error || 'Could not schedule deletion. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  async function handleCancelDeletion() {
    setBusy(true)
    setError('')
    const res = await cancelAccountDeletion()
    setBusy(false)
    if (!res.ok) setError(res.error || 'Could not cancel. Please try again.')
  }

  return (
    <div className="pb-24">
      <TopBar title="Account Settings" back />
      <div className="px-4 py-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
          <p className="text-xs text-gray-400">Signed in as</p>
          <p className="text-sm font-semibold text-navy">{currentUser.fullName}</p>
          <p className="text-xs text-gray-500">{currentUser.phone}</p>
        </div>

        {pendingDeletion && currentUser.deletionScheduledFor && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
            <p className="text-sm font-semibold text-red-700">Deletion scheduled</p>
            <p className="text-xs text-red-600 mt-1">
              Your data will be permanently erased on{' '}
              {new Date(currentUser.deletionScheduledFor).toLocaleDateString()}. Until then you can
              cancel and keep everything.
            </p>
            {error && <p className="text-xs text-red-700 mt-2">{error}</p>}
            <button
              onClick={handleCancelDeletion}
              disabled={busy}
              className="mt-3 w-full bg-red-600 text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-50"
            >
              {busy ? 'Cancelling…' : 'Cancel deletion'}
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <Link
            to="/privacy"
            className="flex items-center gap-3 px-4 py-3.5 text-sm text-navy border-b border-gray-100"
          >
            <Shield size={16} className="text-gray-400" />
            <span className="flex-1">Privacy Policy</span>
            <ChevronRight size={16} className="text-gray-300" />
          </Link>
          {!pendingDeletion && (
            <button
              onClick={() => setSheet('choose')}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-sm text-red-500 font-medium"
            >
              <Trash2 size={16} />
              <span className="flex-1 text-left">Delete account</span>
              <ChevronRight size={16} className="text-gray-300" />
            </button>
          )}
        </div>
      </div>

      {sheet && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-navy font-bold text-base">
                {sheet === 'choose' && 'Delete your account'}
                {sheet === 'suspend' && 'Suspend your account'}
                {sheet === 'delete' && 'Delete permanently'}
              </h2>
              <button onClick={close} aria-label="Close" disabled={busy}>
                <X size={20} className="text-gray-400" />
              </button>
            </div>

            {sheet === 'choose' && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">Choose what you would like to do.</p>

                <button
                  onClick={() => setSheet('suspend')}
                  className="w-full text-left border border-gray-200 rounded-xl p-3"
                >
                  <div className="flex items-center gap-2">
                    <PauseCircle size={18} className="text-gold" />
                    <span className="text-sm font-semibold text-navy">Suspend account</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">
                    A break, not a goodbye. You are logged out, but nothing is erased — your
                    courses, progress, quiz scores and certificates are all kept. Log in again at
                    any time and your account comes straight back.
                  </p>
                </button>

                <button
                  onClick={() => setSheet('delete')}
                  className="w-full text-left border border-red-200 bg-red-50/50 rounded-xl p-3"
                >
                  <div className="flex items-center gap-2">
                    <Trash2 size={18} className="text-red-500" />
                    <span className="text-sm font-semibold text-red-600">Delete permanently</span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1.5">
                    Your account and all your data — profile, photo, course progress, quiz scores,
                    notes, feedback and certificate requests — are erased for good{' '}
                    <strong>30 days</strong> after you confirm. This cannot be undone once the 30
                    days are over.
                  </p>
                </button>
              </div>
            )}

            {sheet === 'suspend' && (
              <div className="space-y-3">
                <ul className="text-xs text-gray-600 space-y-1.5 list-disc pl-4">
                  <li>You will be logged out right away.</li>
                  <li>All your data is kept safely — nothing is deleted.</li>
                  <li>
                    Come back any time: just log in with your phone number and password to
                    reactivate.
                  </li>
                </ul>
                {error && <p className="text-xs text-red-600">{error}</p>}
                <button
                  onClick={handleSuspend}
                  disabled={busy}
                  className="w-full bg-navy text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-50"
                >
                  {busy ? 'Suspending…' : 'Suspend my account'}
                </button>
                <button
                  onClick={() => setSheet('choose')}
                  disabled={busy}
                  className="w-full bg-gray-100 text-gray-600 font-semibold py-2.5 rounded-lg text-sm"
                >
                  Back
                </button>
              </div>
            )}

            {sheet === 'delete' && (
              <div className="space-y-3">
                <ul className="text-xs text-gray-600 space-y-1.5 list-disc pl-4">
                  <li>You will be logged out right away.</li>
                  <li>
                    Your account and all your data are permanently erased{' '}
                    <strong>30 days</strong> from today.
                  </li>
                  <li>
                    Changed your mind? Log in within those 30 days and tap "Cancel deletion" — you
                    keep everything.
                  </li>
                  <li>
                    After 30 days nothing can be recovered, including certificate requests. You
                    would need to register again as a new learner.
                  </li>
                </ul>
                <div>
                  <label className="text-xs font-medium text-gray-600">
                    Type DELETE to confirm
                  </label>
                  <input
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="input mt-1"
                    placeholder="DELETE"
                    autoCapitalize="characters"
                  />
                </div>
                {error && <p className="text-xs text-red-600">{error}</p>}
                <button
                  onClick={handleDelete}
                  disabled={busy || confirmText.trim().toUpperCase() !== 'DELETE'}
                  className="w-full bg-red-600 text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-40"
                >
                  {busy ? 'Scheduling…' : 'Delete my account permanently'}
                </button>
                <button
                  onClick={() => setSheet('choose')}
                  disabled={busy}
                  className="w-full bg-gray-100 text-gray-600 font-semibold py-2.5 rounded-lg text-sm"
                >
                  Back
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
