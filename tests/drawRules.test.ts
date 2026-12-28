import { describe, expect, it } from 'vitest'
import {
  evaluateDrawReadiness,
  filterEligibleParticipants,
  type ActiveWinRecord,
} from '@/utils/drawRules'
import type { Participant, PrizeCategory } from '@/types/database'

const EVENT_ID = 'evt-1'

function makeParticipant(overrides: Partial<Participant> & { id: string }): Participant {
  return {
    event_id: EVENT_ID,
    participant_code: `CODE-${overrides.id}`,
    full_name: `ผู้เข้าร่วม ${overrides.id}`,
    department: 'IT',
    email: `${overrides.id}@example.test`,
    phone: '080-000-0000',
    note: '',
    attendance_status: 'checked_in',
    is_eligible: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeCategory(overrides: Partial<PrizeCategory> = {}): PrizeCategory {
  return {
    id: 'cat-1',
    event_id: EVENT_ID,
    name: 'รางวัลที่ 1',
    description: '',
    winner_count: 1,
    draw_order: 1,
    repeat_policy: 'once_per_event',
    max_wins_per_participant: 1,
    eligibility_filter: {},
    status: 'open',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('filterEligibleParticipants', () => {
  const participants: Participant[] = [
    makeParticipant({ id: 'p1', department: 'IT', attendance_status: 'checked_in' }),
    makeParticipant({ id: 'p2', department: 'HR', attendance_status: 'registered' }),
    makeParticipant({ id: 'p3', department: 'IT', attendance_status: 'disqualified' }),
    makeParticipant({ id: 'p4', department: 'Finance', is_eligible: false }),
  ]

  it('excludes disqualified and ineligible participants', () => {
    const result = filterEligibleParticipants(participants, makeCategory(), [])
    expect(result.map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('enforces once_per_event repeat policy across all categories', () => {
    const activeWins: ActiveWinRecord[] = [
      { event_id: EVENT_ID, prize_category_id: 'cat-other', participant_id: 'p1', is_active: true },
    ]
    const result = filterEligibleParticipants(
      participants,
      makeCategory({ repeat_policy: 'once_per_event' }),
      activeWins
    )
    expect(result.map((p) => p.id)).toEqual(['p2'])
  })

  it('enforces once_per_category while allowing wins in other categories', () => {
    const activeWins: ActiveWinRecord[] = [
      { event_id: EVENT_ID, prize_category_id: 'cat-other', participant_id: 'p1', is_active: true },
      { event_id: EVENT_ID, prize_category_id: 'cat-1', participant_id: 'p2', is_active: true },
    ]
    const result = filterEligibleParticipants(
      participants,
      makeCategory({ id: 'cat-1', repeat_policy: 'once_per_category' }),
      activeWins
    )
    expect(result.map((p) => p.id)).toEqual(['p1'])
  })

  it('ignores cancelled (inactive) wins when restoring eligibility', () => {
    const activeWins: ActiveWinRecord[] = [
      { event_id: EVENT_ID, prize_category_id: 'cat-1', participant_id: 'p1', is_active: false },
    ]
    const result = filterEligibleParticipants(
      participants,
      makeCategory({ repeat_policy: 'once_per_event' }),
      activeWins
    )
    expect(result.map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('enforces allow_repeat up to max_wins_per_participant', () => {
    const activeWins: ActiveWinRecord[] = [
      { event_id: EVENT_ID, prize_category_id: 'cat-1', participant_id: 'p1', is_active: true },
      { event_id: EVENT_ID, prize_category_id: 'cat-2', participant_id: 'p1', is_active: true },
      { event_id: EVENT_ID, prize_category_id: 'cat-1', participant_id: 'p2', is_active: true },
    ]
    const result = filterEligibleParticipants(
      participants,
      makeCategory({ repeat_policy: 'allow_repeat', max_wins_per_participant: 2 }),
      activeWins
    )
    expect(result.map((p) => p.id)).toEqual(['p2'])
  })

  it('filters by department and require_checked_in', () => {
    const result = filterEligibleParticipants(
      participants,
      makeCategory({
        eligibility_filter: { departments: ['IT', 'HR'], require_checked_in: true },
      }),
      []
    )
    expect(result.map((p) => p.id)).toEqual(['p1'])
  })
})

describe('evaluateDrawReadiness', () => {
  it('blocks when no eligible participants exist', () => {
    const res = evaluateDrawReadiness({
      eventStatus: 'active',
      categoryStatus: 'open',
      eligibleCount: 0,
      requestedWinnerCount: 1,
    })
    expect(res.canDraw).toBe(false)
    expect(res.reason).toContain('ไม่มีผู้เข้าร่วมที่มีสิทธิ์')
  })

  it('blocks when eligible participants are fewer than requested winners', () => {
    const res = evaluateDrawReadiness({
      eventStatus: 'active',
      categoryStatus: 'open',
      eligibleCount: 2,
      requestedWinnerCount: 5,
    })
    expect(res.canDraw).toBe(false)
    expect(res.reason).toContain('น้อยกว่าจำนวนรางวัล')
  })

  it('blocks when event is not active or category is closed', () => {
    expect(
      evaluateDrawReadiness({
        eventStatus: 'draft',
        categoryStatus: 'open',
        eligibleCount: 10,
        requestedWinnerCount: 1,
      }).canDraw
    ).toBe(false)

    expect(
      evaluateDrawReadiness({
        eventStatus: 'active',
        categoryStatus: 'closed',
        eligibleCount: 10,
        requestedWinnerCount: 1,
      }).canDraw
    ).toBe(false)
  })

  it('allows draw when all preconditions are met', () => {
    const res = evaluateDrawReadiness({
      eventStatus: 'active',
      categoryStatus: 'open',
      eligibleCount: 10,
      requestedWinnerCount: 3,
    })
    expect(res.canDraw).toBe(true)
  })
})

describe('Concurrent draw lock simulation', () => {
  it('prevents duplicate winners when two draw requests run concurrently with a lock', async () => {
    let locked = false
    const pool = ['p1', 'p2']
    const winners: string[] = []

    async function serializedDraw(): Promise<string> {
      while (locked) {
        await new Promise((r) => setTimeout(r, 5))
      }
      locked = true
      try {
        if (pool.length === 0) throw new Error('NO_ELIGIBLE_PARTICIPANTS')
        await new Promise((r) => setTimeout(r, 15))
        const picked = pool.shift()!
        winners.push(picked)
        return picked
      } finally {
        locked = false
      }
    }

    const [r1, r2, r3] = await Promise.allSettled([
      serializedDraw(),
      serializedDraw(),
      serializedDraw(),
    ])

    const fulfilled = [r1, r2, r3].filter((r) => r.status === 'fulfilled')
    const rejected = [r1, r2, r3].filter((r) => r.status === 'rejected')

    expect(fulfilled).toHaveLength(2)
    expect(rejected).toHaveLength(1)
    expect(new Set(winners).size).toBe(2)
  })
})
