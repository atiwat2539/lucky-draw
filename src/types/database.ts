export type UserRole = 'admin' | 'staff' | 'viewer'

export type EventStatus = 'draft' | 'active' | 'completed' | 'archived'

export type AttendanceStatus = 'registered' | 'checked_in' | 'absent' | 'disqualified'

export type RepeatPolicy = 'once_per_event' | 'once_per_category' | 'allow_repeat'

export type PrizeStatus = 'open' | 'closed'

export type PrizeItemStatus = 'available' | 'claimed' | 'disabled'

export interface PrizeItem {
  id: string
  event_id: string
  prize_category_id: string
  name: string
  description: string | null
  item_value: string | null
  quantity: number
  remaining_quantity: number
  icon: string | null
  status: PrizeItemStatus
  created_at: string
  updated_at: string
}

export type DrawSessionStatus = 'completed' | 'cancelled'

export interface Profile {
  id: string
  email: string | null
  full_name: string
  role: UserRole
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface EventRecord {
  id: string
  event_code: string
  name: string
  description: string | null
  start_at: string | null
  end_at: string | null
  status: EventStatus
  note: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface EventStaff {
  event_id: string
  user_id: string
  assigned_by: string | null
  created_at: string
}

export interface Participant {
  id: string
  event_id: string
  participant_code: string | null
  full_name: string
  department: string | null
  email: string | null
  phone: string | null
  note: string | null
  attendance_status: AttendanceStatus
  is_eligible: boolean
  created_at: string
  updated_at: string
}

export interface EligibilityFilter {
  departments?: string[]
  require_checked_in?: boolean
}

export interface PrizeCategory {
  id: string
  event_id: string
  name: string
  description: string | null
  prize_value?: string | null
  icon?: string | null
  winner_count: number
  draw_order: number
  repeat_policy: RepeatPolicy
  max_wins_per_participant: number
  eligibility_filter: EligibilityFilter
  status: PrizeStatus
  created_at: string
  updated_at: string
}

export interface DrawSession {
  id: string
  event_id: string
  prize_category_id: string
  drawn_by: string | null
  eligible_count: number
  winner_count: number
  status: DrawSessionStatus
  rules_snapshot: Record<string, unknown>
  commitment_hash: string | null
  note: string | null
  drawn_at: string
  cancelled_at: string | null
  cancelled_by: string | null
  cancellation_reason: string | null
  event?: Pick<EventRecord, 'id' | 'event_code' | 'name'>
  prize_category?: Pick<PrizeCategory, 'id' | 'name'>
  operator?: Pick<Profile, 'id' | 'full_name' | 'email'>
  canceller?: Pick<Profile, 'id' | 'full_name' | 'email'>
  winners?: DrawWinnerWithParticipant[]
}

export interface DrawWinner {
  id: string
  draw_session_id: string
  event_id: string
  prize_category_id: string
  participant_id: string
  draw_rank: number
  is_active: boolean
  created_at: string
}

export interface DrawWinnerWithParticipant extends DrawWinner {
  participant?: Pick<
    Participant,
    'id' | 'participant_code' | 'full_name' | 'department' | 'email' | 'phone'
  >
}

export interface ExecuteDrawWinner {
  draw_winner_id: string
  draw_rank: number
  participant_id: string
  participant_code: string | null
  full_name: string
  department: string | null
  email: string | null
  phone: string | null
}

export interface ExecuteDrawResult {
  session_id: string
  event_id: string
  prize_category_id: string
  eligible_count: number
  winner_count: number
  drawn_at: string
  commitment_hash: string
  rules_snapshot: Record<string, unknown>
  winners: ExecuteDrawWinner[]
}

export interface RandomPrizeDrawResult {
  mode: 'prize_only' | 'prize_for_participant'
  session_id?: string
  event_id: string
  open_prize_count: number
  drawn_at: string
  commitment_hash: string
  prize: {
    id: string
    name: string
    description: string | null
    prize_value: string | null
    icon: string
    winner_count: number
    repeat_policy: RepeatPolicy
  }
  participant?: {
    id: string
    participant_code: string | null
    full_name: string
    department: string | null
  }
}

export interface AuditLog {
  id: string
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: Record<string, unknown>
  created_at: string
  actor?: Pick<Profile, 'id' | 'full_name' | 'email'>
}

export interface GeneralSettings {
  systemName: string
  organizationName: string
  logoUrl: string
  primaryColor: string
  theme: 'light' | 'dark'
  timezone: string
  dateFormat: string
}

export interface PrivacySettings {
  showEmailOnStage: boolean
  showPhoneOnStage: boolean
  showCodeOnStage: boolean
  showDepartmentOnStage: boolean
  maskSensitiveInExport: boolean
}

export interface DrawDefaultSettings {
  defaultRepeatPolicy: RepeatPolicy
  defaultMaxWinsPerParticipant: number
  enableAnimation: boolean
  animationDurationMs: number
  enableSoundEffect: boolean
  dataRetentionDays: number
}

export interface AllSystemSettings {
  general: GeneralSettings
  privacy: PrivacySettings
  draw_defaults: DrawDefaultSettings
}

export const DEFAULT_SYSTEM_SETTINGS: AllSystemSettings = {
  general: {
    systemName: 'Lucky Draw Management System',
    organizationName: 'องค์กรของคุณ',
    logoUrl: '/logo.svg',
    primaryColor: '#4f46e5',
    theme: 'light',
    timezone: 'Asia/Bangkok',
    dateFormat: 'dd/MM/yyyy HH:mm',
  },
  privacy: {
    showEmailOnStage: false,
    showPhoneOnStage: false,
    showCodeOnStage: true,
    showDepartmentOnStage: true,
    maskSensitiveInExport: true,
  },
  draw_defaults: {
    defaultRepeatPolicy: 'once_per_event',
    defaultMaxWinsPerParticipant: 1,
    enableAnimation: true,
    animationDurationMs: 3200,
    enableSoundEffect: false,
    dataRetentionDays: 365,
  },
}
