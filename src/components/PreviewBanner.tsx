import { Eye } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function PreviewBanner() {
  return (
    <div className="bg-gold/20 border-b border-gold/40 px-4 py-2 flex items-center gap-2 text-xs text-navy">
      <Eye size={14} className="shrink-0" />
      <span className="font-semibold">Preview mode</span>
      <span className="text-gray-600">— nothing is saved</span>
      <Link to="/admin" className="ml-auto font-semibold underline">
        Exit
      </Link>
    </div>
  )
}
