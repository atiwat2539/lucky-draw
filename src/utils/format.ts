export function formatDateTime(
  value: string | Date | null | undefined,
  timeZone = 'Asia/Bangkok'
): string {
  if (!value) return '-'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('th-TH', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatDateOnly(
  value: string | Date | null | undefined,
  timeZone = 'Asia/Bangkok'
): string {
  if (!value) return '-'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('th-TH', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date)
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '-'
  const [local, domain] = email.split('@')
  if (!domain) return '***'
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`
  return `${local.slice(0, 2)}***@${domain}`
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '-'
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 4) return '***'
  return `${digits.slice(0, 3)}-***-${digits.slice(-3)}`
}

export function formatNumber(n: number | null | undefined): string {
  return new Intl.NumberFormat('th-TH').format(n ?? 0)
}

/**
 * Natural ascending sort by event_code (e.g. GIFT-01, GIFT-02, ..., GIFT-10).
 */
export function sortEventsByCode<T extends { event_code: string }>(events: T[]): T[] {
  return [...events].sort((a, b) =>
    a.event_code.localeCompare(b.event_code, undefined, { numeric: true, sensitivity: 'base' })
  )
}

/**
 * Translates raw Supabase/PostgreSQL error objects into user-friendly Thai messages
 * without exposing stack traces or internal SQL details.
 */
export function getFriendlyErrorMessage(error: unknown): string {
  if (!error) return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'

  const raw =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : ''

  const code =
    typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : ''

  if (raw.includes('NO_ELIGIBLE_PARTICIPANTS')) {
    return 'ไม่มีผู้เข้าร่วมที่มีสิทธิ์ลุ้นรางวัลในเงื่อนไขนี้'
  }
  if (raw.includes('NO_OPEN_PRIZES')) {
    return 'ไม่มีรายการของรางวัลที่เปิดให้สุ่มในกิจกรรมนี้ กรุณาเพิ่มหรือเปิดสถานะของรางวัลก่อน'
  }
  if (raw.includes('PARTICIPANT_NOT_ELIGIBLE')) {
    return 'ผู้เข้าร่วมรายนี้ไม่มีสิทธิ์รับรางวัลในขณะนี้ (อาจได้รับรางวัลไปแล้วหรือถูกตัดสิทธิ์)'
  }
  if (raw.includes('INSUFFICIENT_ELIGIBLE_PARTICIPANTS')) {
    const colonIdx = raw.indexOf(':')
    return colonIdx >= 0
      ? raw.slice(colonIdx + 1).trim()
      : 'จำนวนผู้มีสิทธิ์คงเหลือน้อยกว่าจำนวนรางวัลที่ต้องการสุ่ม'
  }
  if (raw.includes('EVENT_NOT_ACTIVE')) {
    return 'กิจกรรมต้องอยู่ในสถานะ "กำลังดำเนินการ" (Active) จึงจะสุ่มรางวัลได้'
  }
  if (raw.includes('CATEGORY_CLOSED')) {
    return 'ประเภทรางวัลนี้ถูกปิดการจับรางวัลแล้ว'
  }
  if (raw.includes('FORBIDDEN') || raw.includes('PERMISSION_DENIED')) {
    const colonIdx = raw.indexOf(':')
    return colonIdx >= 0 ? raw.slice(colonIdx + 1).trim() : 'คุณไม่มีสิทธิ์ดำเนินการนี้'
  }
  if (raw.includes('UNAUTHORIZED')) {
    return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
  }
  if (raw.includes('LAST_ADMIN')) {
    return 'ไม่สามารถลดสิทธิ์หรือปิดการใช้งานผู้ดูแลระบบคนสุดท้ายได้'
  }
  if (raw.includes('ALREADY_CANCELLED')) {
    return 'ผลการสุ่มรอบนี้ถูกยกเลิกไปแล้ว'
  }
  if (raw.includes('REASON_REQUIRED')) {
    return 'กรุณาระบุเหตุผลในการยกเลิกผลการสุ่ม'
  }
  if (code === '23505' || raw.includes('duplicate key value')) {
    if (raw.includes('uq_participants_event_code')) {
      return 'รหัสผู้เข้าร่วมซ้ำกับข้อมูลที่มีอยู่ในกิจกรรมนี้'
    }
    if (raw.includes('uq_participants_event_email')) {
      return 'อีเมลซ้ำกับข้อมูลที่มีอยู่ในกิจกรรมนี้'
    }
    if (raw.includes('event_code')) {
      return 'รหัสกิจกรรมนี้มีอยู่ในระบบแล้ว'
    }
    return 'ข้อมูลซ้ำกับรายการที่มีอยู่ในระบบแล้ว'
  }
  if (code === '23503' || raw.includes('foreign key constraint')) {
    return 'ไม่สามารถลบรายการนี้ได้ เนื่องจากมีประวัติการสุ่มหรือข้อมูลที่เกี่ยวข้องอยู่'
  }
  if (code === '42501' || raw.toLowerCase().includes('row-level security')) {
    return 'คุณไม่มีสิทธิ์ทำรายการนี้ตามนโยบายความปลอดภัย (RLS) กรุณาตรวจสอบว่าบัญชีมีบทบาท Admin หรือ Staff ที่ได้รับมอบหมาย'
  }
  if (code === '23514' || raw.includes('chk_events_dates')) {
    return 'ข้อมูลไม่ตรงตามเงื่อนไขที่กำหนด (เช่น วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น)'
  }
  if (code === '42P01' || code === 'PGRST205' || raw.includes('schema cache')) {
    return 'ไม่พบตารางหรือฟังก์ชันในฐานข้อมูล กรุณาตรวจสอบว่ารัน SQL Migration ครบถ้วนแล้ว'
  }
  if (raw.includes('Invalid API key') || raw.includes('JWT')) {
    return 'คีย์เชื่อมต่อ Supabase ไม่ถูกต้องหรือเซสชันหมดอายุ กรุณาตรวจสอบ VITE_SUPABASE_ANON_KEY หรือเข้าสู่ระบบใหม่'
  }
  if (raw.includes('Invalid login credentials')) {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  }
  if (raw.includes('Email not confirmed')) {
    return 'กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ'
  }
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือการตั้งค่า Supabase'
  }

  if (typeof console !== 'undefined') {
    console.error('[LuckyDraw Error]', error)
  }

  if (code) {
    return `เกิดข้อผิดพลาดในการดำเนินการ (รหัส: ${code}) กรุณาลองใหม่อีกครั้ง`
  }

  return 'เกิดข้อผิดพลาดในการดำเนินการ กรุณาลองใหม่อีกครั้ง'
}
