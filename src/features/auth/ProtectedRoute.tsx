import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { LoadingSpinner } from '@/components/feedback/States'
import { AppLayout } from '@/components/layout/AppLayout'
import { ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'

function AuthGate({ withBackOfficeLayout }: { withBackOfficeLayout: boolean }) {
  const { session, profile, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner label="กำลังตรวจสอบสิทธิ์ผู้ใช้งาน..." />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  if (profile && !profile.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[#ECE4F0] bg-white/95 p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FCEBED] text-[#C46674]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-[#3D3A4B]">บัญชีถูกระงับการใช้งาน</h1>
          <p className="mt-2 text-sm text-[#6E6880]">
            บัญชีผู้ใช้งานของคุณถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ (Admin)
          </p>
          <Button className="mt-6" variant="outline" onClick={() => void signOut()}>
            ออกจากระบบ
          </Button>
        </div>
      </div>
    )
  }

  if (!withBackOfficeLayout) {
    return <Outlet />
  }

  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  )
}

/** Back-office routes with Sidebar & Topbar */
export function ProtectedRoute() {
  return <AuthGate withBackOfficeLayout />
}

/** Standalone Game Stage routes without Back-office Sidebar */
export function GameStageRoute() {
  return <AuthGate withBackOfficeLayout={false} />
}
