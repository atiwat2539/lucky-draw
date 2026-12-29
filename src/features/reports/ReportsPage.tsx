import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { BarChart3, Download, Printer } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/FormControls'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import {
  exportRowsToCsv,
  exportRowsToExcel,
  formatParticipantForExport,
} from '@/utils/excel'
import { formatDateTime, formatNumber, getFriendlyErrorMessage, sortEventsByCode } from '@/utils/format'
import type { DrawSession, EventRecord, Participant, PrizeCategory } from '@/types/database'

type ReportType =
  | 'all_participants'
  | 'eligible_remaining'
  | 'winners_by_category'
  | 'event_summary'
  | 'history_by_date'
  | 'department_stats'

const REPORT_OPTIONS: Array<{ value: ReportType; label: string }> = [
  { value: 'all_participants', label: '1. รายชื่อผู้เข้าร่วมทั้งหมด (ทุกสถานะ — ยืนยันผลแล้วและยังไม่ได้ยืนยันผล)' },
  { value: 'eligible_remaining', label: '2. รายชื่อผู้มีสิทธิ์คงเหลือ' },
  { value: 'winners_by_category', label: '3. รายชื่อผู้ได้รับรางวัลแยกตามประเภท' },
  { value: 'event_summary', label: '4. สรุปผลการจับรางวัลแต่ละกิจกรรม' },
  { value: 'history_by_date', label: '5. ประวัติการสุ่มตามช่วงวันที่' },
  { value: 'department_stats', label: '6. สถิติการเข้าร่วมและการได้รับรางวัลตามหน่วยงาน' },
]

