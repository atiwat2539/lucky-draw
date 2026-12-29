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

  // 6 Iconic Pantone Pastel Swatch Cards
  const statCards = [
    {
      label: 'กิจกรรมทั้งหมด',
      value: stats.totalEvents,
      icon: CalendarDays,
      swatchBg: 'bg-[#C5B4E3]', // Digital Lavender
      cardBg: 'from-[#F5F0FC] to-white',
    },
    {
      label: 'ผู้เข้าร่วมทั้งหมด',
      value: stats.totalParticipants,
      icon: Users,
      swatchBg: 'bg-[#92A8D1]', // Serenity
      cardBg: 'from-[#EEF3FB] to-white',
    },
    {
      label: 'ผู้มีสิทธิ์ลุ้นรางวัล',
      value: stats.eligibleParticipants,
      icon: CheckCircle2,
      swatchBg: 'bg-[#8FD9BE]', // Neo Mint
      cardBg: 'from-[#EAF9F3] to-white',
    },
    {
      label: 'ผู้ได้รับรางวัลแล้ว',
      value: stats.totalWinners,
      icon: Award,
      swatchBg: 'bg-[#F8B692]', // Peach Fuzz
      cardBg: 'from-[#FFF4EC] to-white',
    },
    {
      label: 'ประเภทรางวัลทั้งหมด',
      value: stats.totalPrizeCategories,
      icon: Gift,
      swatchBg: 'bg-[#F0B4B9]', // Rose Quartz
      cardBg: 'from-[#FDF0F1] to-white',
    },
    {
      label: 'รอบการสุ่มที่สำเร็จ',
      value: stats.totalDrawSessions,
      icon: History,
      swatchBg: 'bg-[#EED38A]', // Buttercream
      cardBg: 'from-[#FDF9EB] to-white',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Pantone Serenity -> Digital Lavender -> Rose Quartz Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#879EC9] via-[#BCA8DB] to-[#F1B7BD] p-6 text-white shadow-lg shadow-[#C5B4E3]/30 sm:p-7">
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-white/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-[#FFBE98]/35 blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/25 px-3 py-1 text-xs font-medium backdrop-blur-xs">
              <Radio className={`h-3 w-3 ${realtimeConnected ? 'text-[#C6F6E4]' : 'text-[#FDF2C5]'}`} />
              {realtimeConnected ? 'อัปเดตสดแบบ Realtime' : 'กำลังเชื่อมต่อ Realtime...'}
            </div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              แดชบอร์ดระบบหลังบ้าน 🎄
              <PartyPopper className="animate-wiggle h-7 w-7 text-[#FDF2C5]" />
            </h1>
            <p className="text-sm text-white/90">
              Merry Christmas & Happy New Year ✨ จัดการกิจกรรม รายชื่อ และเปิดหน้าจอเล่นเกมได้ทันที
            </p>
          </div>

          <Link to="/play">
            <Button
              size="lg"
              className="bg-white text-[#6D5B95] shadow-md hover:bg-[#FDF8EE] hover:text-[#574580]"
            >
              <Sparkles className="h-5 w-5 text-[#E8A57B]" />
              เปิดหน้าจอเล่นเกม 🎄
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
              className={`group bg-gradient-to-br ${item.cardBg} p-5 transition-transform duration-200 hover:-translate-y-0.5`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#7A738C]">{item.label}</p>
                  <p className="mt-1.5 text-3xl font-extrabold text-[#3D3A4B]">
                    {formatNumber(item.value)}
                  </p>
                </div>
                <div
                  className={`flex h-13 w-13 items-center justify-center rounded-2xl ${item.swatchBg} text-white shadow-sm transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3`}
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
            <h2 className="flex items-center gap-2 text-base font-bold text-[#3D3A4B]">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#EEF3FB] text-[#657FAE]">
                <CalendarDays className="h-4 w-4" />
              </span>
              กิจกรรมที่กำลังดำเนินการ
            </h2>
            <Link to="/events" className="text-xs font-semibold text-[#7E6BA8] hover:text-[#5F4D87]">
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
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE2F2] bg-gradient-to-r from-[#F6F2FB] to-[#FDF2F3] p-4 transition-all hover:border-[#D7CBE8]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-[#657FAE] shadow-2xs">
                        {ev.event_code}
                      </span>
                      <Badge variant="success">Active</Badge>
                    </div>
                    <p className="mt-1.5 font-semibold text-[#3D3A4B]">{ev.name}</p>
                    <p className="text-xs text-[#7D778F]">
                      เริ่ม: {formatDateTime(ev.start_at, settings.general.timezone)}
                    </p>
                  </div>
                  <Link to={`/play?eventId=${ev.id}`}>
                    <Button size="sm">
                      <Sparkles className="h-3.5 w-3.5" />
                      เปิดหน้าจอสุ่ม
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
            <h2 className="flex items-center gap-2 text-base font-bold text-[#3D3A4B]">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#FFF3E6] text-[#C87D52]">
                <Trophy className="h-4 w-4" />
              </span>
              รายชื่อผู้โชคดีล่าสุด
            </h2>
            <Link to="/history" className="text-xs font-semibold text-[#7E6BA8] hover:text-[#5F4D87]">
              ประวัติทั้งหมด →
            </Link>
          </div>
          {stats.recentWinners.length === 0 ? (
            <EmptyState
              title="ยังไม่มีผลการสุ่มรางวัล"
              description="เมื่อดำเนินการสุ่ม รายชื่อผู้โชคดีจะแสดงที่นี่ทันทีแบบเรียลไทม์"
            />
          ) : (
            <div className="divide-y divide-[#F3EDF7]">
              {stats.recentWinners.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F6E2A3] to-[#FFBE98] text-[#6B4834] shadow-xs">
                      <Award className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#3D3A4B]">
                        {w.participant_name}
                        {w.participant_code && (
                          <span className="ml-2 text-xs font-normal text-[#918A9F]">
                            ({w.participant_code})
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-[#7D778F]">
                        🎁 {w.prize_name} • {w.event_name}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-[#9B94AC]">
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
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#3D3A4B]">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#FDF0F1] text-[#C97C86]">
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
                  className="rounded-2xl border border-[#EEE6F4] bg-[#FAF7FC] p-4"
                >
                  <div className="flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#3D3A4B]">{item.categoryName}</p>
                      <p className="truncate text-xs text-[#7D778F]">{item.eventName}</p>
                    </div>
                    <span className="ml-3 shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#7A68A6] shadow-2xs ring-1 ring-[#E7DDF2]">
                      {item.winnerCount} / {item.targetCount} คน
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-[#ECE5F3]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#92A8D1] via-[#C5B4E3] to-[#F4B4BE] transition-all duration-500"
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
