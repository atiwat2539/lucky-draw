import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge } from '@/components/ui/Surface'
import { cn } from '@/utils/cn'

const NAV_ITEMS = [
  { to: '/', label: 'แดชบอร์ด', icon: LayoutDashboard, end: true },
  { to: '/events', label: 'จัดการกิจกรรม', icon: CalendarDays },
  { to: '/participants', label: 'รายชื่อผู้เข้าร่วม', icon: Users },
  { to: '/prizes', label: 'ประเภทรางวัล', icon: Gift },
  { to: '/lucky-draw', label: 'สุ่มผู้โชคดี', icon: Sparkles },
  { to: '/history', label: 'ประวัติการสุ่ม', icon: History },
  { to: '/reports', label: 'รายงาน & Export', icon: BarChart3 },
  { to: '/settings', label: 'ตั้งค่าระบบ', icon: Settings },
]

const ROLE_LABELS = {
  admin: { label: 'ผู้ดูแลระบบ (Admin)', variant: 'purple' as const },
  staff: { label: 'เจ้าหน้าที่ (Staff)', variant: 'info' as const },
  viewer: { label: 'ผู้ชม (Viewer)', variant: 'default' as const },
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { profile, user, signOut } = useAuth()
  const { settings } = useSystemSettings()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const roleMeta = profile ? ROLE_LABELS[profile.role] : null

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <img
            src={settings.general.logoUrl || '/logo.svg'}
            alt="Logo"
            className="h-9 w-9 shrink-0 rounded-xl bg-white/10 p-1"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {settings.general.systemName}
            </p>
            <p className="truncate text-xs text-slate-400">
              {settings.general.organizationName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                )
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 rounded-xl bg-slate-800/70 p-3">
          <p className="truncate text-sm font-medium text-white">
            {profile?.full_name || user?.email || 'ผู้ใช้งาน'}
          </p>
          <p className="truncate text-xs text-slate-400">{user?.email}</p>
          {roleMeta && (
            <div className="mt-2">
              <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          ออกจากระบบ
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-68 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="เปิดเมนู"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <span className="text-sm font-semibold text-slate-800">
                ระบบบริหารจัดการและสุ่มรายชื่อผู้โชคดี
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 md:inline">
              เขตเวลา: {settings.general.timezone}
            </span>
            {roleMeta && <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
