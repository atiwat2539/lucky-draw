import { useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  Gamepad2,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge } from '@/components/ui/Surface'
import { FestiveBackdrop } from '@/components/ui/FestiveBackdrop'
import { cn } from '@/utils/cn'

const BACK_OFFICE_NAV_ITEMS = [
  { to: '/', label: 'แดชบอร์ด', icon: LayoutDashboard, end: true },
  { to: '/events', label: 'จัดการกิจกรรม', icon: CalendarDays },
  { to: '/participants', label: 'รายชื่อผู้เข้าร่วม', icon: Users },
  { to: '/prizes', label: 'จัดการของรางวัล', icon: Gift },
  { to: '/history', label: 'ประวัติการสุ่ม', icon: History },
  { to: '/reports', label: 'รายงาน & Export', icon: BarChart3 },
  { to: '/users', label: 'จัดการผู้ใช้และสิทธิ์', icon: ShieldCheck },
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
  const rawName = profile?.full_name?.trim()
  const displayName =
    rawName && rawName !== 'ผู้ดูแลระบบหลัก'
      ? rawName
      : user?.email?.split('@')[0] || 'ผู้ใช้งาน'
  const avatarLetter = displayName.charAt(0).toUpperCase()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#EDE5F0] bg-[#FDFBFA]/92 backdrop-blur-xl">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#EFE8F2] px-5 py-4 pt-5">
        <div className="flex items-center gap-3 overflow-hidden">
          <img
            src={settings.general.logoUrl || '/logo.svg'}
            alt="Logo"
            className="h-10 w-10 shrink-0 rounded-2xl shadow-md shadow-[#C5B4E3]/40 transition-transform duration-300 hover:scale-105 hover:rotate-3"
          />
          <div className="min-w-0">
            <p className="truncate bg-gradient-to-r from-[#5A74A6] via-[#846FB0] to-[#C97C86] bg-clip-text text-sm font-bold text-transparent">
              {settings.general.systemName}
            </p>
            <p className="truncate text-[11px] font-medium text-[#8C849E]">
              🎄 ระบบหลังบ้าน (Back-Office)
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

      {/* Prominent Launch Game Screen CTA */}
      <div className="px-3 pt-4">
        <Link
          to="/play"
          onClick={() => setMobileOpen(false)}
          className="group flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#7E96C4] via-[#B49FD6] to-[#E9A6B0] px-4 py-3 text-white shadow-md shadow-[#C5B4E3]/40 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
        >
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="h-5 w-5 transition-transform group-hover:rotate-12" />
            <div>
              <p className="text-sm font-bold leading-tight">เปิดหน้าจอเล่นเกม</p>
              <p className="text-[10px] text-white/85">โหมดฉายขึ้นเวที 🎄✨</p>
            </div>
          </div>
          <Sparkles className="h-4 w-4 text-[#FDF2C5]" />
        </Link>
      </div>

      {/* Back-Office Navigation */}
      <div className="px-5 pt-4 pb-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A099B0]">
          เมนูจัดการหลังบ้าน
        </p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {BACK_OFFICE_NAV_ITEMS.map((item) => {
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
                    ? 'bg-gradient-to-r from-[#EEF3FB] via-[#F2ECFA] to-[#FDF0F1] font-semibold text-[#5E4D87] ring-1 ring-[#DFD4EC]'
                    : 'text-[#5A546B] hover:bg-[#F5F1FA] hover:text-[#6C5A91]'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover:scale-110',
                      isActive ? 'text-[#7E6BA8]' : 'text-[#9B94AC] group-hover:text-[#7E96C4]'
                    )}
                  />
                  <span className="flex-1">{item.label}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* User Card */}
      <div className="border-t border-[#EFE8F2] p-4">
        <div className="mb-3 rounded-2xl bg-gradient-to-br from-[#F2ECFA] via-[#FDF0F1] to-[#EAF9F3] p-3.5 ring-1 ring-[#EAE1F0]">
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
    <div className="relative flex min-h-screen">
      {/* Subtle Christmas & New Year Snowflakes + Fairy Lights in Back-Office */}
      <FestiveBackdrop density="subtle" showLights />

      {/* Desktop Sidebar */}
      <aside className="no-print relative z-20 hidden w-72 shrink-0 lg:block">{sidebarContent}</aside>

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

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#EFE8F2] bg-[#FDFBFA]/82 px-4 backdrop-blur-md sm:px-6">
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
                ระบบหลังบ้าน • สวัสดี, <strong className="text-[#6E5B96]">{displayName}</strong> 🎄
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/play"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#879EC9] via-[#B4A0D6] to-[#EBABB4] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-95"
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              หน้าจอเล่นเกม
            </Link>
            {roleMeta && <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>}
          </div>
        </header>

        <main className="animate-card-entrance flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
