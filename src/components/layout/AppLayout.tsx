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
  { to: '/lucky-draw', label: 'สุ่มผู้โชคดี', icon: Sparkles, highlight: true },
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
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'ผู้ใช้งาน'
  const avatarLetter = displayName.charAt(0).toUpperCase()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-violet-100/90 bg-white/85 backdrop-blur-xl">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-violet-100/80 px-5 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="relative shrink-0">
            <img
              src={settings.general.logoUrl || '/logo.svg'}
              alt="Logo"
              className="h-10 w-10 rounded-2xl shadow-md shadow-fuchsia-500/20 transition-transform duration-300 hover:scale-105 hover:rotate-3"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate bg-gradient-to-r from-violet-700 via-fuchsia-600 to-pink-600 bg-clip-text text-sm font-bold text-transparent">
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
          className="rounded-xl p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-700 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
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
                  'group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 text-white shadow-md shadow-fuchsia-500/25'
                    : item.highlight
                      ? 'bg-gradient-to-r from-amber-50 to-pink-50 text-fuchsia-700 hover:from-amber-100/80 hover:to-pink-100/80'
                      : 'text-slate-600 hover:bg-violet-50/80 hover:text-violet-700'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover:scale-110',
                      isActive
                        ? 'text-white'
                        : item.highlight
                          ? 'text-pink-500'
                          : 'text-slate-400 group-hover:text-violet-600'
                    )}
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.highlight && !isActive && (
                    <span className="rounded-full bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold text-pink-600">
                      LIVE
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* User Card */}
      <div className="border-t border-violet-100/80 p-4">
        <div className="mb-3 rounded-2xl bg-gradient-to-br from-violet-50/90 via-fuchsia-50/60 to-sky-50/80 p-3.5 ring-1 ring-violet-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-sm font-bold text-white shadow-xs">
              {avatarLetter}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{displayName}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
          </div>
          {roleMeta && (
            <div className="mt-2.5">
              <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-rose-200/80 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.98]"
        >
          <LogOut className="h-4 w-4" />
          ออกจากระบบ
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-72 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-violet-100/80 bg-white/75 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="เปิดเมนู"
              className="rounded-xl p-2 text-slate-600 hover:bg-violet-50 hover:text-violet-700 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex sm:items-center sm:gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 ring-4 ring-emerald-400/20" />
              <span className="text-sm font-medium text-slate-700">
                ยินดีต้อนรับ, <strong className="text-violet-700">{displayName}</strong> ✨
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-violet-50 px-3 py-1 text-xs font-medium text-violet-600 md:inline">
              🕒 {settings.general.timezone}
            </span>
            {roleMeta && <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
