import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import type { ColumnDef } from '@tanstack/react-table'
import {
  Download,
  Edit2,
  FileSpreadsheet,
  Plus,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { DataTable } from '@/components/tables/DataTable'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { ATTENDANCE_STATUS_LABELS } from '@/utils/drawRules'
import {
  downloadParticipantTemplate,
  exportRowsToCsv,
  exportRowsToExcel,
  formatParticipantForExport,
} from '@/utils/excel'
import { formatDateTime, getFriendlyErrorMessage, sortEventsByCode } from '@/utils/format'
import type { AttendanceStatus, EventRecord, Participant } from '@/types/database'
import { ImportExcelModal } from './ImportExcelModal'
import { EditableTableModal } from './EditableTableModal'

const participantSchema = z.object({
  participant_code: z.string().optional(),
  full_name: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล'),
  department: z.string().optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'รูปแบบอีเมลไม่ถูกต้อง'),
  phone: z.string().optional(),
  note: z.string().optional(),
  attendance_status: z.enum(['registered', 'checked_in', 'absent', 'disqualified']),
  is_eligible: z.boolean(),
})

type ParticipantFormValues = z.infer<typeof participantSchema>

const ATTENDANCE_BADGE: Record<AttendanceStatus, 'default' | 'success' | 'warning' | 'danger'> = {
  registered: 'default',
  checked_in: 'success',
  absent: 'warning',
  disqualified: 'danger',
}

