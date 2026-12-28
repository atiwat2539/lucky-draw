import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { getFriendlyErrorMessage } from '@/utils/format'

interface EditableRow {
  tempId: string
  participant_code: string
  full_name: string
  department: string
  email: string
  phone: string
  note: string
}

function createEmptyRow(): EditableRow {
  return {
    tempId: crypto.randomUUID(),
    participant_code: '',
    full_name: '',
    department: '',
    email: '',
    phone: '',
    note: '',
  }
}

export function EditableTableModal({
  open,
  onClose,
  eventId,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  eventId: string
  onSaved: () => Promise<void>
}) {
  const [rows, setRows] = useState<EditableRow[]>([createEmptyRow(), createEmptyRow(), createEmptyRow()])
  const [saving, setSaving] = useState(false)

  const updateCell = (tempId: string, field: keyof Omit<EditableRow, 'tempId'>, value: string) => {
    setRows((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, [field]: value } : r)))
  }

  const addRow = () => setRows((prev) => [...prev, createEmptyRow()])
  const removeRow = (tempId: string) =>
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.tempId !== tempId) : prev))

  const handleSave = async () => {
    const nonEmpty = rows.filter(
      (r) =>
        r.full_name.trim() ||
        r.participant_code.trim() ||
        r.email.trim() ||
        r.department.trim()
    )

    if (nonEmpty.length === 0) {
      toast.error('กรุณากรอกข้อมูลอย่างน้อย 1 แถว')
      return
    }

    const missingName = nonEmpty.findIndex((r) => !r.full_name.trim())
    if (missingName >= 0) {
      toast.error(`แถวที่ ${missingName + 1} ยังไม่ได้กรอกชื่อ-นามสกุล`)
      return
    }

    setSaving(true)
    try {
      const payload = nonEmpty.map((r) => ({
        event_id: eventId,
        participant_code: r.participant_code.trim() || null,
        full_name: r.full_name.trim(),
        department: r.department.trim(),
        email: r.email.trim() ? r.email.trim().toLowerCase() : null,
        phone: r.phone.trim(),
        note: r.note.trim(),
        attendance_status: 'registered' as const,
        is_eligible: true,
      }))

      const { error } = await supabase.from('participants').insert(payload)
      if (error) throw error

      toast.success(`เพิ่มรายชื่อสำเร็จ ${payload.length} รายการ`)
      setRows([createEmptyRow(), createEmptyRow(), createEmptyRow()])
      await onSaved()
      onClose()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="เพิ่มหลายรายชื่อผ่านตาราง (Editable Table)"
      description="เพิ่ม แก้ไข หรือลบแถวได้ทันที ระบบจะตรวจสอบรหัสและอีเมลซ้ำกับฐานข้อมูลอัตโนมัติ"
      size="xl"
    >
      <div className="space-y-4">
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="px-2 py-2.5 text-center">#</th>
                <th className="px-2 py-2.5">รหัสผู้เข้าร่วม</th>
                <th className="px-2 py-2.5">ชื่อ-นามสกุล *</th>
                <th className="px-2 py-2.5">หน่วยงาน/แผนก</th>
                <th className="px-2 py-2.5">อีเมล</th>
                <th className="px-2 py-2.5">เบอร์โทร</th>
                <th className="px-2 py-2.5">หมายเหตุ</th>
                <th className="px-2 py-2.5 text-center">ลบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r, index) => (
                <tr key={r.tempId}>
                  <td className="px-2 py-1.5 text-center text-slate-400">{index + 1}</td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.participant_code}
                      onChange={(e) => updateCell(r.tempId, 'participant_code', e.target.value)}
                      placeholder="EMP-001"
                      className="w-28 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.full_name}
                      onChange={(e) => updateCell(r.tempId, 'full_name', e.target.value)}
                      placeholder="ชื่อ-นามสกุล"
                      className="w-44 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.department}
                      onChange={(e) => updateCell(r.tempId, 'department', e.target.value)}
                      placeholder="แผนก/ฝ่าย"
                      className="w-36 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.email}
                      onChange={(e) => updateCell(r.tempId, 'email', e.target.value)}
                      placeholder="name@example.com"
                      className="w-40 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.phone}
                      onChange={(e) => updateCell(r.tempId, 'phone', e.target.value)}
                      placeholder="08x-xxx-xxxx"
                      className="w-28 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <input
                      value={r.note}
                      onChange={(e) => updateCell(r.tempId, 'note', e.target.value)}
                      placeholder="หมายเหตุ"
                      className="w-32 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(r.tempId)}
                      className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      title="ลบแถว"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={addRow}>
            <Plus className="h-3.5 w-3.5" />
            เพิ่มแถว
          </Button>
          <div className="flex gap-2.5">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="button" onClick={handleSave} loading={saving}>
              บันทึกทั้งหมด
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
