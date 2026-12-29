import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Crown,
  Dices,
  Gift,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/FormControls'
import { ConfirmDialog } from '@/components/ui/Modal'
import { ConfettiBurst } from '@/components/ui/ConfettiBurst'
import { FestiveBackdrop } from '@/components/ui/FestiveBackdrop'
import { LoadingSpinner } from '@/components/feedback/States'
import { evaluateDrawReadiness, REPEAT_POLICY_LABELS } from '@/utils/drawRules'
import { formatDateTime, getFriendlyErrorMessage } from '@/utils/format'
import type {
  EventRecord,
  ExecuteDrawResult,
  Participant,
  PrizeCategory,
  RandomPrizeDrawResult,
} from '@/types/database'

type GameMode = 'winner' | 'prize'

export function LuckyDrawPage() {
  const { canManageEvent } = useAuth()
  const { settings } = useSystemSettings()
  const [searchParams] = useSearchParams()

  const initialMode: GameMode = searchParams.get('mode') === 'prize' ? 'prize' : 'winner'
  const [gameMode, setGameMode] = useState<GameMode>(initialMode)

  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [categories, setCategories] = useState<PrizeCategory[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [eligibleParticipants, setEligibleParticipants] = useState<
    Array<Pick<Participant, 'id' | 'participant_code' | 'full_name' | 'department'>>
  >([])
  const [selectedParticipantId, setSelectedParticipantId] = useState('')
  const [drawCount, setDrawCount] = useState<number>(1)
  const [drawNote, setDrawNote] = useState('')

  const [eligibleCount, setEligibleCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [refreshingCount, setRefreshingCount] = useState(false)

  const [showControls, setShowControls] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [rollingText, setRollingText] = useState<string>('')
  const [winnerResult, setWinnerResult] = useState<ExecuteDrawResult | null>(null)
  const [prizeResult, setPrizeResult] = useState<RandomPrizeDrawResult | null>(null)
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
  const openCategories = useMemo(
    () => categories.filter((c) => c.status === 'open'),
    [categories]
  )
  const canManage = selectedEvent
    ? canManageEvent(selectedEvent.id, selectedEvent.created_by)
    : false

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      // Ignore if browser blocks fullscreen API
    }
  }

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

  const loadEventEntities = useCallback(async () => {
    if (!selectedEventId) {
      setCategories([])
      setSelectedCategoryId('')
      setEligibleParticipants([])
      setLoading(false)
      return
    }
    setLoading(true)
    setWinnerResult(null)
    setPrizeResult(null)
    setErrorMessage(null)
    try {
      const [{ data: catData }, { data: partData }] = await Promise.all([
        supabase
          .from('prize_categories')
          .select('*')
          .eq('event_id', selectedEventId)
          .order('draw_order', { ascending: true }),
        supabase
          .from('participants')
          .select('id, participant_code, full_name, department')
          .eq('event_id', selectedEventId)
          .eq('is_eligible', true)
          .neq('attendance_status', 'disqualified')
          .order('full_name', { ascending: true })
          .limit(300),
      ])

      const catList = (catData as PrizeCategory[]) ?? []
      setCategories(catList)
      setEligibleParticipants(
        (partData as Array<
          Pick<Participant, 'id' | 'participant_code' | 'full_name' | 'department'>
        >) ?? []
      )

      if (catList.length > 0) {
        const openCat = catList.find((c) => c.status === 'open') ?? catList[0]
        setSelectedCategoryId((prev) =>
          catList.some((c) => c.id === prev) ? prev : openCat.id
        )
        setDrawCount(openCat.winner_count)
      } else {
        setSelectedCategoryId('')
      }
    } finally {
      setLoading(false)
    }
  }, [selectedEventId])

  useEffect(() => {
    void loadEventEntities()
  }, [loadEventEntities])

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
      setWinnerResult(null)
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

  const winnerReadiness = useMemo(
    () =>
      evaluateDrawReadiness({
        eventStatus: selectedEvent?.status ?? null,
        categoryStatus: selectedCategory?.status ?? null,
        eligibleCount,
        requestedWinnerCount: drawCount,
      }),
    [selectedEvent, selectedCategory, eligibleCount, drawCount]
  )

  const prizeReadiness = useMemo(() => {
    if (selectedEvent?.status !== 'active') {
      return {
        canDraw: false,
        reason: 'กิจกรรมต้องอยู่ในสถานะกำลังดำเนินการ (Active) ก่อนสุ่มของรางวัล',
      }
    }
    if (openCategories.length === 0) {
      return {
        canDraw: false,
        reason: 'ยังไม่มีรายการของรางวัลที่เปิดให้สุ่มในกิจกรรมนี้ กรุณาเพิ่มในหน้าจัดการของรางวัล',
      }
    }
    return { canDraw: true }
  }, [selectedEvent, openCategories])

  const activeReadiness = gameMode === 'winner' ? winnerReadiness : prizeReadiness

  const handleConfirmDraw = async () => {
    if (drawingLockRef.current || !selectedEvent) return
    if (gameMode === 'winner' && !selectedCategory) return

    drawingLockRef.current = true
    setConfirmOpen(false)
    setIsDrawing(true)
    setErrorMessage(null)
    setWinnerResult(null)
    setPrizeResult(null)

    const startTime = Date.now()

    if (settings.draw_defaults.enableAnimation) {
      const pool =
        gameMode === 'winner'
          ? eligibleParticipants.length > 0
            ? eligibleParticipants.map((p) => p.full_name)
            : ['กำลังสุ่มรายชื่อผู้โชคดี...']
          : openCategories.length > 0
            ? openCategories.map((c) => `${c.icon || '🎁'} ${c.name}`)
            : ['🎁 กำลังสุ่มของรางวัล...']

      let idx = 0
      setRollingText(pool[0])
      rollIntervalRef.current = window.setInterval(() => {
        idx = (idx + 1) % pool.length
        setRollingText(pool[idx])
      }, 65)
    }

    try {
      if (gameMode === 'winner' && selectedCategory) {
        const { data, error } = await supabase.rpc('execute_lucky_draw', {
          p_event_id: selectedEvent.id,
          p_prize_category_id: selectedCategory.id,
          p_draw_count: drawCount,
          p_note: drawNote.trim(),
        })
        if (error) throw error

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

        setWinnerResult(drawResult)
        setConfettiKey((k) => k + 1)
        toast.success(`🎄 ยินดีด้วย! สุ่มผู้โชคดีสำเร็จ ${drawResult.winners.length} ท่าน`)
        await fetchEligibleCount()
      } else {
        const { data, error } = await supabase.rpc('execute_random_prize_draw', {
          p_event_id: selectedEvent.id,
          p_participant_id: selectedParticipantId || null,
          p_note: drawNote.trim() || 'สุ่มของรางวัลบนเวที',
        })
        if (error) throw error

        const pResult = data as RandomPrizeDrawResult
        if (!pResult?.prize) {
          throw new Error('ไม่ได้รับผลลัพธ์ของรางวัลจากฐานข้อมูล')
        }

        if (settings.draw_defaults.enableAnimation) {
          const elapsed = Date.now() - startTime
          const remaining = Math.max(0, settings.draw_defaults.animationDurationMs - elapsed)
          if (remaining > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, remaining))
          }
        }

        setPrizeResult(pResult)
        setConfettiKey((k) => k + 1)
        toast.success(`🎁 ได้รับของรางวัล: ${pResult.prize.name}!`)
        if (selectedParticipantId) {
          setSelectedParticipantId('')
          await loadEventEntities()
        }
      }
    } catch (err) {
      const msg = getFriendlyErrorMessage(err)
      setErrorMessage(msg)
      setWinnerResult(null)
      setPrizeResult(null)
      toast.error(msg)
      await fetchEligibleCount()
    } finally {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current)
        rollIntervalRef.current = null
      }
      setRollingText('')
      setIsDrawing(false)
      drawingLockRef.current = false
    }
  }

  const switchToWinnerDrawForPrize = (prizeId: string) => {
    setSelectedCategoryId(prizeId)
    setPrizeResult(null)
    setWinnerResult(null)
    setGameMode('winner')
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1B4332] via-[#264E3E] to-[#7A2E3A] text-white">
        <LoadingSpinner label="กำลังเตรียมเวทีคริสต์มาสและปีใหม่..." />
      </div>
    )
  }

  return (
    <div
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-cover bg-center bg-fixed text-white"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(21, 53, 40, 0.62) 0%, rgba(31, 68, 53, 0.52) 50%, rgba(92, 36, 48, 0.58) 100%), url('/christmas-bg.jpg')",
      }}
    >
      {/* Christmas & New Year Snowfall + Twinkling Fairy Lights */}
      <FestiveBackdrop density="festive" showLights darkMode />

      {/* Ambient Christmas Glows */}
      <div className="pointer-events-none fixed -top-32 -left-32 h-96 w-96 rounded-full bg-[#E86A75]/25 blur-3xl" />
      <div className="pointer-events-none fixed top-1/3 -right-32 h-96 w-96 rounded-full bg-[#6EC49B]/20 blur-3xl" />
      <div className="pointer-events-none fixed -bottom-32 left-1/3 h-96 w-96 rounded-full bg-[#F8D77E]/25 blur-3xl" />

      {/* Dedicated Game Stage Floating Topbar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-white/10 px-4 py-3 pt-5 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3">
          <img
            src={settings.general.logoUrl || '/logo.svg'}
            alt="Logo"
            className="h-10 w-10 rounded-2xl shadow-md ring-2 ring-white/40"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-white">
                {settings.general.systemName}
              </span>
              <span className="hidden rounded-full bg-[#F6E2A3]/25 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF4CE] ring-1 ring-[#F6E2A3]/40 sm:inline">
                🎄 Merry Christmas & Happy New Year ✨
              </span>
            </div>
            <p className="text-xs text-white/75">
              หน้าจอเล่นเกม (Game Stage Mode) • {settings.general.organizationName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowControls((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-white/25"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showControls ? 'ซ่อนแผงควบคุม' : 'ตั้งค่ารอบสุ่ม'}
          </button>

          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-white/25"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {isFullscreen ? 'ย่อหน้าจอ' : 'เต็มจอ'}
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3.5 py-2 text-xs font-semibold text-[#353A36] shadow-xs transition hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ระบบหลังบ้าน
          </Link>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-5 px-4 py-6 sm:px-8">
        {/* 2-Mode Switcher: Winner Draw vs Mystery Prize Draw */}
        <div className="flex justify-center">
          <div className="inline-flex rounded-2xl border border-white/25 bg-black/20 p-1.5 backdrop-blur-md">
            <button
              type="button"
              disabled={isDrawing}
              onClick={() => {
                setGameMode('winner')
                setErrorMessage(null)
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all ${
                gameMode === 'winner'
                  ? 'bg-gradient-to-r from-[#F6E2A3] to-[#FFBE98] text-[#4A384A] shadow-md'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              สุ่มผู้โชคดี (สุ่มรายชื่อ)
            </button>
            <button
              type="button"
              disabled={isDrawing}
              onClick={() => {
                setGameMode('prize')
                setErrorMessage(null)
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all ${
                gameMode === 'prize'
                  ? 'bg-gradient-to-r from-[#F7CAC9] to-[#F6E2A3] text-[#4A384A] shadow-md'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              <Dices className="h-4 w-4" />
              สุ่มของรางวัล (กล่องสุ่ม)
            </button>
          </div>
        </div>

        {/* Collapsible Stage Controls Panel */}
        {showControls && (
          <div className="animate-card-entrance rounded-3xl border border-white/25 bg-white/92 p-5 text-[#3D3A4B] shadow-xl backdrop-blur-md">
            {gameMode === 'winner' ? (
              <>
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
                    label="2. เลือกของรางวัล"
                    value={selectedCategoryId}
                    disabled={isDrawing || categories.length === 0}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                  >
                    {categories.length === 0 && <option value="">ยังไม่มีของรางวัล</option>}
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.icon || '🎁'} #{cat.draw_order} {cat.name} (
                        {cat.status === 'open' ? 'เปิด' : 'ปิด'})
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
                    placeholder="เช่น รอบพิเศษฉลองปีใหม่"
                    onChange={(e) => setDrawNote(e.target.value)}
                  />
                </div>

                {selectedCategory && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE1F0] bg-gradient-to-r from-[#EEF3FB] via-[#F7F2FC] to-[#FDF0F1] px-4 py-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="purple">
                          {selectedCategory.icon || '🎁'} {selectedCategory.name}
                        </Badge>
                        <Badge variant={selectedEvent?.status === 'active' ? 'success' : 'warning'}>
                          สถานะ: {selectedEvent?.status ?? '-'}
                        </Badge>
                      </div>
                      <p className="text-[#6B657C]">
                        <strong>กติกา:</strong> {REPEAT_POLICY_LABELS[selectedCategory.repeat_policy]}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="rounded-xl bg-white px-3.5 py-1.5 text-center shadow-2xs ring-1 ring-[#E7DDF0]">
                        <p className="text-[10px] font-medium text-[#7D778F]">ผู้มีสิทธิ์ปัจจุบัน</p>
                        <p className="flex items-center justify-center gap-1 text-lg font-extrabold text-[#3F8C74]">
                          <Users className="h-4 w-4" />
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
              </>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
                  label="2. สุ่มของรางวัลให้ผู้เข้าร่วม (ไม่บังคับ)"
                  value={selectedParticipantId}
                  disabled={isDrawing}
                  onChange={(e) => setSelectedParticipantId(e.target.value)}
                >
                  <option value="">-- สุ่มเฉพาะของรางวัล (ยังไม่ระบุผู้รับ) --</option>
                  {eligibleParticipants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} {p.participant_code ? `(${p.participant_code})` : ''}{' '}
                      {p.department ? `• ${p.department}` : ''}
                    </option>
                  ))}
                </Select>

                <div className="flex items-end justify-between rounded-2xl border border-[#EAE1F0] bg-[#FAF7FC] px-4 py-2.5">
                  <div>
                    <p className="text-xs text-[#7D778F]">ของรางวัลที่เปิดให้สุ่ม</p>
                    <p className="text-lg font-extrabold text-[#3F8C74]">
                      🎁 {openCategories.length} รายการ
                    </p>
                  </div>
                  <Link to="/prizes" className="text-xs font-semibold text-[#7E6BA8] hover:underline">
                    จัดการของรางวัล →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Center Holiday Game Stage */}
        <div className="relative overflow-hidden rounded-[2.25rem] border border-white/25 bg-white/12 p-6 text-center shadow-2xl backdrop-blur-md sm:p-12">
          <ConfettiBurst key={confettiKey} active={Boolean(winnerResult || prizeResult)} />

          <div className="pointer-events-none absolute top-5 left-6 animate-wiggle text-2xl opacity-85 sm:text-3xl">
            🎄
          </div>
          <div className="pointer-events-none absolute top-5 right-6 animate-wiggle text-2xl opacity-85 sm:text-3xl">
            🎅
          </div>

          <div className="relative z-10 mx-auto max-w-4xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-xs font-medium text-[#FFF7DA] ring-1 ring-white/25">
              <ShieldCheck className="h-4 w-4 text-[#A7E3CE]" />
              {gameMode === 'winner'
                ? 'โหมดสุ่มผู้โชคดี • Server CSPRNG'
                : 'โหมดกล่องสุ่มของรางวัล • Server CSPRNG'}
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white drop-shadow-sm sm:text-5xl">
              {gameMode === 'winner'
                ? selectedCategory
                  ? `${selectedCategory.icon || '🎁'} ${selectedCategory.name}`
                  : 'กรุณาเลือกกิจกรรมและรางวัล'
                : '🎁 กล่องสุ่มของรางวัลคริสต์มาส'}
            </h1>
            {selectedEvent && (
              <p className="mt-2 text-base font-medium text-[#FDF2C5] sm:text-lg">
                ✨ {selectedEvent.name} ✨
              </p>
            )}

            {/* Main Animated Reveal Box */}
            <div
              className={`mt-8 flex min-h-[300px] flex-col items-center justify-center rounded-3xl border border-white/30 bg-white/12 p-6 backdrop-blur-md transition-all sm:p-10 ${
                isDrawing ? 'animate-shimmer-glow' : ''
              }`}
            >
              {isDrawing ? (
                <div className="space-y-5">
                  <div className="animate-gift-bounce mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#F6E2A3] to-[#F7CAC9] text-[#5E402E] shadow-lg">
                    <Gift className="h-8 w-8" />
                  </div>
                  <p className="text-sm font-semibold tracking-widest text-[#FFF4CE]">
                    {gameMode === 'winner'
                      ? '❄️ กำลังหมุนวงล้อหาผู้โชคดี... ❄️'
                      : '🎁 กำลังสุ่มเปิดกล่องของขวัญ... 🎁'}
                  </p>
                  <div className="overflow-hidden rounded-3xl border-2 border-[#F6E2A3]/70 bg-white/20 px-10 py-7 shadow-inner">
                    <div className="animate-slot-reel text-3xl font-extrabold text-white sm:text-5xl">
                      {rollingText || 'กำลังประมวลผล...'}
                    </div>
                  </div>
                </div>
              ) : errorMessage ? (
                <div className="max-w-lg space-y-3 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F7CAC9]/30 text-white">
                    <AlertTriangle className="h-7 w-7" />
                  </div>
                  <h3 className="text-xl font-bold text-white">ไม่สามารถดำเนินการสุ่มได้</h3>
                  <p className="text-sm text-white/90">{errorMessage}</p>
                </div>
              ) : gameMode === 'winner' && winnerResult ? (
                <div className="w-full space-y-6">
                  <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F6E2A3]/35 to-[#F7CAC9]/35 px-6 py-2 text-base font-bold text-[#FFF8DC] ring-1 ring-[#F6E2A3]/60">
                    <Award className="h-5 w-5 text-[#F6E2A3]" />
                    🎉 ขอแสดงความยินดีกับผู้โชคดี ({winnerResult.winners.length} ท่าน) 🎉
                  </div>

                  <div
                    className={`grid gap-5 ${
                      winnerResult.winners.length === 1
                        ? 'grid-cols-1'
                        : winnerResult.winners.length === 2
                          ? 'grid-cols-1 md:grid-cols-2'
                          : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {winnerResult.winners.map((w, idx) => (
                      <div
                        key={w.draw_winner_id}
                        style={{ animationDelay: `${idx * 120}ms` }}
                        className="animate-winner-pop relative overflow-hidden rounded-3xl border-2 border-[#F6E2A3]/70 bg-white/95 p-7 text-[#3D3A4B] shadow-2xl"
                      >
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F6E2A3] to-[#FFBE98] px-4 py-1 text-xs font-extrabold text-[#5E402E] shadow-xs">
                          <Crown className="h-3.5 w-3.5" />
                          ผู้โชคดีลำดับที่ {w.draw_rank}
                        </span>
                        <p
                          className={`mt-4 bg-gradient-to-r from-[#2D6A4F] via-[#5A74A6] to-[#C85A66] bg-clip-text font-extrabold text-transparent ${
                            winnerResult.winners.length === 1
                              ? 'text-4xl sm:text-6xl'
                              : 'text-2xl sm:text-3xl'
                          }`}
                        >
                          {w.full_name}
                        </p>
                        <div className="mt-3 space-y-1 text-sm text-[#6B657C]">
                          {settings.privacy.showCodeOnStage && w.participant_code && (
                            <p className="font-mono font-semibold text-[#2D6A4F]">
                              รหัส: {w.participant_code}
                            </p>
                          )}
                          {settings.privacy.showDepartmentOnStage && w.department && (
                            <p className="font-medium">{w.department}</p>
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

                  <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/25 pt-4 text-xs text-white/90">
                    <span className="inline-flex items-center gap-1 text-[#C6F6E4]">
                      <CheckCircle2 className="h-4 w-4" />
                      บันทึกผลเรียบร้อยแล้ว
                    </span>
                    <span>
                      เวลาสุ่ม: {formatDateTime(winnerResult.drawn_at, settings.general.timezone)}
                    </span>
                    <span>ผู้มีสิทธิ์ก่อนสุ่ม: {winnerResult.eligible_count} คน</span>
                  </div>
                </div>
              ) : gameMode === 'prize' && prizeResult ? (
                <div className="w-full max-w-xl space-y-5">
                  <div className="animate-winner-pop rounded-3xl border-2 border-[#F6E2A3]/80 bg-white/95 p-8 text-[#353A36] shadow-2xl">
                    <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FFF3E6] to-[#FCEBED] text-5xl shadow-sm">
                      {prizeResult.prize.icon || '🎁'}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F6E2A3] to-[#FFBE98] px-4 py-1 text-xs font-extrabold text-[#5E402E]">
                      🎉 ของรางวัลที่สุ่มได้ 🎉
                    </span>
                    <h3 className="mt-3 bg-gradient-to-r from-[#2D6A4F] to-[#C85A66] bg-clip-text text-3xl font-extrabold text-transparent sm:text-4xl">
                      {prizeResult.prize.name}
                    </h3>
                    {prizeResult.prize.prize_value && (
                      <p className="mt-1.5 text-base font-bold text-[#C87D52]">
                        มูลค่า: {prizeResult.prize.prize_value}
                      </p>
                    )}
                    {prizeResult.prize.description && (
                      <p className="mt-1 text-sm text-[#6B657C]">{prizeResult.prize.description}</p>
                    )}

                    {prizeResult.participant ? (
                      <div className="mt-5 rounded-2xl bg-[#EAF9F3] p-4 text-sm text-[#2D6A4F]">
                        <p className="text-xs font-medium">มอบรางวัลและบันทึกผลให้</p>
                        <p className="mt-0.5 text-lg font-extrabold">
                          {prizeResult.participant.full_name}
                          {prizeResult.participant.participant_code &&
                            ` (${prizeResult.participant.participant_code})`}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-5">
                        <Button
                          onClick={() => switchToWinnerDrawForPrize(prizeResult.prize.id)}
                          size="md"
                        >
                          <Sparkles className="h-4 w-4" />
                          สุ่มผู้โชคดีรับรางวัลนี้เลย!
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="animate-gift-bounce mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#F6E2A3] via-[#FFBE98] to-[#F7CAC9] text-[#5E402E] shadow-xl">
                    {gameMode === 'winner' ? (
                      <Gift className="h-10 w-10" />
                    ) : (
                      <Dices className="h-10 w-10" />
                    )}
                  </div>
                  <p className="text-xl font-bold text-white sm:text-2xl">
                    {gameMode === 'winner'
                      ? `พร้อมสุ่มผู้โชคดีจำนวน ${drawCount} ท่าน! 🎄✨`
                      : `พร้อมสุ่มของรางวัลจากกล่องสุ่มทั้งหมด ${openCategories.length} รายการ! 🎁✨`}
                  </p>
                  {!activeReadiness.canDraw && activeReadiness.reason && (
                    <p className="mx-auto max-w-md rounded-2xl bg-white/20 px-4 py-2 text-sm text-[#FFF4CE] ring-1 ring-[#F6E2A3]/40">
                      {activeReadiness.reason}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Primary Stage Draw Button */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              {canManage ? (
                <Button
                  size="lg"
                  className="h-16 rounded-2xl bg-gradient-to-r from-[#F6E2A3] via-[#FFBE98] to-[#F7CAC9] px-12 text-xl font-extrabold text-[#4A384A] shadow-2xl shadow-black/20 transition-transform hover:scale-[1.03] hover:from-[#FFF5CE] hover:via-[#FFCCA9] hover:to-[#FAD6D5]"
                  disabled={isDrawing || !activeReadiness.canDraw}
                  loading={isDrawing}
                  onClick={() => setConfirmOpen(true)}
                >
                  {gameMode === 'winner' ? (
                    <>
                      <Sparkles className="h-6 w-6" />
                      {winnerResult ? 'สุ่มผู้โชคดีรอบถัดไป 🎁' : 'กดเริ่มสุ่มผู้โชคดี 🎉'}
                    </>
                  ) : (
                    <>
                      <Dices className="h-6 w-6" />
                      {prizeResult ? 'สุ่มของรางวัลอีกครั้ง 🎁' : 'กดสุ่มของรางวัล 🎁'}
                    </>
                  )}
                </Button>
              ) : (
                <p className="rounded-2xl bg-white/20 px-5 py-2.5 text-sm text-white">
                  โหมดรับชมหน้าจอเล่นเกม (เฉพาะ Admin หรือ Staff ที่ได้รับมอบหมายจึงจะกดสุ่มได้)
                </p>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDraw}
        variant="primary"
        title={
          gameMode === 'winner'
            ? 'ยืนยันการเริ่มสุ่มผู้โชคดี 🎄🎉'
            : 'ยืนยันการสุ่มของรางวัล 🎁✨'
        }
        description={
          gameMode === 'winner'
            ? `กิจกรรม: ${selectedEvent?.name ?? '-'} | รางวัล: ${selectedCategory?.name ?? '-'} | จำนวนผู้ได้รับรางวัล: ${drawCount} ท่าน จากผู้มีสิทธิ์ปัจจุบัน ${eligibleCount} ท่าน`
            : selectedParticipantId
              ? `สุ่มของรางวัลจาก ${openCategories.length} รายการที่เปิดอยู่ เพื่อมอบให้ผู้เข้าร่วมที่เลือกและบันทึกผลทันที`
              : `สุ่มเลือกของรางวัล 1 รายการจากทั้งหมด ${openCategories.length} รายการที่เปิดอยู่ในกิจกรรมนี้`
        }
        confirmLabel="เริ่มสุ่มเลย!"
      />
    </div>
  )
}
