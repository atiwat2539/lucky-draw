import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  CalendarCheck2,
  Check,
  Edit2,
  Search,
  Shield,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/FormControls'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import { formatDateTime, getFriendlyErrorMessage } from '@/utils/format'
import type { EventRecord, Profile, UserRole } from '@/types/database'

const ROLE_META: Record<UserRole, { label: string; variant: 'purple' | 'info' | 'default' }> = {
  admin: { label: 'ผู้ดูแลระบบ (Admin)', variant: 'purple' },
  staff: { label: 'เจ้าหน้าที่ (Staff)', variant: 'info' },
  viewer: { label: 'ผู้ชม (Viewer)', variant: 'default' },
}

const PERMISSION_MATRIX = [
  { feature: 'ดูแดชบอร์ด ประวัติการสุ่ม และรายงาน', admin: true, staff: true, viewer: true },
  { feature: 'จัดการรายชื่อและของรางวัล (ในกิจกรรมที่ได้รับมอบหมาย)', admin: true, staff: true, viewer: false },
  { feature: 'กดสุ่มผู้โชคดี และสุ่มของรางวัลบนเวที', admin: true, staff: true, viewer: false },
  { feature: 'สร้าง / แก้ไข / ลบ กิจกรรมทั้งหมด', admin: true, staff: false, viewer: false },
  { feature: 'ยกเลิกผลการสุ่มพร้อมเหตุผล และดู Audit Logs', admin: true, staff: false, viewer: false },
  { feature: 'จัดการผู้ใช้ กำหนดบทบาท และตั้งค่าระบบ', admin: true, staff: false, viewer: false },
]

