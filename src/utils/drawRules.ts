import type {
  AttendanceStatus,
  EventStatus,
  Participant,
  PrizeCategory,
  RepeatPolicy,
} from '@/types/database'

export const REPEAT_POLICY_LABELS: Record<RepeatPolicy, string> = {
  once_per_event: 'ตัดสิทธิ์ทุกประเภทรางวัลในกิจกรรม (ได้รับรางวัลได้ 1 ครั้ง/กิจกรรม)',
  once_per_category: 'ตัดสิทธิ์เฉพาะประเภทรางวัลเดิม (ลุ้นรางวัลประเภทอื่นได้)',
  allow_repeat: 'อนุญาตให้สุ่มซ้ำได้ (ไม่เกินจำนวนครั้งสูงสุดที่กำหนด)',
}

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'ฉบับร่าง (Draft)',
  active: 'กำลังดำเนินการ (Active)',
  completed: 'เสร็จสิ้น (Completed)',
  archived: 'เก็บถาวร (Archived)',
}

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  registered: 'ลงทะเบียนแล้ว',
  checked_in: 'ยืนยันเข้าร่วมแล้ว',
  absent: 'ไม่มาเข้าร่วม',
  disqualified: 'ถูกตัดสิทธิ์',
}

export interface ActiveWinRecord {
  event_id: string
  prize_category_id: string
  participant_id: string
  is_active: boolean
}

/**
 * Pure client-side mirror of the PostgreSQL eligibility rules.
 * Used for previewing eligible pool & unit testing.
 * The authoritative check and CSPRNG selection ALWAYS execute inside PostgreSQL `execute_lucky_draw`.
 */
export function filterEligibleParticipants(
  participants: Participant[],
  category: PrizeCategory,
  activeWins: ActiveWinRecord[]
): Participant[] {
  const requireCheckedIn = Boolean(category.eligibility_filter?.require_checked_in)
  const allowedDepartments =
    category.eligibility_filter?.departments && category.eligibility_filter.departments.length > 0
      ? new Set(category.eligibility_filter.departments)
      : null

  return participants.filter((p) => {
    if (p.event_id !== category.event_id) return false
    if (!p.is_eligible) return false
    if (p.attendance_status === 'disqualified') return false
    if (requireCheckedIn && p.attendance_status !== 'checked_in') return false
    if (allowedDepartments && (!p.department || !allowedDepartments.has(p.department))) {
      return false
    }

    const participantEventWins = activeWins.filter(
      (w) => w.is_active && w.event_id === category.event_id && w.participant_id === p.id
    )

    if (category.repeat_policy === 'once_per_event') {
      return participantEventWins.length === 0
    }
    if (category.repeat_policy === 'once_per_category') {
      return !participantEventWins.some((w) => w.prize_category_id === category.id)
    }
    if (category.repeat_policy === 'allow_repeat') {
      return participantEventWins.length < category.max_wins_per_participant
    }
    return false
  })
}

export interface DrawReadinessResult {
  canDraw: boolean
  reason?: string
}

export function evaluateDrawReadiness(params: {
  eventStatus: EventStatus | null
  categoryStatus: 'open' | 'closed' | null
  eligibleCount: number
  requestedWinnerCount: number
}): DrawReadinessResult {
  if (params.eventStatus !== 'active') {
    return {
      canDraw: false,
      reason: 'กิจกรรมต้องอยู่ในสถานะกำลังดำเนินการ (Active) ก่อนเริ่มสุ่ม',
    }
  }
  if (params.categoryStatus !== 'open') {
    return {
      canDraw: false,
      reason: 'ประเภทรางวัลนี้ถูกปิดการจับรางวัลแล้ว',
    }
  }
  if (params.requestedWinnerCount <= 0) {
    return {
      canDraw: false,
      reason: 'จำนวนผู้ได้รับรางวัลต้องมากกว่า 0',
    }
  }
  if (params.eligibleCount <= 0) {
    return {
      canDraw: false,
      reason: 'ไม่มีผู้เข้าร่วมที่มีสิทธิ์ลุ้นรางวัลในเงื่อนไขนี้',
    }
  }
  if (params.eligibleCount < params.requestedWinnerCount) {
    return {
      canDraw: false,
      reason: `จำนวนผู้มีสิทธิ์คงเหลือ (${params.eligibleCount} คน) น้อยกว่าจำนวนรางวัลที่ต้องการสุ่ม (${params.requestedWinnerCount} คน)`,
    }
  }
  return { canDraw: true }
}
