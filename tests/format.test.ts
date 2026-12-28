import { describe, expect, it } from 'vitest'
import { getFriendlyErrorMessage, maskEmail, maskPhone } from '@/utils/format'

describe('format & error helpers', () => {
  it('masks email and phone cleanly', () => {
    expect(maskEmail('admin@org.co.th')).toBe('ad***@org.co.th')
    expect(maskEmail(null)).toBe('-')
    expect(maskPhone('0891234567')).toBe('089-***-567')
  })

  it('translates database and RPC error codes to user-friendly Thai messages', () => {
    expect(getFriendlyErrorMessage({ message: 'NO_ELIGIBLE_PARTICIPANTS: none' })).toContain(
      'ไม่มีผู้เข้าร่วมที่มีสิทธิ์'
    )
    expect(getFriendlyErrorMessage({ code: '23505', message: 'uq_participants_event_code' })).toContain(
      'รหัสผู้เข้าร่วมซ้ำ'
    )
    expect(getFriendlyErrorMessage({ code: '23503', message: 'foreign key constraint' })).toContain(
      'ไม่สามารถลบรายการนี้ได้'
    )
    expect(getFriendlyErrorMessage({ message: 'LAST_ADMIN: cannot demote' })).toContain(
      'ผู้ดูแลระบบคนสุดท้าย'
    )
  })
})
