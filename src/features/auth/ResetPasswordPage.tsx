import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { KeyRound } from 'lucide-react'
import { useAuth } from './AuthContext'
import { Input } from '@/components/ui/FormControls'
import { Button } from '@/components/ui/Button'
import { getFriendlyErrorMessage } from '@/utils/format'

export function ResetPasswordPage() {
  const { updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) {
      toast.error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร')
      return
    }
    if (password !== confirm) {
      toast.error('รหัสผ่านยืนยันไม่ตรงกัน')
      return
    }
    setLoading(true)
    try {
      const { error } = await updatePassword(password)
      if (error) {
        toast.error(getFriendlyErrorMessage(error))
        return
      }
      toast.success('เปลี่ยนรหัสผ่านสำเร็จแล้ว')
      navigate('/')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">ตั้งรหัสผ่านใหม่</h1>
            <p className="text-xs text-slate-500">กรอกรหัสผ่านใหม่ที่คาดเดายากอย่างน้อย 8 ตัวอักษร</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="รหัสผ่านใหม่"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Input
            label="ยืนยันรหัสผ่านใหม่"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" loading={loading}>
            บันทึกรหัสผ่านใหม่
          </Button>
        </form>
      </div>
    </div>
  )
}
