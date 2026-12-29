import { describe, expect, it } from 'vitest'
import {
  autoDetectColumnMapping,
  formatParticipantForExport,
  normalizeText,
  validateImportFile,
  validateMappedRows,
} from '@/utils/excel'

describe('Excel import utilities', () => {
  it('normalizes extra whitespace', () => {
    expect(normalizeText('  ทดสอบ   ใจดี  ')).toBe('ทดสอบ ใจดี')
    expect(normalizeText(null)).toBe('')
  })

  it('validates file extension and size', () => {
    const valid = new File(['hello'], 'list.xlsx', { type: 'application/octet-stream' })
    const invalidExt = new File(['hello'], 'list.pdf', { type: 'application/pdf' })
    const emptyFile = new File([], 'empty.xlsx')

    expect(validateImportFile(valid)).toBeNull()
    expect(validateImportFile(invalidExt)).toContain('.xlsx')
    expect(validateImportFile(emptyFile)).toContain('ว่างเปล่า')
  })

  it('auto-detects Thai and English headers', () => {
    const mapping = autoDetectColumnMapping([
      'รหัสผู้เข้าร่วม',
      'ชื่อ-นามสกุล',
      'หน่วยงาน/แผนก',
      'อีเมล',
      'เบอร์โทรศัพท์',
      'หมายเหตุ',
    ])
    expect(mapping.participant_code).toBe('รหัสผู้เข้าร่วม')
    expect(mapping.full_name).toBe('ชื่อ-นามสกุล')
    expect(mapping.department).toBe('หน่วยงาน/แผนก')
    expect(mapping.email).toBe('อีเมล')
    expect(mapping.phone).toBe('เบอร์โทรศัพท์')
    expect(mapping.note).toBe('หมายเหตุ')
  })

  it('flags missing names, invalid emails, and duplicates in file & DB', () => {
    const mapping = {
      participant_code: 'code',
      full_name: 'name',
      department: 'dept',
      email: 'email',
      phone: 'phone',
      note: 'note',
    }
    const rows = [
      { code: 'EMP-001', name: 'ทดสอบ หนึ่ง', dept: 'IT', email: 'one@example.test', phone: '', note: '' },
      { code: 'EMP-001', name: 'ซ้ำรหัสในไฟล์', dept: 'IT', email: 'two@example.test', phone: '', note: '' },
      { code: 'EMP-DB', name: 'ซ้ำรหัสใน DB', dept: 'HR', email: 'three@example.test', phone: '', note: '' },
      { code: 'EMP-004', name: '', dept: 'HR', email: 'bad-email', phone: '', note: '' },
    ]

    const result = validateMappedRows(
      rows,
      mapping,
      new Set(['emp-db']),
      new Set(['existing@example.test'])
    )

    expect(result[0].isValid).toBe(true)
    expect(result[1].isValid).toBe(false)
    expect(result[1].errors[0]).toContain('ซ้ำภายในไฟล์')
    expect(result[2].isValid).toBe(false)
    expect(result[2].errors[0]).toContain('ซ้ำกับข้อมูลในระบบ')
    expect(result[3].isValid).toBe(false)
    expect(result[3].errors).toHaveLength(2)
  })

  it('masks sensitive email and phone when PDPA masking is enabled', () => {
    const exported = formatParticipantForExport(
      {
        participant_code: 'EMP-001',
        full_name: 'ทดสอบ ใจดี',
        department: 'IT',
        email: 'somchai@example.test',
        phone: '081-234-5678',
        is_eligible: true,
      },
      true
    )
    expect(exported.อีเมล).toBe('so***@example.test')
    expect(exported.เบอร์โทรศัพท์).toBe('081-***-678')
    expect(exported.สถานะผลการสุ่ม).toBe('ยังไม่ได้ยืนยันผล')
  })

  it('includes confirmed draw status and prize name when winInfo is provided', () => {
    const exported = formatParticipantForExport(
      {
        participant_code: 'EMP-002',
        full_name: 'สมหญิง โชคดี',
        department: 'HR',
        attendance_status: 'checked_in',
        is_eligible: false,
      },
      false,
      { confirmed: true, prizeNames: 'รางวัลที่ 1', drawnAt: '29 ธ.ค. 2569 10:00' }
    )
    expect(exported.สถานะการเข้าร่วม).toBe('ยืนยันเข้าร่วมแล้ว')
    expect(exported.สถานะผลการสุ่ม).toBe('ยืนยันผลแล้ว')
    expect(exported.รางวัลที่ได้รับ).toBe('รางวัลที่ 1')
  })
})
