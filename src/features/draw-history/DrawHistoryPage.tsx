import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Ban, Download, Eye, History, Printer, ShieldAlert } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import { exportRowsToCsv, exportRowsToExcel } from '@/utils/excel'
import { formatDateTime, getFriendlyErrorMessage, sortEventsByCode } from '@/utils/format'
import type { AuditLog, DrawSession, EventRecord } from '@/types/database'

export function DrawHistoryPage() {
  const { isAdmin } = useAuth()
  const { settings } = useSystemSettings()

  const [tab, setTab] = useState<'sessions' | 'audit'>('sessions')
  const [events, setEvents] = useState<EventRecord[]>([])
  const [sessions, setSessions] = useState<DrawSession[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [eventFilter, setEventFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  // Modals
  const [detailSession, setDetailSession] = useState<DrawSession | null>(null)
  const [cancelTarget, setCancelTarget] = useState<DrawSession | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: evData }, { data: sessData, error: sessErr }] = await Promise.all([
        supabase.from('events').select('*').order('created_at', { ascending: false }),
        supabase
          .from('draw_sessions')
          .select(
            `
            *,
            event:events(id, event_code, name),
            prize_category:prize_categories(id, name),
            operator:profiles!draw_sessions_drawn_by_fkey(id, full_name, email),
            canceller:profiles!draw_sessions_cancelled_by_fkey(id, full_name, email),
            winners:draw_winners(
              *,
              participant:participants(id, participant_code, full_name, department, email, phone)
            )
          `
          )
          .order('drawn_at', { ascending: false }),
      ])

      if (sessErr) throw sessErr
      setEvents(sortEventsByCode((evData as EventRecord[]) ?? []))
      setSessions((sessData as unknown as DrawSession[]) ?? [])

      if (isAdmin) {
        const { data: logsData } = await supabase
          .from('audit_logs')
          .select('*, actor:profiles(id, full_name, email)')
          .order('created_at', { ascending: false })
          .limit(100)
        setAuditLogs((logsData as unknown as AuditLog[]) ?? [])
      }
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    void fetchData()

    const channel = supabase
      .channel(`history-realtime-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draw_sessions' }, () => {
        void fetchData()
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [fetchData])

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sessions.filter((s) => {
      if (eventFilter !== 'all' && s.event_id !== eventFilter) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (dateFrom && new Date(s.drawn_at) < new Date(dateFrom)) return false
      if (dateTo) {
        const end = new Date(dateTo)
        end.setHours(23, 59, 59, 999)
        if (new Date(s.drawn_at) > end) return false
      }
      if (q) {
        const winnerMatch = (s.winners ?? []).some(
          (w) =>
            w.participant?.full_name.toLowerCase().includes(q) ||
            (w.participant?.participant_code ?? '').toLowerCase().includes(q)
        )
        const prizeMatch = (s.prize_category?.name ?? '').toLowerCase().includes(q)
        const eventMatch = (s.event?.name ?? '').toLowerCase().includes(q)
        if (!winnerMatch && !prizeMatch && !eventMatch) return false
      }
      return true
    })
  }, [sessions, eventFilter, statusFilter, dateFrom, dateTo, searchQuery])

  const buildExportRows = () =>
    filteredSessions.flatMap((s) =>
      (s.winners ?? []).map((w) => ({
        วันเวลาสุ่ม: formatDateTime(s.drawn_at, settings.general.timezone),
        รหัสกิจกรรม: s.event?.event_code ?? '',
        ชื่อกิจกรรม: s.event?.name ?? '',
        ประเภทรางวัล: s.prize_category?.name ?? '',
        ลำดับที่: w.draw_rank,
        รหัสผู้ชนะ: w.participant?.participant_code ?? '',
        ชื่อผู้ชนะ: w.participant?.full_name ?? '',
        หน่วยงาน: w.participant?.department ?? '',
        ผู้ดำเนินการ: s.operator?.full_name || s.operator?.email || '',
        ผู้มีสิทธิ์ก่อนสุ่ม: s.eligible_count,
        สถานะ: s.status === 'completed' ? 'ยืนยันผลแล้ว' : 'ยกเลิกผล',
        เหตุผลยกเลิก: s.cancellation_reason ?? '',
        Hashตรวจสอบ: s.commitment_hash ?? '',
      }))
    )

  const handleCancelSession = async () => {
    if (!cancelTarget) return
    if (!cancelReason.trim()) {
      toast.error('กรุณาระบุเหตุผลในการยกเลิกผลการสุ่ม')
      return
    }
    setCancelling(true)
    try {
      const { error } = await supabase.rpc('cancel_draw_session', {
        p_session_id: cancelTarget.id,
        p_reason: cancelReason.trim(),
      })
      if (error) throw error
      toast.success('ยกเลิกผลการสุ่มและบันทึก Audit Log เรียบร้อยแล้ว')
      setCancelTarget(null)
      setCancelReason('')
      await fetchData()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ประวัติการสุ่มและตรวจสอบย้อนหลัง</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            บันทึกผลการสุ่มทุกครั้งอย่างถาวร ไม่สามารถลบประวัติโดยตรงได้ (ยกเลิกพร้อมเหตุผลได้เฉพาะ Admin)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRowsToExcel(buildExportRows(), 'draw-history.xlsx', 'History')}
            disabled={filteredSessions.length === 0}
          >
            <Download className="h-4 w-4" />
            Export Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRowsToCsv(buildExportRows(), 'draw-history.csv')}
            disabled={filteredSessions.length === 0}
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

      {isAdmin && (
        <div className="no-print flex gap-2">
          <Button
            size="sm"
            variant={tab === 'sessions' ? 'primary' : 'outline'}
            onClick={() => setTab('sessions')}
          >
            <History className="h-4 w-4" />
            ประวัติการสุ่ม ({sessions.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'audit' ? 'primary' : 'outline'}
            onClick={() => setTab('audit')}
          >
            <ShieldAlert className="h-4 w-4" />
            Audit Logs ({auditLogs.length})
          </Button>
        </div>
      )}

      {tab === 'sessions' ? (
        <Card className="print-container p-5 space-y-4">
          <div className="no-print grid grid-cols-1 gap-3 md:grid-cols-5">
            <Select
              label="กิจกรรม"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
            >
              <option value="all">ทุกกิจกรรม</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </Select>

            <Select
              label="สถานะ"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">ทุกสถานะ</option>
              <option value="completed">สำเร็จ (Completed)</option>
              <option value="cancelled">ยกเลิกแล้ว (Cancelled)</option>
            </Select>

            <Input
              label="ค้นหาผู้ชนะ / รางวัล"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="พิมพ์ชื่อผู้ชนะหรือรางวัล..."
            />

            <Input
              label="ตั้งแต่วันที่"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />

            <Input
              label="ถึงวันที่"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>

          {loading ? (
            <LoadingSpinner />
          ) : filteredSessions.length === 0 ? (
            <EmptyState
              title="ไม่พบประวัติการสุ่ม"
              description="ยังไม่มีการสุ่มรางวัลในเงื่อนไขที่เลือก"
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">วันและเวลา</th>
                    <th className="px-4 py-3">กิจกรรม / รางวัล</th>
                    <th className="px-4 py-3">รายชื่อผู้โชคดี</th>
                    <th className="px-4 py-3">ผู้ดำเนินการ</th>
                    <th className="px-4 py-3">ผู้มีสิทธิ์</th>
                    <th className="px-4 py-3">สถานะ</th>
                    <th className="no-print px-4 py-3">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredSessions.map((s) => (
                    <tr key={s.id} className={s.status === 'cancelled' ? 'bg-rose-50/40' : ''}>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                        {formatDateTime(s.drawn_at, settings.general.timezone)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{s.prize_category?.name ?? '-'}</p>
                        <p className="text-xs text-slate-500">{s.event?.name ?? '-'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {(s.winners ?? [])
                            .sort((a, b) => a.draw_rank - b.draw_rank)
                            .map((w) => (
                              <span
                                key={w.id}
                                className={`inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-medium ${
                                  s.status === 'cancelled'
                                    ? 'bg-slate-100 text-slate-400 line-through'
                                    : 'bg-indigo-50 text-indigo-800'
                                }`}
                              >
                                {w.draw_rank}. {w.participant?.full_name ?? '-'}
                              </span>
                            ))}
                        </div>
                        {s.cancellation_reason && (
                          <p className="mt-1 text-xs text-rose-600">
                            เหตุผลยกเลิก: {s.cancellation_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.operator?.full_name || s.operator?.email || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">{s.eligible_count} คน</td>
                      <td className="px-4 py-3">
                        <Badge variant={s.status === 'completed' ? 'success' : 'danger'}>
                          {s.status === 'completed' ? 'สำเร็จ' : 'ยกเลิกแล้ว'}
                        </Badge>
                      </td>
                      <td className="no-print px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailSession(s)}
                            title="ดูรายละเอียด"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {isAdmin && s.status === 'completed' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setCancelTarget(s)
                                setCancelReason('')
                              }}
                              title="ยกเลิกผลการสุ่ม (Admin)"
                            >
                              <Ban className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-5">
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">วันเวลา</th>
                  <th className="px-4 py-3">ผู้ดำเนินการ</th>
                  <th className="px-4 py-3">การกระทำ</th>
                  <th className="px-4 py-3">ประเภทข้อมูล</th>
                  <th className="px-4 py-3">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {formatDateTime(log.created_at, settings.general.timezone)}
                    </td>
                    <td className="px-4 py-2.5">
                      {log.actor?.full_name || log.actor?.email || '-'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="purple">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono">{log.entity_type}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailSession)}
        onClose={() => setDetailSession(null)}
        title="รายละเอียดรอบการสุ่ม"
        size="lg"
      >
        {detailSession && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <span className="text-slate-500">กิจกรรม:</span>
                <p className="font-semibold text-slate-900">{detailSession.event?.name}</p>
              </div>
              <div>
                <span className="text-slate-500">ประเภทรางวัล:</span>
                <p className="font-semibold text-slate-900">
                  {detailSession.prize_category?.name}
                </p>
              </div>
              <div>
                <span className="text-slate-500">วันเวลาที่สุ่ม:</span>
                <p className="font-medium">
                  {formatDateTime(detailSession.drawn_at, settings.general.timezone)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">ผู้มีสิทธิ์ก่อนสุ่ม:</span>
                <p className="font-medium">{detailSession.eligible_count} คน</p>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Commitment Hash (SHA-256):</span>
                <p className="break-all font-mono text-[11px] text-indigo-700">
                  {detailSession.commitment_hash || '-'}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">รายชื่อผู้โชคดี</h4>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {(detailSession.winners ?? [])
                  .sort((a, b) => a.draw_rank - b.draw_rank)
                  .map((w) => (
                    <li key={w.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <span className="font-medium text-slate-900">
                        #{w.draw_rank} {w.participant?.full_name}
                        {w.participant?.participant_code && ` (${w.participant.participant_code})`}
                      </span>
                      <span className="text-slate-500">{w.participant?.department || '-'}</span>
                    </li>
                  ))}
              </ul>
            </div>

            {detailSession.status === 'cancelled' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <p className="font-semibold">สถานะ: ยกเลิกผลการสุ่มแล้ว</p>
                <p>เหตุผล: {detailSession.cancellation_reason}</p>
                <p>
                  ยกเลิกโดย: {detailSession.canceller?.full_name || detailSession.canceller?.email || '-'} •{' '}
                  {formatDateTime(detailSession.cancelled_at, settings.general.timezone)}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Session Modal (Admin Only) */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="ยกเลิกผลการสุ่มรางวัล (Admin Only)"
        description="ระบบจะไม่ลบประวัติเดิม แต่จะเปลี่ยนสถานะเป็น 'ยกเลิก' คืนสิทธิ์ให้ผู้เข้าร่วมที่เกี่ยวข้อง และบันทึก Audit Log"
      >
        <div className="space-y-4">
          <Textarea
            label="เหตุผลในการยกเลิกผลการสุ่ม"
            required
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="เช่น ผู้โชคดีไม่อยู่ในห้องประชุมตามกติกาของงาน"
          />
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              ปิด
            </Button>
            <Button variant="danger" onClick={handleCancelSession} loading={cancelling}>
              ยืนยันยกเลิกผล
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