export function UsersPage() {
  const { user, isAdmin } = useAuth()
  const { settings } = useSystemSettings()

  const [profiles, setProfiles] = useState<Profile[]>([])
  const [events, setEvents] = useState<EventRecord[]>([])
  const [staffAssignments, setStaffAssignments] = useState<Map<string, Set<string>>>(new Map())
  const [loading, setLoading] = useState(true)

  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')

  // Edit User & Role modal
  const [editingUser, setEditingUser] = useState<Profile | null>(null)
  const [editFullName, setEditFullName] = useState('')
  const [editRole, setEditRole] = useState<UserRole>('viewer')
  const [editActive, setEditActive] = useState(true)
  const [savingEdit, setSavingEdit] = useState(false)

  // Staff Event Assignment modal
  const [assignUser, setAssignUser] = useState<Profile | null>(null)
  const [selectedEventIds, setSelectedEventIds] = useState<Set<string>>(new Set())
  const [savingAssign, setSavingAssign] = useState(false)

  // Add New User (Back-office Admin Create) modal
  const [createOpen, setCreateOpen] = useState(false)
  const [newFullName, setNewFullName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<UserRole>('staff')
  const [creatingUser, setCreatingUser] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: pData, error: pErr }, { data: eData }, { data: esData }] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: true }),
        supabase.from('events').select('*').order('created_at', { ascending: false }),
        supabase.from('event_staff').select('event_id, user_id'),
      ])
      if (pErr) throw pErr

      setProfiles((pData as Profile[]) ?? [])
      setEvents((eData as EventRecord[]) ?? [])

      const map = new Map<string, Set<string>>()
      for (const row of (esData as Array<{ event_id: string; user_id: string }> | null) ?? []) {
        const set = map.get(row.user_id) ?? new Set<string>()
        set.add(row.event_id)
        map.set(row.user_id, set)
      }
      setStaffAssignments(map)
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return profiles.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false
      if (q) {
        const nameMatch = (p.full_name ?? '').toLowerCase().includes(q)
        const emailMatch = (p.email ?? '').toLowerCase().includes(q)
        if (!nameMatch && !emailMatch) return false
      }
      return true
    })
  }, [profiles, roleFilter, searchQuery])

  const openEditModal = (p: Profile) => {
    setEditingUser(p)
    setEditFullName(p.full_name ?? '')
    setEditRole(p.role)
    setEditActive(p.is_active)
  }

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return
    setSavingEdit(true)
    try {
      const { error } = await supabase.rpc('admin_update_user_profile', {
        p_user_id: editingUser.id,
        p_full_name: editFullName.trim(),
        p_new_role: editRole,
        p_is_active: editActive,
      })
      if (error) throw error
      toast.success('บันทึกข้อมูลและสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว')
      setEditingUser(null)
      await fetchAll()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setSavingEdit(false)
    }
  }

  const openAssignModal = (p: Profile) => {
    setAssignUser(p)
    setSelectedEventIds(new Set(staffAssignments.get(p.id) ?? []))
  }

  const handleSaveAssignments = async () => {
    if (!assignUser) return
    setSavingAssign(true)
    try {
      const { error: delErr } = await supabase
        .from('event_staff')
        .delete()
        .eq('user_id', assignUser.id)
      if (delErr) throw delErr

      const rows = Array.from(selectedEventIds).map((eventId) => ({
        event_id: eventId,
        user_id: assignUser.id,
        assigned_by: user?.id ?? null,
      }))
      if (rows.length > 0) {
        const { error: insErr } = await supabase.from('event_staff').insert(rows)
        if (insErr) throw insErr
      }
      toast.success('บันทึกสิทธิ์การดูแลกิจกรรมของเจ้าหน้าที่สำเร็จ')
      setAssignUser(null)
      await fetchAll()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setSavingAssign(false)
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
      return
    }
    setCreatingUser(true)
    try {
      const { data, error } = await supabase.functions.invoke('admin-create-user', {
        body: {
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
          full_name: newFullName.trim(),
          role: newRole,
        },
      })

      if (error) {
        const msg =
          (data as { error?: string } | null)?.error || getFriendlyErrorMessage(error)
        toast.error(msg)
        return
      }

      if ((data as { error?: string } | null)?.error) {
        toast.error((data as { error: string }).error)
        return
      }

      toast.success(`สร้างบัญชีผู้ใช้งาน ${newFullName.trim()} (${newRole}) สำเร็จแล้ว`)
      setCreateOpen(false)
      setNewFullName('')
      setNewEmail('')
      setNewPassword('')
      setNewRole('staff')
      await fetchAll()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setCreatingUser(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#353A36]">
            <ShieldCheck className="h-6 w-6 text-[#2D6A4F]" />
            จัดการผู้ใช้และสิทธิ์การเข้าถึง
          </h1>
          <p className="mt-0.5 text-sm text-[#6E6880]">
            เพิ่มผู้ใช้งานใหม่ กำหนดบทบาท Admin / Staff / Viewer และมอบหมายกิจกรรมให้เจ้าหน้าที่
          </p>
        </div>

        {isAdmin && (
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4" />
            เพิ่มผู้ใช้งานใหม่
          </Button>
        )}
      </div>

      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(['admin', 'staff', 'viewer'] as UserRole[]).map((role) => {
          const count = profiles.filter((p) => p.role === role && p.is_active).length
          return (
            <Card key={role} className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <Badge variant={ROLE_META[role].variant}>{ROLE_META[role].label}</Badge>
                  <p className="mt-2 text-2xl font-extrabold text-[#353A36]">{count} บัญชี</p>
                  <p className="text-xs text-[#7D778F]">กำลังเปิดใช้งาน</p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F4EFF9] text-[#6E5B96]">
                  <Shield className="h-5 w-5" />
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      {/* Users Table */}
      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9D97AD]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อผู้ใช้งานหรืออีเมล..."
                className="block w-full rounded-xl border border-[#E5DDF0] bg-white/95 py-2.5 pr-3.5 pl-10 text-sm text-[#3D3A4B] placeholder:text-[#9D97AD] focus:border-[#92A8D1] focus:outline-none focus:ring-3 focus:ring-[#C5B4E3]/30"
              />
            </div>
          </div>

          <Select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            aria-label="กรองตามบทบาท"
          >
            <option value="all">ทุกบทบาท ({profiles.length})</option>
            <option value="admin">Admin</option>
            <option value="staff">Staff</option>
            <option value="viewer">Viewer</option>
          </Select>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : filteredProfiles.length === 0 ? (
          <EmptyState
            title="ไม่พบผู้ใช้งาน"
            description="ลองปรับคำค้นหาหรือบทบาทที่กรอง"
            icon={<Users className="h-6 w-6" />}
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#EAE1F0]">
            <table className="min-w-full divide-y divide-[#EFE8F2] text-left text-sm">
              <thead className="bg-[#FAF7FC] text-xs font-semibold text-[#5A546B]">
                <tr>
                  <th className="px-4 py-3">ผู้ใช้งาน</th>
                  <th className="px-4 py-3">บทบาท (Role)</th>
                  <th className="px-4 py-3">กิจกรรมที่ดูแล (Staff)</th>
                  <th className="px-4 py-3">สถานะบัญชี</th>
                  <th className="px-4 py-3">วันที่สร้าง</th>
                  <th className="px-4 py-3">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EFF9] bg-white">
                {filteredProfiles.map((p) => {
                  const assignedCount = staffAssignments.get(p.id)?.size ?? 0
                  return (
                    <tr key={p.id} className="hover:bg-[#FCF9FE]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#353A36]">
                          {p.full_name || '-'}
                          {p.id === user?.id && (
                            <span className="ml-2 text-xs font-medium text-[#2D6A4F]">(คุณ)</span>
                          )}
                        </p>
                        <p className="text-xs text-[#7D778F]">{p.email || '-'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={ROLE_META[p.role].variant}>
                          {ROLE_META[p.role].label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6B657C]">
                        {p.role === 'admin'
                          ? 'ทุกกิจกรรม (สิทธิ์เต็ม)'
                          : p.role === 'staff'
                            ? `${assignedCount} กิจกรรม`
                            : 'ดูอย่างเดียว'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.is_active ? 'success' : 'danger'}>
                          {p.is_active ? 'เปิดใช้งาน' : 'ระงับการใช้งาน'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#7D778F]">
                        {formatDateTime(p.created_at, settings.general.timezone)}
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => openEditModal(p)}>
                              <Edit2 className="h-3.5 w-3.5" />
                              แก้ไขสิทธิ์
                            </Button>
                            {p.role === 'staff' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openAssignModal(p)}
                              >
                                <CalendarCheck2 className="h-3.5 w-3.5" />
                                มอบหมายงาน
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#9D97AD]">เฉพาะ Admin</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Permission Matrix Reference */}
      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#353A36]">ตารางสรุปสิทธิ์ตามบทบาท (RBAC + RLS)</h2>
        <div className="overflow-x-auto rounded-2xl border border-[#EAE1F0]">
          <table className="min-w-full divide-y divide-[#EFE8F2] text-left text-xs">
            <thead className="bg-[#FAF7FC] font-semibold text-[#5A546B]">
              <tr>
                <th className="px-4 py-3">ความสามารถในระบบ</th>
                <th className="px-4 py-3 text-center">Admin</th>
                <th className="px-4 py-3 text-center">Staff</th>
                <th className="px-4 py-3 text-center">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4EFF9] bg-white">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.feature}>
                  <td className="px-4 py-2.5 text-[#3D3A4B]">{row.feature}</td>
                  {[row.admin, row.staff, row.viewer].map((allowed, idx) => (
                    <td key={idx} className="px-4 py-2.5 text-center">
                      {allowed ? (
                        <Check className="mx-auto h-4 w-4 text-[#2D6A4F]" />
                      ) : (
                        <X className="mx-auto h-4 w-4 text-[#D4A0A8]" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit User & Role Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="แก้ไขข้อมูลและสิทธิ์ผู้ใช้งาน"
        description={editingUser?.email ?? ''}
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <Input
            label="ชื่อ-นามสกุลที่แสดง"
            value={editFullName}
            onChange={(e) => setEditFullName(e.target.value)}
            required
          />

          <Select
            label="บทบาท (Role)"
            value={editRole}
            onChange={(e) => setEditRole(e.target.value as UserRole)}
          >
            <option value="admin">ผู้ดูแลระบบ (Admin) — สิทธิ์เต็มทั้งหมด</option>
            <option value="staff">
              เจ้าหน้าที่ (Staff) — จัดการรายชื่อ/ของรางวัลและสุ่มตามงานที่ได้รับมอบหมาย
            </option>
            <option value="viewer">ผู้ชม (Viewer) — ดูข้อมูลและรายงานอย่างเดียว</option>
          </Select>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5DDF0] p-3 text-sm text-[#4D4861]">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="h-4 w-4 rounded border-[#C5B4E3] text-[#7E6BA8]"
            />
            <span>เปิดใช้งานบัญชีนี้ (หากนำออก ผู้ใช้จะไม่สามารถเข้าใช้งานระบบได้)</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={savingEdit}>
              บันทึกสิทธิ์
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Events to Staff Modal */}
      <Modal
        open={Boolean(assignUser)}
        onClose={() => setAssignUser(null)}
        title={`มอบหมายกิจกรรมให้ ${assignUser?.full_name || assignUser?.email || ''}`}
        description="เลือกกิจกรรมที่เจ้าหน้าที่คนนี้สามารถจัดการรายชื่อ ของรางวัล และดำเนินการสุ่มได้"
      >
        <div className="space-y-3">
          {events.length === 0 ? (
            <p className="text-sm text-[#7D778F]">ยังไม่มีกิจกรรมในระบบ</p>
          ) : (
            events.map((ev) => {
              const checked = selectedEventIds.has(ev.id)
              return (
                <label
                  key={ev.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[#EAE1F0] p-3 hover:bg-[#FAF7FC]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#353A36]">{ev.name}</p>
                    <p className="text-xs text-[#7D778F]">
                      {ev.event_code} • สถานะ: {ev.status}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = new Set(selectedEventIds)
                      if (e.target.checked) next.add(ev.id)
                      else next.delete(ev.id)
                      setSelectedEventIds(next)
                    }}
                    className="h-4 w-4 rounded border-[#C5B4E3] text-[#7E6BA8]"
                  />
                </label>
              )
            })
          )}
          <div className="flex justify-end gap-2.5 pt-3">
            <Button variant="outline" onClick={() => setAssignUser(null)}>
              ยกเลิก
            </Button>
            <Button onClick={handleSaveAssignments} loading={savingAssign}>
              บันทึกการมอบหมาย
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add New User Modal (Admin Back-Office via Edge Function) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="เพิ่มผู้ใช้งานใหม่ (ระบบหลังบ้าน)"
        description="สร้างบัญชีและกำหนดบทบาทได้ทันที บัญชีจะพร้อมใช้งานโดยไม่ต้องรอยืนยันอีเมล"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <Input
            label="ชื่อ-นามสกุล"
            required
            value={newFullName}
            onChange={(e) => setNewFullName(e.target.value)}
            placeholder="เช่น สมหญิง เจ้าหน้าที่"
          />

          <Input
            label="อีเมล"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="staff@organization.com"
          />

          <Input
            label="รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัวอักษร)"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
          />

          <Select
            label="บทบาทเริ่มต้น (Role)"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
          >
            <option value="staff">
              เจ้าหน้าที่ (Staff) — จัดการรายชื่อ/ของรางวัลและสุ่มตามงานที่มอบหมาย
            </option>
            <option value="viewer">ผู้ชม (Viewer) — ดูข้อมูลและรายงานอย่างเดียว</option>
            <option value="admin">ผู้ดูแลระบบ (Admin) — สิทธิ์เต็มทั้งหมด</option>
          </Select>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creatingUser}
            >
              ยกเลิก
            </Button>
            <Button type="submit" loading={creatingUser}>
              <UserPlus className="h-4 w-4" />
              สร้างผู้ใช้งาน
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