export function ReportsPage() {
  const { settings } = useSystemSettings()

  const [reportType, setReportType] = useState<ReportType>('winners_by_category')
  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [participants, setParticipants] = useState<Participant[]>([])
  const [categories, setCategories] = useState<PrizeCategory[]>([])
  const [sessions, setSessions] = useState<DrawSession[]>([])
  const [loading, setLoading] = useState(true)

  const fetchAllReportData = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: evData }, { data: pData }, { data: cData }, { data: sData }] =
        await Promise.all([
          supabase.from('events').select('*').order('created_at', { ascending: false }),
          supabase.from('participants').select('*').order('created_at', { ascending: false }),
          supabase.from('prize_categories').select('*').order('draw_order', { ascending: true }),
          supabase
            .from('draw_sessions')
            .select(
              `
              *,
              event:events(id, event_code, name),
              prize_category:prize_categories(id, name),
              operator:profiles!draw_sessions_drawn_by_fkey(id, full_name, email),
              winners:draw_winners(
                *,
                participant:participants(id, participant_code, full_name, department, email, phone)
              )
            `
            )
            .order('drawn_at', { ascending: false }),
        ])
      setEvents(sortEventsByCode((evData as EventRecord[]) ?? []))
      setParticipants((pData as Participant[]) ?? [])
      setCategories((cData as PrizeCategory[]) ?? [])
      setSessions((sData as unknown as DrawSession[]) ?? [])
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAllReportData()
  }, [fetchAllReportData])

  const filteredParticipants = useMemo(
    () =>
      selectedEventId === 'all'
        ? participants
        : participants.filter((p) => p.event_id === selectedEventId),
    [participants, selectedEventId]
  )

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (selectedEventId !== 'all' && s.event_id !== selectedEventId) return false
      if (dateFrom && new Date(s.drawn_at) < new Date(dateFrom)) return false
      if (dateTo) {
        const end = new Date(dateTo)
        end.setHours(23, 59, 59, 999)
        if (new Date(s.drawn_at) > end) return false
      }
      return true
    })
  }, [sessions, selectedEventId, dateFrom, dateTo])

  const reportData = useMemo<Record<string, string | number>[]>(() => {
    const tz = settings.general.timezone
    const mask = settings.privacy.maskSensitiveInExport

    switch (reportType) {
      case 'all_participants': {
        const winMap = new Map<string, { prizes: string[]; drawnAt: string }>()
        for (const s of sessions) {
          if (s.status !== 'completed') continue
          for (const w of s.winners ?? []) {
            if (!w.is_active) continue
            const cur = winMap.get(w.participant_id) ?? { prizes: [], drawnAt: '' }
            if (s.prize_category?.name) cur.prizes.push(s.prize_category.name)
            if (!cur.drawnAt || s.drawn_at > cur.drawnAt) cur.drawnAt = s.drawn_at
            winMap.set(w.participant_id, cur)
          }
        }
        return filteredParticipants.map((p) => {
          const info = winMap.get(p.id)
          return formatParticipantForExport(p, mask, {
            confirmed: Boolean(info),
            prizeNames: info?.prizes.join(', '),
            drawnAt: info?.drawnAt ? formatDateTime(info.drawnAt, tz) : undefined,
          })
        })
      }

      case 'eligible_remaining':
        return filteredParticipants
          .filter((p) => p.is_eligible && p.attendance_status !== 'disqualified')
          .map((p) => formatParticipantForExport(p, mask))

      case 'winners_by_category':
        return filteredSessions
          .filter((s) => s.status === 'completed')
          .flatMap((s) =>
            (s.winners ?? [])
              .filter((w) => w.is_active)
              .sort((a, b) => a.draw_rank - b.draw_rank)
              .map((w) => ({
                กิจกรรม: s.event?.name ?? '-',
                ประเภทรางวัล: s.prize_category?.name ?? '-',
                ลำดับ: w.draw_rank,
                รหัสผู้ชนะ: w.participant?.participant_code ?? '-',
                'ชื่อ-นามสกุล': w.participant?.full_name ?? '-',
                หน่วยงาน: w.participant?.department ?? '-',
                เวลาที่สุ่ม: formatDateTime(s.drawn_at, tz),
              }))
          )

      case 'event_summary':
        return events
          .filter((e) => selectedEventId === 'all' || e.id === selectedEventId)
          .map((ev) => {
            const evParticipants = participants.filter((p) => p.event_id === ev.id)
            const evEligible = evParticipants.filter(
              (p) => p.is_eligible && p.attendance_status !== 'disqualified'
            )
            const evCats = categories.filter((c) => c.event_id === ev.id)
            const evSessions = sessions.filter(
              (s) => s.event_id === ev.id && s.status === 'completed'
            )
            const evWinners = evSessions.reduce(
              (sum, s) => sum + (s.winners?.filter((w) => w.is_active).length ?? 0),
              0
            )
            return {
              รหัสกิจกรรม: ev.event_code,
              ชื่อกิจกรรม: ev.name,
              สถานะ: ev.status,
              ผู้เข้าร่วมทั้งหมด: evParticipants.length,
              ผู้มีสิทธิ์คงเหลือ: evEligible.length,
              จำนวนประเภทรางวัล: evCats.length,
              จำนวนรอบสุ่มสำเร็จ: evSessions.length,
              จำนวนผู้ได้รับรางวัล: evWinners,
            }
          })

      case 'history_by_date':
        return filteredSessions.map((s) => ({
          วันเวลาสุ่ม: formatDateTime(s.drawn_at, tz),
          กิจกรรม: s.event?.name ?? '-',
          ประเภทรางวัล: s.prize_category?.name ?? '-',
          ผู้ดำเนินการ: s.operator?.full_name || s.operator?.email || '-',
          ผู้มีสิทธิ์ก่อนสุ่ม: s.eligible_count,
          จำนวนผู้ชนะ: s.winner_count,
          สถานะ: s.status === 'completed' ? 'สำเร็จ' : 'ยกเลิก',
          เหตุผลยกเลิก: s.cancellation_reason ?? '-',
        }))

      case 'department_stats': {
        const activeWinnerParticipantIds = new Set(
          filteredSessions
            .filter((s) => s.status === 'completed')
            .flatMap((s) => (s.winners ?? []).filter((w) => w.is_active).map((w) => w.participant_id))
        )
        const map = new Map<
          string,
          { total: number; checkedIn: number; eligible: number; winners: number }
        >()
        for (const p of filteredParticipants) {
          const dept = p.department?.trim() || 'ไม่ระบุหน่วยงาน'
          const cur = map.get(dept) ?? { total: 0, checkedIn: 0, eligible: 0, winners: 0 }
          cur.total += 1
          if (p.attendance_status === 'checked_in') cur.checkedIn += 1
          if (p.is_eligible && p.attendance_status !== 'disqualified') cur.eligible += 1
          if (activeWinnerParticipantIds.has(p.id)) cur.winners += 1
          map.set(dept, cur)
        }
        return Array.from(map.entries()).map(([dept, stat]) => ({
          หน่วยงาน: dept,
          ผู้เข้าร่วมทั้งหมด: stat.total,
          ยืนยันเข้าร่วมแล้ว: stat.checkedIn,
          ผู้มีสิทธิ์คงเหลือ: stat.eligible,
          ผู้ได้รับรางวัล: stat.winners,
          'อัตราการได้รับรางวัล (%)':
            stat.total > 0 ? Number(((stat.winners / stat.total) * 100).toFixed(1)) : 0,
        }))
      }
    }
  }, [
    reportType,
    filteredParticipants,
    filteredSessions,
    events,
    participants,
    categories,
    sessions,
    selectedEventId,
    settings,
  ])

  const headers = useMemo(
    () => (reportData.length > 0 ? Object.keys(reportData[0]) : []),
    [reportData]
  )

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">รายงานและส่งออกข้อมูล</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            สรุปรายชื่อผู้เข้าร่วม ผู้มีสิทธิ์คงเหลือ ผู้ได้รับรางวัล และสถิติแยกตามหน่วยงาน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRowsToExcel(reportData, `report-${reportType}.xlsx`, 'Report')}
            disabled={reportData.length === 0}
          >
            <Download className="h-4 w-4" />
            Export Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRowsToCsv(reportData, `report-${reportType}.csv`)}
            disabled={reportData.length === 0}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            พิมพ์รายงาน
          </Button>
        </div>
      </div>

      <Card className="no-print p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Select
            label="ประเภทรายงาน"
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
          >
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            label="กรองตามกิจกรรม"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            <option value="all">ทุกกิจกรรม</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                [{ev.event_code}] {ev.name}
              </option>
            ))}
          </Select>

          <Input
            label="ตั้งแต่วันที่ (สำหรับประวัติ)"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />

          <Input
            label="ถึงวันที่ (สำหรับประวัติ)"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </Card>

      <Card className="print-container p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {REPORT_OPTIONS.find((r) => r.value === reportType)?.label}
            </h2>
            <p className="text-xs text-slate-500">
              {settings.general.organizationName} • ข้อมูล ณ{' '}
              {formatDateTime(new Date(), settings.general.timezone)}
            </p>
          </div>
          <Badge variant="purple">ทั้งหมด {formatNumber(reportData.length)} รายการ</Badge>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : reportData.length === 0 ? (
          <EmptyState
            title="ไม่มีข้อมูลในรายงานนี้"
            description="ลองเปลี่ยนตัวกรองกิจกรรมหรือช่วงวันที่"
            icon={<BarChart3 className="h-6 w-6" />}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  {headers.map((h) => (
                    <th key={h} className="px-3 py-2.5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {reportData.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                    {headers.map((h) => (
                      <td key={h} className="px-3 py-2 text-slate-700">
                        {String(row[h] ?? '-')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
