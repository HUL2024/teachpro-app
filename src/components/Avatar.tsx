import { useState } from 'react'
import { User } from 'lucide-react'
import { useApp } from '../context/AppContext'

// The signed-in learner's profile photo as a round image, falling back to a
// plain person icon when there is no photo (or it fails to load).
export default function Avatar({ size = 40, className = '' }: { size?: number; className?: string }) {
  const { currentUser } = useApp()
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = currentUser?.photoUrl
  const showPhoto = !!url && failedUrl !== url

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-navy shrink-0 ${className}`}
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