export function ParticipantsPage() {
  const { canManageEvent } = useAuth()
  const { settings } = useSystemSettings()

  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [participants, setParticipants] = useState<Participant[]>([])
  const [winInfoByParticipant, setWinInfoByParticipant] = useState<
    Map<string, { confirmed: boolean; prizeNames: string; drawnAt: string }>
  >(new Map())
  const [loading, setLoading] = useState(true)

  const [deptFilter, setDeptFilter] = useState('all')
  const [eligibilityFilter, setEligibilityFilter] = useState('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Participant | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [editableTableOpen, setEditableTableOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Participant | null>(null)
  const [deleting, setDeleting] = useState(false)

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  )
  const canManage = selectedEvent
    ? canManageEvent(selectedEvent.id, selectedEvent.created_by)
    : false

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ParticipantFormValues>({
    resolver: zodResolver(participantSchema),
    defaultValues: {
      participant_code: '',
      full_name: '',
      department: '',
      email: '',
      phone: '',
      note: '',
      attendance_status: 'registered',
      is_eligible: true,
    },
  })

  useEffect(() => {
    async function loadEvents() {
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
      const list = sortEventsByCode((data as EventRecord[]) ?? [])
      setEvents(list)
      if (list.length > 0) {
        const defaultEv =
          list.find((e) => e.event_code.trim().toUpperCase() === 'GIFT-01') ??
          list.find((e) => e.status === 'active') ??
          list[0]
        setSelectedEventId(defaultEv.id)
      } else {
        setLoading(false)
      }
    }
    void loadEvents()
  }, [])

  const fetchParticipants = useCallback(async () => {
    if (!selectedEventId) {
      setParticipants([])
      setWinInfoByParticipant(new Map())
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [{ data, error }, { data: winnersData }] = await Promise.all([
        supabase
          .from('participants')
          .select('*')
          .eq('event_id', selectedEventId)
          .order('created_at', { ascending: false }),
        supabase
          .from('draw_winners')
          .select(
            `
            participant_id,
            created_at,
            is_active,
            prize_category:prize_categories(name),
            session:draw_sessions(status, drawn_at)
          `
          )
          .eq('event_id', selectedEventId)
          .eq('is_active', true),
      ])
      if (error) throw error
      setParticipants((data as Participant[]) ?? [])

      type WinnerLookupRow = {
        participant_id: string
        created_at: string
        is_active: boolean
        prize_category: { name: string } | null
        session: { status: string; drawn_at: string } | null
      }

      const infoMap = new Map<string, { prizes: string[]; latestDrawnAt: string }>()
      for (const row of (winnersData as unknown as WinnerLookupRow[]) ?? []) {
        if (row.session && row.session.status !== 'completed') continue
        const cur = infoMap.get(row.participant_id) ?? { prizes: [], latestDrawnAt: '' }
        if (row.prize_category?.name) {
          cur.prizes.push(row.prize_category.name)
        }
        const dt = row.session?.drawn_at ?? row.created_at
        if (!cur.latestDrawnAt || dt > cur.latestDrawnAt) {
          cur.latestDrawnAt = dt
        }
        infoMap.set(row.participant_id, cur)
      }

      const formattedMap = new Map<
        string,
        { confirmed: boolean; prizeNames: string; drawnAt: string }
      >()
      for (const [pid, val] of infoMap.entries()) {
        formattedMap.set(pid, {
          confirmed: true,
          prizeNames: val.prizes.join(', '),
          drawnAt: formatDateTime(val.latestDrawnAt, settings.general.timezone),
        })
      }
      setWinInfoByParticipant(formattedMap)
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [selectedEventId, settings.general.timezone])

  useEffect(() => {
    void fetchParticipants()
  }, [fetchParticipants])

  const departments = useMemo(() => {
    const set = new Set<string>()
    for (const p of participants) {
      if (p.department?.trim()) set.add(p.department.trim())
    }
    return Array.from(set).sort()
  }, [participants])

  const existingCodes = useMemo(
    () =>
      new Set(
        participants
          .map((p) => p.participant_code?.trim().toLowerCase())
          .filter((v): v is string => Boolean(v))
      ),
    [participants]
  )

  const existingEmails = useMemo(
    () =>
      new Set(
        participants
          .map((p) => p.email?.trim().toLowerCase())
          .filter((v): v is string => Boolean(v))
      ),
    [participants]
  )

  const filteredParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (deptFilter !== 'all' && (p.department ?? '') !== deptFilter) return false
      if (eligibilityFilter === 'eligible' && !p.is_eligible) return false
      if (eligibilityFilter === 'ineligible' && p.is_eligible) return false
      return true
    })
  }, [participants, deptFilter, eligibilityFilter])

  const openCreate = () => {
    setEditing(null)
    reset({
      participant_code: '',
      full_name: '',
      department: '',
      email: '',
      phone: '',
      note: '',
      attendance_status: 'registered',
      is_eligible: true,
    })
    setFormOpen(true)
  }

  const openEdit = useCallback(
    (p: Participant) => {
      setEditing(p)
      reset({
        participant_code: p.participant_code ?? '',
        full_name: p.full_name,
        department: p.department ?? '',
        email: p.email ?? '',
        phone: p.phone ?? '',
        note: p.note ?? '',
        attendance_status: p.attendance_status,
        is_eligible: p.is_eligible,
      })
      setFormOpen(true)
    },
    [reset]
  )

  const onSubmit = async (values: ParticipantFormValues) => {
    if (!selectedEventId) return
    try {
      const payload = {
        event_id: selectedEventId,
        participant_code: values.participant_code?.trim() || null,
        full_name: values.full_name.trim(),
        department: values.department?.trim() ?? '',
        email: values.email?.trim() ? values.email.trim().toLowerCase() : null,
        phone: values.phone?.trim() ?? '',
        note: values.note?.trim() ?? '',
        attendance_status: values.attendance_status,
        is_eligible: values.is_eligible,
      }

      if (editing) {
        const { error } = await supabase
          .from('participants')
          .update(payload)
          .eq('id', editing.id)
        if (error) throw error
        toast.success('แก้ไขข้อมูลผู้เข้าร่วมสำเร็จ')
      } else {
        const { error } = await supabase.from('participants').insert(payload)
        if (error) throw error
        toast.success('เพิ่มรายชื่อผู้เข้าร่วมสำเร็จ')
      }

      setFormOpen(false)
      await fetchParticipants()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const { error } = await supabase.from('participants').delete().eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('ลบรายชื่อผู้เข้าร่วมสำเร็จ')
      setDeleteTarget(null)
      await fetchParticipants()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const buildAllStatusExportRows = () =>
    participants.map((p, idx) => ({
      ลำดับ: idx + 1,
      ...formatParticipantForExport(
        p,
        settings.privacy.maskSensitiveInExport,
        winInfoByParticipant.get(p.id) ?? { confirmed: false }
      ),
    }))

  const handleExportExcel = () => {
    const rows = buildAllStatusExportRows()
    exportRowsToExcel(rows, `participants-all-status-${selectedEvent?.event_code ?? 'export'}.xlsx`)
    toast.success(`ส่งออกรายชื่อทั้งหมด ${rows.length} รายการ (ครบทุกสถานะ) เป็น Excel แล้ว`)
  }

  const handleExportCsv = () => {
    const rows = buildAllStatusExportRows()
    exportRowsToCsv(rows, `participants-all-status-${selectedEvent?.event_code ?? 'export'}.csv`)
    toast.success(`ส่งออกรายชื่อทั้งหมด ${rows.length} รายการ (ครบทุกสถานะ) เป็น CSV แล้ว`)
  }

  const columns = useMemo<ColumnDef<Participant, unknown>[]>(
    () => [
      {
        id: 'index',
        header: 'ลำดับ',
        enableSorting: false,
        cell: ({ row }) => <span className="text-xs text-slate-400">{row.index + 1}</span>,
      },
      {
        accessorKey: 'participant_code',
        header: 'รหัสผู้เข้าร่วม',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-slate-700">
            {row.original.participant_code || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'full_name',
        header: 'ชื่อ-นามสกุล',
        cell: ({ row }) => <span className="font-medium text-slate-900">{row.original.full_name}</span>,
      },
      {
        accessorKey: 'department',
        header: 'หน่วยงาน/แผนก',
        cell: ({ row }) => row.original.department || '-',
      },
      {
        accessorKey: 'email',
        header: 'อีเมล',
        cell: ({ row }) => <span className="text-xs">{row.original.email || '-'}</span>,
      },
      {
        accessorKey: 'phone',
        header: 'เบอร์โทร',
        cell: ({ row }) => <span className="text-xs">{row.original.phone || '-'}</span>,
      },
      {
        accessorKey: 'attendance_status',
        header: 'การเข้าร่วม',
        cell: ({ row }) => (
          <Badge variant={ATTENDANCE_BADGE[row.original.attendance_status]}>
            {ATTENDANCE_STATUS_LABELS[row.original.attendance_status]}
          </Badge>
        ),
      },
      {
        accessorKey: 'is_eligible',
        header: 'สิทธิ์ลุ้นรางวัล',
        cell: ({ row }) => (
          <Badge variant={row.original.is_eligible ? 'success' : 'danger'}>
            {row.original.is_eligible ? 'มีสิทธิ์' : 'ไม่มีสิทธิ์'}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'วันที่เพิ่ม',
        cell: ({ row }) => (
          <span className="text-xs text-slate-500">
            {formatDateTime(row.original.created_at, settings.general.timezone)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'จัดการ',
        enableSorting: false,
        cell: ({ row }) =>
          canManage ? (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" onClick={() => openEdit(row.original)}>
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(row.original)}>
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
              </Button>
            </div>
          ) : (
            <span className="text-xs text-slate-400">อ่านอย่างเดียว</span>
          ),
      },
    ],
    [canManage, openEdit, settings.general.timezone]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">รายชื่อผู้เข้าร่วมกิจกรรม</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            เพิ่มรายชื่อทีละคน เพิ่มหลายรายการผ่านตาราง หรือนำเข้าจาก Excel/CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadParticipantTemplate}>
            <FileSpreadsheet className="h-4 w-4" />
            Template Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={participants.length === 0}
          >
            <Download className="h-4 w-4" />
            Export Excel (ทุกสถานะ)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={participants.length === 0}
          >
            <Download className="h-4 w-4" />
            Export CSV (ทุกสถานะ)
          </Button>
          {canManage && selectedEventId && (
            <>
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" />
                นำเข้า Excel/CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEditableTableOpen(true)}>
                <Table2 className="h-4 w-4" />
                เพิ่มผ่านตาราง
              </Button>
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                เพิ่มรายชื่อ
              </Button>
            </>
          )}
        </div>
      </div>

      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Select
            label="เลือกกิจกรรม"
            value={selectedEventId}
            onChange={(e) => {
              setSelectedEventId(e.target.value)
              setDeptFilter('all')
            }}
          >
            {events.length === 0 && <option value="">ยังไม่มีกิจกรรม</option>}
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                [{ev.event_code}] {ev.name}
              </option>
            ))}
          </Select>

          <Select
            label="กรองตามหน่วยงาน/แผนก"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
          >
            <option value="all">ทุกหน่วยงาน ({participants.length})</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>

          <Select
            label="กรองตามสิทธิ์ลุ้นรางวัล"
            value={eligibilityFilter}
            onChange={(e) => setEligibilityFilter(e.target.value)}
          >
            <option value="all">ทั้งหมด</option>
            <option value="eligible">มีสิทธิ์ลุ้นรางวัล</option>
            <option value="ineligible">ไม่มีสิทธิ์ / ได้รับรางวัลแล้ว</option>
          </Select>
        </div>

        <DataTable
          data={filteredParticipants}
          columns={columns}
          loading={loading}
          searchPlaceholder="ค้นหารหัส ชื่อ-นามสกุล หน่วยงาน อีเมล..."
          emptyTitle="ยังไม่มีรายชื่อผู้เข้าร่วมในกิจกรรมนี้"
          emptyDescription="เพิ่มรายชื่อผ่านฟอร์ม ตาราง หรือคลิก 'นำเข้า Excel/CSV'"
        />
      </Card>

      {/* Add / Edit Single Participant Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'แก้ไขข้อมูลผู้เข้าร่วม' : 'เพิ่มรายชื่อผู้เข้าร่วม'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="รหัสผู้เข้าร่วม"
              placeholder="EMP-001"
              {...register('participant_code')}
            />
            <Input
              label="ชื่อ-นามสกุล"
              required
              placeholder="กรอกชื่อและนามสกุล"
              error={errors.full_name?.message}
              {...register('full_name')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="หน่วยงาน/แผนก" placeholder="ฝ่ายเทคโนโลยีสารสนเทศ" {...register('department')} />
            <Input
              label="อีเมล"
              type="email"
              placeholder="name@organization.com"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="เบอร์โทรศัพท์" placeholder="08x-xxx-xxxx" {...register('phone')} />
            <Select label="สถานะการเข้าร่วม" {...register('attendance_status')}>
              <option value="registered">ลงทะเบียนแล้ว</option>
              <option value="checked_in">ยืนยันเข้าร่วมแล้ว (Checked-in)</option>
              <option value="absent">ไม่มาเข้าร่วม</option>
              <option value="disqualified">ถูกตัดสิทธิ์</option>
            </Select>
          </div>

          <Textarea label="หมายเหตุ" rows={2} {...register('note')} />

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              {...register('is_eligible')}
            />
            <span>มีสิทธิ์เข้าร่วมการสุ่มรางวัล (Eligible)</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'บันทึกการแก้ไข' : 'เพิ่มรายชื่อ'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Import Excel Modal */}
      {selectedEventId && (
        <ImportExcelModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          eventId={selectedEventId}
          existingCodes={existingCodes}
          existingEmails={existingEmails}
          onImported={fetchParticipants}
        />
      )}

      {/* Editable Table Bulk Add Modal */}
      {selectedEventId && (
        <EditableTableModal
          open={editableTableOpen}
          onClose={() => setEditableTableOpen(false)}
          eventId={selectedEventId}
          onSaved={fetchParticipants}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="ยืนยันการลบรายชื่อ"
        description={`คุณต้องการลบ "${deleteTarget?.full_name ?? ''}" ออกจากกิจกรรมใช่หรือไม่? หากเคยได้รับรางวัลแล้วระบบจะไม่อนุญาตให้ลบเพื่อรักษาประวัติ`}
      />
    </div>
  )
}
