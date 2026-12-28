import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Gift,
  History,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import { formatDateTime, formatNumber } from '@/utils/format'
import type { EventRecord } from '@/types/database'

interface DashboardStats {
  totalEvents: number
  activeEvents: EventRecord[]
  totalParticipants: number
  eligibleParticipants: number
  totalWinners: number
  totalPrizeCategories: number
  totalDrawSessions: number
  recentWinners: Array<{
    id: string
    created_at: string
    participant_name: string
    participant_code: string | null
    department: string | null
    prize_name: string
    event_name: string
  }>
  categoryBreakdown: Array<{
    eventName: string
    categoryName: string
    winnerCount: number
    targetCount: number
  }>
}

const INITIAL_STATS: DashboardStats = {
  totalEvents: 0,
  activeEvents: [],
  totalParticipants: 0,
  eligibleParticipants: 0,
  totalWinners: 0,
  totalPrizeCategories: 0,
  totalDrawSessions: 0,
  recentWinners: [],
  categoryBreakdown: [],
}

export function DashboardPage() {
  const { settings } = useSystemSettings()
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS)
  const [loading, setLoading] = useState(true)
  const [realtimeConnected, setRealtimeConnected] = useState(false)

  const loadDashboard = useCallback(async () => {
    try {
      const [
        { data: eventsData },
        { data: participantsData },
        { data: categoriesData },
        { data: sessionsData },
        { data: winnersData },
      ] = await Promise.all([
        supabase.from('events').select('*').order('created_at', { ascending: false }),
        supabase.from('participants').select('id, event_id, is_eligible, attendance_status'),
        supabase
          .from('prize_categories')
          .select('id, event_id, name, winner_count')
          .order('draw_order', { ascending: true }),
        supabase.from('draw_sessions').select('id, status').eq('status', 'completed'),
        supabase
          .from('draw_winners')
          .select(
            `
            id,
            created_at,
            prize_category_id,
            event_id,
            is_active,
            participant:participants(full_name, participant_code, department),
            prize_category:prize_categories(name),
            event:events(name)
          `
          )
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(50),
      ])

      const events = (eventsData as EventRecord[] | null) ?? []
      const participants =
        (participantsData as Array<{
          id: string
          event_id: string
          is_eligible: boolean
          attendance_status: string
        }> | null) ?? []
      const categories =
        (categoriesData as Array<{
          id: string
          event_id: string
          name: string
          winner_count: number
        }> | null) ?? []
      const sessions = (sessionsData as Array<{ id: string }> | null) ?? []

      type RawWinnerRow = {
        id: string
        created_at: string
        prize_category_id: string
        event_id: string
        participant: { full_name: string; participant_code: string | null; department: string | null } | null
        prize_category: { name: string } | null
        event: { name: string } | null
      }

      const winners = ((winnersData as unknown as RawWinnerRow[]) ?? []).map((w) => ({
        id: w.id,
        created_at: w.created_at,
        prize_category_id: w.prize_category_id,
        participant_name: w.participant?.full_name ?? '-',
        participant_code: w.participant?.participant_code ?? null,
        department: w.participant?.department ?? null,
        prize_name: w.prize_category?.name ?? '-',
        event_name: w.event?.name ?? '-',
      }))

      const eventMap = new Map(events.map((e) => [e.id, e.name]))
      const winCountByCat = new Map<string, number>()
      for (const w of winners) {
        winCountByCat.set(w.prize_category_id, (winCountByCat.get(w.prize_category_id) ?? 0) + 1)
      }

      const categoryBreakdown = categories.slice(0, 10).map((c) => ({
        eventName: eventMap.get(c.event_id) ?? '-',
        categoryName: c.name,
        winnerCount: winCountByCat.get(c.id) ?? 0,
        targetCount: c.winner_count,
      }))

      setStats({
        totalEvents: events.length,
        activeEvents: events.filter((e) => e.status === 'active'),
        totalParticipants: participants.length,
        eligibleParticipants: participants.filter(
          (p) => p.is_eligible && p.attendance_status !== 'disqualified'
        ).length,
        totalWinners: winners.length,
        totalPrizeCategories: categories.length,
        totalDrawSessions: sessions.length,
        recentWinners: winners.slice(0, 8),
        categoryBreakdown,
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()

    const channel = supabase
      .channel(`dashboard-realtime-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        void loadDashboard()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participants' }, () => {
        void loadDashboard()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'prize_categories' }, () => {
        void loadDashboard()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draw_sessions' }, () => {
        void loadDashboard()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draw_winners' }, () => {
        void loadDashboard()
      })
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED')
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loadDashboard])

  if (loading) return <LoadingSpinner label="กำลังโหลดข้อมูลแดชบอร์ด..." />

  const statCards = [
    {
      label: 'กิจกรรมทั้งหมด',
      value: stats.totalEvents,
      icon: CalendarDays,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'ผู้เข้าร่วมทั้งหมด',
      value: stats.totalParticipants,
      icon: Users,
      color: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'ผู้มีสิทธิ์ลุ้นรางวัล',
      value: stats.eligibleParticipants,
      icon: CheckCircle2,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'ผู้ได้รับรางวัลแล้ว',
      value: stats.totalWinners,
      icon: Award,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'ประเภทรางวัลทั้งหมด',
      value: stats.totalPrizeCategories,
      icon: Gift,
      color: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'รอบการสุ่มที่สำเร็จ',
      value: stats.totalDrawSessions,
      icon: History,
      color: 'bg-rose-50 text-rose-600',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">แดชบอร์ดภาพรวม</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            สรุปข้อมูลกิจกรรม รายชื่อผู้มีสิทธิ์ และผลการสุ่มรางวัลแบบเรียลไทม์
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={realtimeConnected ? 'success' : 'default'}>
            <Radio className="mr-1 h-3 w-3" />
            {realtimeConnected ? 'Realtime เชื่อมต่อแล้ว' : 'กำลังเชื่อมต่อ Realtime'}
          </Badge>
          <Link to="/lucky-draw">
            <Button>
              <Sparkles className="h-4 w-4" />
              ไปหน้าสุ่มผู้โชคดี
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.label} className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="mt-1.5 text-3xl font-bold text-slate-900">
                    {formatNumber(item.value)}
                  </p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${item.color}`}>
                  <Icon className="h-6 w-6" />
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Active Events */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">กิจกรรมที่กำลังดำเนินการ</h2>
            <Link to="/events" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              ดูทั้งหมด →
            </Link>
          </div>
          {stats.activeEvents.length === 0 ? (
            <EmptyState
              title="ยังไม่มีกิจกรรมที่กำลังดำเนินการ"
              description="สร้างกิจกรรมใหม่หรือเปลี่ยนสถานะเป็น Active เพื่อเริ่มจับรางวัล"
            />
          ) : (
            <div className="space-y-3">
              {stats.activeEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-indigo-600">{ev.event_code}</span>
                      <Badge variant="success">Active</Badge>
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">{ev.name}</p>
                    <p className="text-xs text-slate-500">
                      เริ่ม: {formatDateTime(ev.start_at, settings.general.timezone)}
                    </p>
                  </div>
                  <Link to={`/lucky-draw?eventId=${ev.id}`}>
                    <Button size="sm">
                      <Sparkles className="h-3.5 w-3.5" />
                      สุ่มรางวัล
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Recent Winners */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">รายชื่อผู้โชคดีล่าสุด</h2>
            <Link to="/history" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              ประวัติทั้งหมด →
            </Link>
          </div>
          {stats.recentWinners.length === 0 ? (
            <EmptyState
              title="ยังไม่มีผลการสุ่มรางวัล"
              description="เมื่อดำเนินการสุ่ม รายชื่อผู้โชคดีจะแสดงที่นี่ทันทีแบบเรียลไทม์"
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.recentWinners.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {w.participant_name}
                      {w.participant_code && (
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          ({w.participant_code})
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {w.prize_name} • {w.event_name}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatDateTime(w.created_at, settings.general.timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Category Statistics */}
      <Card className="p-5">
        <h2 className="mb-4 text-base font-semibold text-slate-900">
          สถิติการสุ่มแยกตามกิจกรรมและประเภทรางวัล
        </h2>
        {stats.categoryBreakdown.length === 0 ? (
          <EmptyState
            title="ยังไม่มีประเภทรางวัล"
            description="เพิ่มประเภทรางวัลในเมนูประเภทรางวัลเพื่อติดตามสถิติ"
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {stats.categoryBreakdown.map((item, idx) => {
              const pct = Math.min(
                100,
                item.targetCount > 0 ? Math.round((item.winnerCount / item.targetCount) * 100) : 0
              )
              return (
                <div key={`${item.categoryName}-${idx}`} className="rounded-xl border border-slate-100 p-3.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{item.categoryName}</p>
                      <p className="truncate text-xs text-slate-500">{item.eventName}</p>
                    </div>
                    <span className="ml-3 shrink-0 font-semibold text-indigo-600">
                      {item.winnerCount} / {item.targetCount} คน
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
