import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/FormControls'
import { Badge } from '@/components/ui/Surface'
import {
  autoDetectColumnMapping,
  downloadParticipantTemplate,
  readSpreadsheetFile,
  validateImportFile,
  validateMappedRows,
  type ColumnMapping,
  type RawSpreadsheetData,
} from '@/utils/excel'
import { getFriendlyErrorMessage } from '@/utils/format'

interface ImportExcelModalProps {
  open: boolean
  onClose: () => void
  eventId: string
  existingCodes: Set<string>
  existingEmails: Set<string>
  onImported: () => Promise<void>
}

interface ImportSummary {
  total: number
  inserted: number
  skipped: number
  failedBatches: string[]
}

const BATCH_SIZE = 200

export function ImportExcelModal({
  open,
  onClose,
  eventId,
  existingCodes,
  existingEmails,
  onImported,
}: ImportExcelModalProps) {
  const [fileName, setFileName] = useState('')
  const [rawData, setRawData] = useState<RawSpreadsheetData | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping>({
    participant_code: '',
    full_name: '',
    department: '',
    email: '',
    phone: '',
    note: '',
  })
  const [importMode, setImportMode] = useState<'skip_invalid' | 'abort_on_error'>('skip_invalid')
  const [importing, setImporting] = useState(false)
  const [batchProgress, setBatchProgress] = useState('')
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  const resetState = () => {
    setFileName('')
    setRawData(null)
    setSummary(null)
    setBatchProgress('')
  }

  const handleClose = () => {
    resetState()
    onClose()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const fileError = validateImportFile(file)
    if (fileError) {
      toast.error(fileError)
      return
    }

    try {
      const parsed = await readSpreadsheetFile(file)
      if (parsed.rows.length === 0) {
        toast.error('ไม่พบแถวข้อมูลในไฟล์ที่เลือก')
        return
      }
      setFileName(file.name)
      setRawData(parsed)
      setMapping(autoDetectColumnMapping(parsed.headers))
      setSummary(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ได้')
    }
  }

  const validatedRows = useMemo(() => {
    if (!rawData) return []
    return validateMappedRows(rawData.rows, mapping, existingCodes, existingEmails)
  }, [rawData, mapping, existingCodes, existingEmails])

  const validRows = useMemo(() => validatedRows.filter((r) => r.isValid), [validatedRows])
  const invalidRows = useMemo(() => validatedRows.filter((r) => !r.isValid), [validatedRows])

  const handleExecuteImport = async () => {
    if (!rawData) return
    if (!mapping.full_name) {
      toast.error('กรุณาจับคู่คอลัมน์ "ชื่อ-นามสกุล" ก่อนนำเข้า')
      return
    }
    if (importMode === 'abort_on_error' && invalidRows.length > 0) {
      toast.error(
        `พบแถวที่ข้อมูลผิดพลาด ${invalidRows.length} แถว ระบบยกเลิกการนำเข้าตามโหมดที่เลือก`
      )
      return
    }
    if (validRows.length === 0) {
      toast.error('ไม่มีแถวข้อมูลที่ถูกต้องสำหรับนำเข้า')
      return
    }

    setImporting(true)
    const failedBatches: string[] = []
    let inserted = 0

    try {
      const totalBatches = Math.ceil(validRows.length / BATCH_SIZE)
      for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
        const batchIdx = Math.floor(i / BATCH_SIZE) + 1
        setBatchProgress(`กำลังบันทึกชุดข้อมูล ${batchIdx} / ${totalBatches}...`)
        const slice = validRows.slice(i, i + BATCH_SIZE).map((r) => ({
          event_id: eventId,
          participant_code: r.participant_code,
          full_name: r.full_name,
          department: r.department,
          email: r.email,
          phone: r.phone,
          note: r.note,
          attendance_status: 'registered' as const,
          is_eligible: true,
        }))

        const { data, error } = await supabase.from('participants').insert(slice).select('id')
        if (error) {
          failedBatches.push(`ชุดที่ ${batchIdx}: ${getFriendlyErrorMessage(error)}`)
        } else {
          inserted += data?.length ?? slice.length
        }
      }

      const result: ImportSummary = {
        total: validatedRows.length,
        inserted,
        skipped: invalidRows.length,
        failedBatches,
      }
      setSummary(result)

      if (inserted > 0) {
        await onImported()
        toast.success(`นำเข้าข้อมูลสำเร็จ ${inserted} รายการ`)
      } else {
        toast.error('ไม่สามารถนำเข้าข้อมูลได้ กรุณาตรวจสอบรายละเอียดข้อผิดพลาด')
      }
    } finally {
      setImporting(false)
      setBatchProgress('')
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="นำเข้ารายชื่อจากไฟล์ Excel / CSV"
      description="อ่านและตรวจสอบข้อมูลในเบราว์เซอร์ก่อนบันทึกลงฐานข้อมูล (ไม่ส่งไฟล์ไปยังบริการภายนอก)"
      size="xl"
    >
      <div className="space-y-5">
        {/* Step 1: Upload File */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">
                {fileName || 'เลือกไฟล์ .xlsx, .xls หรือ .csv (ขนาดไม่เกิน 10 MB)'}
              </p>
              <p className="text-xs text-slate-500">
                รองรับภาษาไทย และสามารถจับคู่หัวคอลัมน์เองได้หลังเลือกไฟล์
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={downloadParticipantTemplate}>
              ดาวน์โหลดไฟล์ตัวอย่าง
            </Button>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700">
              <Upload className="h-3.5 w-3.5" />
              เลือกไฟล์
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Step 2: Column Mapping */}
        {rawData && (
          <>
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                จับคู่คอลัมน์จากไฟล์กับฟิลด์ในระบบ
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ['full_name', 'ชื่อ-นามสกุล (จำเป็น)'],
                    ['participant_code', 'รหัสผู้เข้าร่วม'],
                    ['department', 'หน่วยงาน/แผนก'],
                    ['email', 'อีเมล'],
                    ['phone', 'เบอร์โทรศัพท์'],
                    ['note', 'หมายเหตุ'],
                  ] as const
                ).map(([field, label]) => (
                  <Select
                    key={field}
                    label={label}
                    value={mapping[field]}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [field]: e.target.value }))}
                  >
                    <option value="">-- ไม่นำเข้าฟิลด์นี้ --</option>
                    {rawData.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                ))}
              </div>
            </div>

            {/* Step 3: Validation Summary & Mode */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">ทั้งหมด {validatedRows.length} แถว</Badge>
                <Badge variant="success">ถูกต้อง {validRows.length} แถว</Badge>
                <Badge variant={invalidRows.length > 0 ? 'danger' : 'default'}>
                  ผิดพลาด/ซ้ำ {invalidRows.length} แถว
                </Badge>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'skip_invalid'}
                    onChange={() => setImportMode('skip_invalid')}
                  />
                  ข้ามแถวที่ผิดพลาดและนำเข้าเฉพาะแถวที่ถูกต้อง
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'abort_on_error'}
                    onChange={() => setImportMode('abort_on_error')}
                  />
                  ยกเลิกทั้งหมดหากพบข้อผิดพลาด
                </label>
              </div>
            </div>

            {/* Step 4: Preview Table */}
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 font-semibold text-slate-700">
                  <tr>
                    <th className="px-3 py-2">แถว</th>
                    <th className="px-3 py-2">รหัส</th>
                    <th className="px-3 py-2">ชื่อ-นามสกุล</th>
                    <th className="px-3 py-2">หน่วยงาน</th>
                    <th className="px-3 py-2">อีเมล</th>
                    <th className="px-3 py-2">สถานะการตรวจสอบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {validatedRows.slice(0, 100).map((r) => (
                    <tr key={r.rowNumber} className={r.isValid ? '' : 'bg-rose-50/70'}>
                      <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                      <td className="px-3 py-2">{r.participant_code ?? '-'}</td>
                      <td className="px-3 py-2 font-medium">{r.full_name || '-'}</td>
                      <td className="px-3 py-2">{r.department || '-'}</td>
                      <td className="px-3 py-2">{r.email ?? '-'}</td>
                      <td className="px-3 py-2">
                        {r.isValid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> พร้อมนำเข้า
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            {r.errors.join(', ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {validatedRows.length > 100 && (
                <p className="bg-slate-50 px-3 py-2 text-center text-xs text-slate-500">
                  แสดงตัวอย่าง 100 แถวแรก จากทั้งหมด {validatedRows.length} แถว
                </p>
              )}
            </div>
          </>
        )}

        {/* Import Result Summary */}
        {summary && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">สรุปผลการนำเข้าข้อมูล</p>
            <ul className="mt-1.5 list-inside list-disc text-xs space-y-0.5">
              <li>จำนวนแถวทั้งหมด: {summary.total}</li>
              <li>นำเข้าสำเร็จ: {summary.inserted}</li>
              <li>ข้าม (ข้อมูลไม่ครบ/ซ้ำ): {summary.skipped}</li>
              <li>ชุดข้อมูลที่ผิดพลาด: {summary.failedBatches.length}</li>
            </ul>
            {summary.failedBatches.length > 0 && (
              <div className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">
                {summary.failedBatches.map((m, idx) => (
                  <p key={idx}>{m}</p>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-indigo-600">{batchProgress}</span>
          <div className="flex gap-2.5">
            <Button type="button" variant="outline" onClick={handleClose} disabled={importing}>
              ปิดหน้าต่าง
            </Button>
            <Button
              type="button"
              onClick={handleExecuteImport}
              loading={importing}
              disabled={!rawData || validRows.length === 0}
            >
              ยืนยันนำเข้า ({validRows.length} รายการ)
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
