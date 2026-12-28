import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { LoadingSpinner } from '@/components/feedback/States'
import { AppLayout } from '@/components/layout/AppLayout'
import { ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export function ProtectedRoute() {
  const { session, profile, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="กำลังตรวจสอบสิทธิ์ผู้ใช้งาน..." />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  if (profile && !profile.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">บัญชีถูกระงับการใช้งาน</h1>
          <p className="mt-2 text-sm text-slate-600">
            บัญชีผู้ใช้งานของคุณถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ (Admin)
          </p>
          <Button className="mt-6" variant="outline" onClick={() => void signOut()}>
            ออกจากระบบ
          </Button>
        </div>
      </div>
    )
  }

  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  )
}
