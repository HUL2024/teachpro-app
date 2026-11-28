import { useState } from 'react'
import { User } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCertificateStatus } from '../lib/useCertificateStatus'
import { TIER_RING } from '../lib/streaks'

// The signed-in learner's profile photo as a round image, falling back to a
// plain person icon when there is no photo (or it fails to load). With
// `tierRing`, learners who hold a certificate get a bronze / silver / gold ring.
export default function Avatar({
  size = 40,
  className = '',
  tierRing = false,
}: {
  size?: number
  className?: string
  tierRing?: boolean
}) {
  const { currentUser } = useApp()
  const { tier } = useCertificateStatus()
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = currentUser?.photoUrl
  const showPhoto = !!url && failedUrl !== url

  // A certificate ring replaces any ring colour passed in.
  const useTier = tierRing && tier > 0
  const base = useTier
    ? className
        .split(' ')
        .filter((c) => !c.startsWith('ring'))
        .join(' ')
    : className
  const ring = useTier ? `ring-2 ${TIER_RING[tier]}` : ''

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-navy shrink-0 ${base} ${ring}`}
      style={{ width: size, height: size }}
    >
      {showPhoto ? (
        <img src={url} alt="" className="w-full h-full object-cover" onError={() => setFailedUrl(url!)} />
      ) : (
        <User size={Math.round(size * 0.5)} className="text-white" />
      )}
    </span>
  )
}
