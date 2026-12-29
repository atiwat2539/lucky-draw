import * as XLSX from 'xlsx'
import { maskEmail, maskPhone } from './format'

export const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.xls', '.csv'] as const

export interface ColumnMapping {
  participant_code: string
  full_name: string
  department: string
  email: string
  phone: string
  note: string
}

export interface ParsedParticipantRow {
  rowNumber: number
  participant_code: string | null
  full_name: string
  department: string
  email: string | null
  phone: string
  note: string
  errors: string[]
  isValid: boolean
}

export interface RawSpreadsheetData {
  headers: string[]
  rows: Record<string, unknown>[]
}

export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim().replace(/\s+/g, ' ')
}

export function validateImportFile(file: File): string | null {
  const lowerName = file.name.toLowerCase()
  const hasValidExt = ALLOWED_IMPORT_EXTENSIONS.some((ext) => lowerName.endsWith(ext))
  if (!hasValidExt) {
    return 'รองรับเฉพาะไฟล์ .xlsx, .xls หรือ .csv เท่านั้น'
  }
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return 'ขนาดไฟล์ต้องไม่เกิน 10 MB'
  }
  if (file.size === 0) {
    return 'ไฟล์ว่างเปล่า ไม่มีข้อมูล'
  }
  return null
}

export async function readSpreadsheetFile(file: File): Promise<RawSpreadsheetData> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) {
    throw new Error('ไม่พบชีตข้อมูลในไฟล์')
  }
  const sheet = workbook.Sheets[firstSheetName]
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  })
  const headerMatrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    range: 0,
    blankrows: false,
  })
  const headers = (headerMatrix[0] ?? [])
    .map((h) => normalizeText(h))
    .filter((h) => h.length > 0)

  return { headers, rows: rawRows }
}

const HEADER_HINTS: Record<keyof ColumnMapping, string[]> = {
  participant_code: ['รหัส', 'code', 'id', 'employee', 'emp', 'participant_code'],
  full_name: ['ชื่อ', 'name', 'fullname', 'full_name', 'ชื่อ-นามสกุล', 'ชื่อสกุล'],
  department: ['หน่วยงาน', 'แผนก', 'ฝ่าย', 'dept', 'department', 'org', 'team'],
  email: ['อีเมล', 'email', 'e-mail', 'mail'],
  phone: ['เบอร์', 'โทร', 'phone', 'tel', 'mobile'],
  note: ['หมายเหตุ', 'note', 'remark', 'comment'],
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    participant_code: '',
    full_name: '',
    department: '',
    email: '',
    phone: '',
    note: '',
  }

  for (const field of Object.keys(HEADER_HINTS) as Array<keyof ColumnMapping>) {
    const hints = HEADER_HINTS[field]
    const matched = headers.find((h) => {
      const lower = h.toLowerCase()
      return hints.some((hint) => lower.includes(hint))
    })
    if (matched) {
      mapping[field] = matched
    }
  }

  return mapping
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateMappedRows(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  existingCodes: Set<string>,
  existingEmails: Set<string>
): ParsedParticipantRow[] {
  const seenCodes = new Set<string>()
  const seenEmails = new Set<string>()

  return rows.map((raw, index) => {
    const rowNumber = index + 2 // Row 1 is header
    const participant_code = mapping.participant_code
      ? normalizeText(raw[mapping.participant_code]) || null
      : null
    const full_name = mapping.full_name ? normalizeText(raw[mapping.full_name]) : ''
    const department = mapping.department ? normalizeText(raw[mapping.department]) : ''
    const emailRaw = mapping.email ? normalizeText(raw[mapping.email]) : ''
    const email = emailRaw ? emailRaw.toLowerCase() : null
    const phone = mapping.phone ? normalizeText(raw[mapping.phone]) : ''
    const note = mapping.note ? normalizeText(raw[mapping.note]) : ''

    const errors: string[] = []

    if (!full_name) {
      errors.push('ไม่มีชื่อ-นามสกุล')
    }

    if (email && !EMAIL_REGEX.test(email)) {
      errors.push('รูปแบบอีเมลไม่ถูกต้อง')
    }

    if (participant_code) {
      const codeKey = participant_code.toLowerCase()
      if (existingCodes.has(codeKey)) {
        errors.push(`รหัสผู้เข้าร่วม "${participant_code}" ซ้ำกับข้อมูลในระบบ`)
      } else if (seenCodes.has(codeKey)) {
        errors.push(`รหัสผู้เข้าร่วม "${participant_code}" ซ้ำภายในไฟล์`)
      } else {
        seenCodes.add(codeKey)
      }
    }

    if (email) {
      if (existingEmails.has(email)) {
        errors.push(`อีเมล "${email}" ซ้ำกับข้อมูลในระบบ`)
      } else if (seenEmails.has(email)) {
        errors.push(`อีเมล "${email}" ซ้ำภายในไฟล์`)
      } else {
        seenEmails.add(email)
      }
    }

    return {
      rowNumber,
      participant_code,
      full_name,
      department,
      email,
      phone,
      note,
      errors,
      isValid: errors.length === 0,
    }
  })
}

