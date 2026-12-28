import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import type { ColumnDef } from '@tanstack/react-table'
import { Archive, Edit2, Plus, Sparkles, Trash2, UserCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { DataTable } from '@/components/tables/DataTable'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { EVENT_STATUS_LABELS } from '@/utils/drawRules'
import { formatDateTime, getFriendlyErrorMessage } from '@/utils/format'
import type { EventRecord, EventStatus, Profile } from '@/types/database'

const eventSchema = z.object({
  event_code: z.string().trim().min(2, 'กรุณากรอกรหัสกิจกรรมอย่างน้อย 2 ตัวอักษร'),
  name: z.string().trim().min(2, 'กรุณากรอกชื่อกิจกรรม'),
  description: z.string().optional(),
  start_at: z.string().optional(),
  end_at: z.string().optional(),
  status: z.enum(['draft', 'active', 'completed', 'archived']),
  note: z.string().optional(),
})

type EventFormValues = z.infer<typeof eventSchema>

const STATUS_BADGE: Record<EventStatus, 'default' | 'success' | 'info' | 'warning'> = {
  draft: 'warning',
  active: 'success',
  completed: 'info',
  archived: 'default',
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function EventsPage() {
  const { user, isAdmin, isStaff, canManageEvent } = useAuth()
  const { settings } = useSystemSettings()
  const navigate = useNavigate()

  const [events, setEvents] = useState<EventRecord[]>([])
  const [drawCountByEvent, setDrawCountByEvent] = useState<Map<string, number>>(new Map())
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<EventRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<EventRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Staff assignment modal (Admin only)
  const [staffModalEvent, setStaffModalEvent] = useState<EventRecord | null>(null)
  const [staffUsers, setStaffUsers] = useState<Profile[]>([])
  const [assignedIds, setAssignedIds] = useState<Set<string>>(new Set())
  const [savingStaff, setSavingStaff] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      event_code: '',
      name: '',
      description: '',
      start_at: '',
      end_at: '',
      status: 'draft',
      note: '',
    },
  })

  const fetchEvents = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: evData, error }, { data: sessData }] = await Promise.all([
        supabase.from('events').select('*').order('created_at', { ascending: false }),
        supabase.from('draw_sessions').select('event_id'),
      ])
      if (error) throw error
      setEvents((evData as EventRecord[]) ?? [])

      const map = new Map<string, number>()
      for (const s of (sessData as Array<{ event_id: string }> | null) ?? []) {
        map.set(s.event_id, (map.get(s.event_id) ?? 0) + 1)
      }
      setDrawCountByEvent(map)
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchEvents()
  }, [fetchEvents])

  const openCreateModal = () => {
    setEditing(null)
    const code = `EVT-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
    reset({
      event_code: code,
      name: '',
      description: '',
      start_at: '',
      end_at: '',
      status: 'draft',
      note: '',
    })
    setModalOpen(true)
  }

  const openEditModal = useCallback(
    (ev: EventRecord) => {
      setEditing(ev)
      reset({
        event_code: ev.event_code,
        name: ev.name,
        description: ev.description ?? '',
        start_at: toDatetimeLocal(ev.start_at),
        end_at: toDatetimeLocal(ev.end_at),
        status: ev.status,
        note: ev.note ?? '',
      })
      setModalOpen(true)
    },
    [reset]
  )

  const onSubmit = async (values: EventFormValues) => {
    try {
      const payload = {
        event_code: values.event_code.trim(),
        name: values.name.trim(),
        description: values.description?.trim() ?? '',
        start_at: values.start_at ? new Date(values.start_at).toISOString() : null,
        end_at: values.end_at ? new Date(values.end_at).toISOString() : null,
        status: values.status,
        note: values.note?.trim() ?? '',
      }

      if (editing) {
        const { error } = await supabase.from('events').update(payload).eq('id', editing.id)
        if (error) throw error
        toast.success('อัปเดตข้อมูลกิจกรรมสำเร็จ')
      } else {
        const { error } = await supabase
          .from('events')
          .insert({ ...payload, created_by: user?.id ?? null })
        if (error) throw error
        toast.success('สร้างกิจกรรมใหม่สำเร็จ')
      }

      setModalOpen(false)
      await fetchEvents()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    }
  }

  const handleArchive = useCallback(
    async (ev: EventRecord) => {
      try {
        const { error } = await supabase
          .from('events')
          .update({ status: 'archived' })
          .eq('id', ev.id)
        if (error) throw error
        toast.success('เก็บถาวร (Archive) กิจกรรมเรียบร้อยแล้ว')
        await fetchEvents()
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err))
      }
    },
    [fetchEvents]
  )

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const hasDraws = (drawCountByEvent.get(deleteTarget.id) ?? 0) > 0
      if (hasDraws) {
        toast.error(
          'กิจกรรมนี้มีประวัติการสุ่มแล้ว ไม่สามารถลบข้อมูลจริงได้ กรุณาใช้ปุ่ม "เก็บถาวร (Archive)" แทน'
        )
        setDeleteTarget(null)
        return
      }
      const { error } = await supabase.from('events').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('ลบกิจกรรมสำเร็จ')
      setDeleteTarget(null)
      await fetchEvents()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const openStaffModal = async (ev: EventRecord) => {
    setStaffModalEvent(ev)
    const [{ data: usersData }, { data: assignedData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('role', 'staff').eq('is_active', true),
      supabase.from('event_staff').select('user_id').eq('event_id', ev.id),
    ])
    setStaffUsers((usersData as Profile[]) ?? [])
    setAssignedIds(
      new Set(((assignedData as Array<{ user_id: string }> | null) ?? []).map((r) => r.user_id))
    )
  }

  const saveStaffAssignments = async () => {
    if (!staffModalEvent) return
    setSavingStaff(true)
    try {
      const { error: delErr } = await supabase
        .from('event_staff')
        .delete()
        .eq('event_id', staffModalEvent.id)
      if (delErr) throw delErr

      const rows = Array.from(assignedIds).map((uid) => ({
        event_id: staffModalEvent.id,
        user_id: uid,
        assigned_by: user?.id ?? null,
      }))
      if (rows.length > 0) {
        const { error: insErr } = await supabase.from('event_staff').insert(rows)
        if (insErr) throw insErr
      }
      toast.success('บันทึกสิทธิ์เจ้าหน้าที่ประจำกิจกรรมเรียบร้อยแล้ว')
      setStaffModalEvent(null)
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setSavingStaff(false)
    }
  }

  const filteredEvents = useMemo(() => {
    if (statusFilter === 'all') return events
    return events.filter((e) => e.status === statusFilter)
  }, [events, statusFilter])

  const columns = useMemo<ColumnDef<EventRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'event_code',
        header: 'รหัสกิจกรรม',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-indigo-700">
            {row.original.event_code}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'ชื่อกิจกรรม',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-slate-900">{row.original.name}</p>
            {row.original.description && (
              <p className="line-clamp-1 text-xs text-slate-500">{row.original.description}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'สถานะ',
        cell: ({ row }) => (
          <Badge variant={STATUS_BADGE[row.original.status]}>
            {EVENT_STATUS_LABELS[row.original.status]}
          </Badge>
        ),
      },
      {
        accessorKey: 'start_at',
        header: 'ช่วงเวลา',
        cell: ({ row }) => (
          <div className="text-xs text-slate-600">
            <p>เริ่ม: {formatDateTime(row.original.start_at, settings.general.timezone)}</p>
            <p>สิ้นสุด: {formatDateTime(row.original.end_at, settings.general.timezone)}</p>
          </div>
        ),
      },
      {
        id: 'draws',
        header: 'รอบสุ่ม',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700">
            {drawCountByEvent.get(row.original.id) ?? 0} รอบ
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'จัดการ',
        enableSorting: false,
        cell: ({ row }) => {
          const ev = row.original
          const canManage = canManageEvent(ev.id, ev.created_by)
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {ev.status === 'active' && (
                <Button
                  size="sm"
                  onClick={() => navigate(`/lucky-draw?eventId=${ev.id}`)}
                  title="ไปหน้าสุ่มรางวัล"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  สุ่ม
                </Button>
              )}
              {canManage && (
                <Button size="sm" variant="outline" onClick={() => openEditModal(ev)}>
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>
              )}
              {isAdmin && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void openStaffModal(ev)}
                  title="มอบหมายเจ้าหน้าที่ (Staff)"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                </Button>
              )}
              {canManage && ev.status !== 'archived' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleArchive(ev)}
                  title="เก็บถาวร (Archive)"
                >
                  <Archive className="h-3.5 w-3.5 text-slate-600" />
                </Button>
              )}
              {isAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleteTarget(ev)}
                  title="ลบกิจกรรม"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [canManageEvent, drawCountByEvent, handleArchive, isAdmin, navigate, openEditModal, settings.general.timezone]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">จัดการกิจกรรม</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            สร้าง แก้ไข และกำหนดสถานะของกิจกรรมจับฉลากในระบบ
          </p>
        </div>
        {(isAdmin || isStaff) && (
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            สร้างกิจกรรมใหม่
          </Button>
        )}
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="w-56">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="กรองตามสถานะ"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="draft">ฉบับร่าง (Draft)</option>
              <option value="active">กำลังดำเนินการ (Active)</option>
              <option value="completed">เสร็จสิ้น (Completed)</option>
              <option value="archived">เก็บถาวร (Archived)</option>
            </Select>
          </div>
        </div>

        <DataTable
          data={filteredEvents}
          columns={columns}
          loading={loading}
          searchPlaceholder="ค้นหารหัสหรือชื่อกิจกรรม..."
          emptyTitle="ยังไม่มีกิจกรรมในระบบ"
          emptyDescription="คลิกปุ่ม 'สร้างกิจกรรมใหม่' เพื่อเริ่มต้น"
        />
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'แก้ไขข้อมูลกิจกรรม' : 'สร้างกิจกรรมใหม่'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="รหัสกิจกรรม"
              required
              placeholder="EVT-2026-001"
              error={errors.event_code?.message}
              {...register('event_code')}
            />
            <Select label="สถานะ" {...register('status')}>
              <option value="draft">ฉบับร่าง (Draft)</option>
              <option value="active">กำลังดำเนินการ (Active)</option>
              <option value="completed">เสร็จสิ้น (Completed)</option>
              <option value="archived">เก็บถาวร (Archived)</option>
            </Select>
          </div>

          <Input
            label="ชื่อกิจกรรม"
            required
            placeholder="เช่น งานเลี้ยงปีใหม่ประจำปี 2569"
            error={errors.name?.message}
            {...register('name')}
          />

          <Textarea
            label="รายละเอียดกิจกรรม"
            rows={3}
            placeholder="อธิบายรายละเอียดหรือวัตถุประสงค์ของกิจกรรม"
            {...register('description')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="วันที่เริ่มต้น" type="datetime-local" {...register('start_at')} />
            <Input label="วันที่สิ้นสุด" type="datetime-local" {...register('end_at')} />
          </div>

          <Textarea label="หมายเหตุ" rows={2} {...register('note')} />

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'บันทึกการแก้ไข' : 'สร้างกิจกรรม'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Staff Assignment Modal */}
      <Modal
        open={Boolean(staffModalEvent)}
        onClose={() => setStaffModalEvent(null)}
        title={`มอบหมายเจ้าหน้าที่ — ${staffModalEvent?.name ?? ''}`}
        description="เลือกผู้ใช้บทบาท Staff ที่สามารถจัดการรายชื่อและสุ่มรางวัลในกิจกรรมนี้ได้"
      >
        <div className="space-y-3">
          {staffUsers.length === 0 ? (
            <p className="text-sm text-slate-500">
              ยังไม่มีผู้ใช้บทบาท Staff ในระบบ สามารถกำหนดบทบาทได้ที่เมนู ตั้งค่าระบบ
            </p>
          ) : (
            staffUsers.map((s) => {
              const checked = assignedIds.has(s.id)
              return (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {s.full_name || s.email}
                    </p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = new Set(assignedIds)
                      if (e.target.checked) next.add(s.id)
                      else next.delete(s.id)
                      setAssignedIds(next)
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              )
            })
          )}
          <div className="flex justify-end gap-2.5 pt-3">
            <Button variant="outline" onClick={() => setStaffModalEvent(null)}>
              ยกเลิก
            </Button>
            <Button onClick={saveStaffAssignments} loading={savingStaff}>
              บันทึกสิทธิ์
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="ยืนยันการลบกิจกรรม"
        description={
          deleteTarget && (drawCountByEvent.get(deleteTarget.id) ?? 0) > 0
            ? `กิจกรรม "${deleteTarget.name}" มีประวัติการสุ่มอยู่แล้ว ระบบจะไม่อนุญาตให้ลบจริงเพื่อรักษาหลักฐาน แนะนำให้ใช้ "เก็บถาวร (Archive)" แทน`
            : `คุณต้องการลบกิจกรรม "${deleteTarget?.name ?? ''}" พร้อมรายชื่อและประเภทรางวัลทั้งหมดใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้`
        }
        confirmLabel="ยืนยันการลบ"
      />
    </div>
  )
}
