import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Info, KeyRound, Save, Shield, Sliders, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/FormControls'
import { LoadingSpinner } from '@/components/feedback/States'
import { getFriendlyErrorMessage } from '@/utils/format'
import type {
  DrawDefaultSettings,
  GeneralSettings,
  PrivacySettings,
  Profile,
  RepeatPolicy,
  UserRole,
} from '@/types/database'

const APP_VERSION = '1.0.0'

export function SettingsPage() {
  const { user, isAdmin, updatePassword } = useAuth()
  const { settings, loading, refreshSettings } = useSystemSettings()

  const [general, setGeneral] = useState<GeneralSettings>(settings.general)
  const [privacy, setPrivacy] = useState<PrivacySettings>(settings.privacy)
  const [drawDefaults, setDrawDefaults] = useState<DrawDefaultSettings>(settings.draw_defaults)
  const [savingSettings, setSavingSettings] = useState(false)

  // Users management (Admin only)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)

  // Change own password
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    setGeneral(settings.general)
    setPrivacy(settings.privacy)
    setDrawDefaults(settings.draw_defaults)
  }, [settings])

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) return
    setLoadingUsers(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw error
      setProfiles((data as Profile[]) ?? [])
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoadingUsers(false)
    }
  }, [isAdmin])

  useEffect(() => {
    void fetchUsers()
  }, [fetchUsers])

  const handleSaveSettings = async () => {
    if (!isAdmin) return
    setSavingSettings(true)
    try {
      const upserts = [
        { key: 'general', value: general, updated_by: user?.id ?? null },
        { key: 'privacy', value: privacy, updated_by: user?.id ?? null },
        { key: 'draw_defaults', value: drawDefaults, updated_by: user?.id ?? null },
      ]
      const { error } = await supabase.from('system_settings').upsert(upserts)
      if (error) throw error
      await refreshSettings()
      toast.success('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว')
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setSavingSettings(false)
    }
  }

  const handleRoleChange = async (target: Profile, nextRole: UserRole, nextActive: boolean) => {
    setUpdatingUserId(target.id)
    try {
      const { error } = await supabase.rpc('admin_update_user_role', {
        p_user_id: target.id,
        p_new_role: nextRole,
        p_is_active: nextActive,
      })
      if (error) throw error
      toast.success(`อัปเดตสิทธิ์ของ ${target.full_name || target.email} สำเร็จ`)
      await fetchUsers()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setUpdatingUserId(null)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('รหัสผ่านยืนยันไม่ตรงกัน')
      return
    }
    setChangingPassword(true)
    try {
      const { error } = await updatePassword(newPassword)
      if (error) throw error
      toast.success('เปลี่ยนรหัสผ่านสำเร็จ')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setChangingPassword(false)
    }
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ตั้งค่าระบบ</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            จัดการข้อมูลองค์กร ความเป็นส่วนตัว (PDPA) กติกาเริ่มต้น และสิทธิ์ผู้ใช้งาน
          </p>
        </div>
        {isAdmin && (
          <Button onClick={handleSaveSettings} loading={savingSettings}>
            <Save className="h-4 w-4" />
            บันทึกการตั้งค่าทั้งหมด
          </Button>
        )}
      </div>

      {/* General Settings */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Sliders className="h-5 w-5 text-indigo-600" />
          ตั้งค่าทั่วไปและรูปแบบวันที่
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="ชื่อระบบ"
            value={general.systemName}
            disabled={!isAdmin}
            onChange={(e) => setGeneral((p) => ({ ...p, systemName: e.target.value }))}
          />
          <Input
            label="ชื่อหน่วยงาน / องค์กร"
            value={general.organizationName}
            disabled={!isAdmin}
            onChange={(e) => setGeneral((p) => ({ ...p, organizationName: e.target.value }))}
          />
          <Input
            label="URL โลโก้ (เช่น /logo.svg)"
            value={general.logoUrl}
            disabled={!isAdmin}
            onChange={(e) => setGeneral((p) => ({ ...p, logoUrl: e.target.value }))}
          />
          <Select
            label="เขตเวลา (Timezone)"
            value={general.timezone}
            disabled={!isAdmin}
            onChange={(e) => setGeneral((p) => ({ ...p, timezone: e.target.value }))}
          >
            <option value="Asia/Bangkok">Asia/Bangkok (UTC+7)</option>
            <option value="UTC">UTC</option>
          </Select>
          <Input
            label="สีหลัก (Hex)"
            type="color"
            value={general.primaryColor}
            disabled={!isAdmin}
            onChange={(e) => setGeneral((p) => ({ ...p, primaryColor: e.target.value }))}
          />
          <Select
            label="ธีมหน้าจอ"
            value={general.theme}
            disabled={!isAdmin}
            onChange={(e) =>
              setGeneral((p) => ({ ...p, theme: e.target.value as 'light' | 'dark' }))
            }
          >
            <option value="light">สว่าง (Light)</option>
            <option value="dark">มืด (Dark)</option>
          </Select>
        </div>
      </Card>

      {/* Privacy & Draw Defaults */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Shield className="h-5 w-5 text-emerald-600" />
            การแสดงข้อมูลส่วนบุคคล (PDPA)
          </div>
          <div className="space-y-2.5 text-sm text-slate-700">
            {(
              [
                ['showCodeOnStage', 'แสดงรหัสผู้เข้าร่วมบนหน้าจอสุ่ม'],
                ['showDepartmentOnStage', 'แสดงหน่วยงาน/แผนกบนหน้าจอสุ่ม'],
                ['showEmailOnStage', 'แสดงอีเมลบนหน้าจอสุ่ม (แนะนำให้ปิดสำหรับจอสาธารณะ)'],
                ['showPhoneOnStage', 'แสดงเบอร์โทรบนหน้าจอสุ่ม (แนะนำให้ปิดสำหรับจอสาธารณะ)'],
                ['maskSensitiveInExport', 'ปิดบังบางส่วนของอีเมลและเบอร์โทรเมื่อ Export'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={privacy[key]}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setPrivacy((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Sliders className="h-5 w-5 text-amber-600" />
            ค่าเริ่มต้นการสุ่ม Animation และการเก็บรักษาข้อมูล
          </div>
          <Select
            label="กติกาการสุ่มเริ่มต้น"
            value={drawDefaults.defaultRepeatPolicy}
            disabled={!isAdmin}
            onChange={(e) =>
              setDrawDefaults((p) => ({
                ...p,
                defaultRepeatPolicy: e.target.value as RepeatPolicy,
              }))
            }
          >
            <option value="once_per_event">ตัดสิทธิ์ทุกประเภทรางวัลในกิจกรรม</option>
            <option value="once_per_category">ตัดสิทธิ์เฉพาะประเภทรางวัลเดิม</option>
            <option value="allow_repeat">อนุญาตให้สุ่มซ้ำได้</option>
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="ระยะเวลา Animation (มิลลิวินาที)"
              type="number"
              min={500}
              max={10000}
              step={100}
              value={drawDefaults.animationDurationMs}
              disabled={!isAdmin}
              onChange={(e) =>
                setDrawDefaults((p) => ({
                  ...p,
                  animationDurationMs: Number(e.target.value) || 3000,
                }))
              }
            />
            <Input
              label="ระยะเวลาเก็บรักษาข้อมูล (วัน)"
              type="number"
              min={30}
              value={drawDefaults.dataRetentionDays}
              disabled={!isAdmin}
              onChange={(e) =>
                setDrawDefaults((p) => ({
                  ...p,
                  dataRetentionDays: Number(e.target.value) || 365,
                }))
              }
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={drawDefaults.enableAnimation}
              disabled={!isAdmin}
              onChange={(e) =>
                setDrawDefaults((p) => ({ ...p, enableAnimation: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>เปิดใช้ Animation ขณะสุ่มรายชื่อบนหน้าจอ</span>
          </label>
        </Card>
      </div>

      {/* User & Role Management (Admin Only) */}
      {isAdmin && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Users className="h-5 w-5 text-indigo-600" />
              จัดการผู้ใช้งานและบทบาท (เฉพาะ Admin)
            </div>
            <Badge variant="purple">{profiles.length} บัญชี</Badge>
          </div>
          <p className="text-xs text-slate-500">
            การเพิ่มบัญชีผู้ใช้ใหม่ทำผ่าน Supabase Authentication Dashboard จากนั้นสามารถกำหนดบทบาท
            Admin / Staff / Viewer ได้จากตารางนี้ (ตรวจสอบสิทธิ์ฝั่ง Server ด้วย RPC)
          </p>

          {loadingUsers ? (
            <LoadingSpinner />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">ชื่อผู้ใช้</th>
                    <th className="px-4 py-3">อีเมล</th>
                    <th className="px-4 py-3">บทบาท</th>
                    <th className="px-4 py-3">สถานะบัญชี</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {profiles.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {p.full_name || '-'}
                        {p.id === user?.id && (
                          <span className="ml-2 text-xs text-indigo-600">(คุณ)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{p.email || '-'}</td>
                      <td className="px-4 py-3">
                        <select
                          value={p.role}
                          disabled={updatingUserId === p.id}
                          onChange={(e) =>
                            void handleRoleChange(p, e.target.value as UserRole, p.is_active)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="admin">Admin</option>
                          <option value="staff">Staff</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          size="sm"
                          variant={p.is_active ? 'outline' : 'secondary'}
                          disabled={updatingUserId === p.id}
                          onClick={() => void handleRoleChange(p, p.role, !p.is_active)}
                        >
                          {p.is_active ? 'เปิดใช้งานอยู่' : 'ปิดการใช้งาน'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Change Password & About */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            เปลี่ยนรหัสผ่านบัญชีของคุณ
          </div>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <Input
              label="รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              label="ยืนยันรหัสผ่านใหม่"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button type="submit" loading={changingPassword}>
              บันทึกรหัสผ่านใหม่
            </Button>
          </form>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Info className="h-5 w-5 text-sky-600" />
            เกี่ยวกับระบบ
          </div>
          <dl className="space-y-2 text-sm text-slate-600">
            <div className="flex justify-between">
              <dt>ชื่อแอปพลิเคชัน</dt>
              <dd className="font-medium text-slate-900">Lucky Draw Management System</dd>
            </div>
            <div className="flex justify-between">
              <dt>เวอร์ชัน</dt>
              <dd className="font-mono text-slate-900">v{APP_VERSION}</dd>
            </div>
            <div className="flex justify-between">
              <dt>กลไกการสุ่ม</dt>
              <dd className="font-medium text-emerald-700">PostgreSQL pgcrypto CSPRNG</dd>
            </div>
            <div className="flex justify-between">
              <dt>ความปลอดภัยข้อมูล</dt>
              <dd className="font-medium text-slate-900">Supabase Auth + RLS ทุกตาราง</dd>
            </div>
          </dl>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            หมายเหตุความปลอดภัย: ระบบไม่แสดงหรือจัดเก็บ Service Role Key หรือ Secret Key
            ใด ๆ บนฝั่งเบราว์เซอร์
          </p>
        </Card>
      </div>
    </div>
  )
}