export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  fileName: string,
  sheetName = 'Data'
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`)
}

export function exportRowsToCsv(
  rows: Record<string, string | number | boolean | null | undefined>[],
  fileName: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const csv = XLSX.utils.sheet_to_csv(worksheet)
  // Prefix UTF-8 BOM so Thai characters open cleanly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function formatParticipantForExport(
  p: {
    participant_code?: string | null
    full_name: string
    department?: string | null
    email?: string | null
    phone?: string | null
    note?: string | null
    attendance_status?: string
    is_eligible?: boolean
  },
  maskSensitive: boolean,
  winInfo?: {
    confirmed: boolean
    prizeNames?: string
    drawnAt?: string
  }
) {
  const attendanceMap: Record<string, string> = {
    registered: 'ลงทะเบียนแล้ว',
    checked_in: 'ยืนยันเข้าร่วมแล้ว',
    absent: 'ไม่มาเข้าร่วม',
    disqualified: 'ถูกตัดสิทธิ์',
  }

  return {
    รหัสผู้เข้าร่วม: p.participant_code ?? '',
    'ชื่อ-นามสกุล': p.full_name,
    'หน่วยงาน/แผนก': p.department ?? '',
    อีเมล: maskSensitive ? maskEmail(p.email) : (p.email ?? ''),
    เบอร์โทรศัพท์: maskSensitive ? maskPhone(p.phone) : (p.phone ?? ''),
    สถานะการเข้าร่วม: attendanceMap[p.attendance_status ?? ''] ?? (p.attendance_status ?? ''),
    สถานะผลการสุ่ม: winInfo?.confirmed ? 'ยืนยันผลแล้ว' : 'ยังไม่ได้ยืนยันผล',
    รางวัลที่ได้รับ: winInfo?.prizeNames || '-',
    วันเวลาที่ยืนยันผล: winInfo?.drawnAt || '-',
    สิทธิ์ลุ้นรางวัล: p.is_eligible ? 'มีสิทธิ์' : 'ไม่มีสิทธิ์',
    หมายเหตุ: p.note ?? '',
  }
}

export function downloadParticipantTemplate(): void {
  const sampleRows = [
    {
      รหัสผู้เข้าร่วม: 'EMP-001',
      'ชื่อ-นามสกุล': 'ทดสอบ ใจดี',
      'หน่วยงาน/แผนก': 'ฝ่ายเทคโนโลยีสารสนเทศ',
      อีเมล: 'demo001@example.test',
      เบอร์โทรศัพท์: '080-000-0001',
      หมายเหตุ: 'ตัวอย่างข้อมูล (ลบออกก่อนนำเข้าจริง)',
    },
    {
      รหัสผู้เข้าร่วม: 'EMP-002',
      'ชื่อ-นามสกุล': 'สมมติ รักเรียน',
      'หน่วยงาน/แผนก': 'ฝ่ายทรัพยากรบุคคล',
      อีเมล: 'demo002@example.test',
      เบอร์โทรศัพท์: '080-000-0002',
      หมายเหตุ: '',
    },
  ]
  exportRowsToExcel(sampleRows, 'excel-template.xlsx', 'Participants')
}
