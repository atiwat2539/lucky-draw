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
    <div className="flex h-full flex-col border-r border-[#EDE5F0] bg-[#FDFBFA]/90 backdrop-blur-xl">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#EFE8F2] px-5 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="relative shrink-0">
            <img
              src={settings.general.logoUrl || '/logo.svg'}
              alt="Logo"
              className="h-10 w-10 rounded-2xl shadow-md shadow-[#C5B4E3]/40 transition-transform duration-300 hover:scale-105 hover:rotate-3"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate bg-gradient-to-r from-[#657FAE] via-[#8B76B3] to-[#C97C86] bg-clip-text text-sm font-bold text-transparent">
              {settings.general.systemName}
            </p>
            <p className="truncate text-xs text-[#918A9F]">
              {settings.general.organizationName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-xl p-1.5 text-[#8A8399] hover:bg-[#F3EEF9] hover:text-[#6B5A8E] lg:hidden"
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
                    ? 'bg-gradient-to-r from-[#879EC9] via-[#B4A0D6] to-[#EBABB4] text-white shadow-md shadow-[#C5B4E3]/40'
                    : item.highlight
                      ? 'bg-gradient-to-r from-[#FFF3E8] to-[#FDECEF] text-[#B56975] hover:from-[#FFE9D6] hover:to-[#FBDCE2]'
                      : 'text-[#5A546B] hover:bg-[#F4EFF9] hover:text-[#6C5A91]'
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
                          ? 'text-[#DF8A73]'
                          : 'text-[#9B94AC] group-hover:text-[#7E96C4]'
                    )}
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.highlight && !isActive && (
                    <span className="rounded-full bg-[#FFBE98]/35 px-2 py-0.5 text-[10px] font-semibold text-[#B5623E]">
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
      <div className="border-t border-[#EFE8F2] p-4">
        <div className="mb-3 rounded-2xl bg-gradient-to-br from-[#F2ECFA] via-[#FDF0F1] to-[#EEF4FB] p-3.5 ring-1 ring-[#EAE1F0]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#92A8D1] to-[#F4B4BE] text-sm font-bold text-white shadow-xs">
              {avatarLetter}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#3D3A4B]">{displayName}</p>
              <p className="truncate text-[11px] text-[#7D778F]">{user?.email}</p>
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
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#F3CFD5] bg-white px-3 py-2 text-sm font-medium text-[#C46674] transition-all hover:bg-[#FDF2F4] active:scale-[0.98]"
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
            className="flex-1 bg-[#3D3A4B]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#EFE8F2] bg-[#FDFBFA]/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="เปิดเมนู"
              className="rounded-xl p-2 text-[#5A546B] hover:bg-[#F4EFF9] hover:text-[#6C5A91] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex sm:items-center sm:gap-2">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#A7E3CE] ring-4 ring-[#A7E3CE]/30" />
              <span className="text-sm font-medium text-[#5A546B]">
                ยินดีต้อนรับ, <strong className="text-[#6E5B96]">{displayName}</strong> ✨
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-[#EEF3FB] px-3 py-1 text-xs font-medium text-[#5A74A6] md:inline">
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
