import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Gift,
  History,
  PartyPopper,
  Radio,
  Sparkles,
  Trophy,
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
      gradient: 'from-violet-500 to-indigo-500',
      bgTint: 'from-violet-50/90 to-white',
    },
    {
      label: 'ผู้เข้าร่วมทั้งหมด',
      value: stats.totalParticipants,
      icon: Users,
      gradient: 'from-sky-400 to-blue-500',
      bgTint: 'from-sky-50/90 to-white',
    },
    {
      label: 'ผู้มีสิทธิ์ลุ้นรางวัล',
      value: stats.eligibleParticipants,
      icon: CheckCircle2,
      gradient: 'from-emerald-400 to-teal-500',
      bgTint: 'from-emerald-50/90 to-white',
    },
    {
      label: 'ผู้ได้รับรางวัลแล้ว',
      value: stats.totalWinners,
      icon: Award,
      gradient: 'from-amber-400 to-orange-500',
      bgTint: 'from-amber-50/90 to-white',
    },
    {
      label: 'ประเภทรางวัลทั้งหมด',
      value: stats.totalPrizeCategories,
      icon: Gift,
      gradient: 'from-fuchsia-500 to-pink-500',
      bgTint: 'from-fuchsia-50/90 to-white',
    },
    {
      label: 'รอบการสุ่มที่สำเร็จ',
      value: stats.totalDrawSessions,
      icon: History,
      gradient: 'from-rose-400 to-pink-600',
      bgTint: 'from-rose-50/90 to-white',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Playful Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 p-6 text-white shadow-lg shadow-fuchsia-500/20 sm:p-7">
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-amber-300/20 blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur-xs">
              <Radio className={`h-3 w-3 ${realtimeConnected ? 'text-emerald-300' : 'text-amber-200'}`} />
              {realtimeConnected ? 'อัปเดตสดแบบ Realtime' : 'กำลังเชื่อมต่อ Realtime...'}
            </div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              แดชบอร์ดภาพรวม
              <PartyPopper className="animate-wiggle h-7 w-7 text-amber-300" />
            </h1>
            <p className="text-sm text-white/85">
              ติดตามกิจกรรม รายชื่อผู้มีสิทธิ์ และรายชื่อผู้โชคดีทั้งหมดได้ในที่เดียว
            </p>
          </div>

          <Link to="/lucky-draw">
            <Button
              size="lg"
              className="bg-white text-fuchsia-700 shadow-lg hover:bg-amber-50 hover:text-fuchsia-800"
            >
              <Sparkles className="h-5 w-5 text-amber-500" />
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
            <Card
              key={item.label}
              className={`group bg-gradient-to-br ${item.bgTint} p-5 transition-transform duration-200 hover:-translate-y-0.5`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="mt-1.5 text-3xl font-extrabold text-slate-800">
                    {formatNumber(item.value)}
                  </p>
                </div>
                <div
                  className={`flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br ${item.gradient} text-white shadow-md transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3`}
                >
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
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                <CalendarDays className="h-4 w-4" />
              </span>
              กิจกรรมที่กำลังดำเนินการ
            </h2>
            <Link to="/events" className="text-xs font-semibold text-fuchsia-600 hover:text-fuchsia-700">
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
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-gradient-to-r from-violet-50/60 to-pink-50/40 p-4 transition-all hover:border-violet-200"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-violet-600 shadow-2xs">
                        {ev.event_code}
                      </span>
                      <Badge variant="success">Active</Badge>
                    </div>
                    <p className="mt-1.5 font-semibold text-slate-800">{ev.name}</p>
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
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                <Trophy className="h-4 w-4" />
              </span>
              รายชื่อผู้โชคดีล่าสุด
            </h2>
            <Link to="/history" className="text-xs font-semibold text-fuchsia-600 hover:text-fuchsia-700">
              ประวัติทั้งหมด →
            </Link>
          </div>
          {stats.recentWinners.length === 0 ? (
            <EmptyState
              title="ยังไม่มีผลการสุ่มรางวัล"
              description="เมื่อดำเนินการสุ่ม รายชื่อผู้โชคดีจะแสดงที่นี่ทันทีแบบเรียลไทม์"
            />
          ) : (
            <div className="divide-y divide-violet-50">
              {stats.recentWinners.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-white shadow-xs">
                      <Award className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {w.participant_name}
                        {w.participant_code && (
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            ({w.participant_code})
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        🎁 {w.prize_name} • {w.event_name}
                      </p>
                    </div>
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
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-800">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-pink-100 text-pink-600">
            <Gift className="h-4 w-4" />
          </span>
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
                <div
                  key={`${item.categoryName}-${idx}`}
                  className="rounded-2xl border border-violet-100/80 bg-violet-50/30 p-4"
                >
                  <div className="flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">{item.categoryName}</p>
                      <p className="truncate text-xs text-slate-500">{item.eventName}</p>
                    </div>
                    <span className="ml-3 shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-fuchsia-600 shadow-2xs ring-1 ring-fuchsia-100">
                      {item.winnerCount} / {item.targetCount} คน
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-violet-100/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 transition-all duration-500"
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
