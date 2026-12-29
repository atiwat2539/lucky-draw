import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { AlertTriangle, KeyRound, Lock, Mail, Sparkles } from 'lucide-react'
import { useAuth } from './AuthContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { Input } from '@/components/ui/FormControls'
import { Button } from '@/components/ui/Button'
import { FestiveBackdrop } from '@/components/ui/FestiveBackdrop'
import { getFriendlyErrorMessage } from '@/utils/format'

const loginSchema = z.object({
  email: z.string().email('กรุณากรอกอีเมลให้ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
})

type LoginForm = z.infer<typeof loginSchema>

export function LoginPage() {
  const { session, signIn, sendPasswordReset } = useAuth()
  const [mode, setMode] = useState<'login' | 'forgot'>('login')
  const [resetEmail, setResetEmail] = useState('')
  const [resetLoading, setResetLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  })

  if (session) {
    return <Navigate to="/" replace />
  }

  const onSubmit = async (values: LoginForm) => {
    const { error } = await signIn(values.email.trim(), values.password)
    if (error) {
      toast.error(getFriendlyErrorMessage(error))
      return
    }
    toast.success('เข้าสู่ระบบสำเร็จ ยินดีต้อนรับครับ ✨')
  }

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetEmail.trim()) {
      toast.error('กรุณากรอกอีเมลของคุณ')
      return
    }
    setResetLoading(true)
    try {
      const { error } = await sendPasswordReset(resetEmail.trim())
      if (error) {
        toast.error(getFriendlyErrorMessage(error))
        return
      }
      toast.success('ส่งลิงก์สำหรับรีเซ็ตรหัสผ่านไปยังอีเมลแล้ว กรุณาตรวจสอบกล่องจดหมาย')
      setMode('login')
    } finally {
      setResetLoading(false)
    }
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-cover bg-center bg-fixed p-4"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(252, 228, 230, 0.55) 0%, rgba(253, 249, 238, 0.48) 50%, rgba(223, 242, 231, 0.55) 100%), url('/christmas-bg.jpg')",
      }}
    >
      <FestiveBackdrop density="festive" showLights />
      {/* Christmas Pastel Orbs: Holly Red, Pine Green, Warm Gold, Snow Mint */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#E88C94]/45 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-[#7EC4A2]/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/4 h-80 w-80 rounded-full bg-[#F5D487]/45 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 bottom-10 h-64 w-64 rounded-full bg-[#A7E3CE]/35 blur-3xl" />

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="animate-float-slow mx-auto inline-block">
            <img
              src="/logo.svg"
              alt="Lucky Draw Logo"
              className="mx-auto h-18 w-18 rounded-3xl shadow-xl shadow-[#C5B4E3]/40 ring-4 ring-white/90"
            />
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-1 text-xs font-semibold text-[#657FAE] shadow-xs ring-1 ring-[#E4D8F0]">
            <Sparkles className="h-3.5 w-3.5 text-[#E59EA8]" />
            🎄 Merry Christmas & Happy New Year ✨
          </div>
          <h1 className="mt-2 bg-gradient-to-r from-[#657FAE] via-[#8E79B8] to-[#CE828D] bg-clip-text text-2xl font-extrabold text-transparent sm:text-3xl">
            ระบบสุ่มรายชื่อผู้โชคดี
          </h1>
          <p className="mt-1 text-sm text-[#6E6880]">
            บริหารกิจกรรมและสุ่มของรางวัลอย่างโปร่งใส นุ่มนวล และทันสมัย
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-2xl border border-[#FFD8BC] bg-[#FFF4EB]/95 p-4 text-sm text-[#8F5330] shadow-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E59866]" />
              <div className="space-y-1">
                <p className="font-semibold">ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase</p>
                <p className="text-xs leading-relaxed">
                  กรุณาคัดลอกไฟล์ <code className="rounded bg-[#FFE3CE] px-1">.env.example</code>{' '}
                  เป็น <code className="rounded bg-[#FFE3CE] px-1">.env.local</code> แล้วระบุ{' '}
                  <code className="rounded bg-[#FFE3CE] px-1">VITE_SUPABASE_URL</code> และ{' '}
                  <code className="rounded bg-[#FFE3CE] px-1">VITE_SUPABASE_ANON_KEY</code>
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-white/90 bg-white/85 p-6 shadow-xl shadow-[#92A8D1]/15 backdrop-blur-xl sm:p-8">
          {mode === 'login' ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#3D3A4B]">เข้าสู่ระบบ ✨</h2>
                <p className="text-xs text-[#7D778F]">
                  กรอกอีเมลและรหัสผ่านที่ได้รับจากผู้ดูแลระบบเพื่อเริ่มต้นใช้งาน
                </p>
              </div>

              <Input
                label="อีเมล"
                type="email"
                autoComplete="email"
                placeholder="admin@organization.com"
                error={errors.email?.message}
                {...register('email')}
              />

              <Input
                label="รหัสผ่าน"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                error={errors.password?.message}
                {...register('password')}
              />

              <Button
                type="submit"
                className="w-full"
                size="lg"
                loading={isSubmitting}
                disabled={!isSupabaseConfigured}
              >
                <Lock className="h-4 w-4" />
                เข้าสู่ระบบ
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="cursor-pointer text-xs font-medium text-[#7A68A6] hover:text-[#5E4D87]"
                >
                  ลืมรหัสผ่าน? ส่งลิงก์รีเซ็ตรหัสผ่าน
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#3D3A4B]">รีเซ็ตรหัสผ่าน 🔑</h2>
                <p className="text-xs text-[#7D778F]">
                  กรอกอีเมลที่ใช้ลงทะเบียน ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่
                </p>
              </div>

              <Input
                label="อีเมล"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="your-email@organization.com"
                required
              />

              <Button
                type="submit"
                className="w-full"
                loading={resetLoading}
                disabled={!isSupabaseConfigured}
              >
                <Mail className="h-4 w-4" />
                ส่งลิงก์รีเซ็ตรหัสผ่าน
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#6E6880] hover:text-[#6E5B96]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  กลับไปหน้าเข้าสู่ระบบ
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
