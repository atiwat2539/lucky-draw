import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Crown,
  Maximize2,
  Minimize2,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/FormControls'
import { ConfirmDialog } from '@/components/ui/Modal'
import { ConfettiBurst } from '@/components/ui/ConfettiBurst'
import { LoadingSpinner } from '@/components/feedback/States'
import { evaluateDrawReadiness, REPEAT_POLICY_LABELS } from '@/utils/drawRules'
import { formatDateTime, getFriendlyErrorMessage } from '@/utils/format'
import type { EventRecord, ExecuteDrawResult, PrizeCategory } from '@/types/database'

export function LuckyDrawPage() {
  const { canManageEvent } = useAuth()
  const { settings } = useSystemSettings()
  const [searchParams] = useSearchParams()

  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [categories, setCategories] = useState<PrizeCategory[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [drawCount, setDrawCount] = useState<number>(1)
  const [drawNote, setDrawNote] = useState('')

  const [eligibleCount, setEligibleCount] = useState<number>(0)
  const [sampleNames, setSampleNames] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshingCount, setRefreshingCount] = useState(false)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [stageFullscreen, setStageFullscreen] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [rollingName, setRollingName] = useState<string>('')
  const [result, setResult] = useState<ExecuteDrawResult | null>(null)
  const [confettiKey, setConfettiKey] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const drawingLockRef = useRef(false)
  const rollIntervalRef = useRef<number | null>(null)

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  )
  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  )
  const canManage = selectedEvent
    ? canManageEvent(selectedEvent.id, selectedEvent.created_by)
    : false

  useEffect(() => {
    async function loadEvents() {
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
      const list = (data as EventRecord[]) ?? []
      setEvents(list)

      const paramEventId = searchParams.get('eventId')
      if (paramEventId && list.some((e) => e.id === paramEventId)) {
        setSelectedEventId(paramEventId)
      } else if (list.length > 0) {
        const active = list.find((e) => e.status === 'active') ?? list[0]
        setSelectedEventId(active.id)
      } else {
        setLoading(false)
      }
    }
    void loadEvents()
  }, [searchParams])

  useEffect(() => {
    async function loadCategoriesAndNames() {
      if (!selectedEventId) {
        setCategories([])
        setSelectedCategoryId('')
        setLoading(false)
        return
      }
      setLoading(true)
      setResult(null)
      setErrorMessage(null)
      try {
        const [{ data: catData }, { data: nameData }] = await Promise.all([
          supabase
            .from('prize_categories')
            .select('*')
            .eq('event_id', selectedEventId)
            .order('draw_order', { ascending: true }),
          supabase
            .from('participants')
            .select('full_name')
            .eq('event_id', selectedEventId)
            .eq('is_eligible', true)
            .limit(80),
        ])

        const catList = (catData as PrizeCategory[]) ?? []
        setCategories(catList)
        setSampleNames(
          ((nameData as Array<{ full_name: string }> | null) ?? []).map((n) => n.full_name)
        )

        if (catList.length > 0) {
          const openCat = catList.find((c) => c.status === 'open') ?? catList[0]
          setSelectedCategoryId(openCat.id)
          setDrawCount(openCat.winner_count)
        } else {
          setSelectedCategoryId('')
        }
      } finally {
        setLoading(false)
      }
    }
    void loadCategoriesAndNames()
  }, [selectedEventId])

  const fetchEligibleCount = useCallback(async () => {
    if (!selectedEventId || !selectedCategoryId) {
      setEligibleCount(0)
      return
    }
    setRefreshingCount(true)
    try {
      const { data, error } = await supabase.rpc('get_eligible_participants_count', {
        p_event_id: selectedEventId,
        p_prize_category_id: selectedCategoryId,
      })
      if (error) {
        setEligibleCount(0)
        return
      }
      setEligibleCount(typeof data === 'number' ? data : 0)
    } finally {
      setRefreshingCount(false)
    }
  }, [selectedEventId, selectedCategoryId])

  useEffect(() => {
    void fetchEligibleCount()
  }, [fetchEligibleCount])

  useEffect(() => {
    if (selectedCategory) {
      setDrawCount(selectedCategory.winner_count)
      setResult(null)
      setErrorMessage(null)
    }
  }, [selectedCategory])

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current)
      }
    }
  }, [])

  const readiness = useMemo(
    () =>
      evaluateDrawReadiness({
        eventStatus: selectedEvent?.status ?? null,
        categoryStatus: selectedCategory?.status ?? null,
        eligibleCount,
        requestedWinnerCount: drawCount,
      }),
    [selectedEvent, selectedCategory, eligibleCount, drawCount]
  )

  const handleConfirmDraw = async () => {
    if (drawingLockRef.current || !selectedEvent || !selectedCategory) return
    drawingLockRef.current = true
    setConfirmOpen(false)
    setIsDrawing(true)
    setErrorMessage(null)
    setResult(null)

    const startTime = Date.now()

    if (settings.draw_defaults.enableAnimation) {
      const pool = sampleNames.length > 0 ? sampleNames : ['กำลังสุ่มรายชื่อผู้โชคดี...']
      let idx = 0
      setRollingName(pool[0])
      rollIntervalRef.current = window.setInterval(() => {
        idx = (idx + 1) % pool.length
        setRollingName(pool[idx])
      }, 70)
    }

    try {
      const { data, error } = await supabase.rpc('execute_lucky_draw', {
        p_event_id: selectedEvent.id,
        p_prize_category_id: selectedCategory.id,
        p_draw_count: drawCount,
        p_note: drawNote.trim(),
      })

      if (error) {
        throw error
      }

      const drawResult = data as ExecuteDrawResult
      if (!drawResult || !Array.isArray(drawResult.winners) || drawResult.winners.length === 0) {
        throw new Error('ไม่ได้รับผลลัพธ์ผู้โชคดีจากฐานข้อมูล')
      }

      if (settings.draw_defaults.enableAnimation) {
        const elapsed = Date.now() - startTime
        const remaining = Math.max(0, settings.draw_defaults.animationDurationMs - elapsed)
        if (remaining > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remaining))
        }
      }

      setResult(drawResult)
      setConfettiKey((k) => k + 1)
      toast.success(`🎉 ยินดีด้วย! สุ่มผู้โชคดีสำเร็จ ${drawResult.winners.length} ท่าน`)
      await fetchEligibleCount()
    } catch (err) {
      const msg = getFriendlyErrorMessage(err)
      setErrorMessage(msg)
      setResult(null)
      toast.error(msg)
      await fetchEligibleCount()
    } finally {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current)
        rollIntervalRef.current = null
      }
      setRollingName('')
      setIsDrawing(false)
      drawingLockRef.current = false
    }
  }

  if (loading) return <LoadingSpinner label="กำลังเตรียมเวทีสุ่มผู้โชคดี..." />

  return (
    <div
      className={
        stageFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-gradient-to-br from-indigo-950 via-purple-950 to-fuchsia-950 p-6 text-white'
          : 'space-y-6'
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className={`flex items-center gap-2 text-2xl font-extrabold ${
              stageFullscreen ? 'text-white' : 'text-slate-800'
            }`}
          >
            <PartyPopper className="h-6 w-6 text-pink-500" />
            เวทีสุ่มรายชื่อผู้โชคดี
          </h1>
          <p className={`mt-0.5 text-sm ${stageFullscreen ? 'text-purple-200' : 'text-slate-500'}`}>
            สุ่มด้วย Cryptographically Secure Random บนฐานข้อมูล พร้อมบันทึกผลแบบ Atomic Transaction
          </p>
        </div>

        <Button
          variant={stageFullscreen ? 'secondary' : 'outline'}
          onClick={() => setStageFullscreen((v) => !v)}
        >
          {stageFullscreen ? (
            <>
              <Minimize2 className="h-4 w-4" />
              ออกจากโหมดฉายขึ้นจอ
            </>
          ) : (
            <>
              <Maximize2 className="h-4 w-4" />
              โหมดฉายขึ้นจอขนาดใหญ่
            </>
          )}
        </Button>
      </div>

      {/* Controls Bar */}
      <Card
        className={`p-5 ${
          stageFullscreen ? 'border-white/15 bg-white/10 text-white backdrop-blur-md' : ''
        }`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Select
            label="1. เลือกกิจกรรม"
            value={selectedEventId}
            disabled={isDrawing}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            {events.length === 0 && <option value="">ยังไม่มีกิจกรรม</option>}
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                [{ev.event_code}] {ev.name} ({ev.status})
              </option>
            ))}
          </Select>

          <Select
            label="2. เลือกประเภท/รางวัล"
            value={selectedCategoryId}
            disabled={isDrawing || categories.length === 0}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
          >
            {categories.length === 0 && <option value="">ยังไม่มีประเภทรางวัล</option>}
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                #{cat.draw_order} {cat.name} ({cat.status === 'open' ? 'เปิด' : 'ปิด'})
              </option>
            ))}
          </Select>

          <Input
            label="3. จำนวนผู้ได้รับรางวัลรอบนี้"
            type="number"
            min={1}
            value={drawCount}
            disabled={isDrawing}
            onChange={(e) => setDrawCount(Math.max(1, Number(e.target.value) || 1))}
          />

          <Input
            label="หมายเหตุรอบนี้ (ถ้ามี)"
            value={drawNote}
            disabled={isDrawing}
            placeholder="เช่น รอบที่ 1 ช่วงบ่าย"
            onChange={(e) => setDrawNote(e.target.value)}
          />
        </div>

        {/* Live Rules & Eligible Banner */}
        {selectedCategory && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-fuchsia-200/70 bg-gradient-to-r from-violet-50/90 via-fuchsia-50/70 to-pink-50/80 p-4 text-slate-800">
            <div className="space-y-1 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="purple">🎁 {selectedCategory.name}</Badge>
                <Badge variant={selectedEvent?.status === 'active' ? 'success' : 'warning'}>
                  สถานะกิจกรรม: {selectedEvent?.status ?? '-'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600">
                <strong>กติกา:</strong> {REPEAT_POLICY_LABELS[selectedCategory.repeat_policy]}
                {selectedCategory.eligibility_filter?.departments &&
                  selectedCategory.eligibility_filter.departments.length > 0 &&
                  ` • เฉพาะหน่วยงาน: ${selectedCategory.eligibility_filter.departments.join(', ')}`}
                {selectedCategory.eligibility_filter?.require_checked_in
                  ? ' • เฉพาะผู้ยืนยันเข้าร่วม (Checked-in)'
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white px-4 py-2 text-center shadow-xs ring-1 ring-fuchsia-100">
                <p className="text-[11px] font-medium text-slate-500">ผู้มีสิทธิ์ ณ เวลานี้</p>
                <p className="flex items-center justify-center gap-1.5 text-xl font-extrabold text-emerald-600">
                  <Users className="h-4.5 w-4.5" />
                  {eligibleCount} คน
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchEligibleCount()}
                loading={refreshingCount}
                disabled={isDrawing}
                title="รีเฟรชจำนวนผู้มีสิทธิ์"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Main Festive Stage Area */}
      <div className="relative overflow-hidden rounded-[2rem] border border-fuchsia-400/30 bg-gradient-to-br from-violet-900 via-fuchsia-900 to-indigo-950 p-6 text-white shadow-2xl shadow-fuchsia-900/30 sm:p-10">
        {/* Decorative Ambient Glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-pink-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-amber-400/20 blur-3xl" />

        {/* Confetti Celebration Shower */}
        <ConfettiBurst key={confettiKey} active={Boolean(result)} />

        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-medium text-pink-100 backdrop-blur-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            Server-Side CSPRNG • Atomic Transaction • Audit Verified
          </div>

          <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {selectedCategory ? `🎁 ${selectedCategory.name}` : 'กรุณาเลือกกิจกรรมและประเภทรางวัล'}
          </h2>
          {selectedEvent && (
            <p className="mt-1 text-sm text-pink-200/90 sm:text-base">{selectedEvent.name}</p>
          )}

          {/* Stage Display Box */}
          <div
            className={`mt-8 flex min-h-[280px] flex-col items-center justify-center rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md transition-all sm:p-10 ${
              isDrawing ? 'animate-shimmer-glow' : ''
            }`}
          >
            {isDrawing ? (
              <div className="space-y-4">
                <p className="text-sm font-semibold tracking-widest text-amber-300">
                  ✨ กำลังสุ่มรายชื่อผู้โชคดี... ✨
                </p>
                <div className="animate-slot-pulse rounded-3xl border border-amber-300/40 bg-gradient-to-r from-fuchsia-500/30 via-pink-500/30 to-amber-400/30 px-10 py-7 text-3xl font-extrabold text-white shadow-inner sm:text-5xl">
                  {rollingName || 'กำลังประมวลผลบนฐานข้อมูล...'}
                </div>
                <p className="text-xs text-pink-100/80">
                  กำลังตรวจสอบสิทธิ์และบันทึกผลลงฐานข้อมูลแบบ Atomic Transaction
                </p>
              </div>
            ) : errorMessage ? (
              <div className="max-w-lg space-y-3 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/25 text-rose-200">
                  <AlertTriangle className="h-7 w-7" />
                </div>
                <h3 className="text-xl font-bold text-rose-200">ไม่สามารถดำเนินการสุ่มได้</h3>
                <p className="text-sm text-rose-100/90">{errorMessage}</p>
                <p className="text-xs text-pink-200/80">
                  ไม่มีการบันทึกผลและไม่มีการตัดสิทธิ์ผู้เข้าร่วมใด ๆ
                </p>
              </div>
            ) : result ? (
              <div className="w-full space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400/30 to-pink-400/30 px-5 py-1.5 text-sm font-bold text-amber-200 ring-1 ring-amber-300/40">
                  <Award className="h-4.5 w-4.5 text-amber-300" />
                  🎉 ขอแสดงความยินดีกับผู้โชคดี ({result.winners.length} ท่าน) 🎉
                </div>

                <div
                  className={`grid gap-4 ${
                    result.winners.length === 1
                      ? 'grid-cols-1'
                      : result.winners.length === 2
                        ? 'grid-cols-1 md:grid-cols-2'
                        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {result.winners.map((w) => (
                    <div
                      key={w.draw_winner_id}
                      className="animate-winner-pop rounded-3xl border border-amber-300/50 bg-gradient-to-b from-amber-300/25 via-pink-400/15 to-white/10 p-6 shadow-xl"
                    >
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 px-3.5 py-0.5 text-xs font-extrabold text-slate-950 shadow-xs">
                        <Crown className="h-3.5 w-3.5" />
                        ผู้โชคดีลำดับที่ {w.draw_rank}
                      </span>
                      <p
                        className={`mt-3 font-extrabold text-white drop-shadow-xs ${
                          result.winners.length === 1 ? 'text-4xl sm:text-5xl' : 'text-2xl'
                        }`}
                      >
                        {w.full_name}
                      </p>
                      <div className="mt-2 space-y-0.5 text-sm text-pink-100">
                        {settings.privacy.showCodeOnStage && w.participant_code && (
                          <p className="font-mono text-amber-200">รหัส: {w.participant_code}</p>
                        )}
                        {settings.privacy.showDepartmentOnStage && w.department && (
                          <p>{w.department}</p>
                        )}
                        {settings.privacy.showEmailOnStage && w.email && (
                          <p className="text-xs opacity-80">{w.email}</p>
                        )}
                        {settings.privacy.showPhoneOnStage && w.phone && (
                          <p className="text-xs opacity-80">{w.phone}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/15 pt-4 text-xs text-pink-100/85">
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    บันทึกผลลงฐานข้อมูลเรียบร้อยแล้ว
                  </span>
                  <span>เวลาสุ่ม: {formatDateTime(result.drawn_at, settings.general.timezone)}</span>
                  <span>ผู้มีสิทธิ์ก่อนสุ่ม: {result.eligible_count} คน</span>
                  <span className="font-mono">
                    Hash: {result.commitment_hash.slice(0, 14)}…
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="animate-float-slow mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 to-pink-400 text-slate-950 shadow-lg">
                  <Sparkles className="h-8 w-8" />
                </div>
                <p className="text-lg font-semibold text-pink-100">
                  พร้อมสุ่มผู้โชคดีจำนวน {drawCount} ท่านแล้ว! ✨
                </p>
                {!readiness.canDraw && readiness.reason && (
                  <p className="rounded-xl bg-amber-400/20 px-4 py-2 text-sm text-amber-200 ring-1 ring-amber-300/30">
                    {readiness.reason}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action Button */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            {canManage ? (
              <Button
                size="lg"
                className="h-14 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 px-10 text-lg font-extrabold text-slate-950 shadow-xl shadow-amber-500/30 hover:from-amber-200 hover:via-yellow-300 hover:to-orange-300"
                disabled={isDrawing || !readiness.canDraw}
                loading={isDrawing}
                onClick={() => setConfirmOpen(true)}
              >
                <Sparkles className="h-5 w-5" />
                {result ? 'สุ่มรอบถัดไป 🎲' : 'เริ่มสุ่มผู้โชคดี 🎉'}
              </Button>
            ) : (
              <p className="rounded-2xl bg-white/10 px-4 py-2 text-sm text-pink-100">
                คุณอยู่ในโหมดดูผลเท่านั้น (เฉพาะ Admin หรือ Staff ที่ได้รับมอบหมายจึงจะกดสุ่มได้)
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDraw}
        variant="primary"
        title="ยืนยันการเริ่มสุ่มรายชื่อผู้โชคดี 🎉"
        description={`กิจกรรม: ${selectedEvent?.name ?? '-'} | รางวัล: ${selectedCategory?.name ?? '-'} | จำนวนผู้ได้รับรางวัล: ${drawCount} ท่าน จากผู้มีสิทธิ์ปัจจุบัน ${eligibleCount} ท่าน ระบบจะบันทึกผลและปรับสถานะสิทธิ์ตามกติกาทันที`}
        confirmLabel="ยืนยันเริ่มสุ่มทันที"
      />
    </div>
  )
}
