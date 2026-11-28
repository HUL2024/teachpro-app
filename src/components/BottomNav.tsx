import { NavLink } from 'react-router-dom'
import { Home, BookOpen, GraduationCap, Award, User } from 'lucide-react'
import Avatar from './Avatar'
import { useApp } from '../context/AppContext'

const items = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/courses', label: 'Courses', icon: BookOpen },
  { to: '/my-learning', label: 'My Learning', icon: GraduationCap },
  { to: '/certificates', label: 'Certificates', icon: Award },
  { to: '/profile', label: 'Profile', icon: User },
]

export default function BottomNav() {
  const { currentUser } = useApp()
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 safe-bottom">
      <div className="max-w-md mx-auto grid grid-cols-5">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors ${
                isActive ? 'text-brand-green' : 'text-gray-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {to === '/profile' && currentUser?.photoUrl ? (
                  <Avatar
                    size={24}
                    tierRing
                    className={`ring-2 ${isActive ? 'ring-brand-green' : 'ring-transparent'}`}
                  />
                ) : (
                  <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                )}
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
