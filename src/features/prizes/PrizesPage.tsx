import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Edit2,
  Gift,
  Package,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import { REPEAT_POLICY_LABELS } from '@/utils/drawRules'
import { getFriendlyErrorMessage, sortEventsByCode } from '@/utils/format'
import type { EventRecord, PrizeCategory, PrizeItem, PrizeItemStatus } from '@/types/database'

const PRIZE_ICONS = ['🎁', '🏆', '💰', '📱', '💻', '⌚', '🎧', '☕', '✈️', '🎟️', '🧸', '🎄']

const prizeSchema = z.object({
  name: z.string().trim().min(2, 'กรุณากรอกชื่อประเภทของรางวัล'),
  description: z.string().optional(),
  prize_value: z.string().optional(),
  icon: z.string().optional(),
  winner_count: z.coerce.number().int().min(1, 'จำนวนผู้ได้รับรางวัลต้องมากกว่า 0'),
  draw_order: z.coerce.number().int().min(1, 'ลำดับการจับต้องมากกว่า 0'),
  repeat_policy: z.enum(['once_per_event', 'once_per_category', 'allow_repeat']),
  max_wins_per_participant: z.coerce.number().int().min(1, 'ต้องมากกว่า 0'),
  status: z.enum(['open', 'closed']),
  departments_text: z.string().optional(),
  require_checked_in: z.boolean().optional(),
})

type PrizeFormValues = z.infer<typeof prizeSchema>

const giftItemSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อรายการของขวัญ'),
  description: z.string().optional(),
  item_value: z.string().optional(),
  quantity: z.coerce.number().int().min(1, 'จำนวนทั้งหมดต้องมากกว่า 0'),
  remaining_quantity: z.coerce.number().int().min(0, 'จำนวนคงเหลือต้องไม่ติดลบ'),
  icon: z.string().optional(),
  status: z.enum(['available', 'claimed', 'disabled']),
})

type GiftItemFormValues = z.infer<typeof giftItemSchema>

const ITEM_STATUS_META: Record<
  PrizeItemStatus,
  { label: string; variant: 'success' | 'default' | 'warning' }
> = {
  available: { label: 'พร้อมแจก', variant: 'success' },
  claimed: { label: 'แจกครบแล้ว', variant: 'warning' },
  disabled: { label: 'ปิดใช้งาน', variant: 'default' },
}

export function PrizesPage() {
  const { canManageEvent } = useAuth()
  const { settings } = useSystemSettings()
  const navigate = useNavigate()

  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [categories, setCategories] = useState<PrizeCategory[]>([])
  const [itemsByCategory, setItemsByCategory] = useState<Map<string, PrizeItem[]>>(new Map())
  const [eligibleCounts, setEligibleCounts] = useState<Map<string, number>>(new Map())
  const [drawnCounts, setDrawnCounts] = useState<Map<string, number>>(new Map())
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)

  // Prize Category Modal states
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PrizeCategory | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PrizeCategory | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  // Gift Item (inside Prize Category) Modal states
  const [itemModalCategory, setItemModalCategory] = useState<PrizeCategory | null>(null)
  const [editingItem, setEditingItem] = useState<PrizeItem | null>(null)
  const [deleteItemTarget, setDeleteItemTarget] = useState<PrizeItem | null>(null)
  const [deletingItem, setDeletingItem] = useState(false)

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  )
  const canManage = selectedEvent
    ? canManageEvent(selectedEvent.id, selectedEvent.created_by)
    : false

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PrizeFormValues>({
    resolver: zodResolver(prizeSchema),
    defaultValues: {
      name: '',
      description: '',
      prize_value: '',
      icon: '🎁',
      winner_count: 1,
      draw_order: 1,
      repeat_policy: settings.draw_defaults.defaultRepeatPolicy,
      max_wins_per_participant: settings.draw_defaults.defaultMaxWinsPerParticipant,
      status: 'open',
      departments_text: '',
      require_checked_in: false,
    },
  })

  const {
    register: registerItem,
    handleSubmit: handleSubmitItem,
    reset: resetItem,
    watch: watchItem,
    setValue: setItemValue,
    formState: { errors: itemErrors, isSubmitting: isSubmittingItem },
  } = useForm<GiftItemFormValues>({
    resolver: zodResolver(giftItemSchema),
    defaultValues: {
      name: '',
      description: '',
      item_value: '',
      quantity: 1,
      remaining_quantity: 1,
      icon: '🎁',
      status: 'available',
    },
  })

  const repeatPolicyWatch = watch('repeat_policy')
  const selectedIcon = watch('icon') || '🎁'
  const selectedItemIcon = watchItem('icon') || '🎁'

  useEffect(() => {
    async function loadEvents() {
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
      const list = sortEventsByCode((data as EventRecord[]) ?? [])
      setEvents(list)
      if (list.length > 0) {
        const defaultEv =
          list.find((e) => e.event_code.trim().toUpperCase() === 'GIFT-01') ??
          list.find((e) => e.status === 'active') ??
          list[0]
        setSelectedEventId(defaultEv.id)
      } else {
        setLoading(false)
      }
    }
    void loadEvents()
  }, [])

  const fetchCategories = useCallback(async () => {
    if (!selectedEventId) {
      setCategories([])
      setItemsByCategory(new Map())
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [{ data, error }, { data: winnersData }, { data: itemsData }] = await Promise.all([
        supabase
          .from('prize_categories')
          .select('*')
          .eq('event_id', selectedEventId)
          .order('draw_order', { ascending: true }),
        supabase
          .from('draw_winners')
          .select('prize_category_id')
          .eq('event_id', selectedEventId)
          .eq('is_active', true),
        supabase
          .from('prize_items')
          .select('*')
          .eq('event_id', selectedEventId)
          .order('created_at', { ascending: true }),
      ])

      if (error) throw error
      const list = (data as PrizeCategory[]) ?? []
      setCategories(list)

      const grouped = new Map<string, PrizeItem[]>()
      for (const item of (itemsData as PrizeItem[] | null) ?? []) {
        const arr = grouped.get(item.prize_category_id) ?? []
        arr.push(item)
        grouped.set(item.prize_category_id, arr)
      }
      setItemsByCategory(grouped)

      const winMap = new Map<string, number>()
      for (const w of (winnersData as Array<{ prize_category_id: string }> | null) ?? []) {
        winMap.set(w.prize_category_id, (winMap.get(w.prize_category_id) ?? 0) + 1)
      }
      setDrawnCounts(winMap)

      const entries = await Promise.all(
        list.map(async (cat) => {
          const { data: countData } = await supabase.rpc('get_eligible_participants_count', {
            p_event_id: selectedEventId,
            p_prize_category_id: cat.id,
          })
          return [cat.id, typeof countData === 'number' ? countData : 0] as const
        })
      )
      setEligibleCounts(new Map(entries))
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [selectedEventId])

  useEffect(() => {
    void fetchCategories()
  }, [fetchCategories])

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return categories
    return categories.filter((c) => {
      const catMatch =
        c.name.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q) ||
        (c.prize_value ?? '').toLowerCase().includes(q)
      const items = itemsByCategory.get(c.id) ?? []
      const itemMatch = items.some(
        (it) =>
          it.name.toLowerCase().includes(q) || (it.description ?? '').toLowerCase().includes(q)
      )
      return catMatch || itemMatch
    })
  }, [categories, itemsByCategory, searchQuery])

  // --- Prize Category CRUD ---
  const openCreate = () => {
    setEditing(null)
    reset({
      name: '',
      description: '',
      prize_value: '',
      icon: '🎁',
      winner_count: 1,
      draw_order: categories.length + 1,
      repeat_policy: settings.draw_defaults.defaultRepeatPolicy,
      max_wins_per_participant: settings.draw_defaults.defaultMaxWinsPerParticipant,
      status: 'open',
      departments_text: '',
      require_checked_in: false,
    })
    setModalOpen(true)
  }

  const openEdit = (cat: PrizeCategory) => {
    setEditing(cat)
    reset({
      name: cat.name,
      description: cat.description ?? '',
      prize_value: cat.prize_value ?? '',
      icon: cat.icon || '🎁',
      winner_count: cat.winner_count,
      draw_order: cat.draw_order,
      repeat_policy: cat.repeat_policy,
      max_wins_per_participant: cat.max_wins_per_participant,
      status: cat.status,
      departments_text: (cat.eligibility_filter?.departments ?? []).join(', '),
      require_checked_in: Boolean(cat.eligibility_filter?.require_checked_in),
    })
    setModalOpen(true)
  }

  const onSubmit = async (values: PrizeFormValues) => {
    if (!selectedEventId) return
    try {
      const departments = (values.departments_text ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const payload = {
        event_id: selectedEventId,
        name: values.name.trim(),
        description: values.description?.trim() ?? '',
        prize_value: values.prize_value?.trim() ?? '',
        icon: values.icon || '🎁',
        winner_count: values.winner_count,
        draw_order: values.draw_order,
        repeat_policy: values.repeat_policy,
        max_wins_per_participant:
          values.repeat_policy === 'allow_repeat' ? values.max_wins_per_participant : 1,
        eligibility_filter: {
          departments,
          require_checked_in: Boolean(values.require_checked_in),
        },
        status: values.status,
      }

      if (editing) {
        const { error } = await supabase
          .from('prize_categories')
          .update(payload)
          .eq('id', editing.id)
        if (error) throw error
        toast.success('แก้ไขประเภทของรางวัลสำเร็จ')
      } else {
        const { error } = await supabase.from('prize_categories').insert(payload)
        if (error) throw error
        toast.success('เพิ่มประเภทของรางวัลใหม่สำเร็จ')
      }

      setModalOpen(false)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    }
  }

  const handleToggleStatus = async (cat: PrizeCategory) => {
    setTogglingId(cat.id)
    try {
      const nextStatus = cat.status === 'open' ? 'closed' : 'open'
      const { error } = await supabase
        .from('prize_categories')
        .update({ status: nextStatus })
        .eq('id', cat.id)
      if (error) throw error
      toast.success(nextStatus === 'open' ? 'เปิดรับการสุ่มรางวัลนี้แล้ว' : 'ปิดการสุ่มรางวัลนี้แล้ว')
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setTogglingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const { error } = await supabase
        .from('prize_categories')
        .delete()
        .eq('id', deleteTarget.id)
      if (error) throw error
      toast.success('ลบประเภทของรางวัลสำเร็จ')
      setDeleteTarget(null)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  // --- Gift Item (inside Category) CRUD ---
  const openCreateItem = (cat: PrizeCategory) => {
    setItemModalCategory(cat)
    setEditingItem(null)
    resetItem({
      name: '',
      description: '',
      item_value: '',
      quantity: 1,
      remaining_quantity: 1,
      icon: cat.icon || '🎁',
      status: 'available',
    })
  }

  const openEditItem = (cat: PrizeCategory, item: PrizeItem) => {
    setItemModalCategory(cat)
    setEditingItem(item)
    resetItem({
      name: item.name,
      description: item.description ?? '',
      item_value: item.item_value ?? '',
      quantity: item.quantity,
      remaining_quantity: item.remaining_quantity,
      icon: item.icon || '🎁',
      status: item.status,
    })
  }

  const onSubmitItem = async (values: GiftItemFormValues) => {
    if (!selectedEventId || !itemModalCategory) return
    try {
      const payload = {
        event_id: selectedEventId,
        prize_category_id: itemModalCategory.id,
        name: values.name.trim(),
        description: values.description?.trim() ?? '',
        item_value: values.item_value?.trim() ?? '',
        quantity: values.quantity,
        remaining_quantity: Math.min(values.remaining_quantity, values.quantity),
        icon: values.icon || '🎁',
        status: values.status,
      }

      if (editingItem) {
        const { error } = await supabase
          .from('prize_items')
          .update(payload)
          .eq('id', editingItem.id)
        if (error) throw error
        toast.success('แก้ไขรายการของขวัญสำเร็จ')
      } else {
        const { error } = await supabase.from('prize_items').insert(payload)
        if (error) throw error
        toast.success(`เพิ่มรายการของขวัญลงใน "${itemModalCategory.name}" สำเร็จ`)
      }

      setItemModalCategory(null)
      setEditingItem(null)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    }
  }

  const handleDeleteItem = async () => {
    if (!deleteItemTarget) return
    setDeletingItem(true)
    try {
      const { error } = await supabase
        .from('prize_items')
        .delete()
        .eq('id', deleteItemTarget.id)
      if (error) throw error
      toast.success('ลบรายการของขวัญสำเร็จ')
      setDeleteItemTarget(null)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setDeletingItem(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#353A36]">จัดการของรางวัลและรายการของขวัญ 🎁</h1>
          <p className="mt-0.5 text-sm text-[#6E6880]">
            เพิ่ม แก้ไข ลบ ประเภทของรางวัล และเพิ่มรายการของขวัญย่อยภายในแต่ละประเภทได้ทันที
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedEventId && (
            <Button
              variant="outline"
              onClick={() => navigate(`/play?eventId=${selectedEventId}&mode=prize`)}
            >
              <Sparkles className="h-4 w-4" />
              ไปหน้าสุ่มของรางวัล
            </Button>
          )}
          {canManage && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              เพิ่มประเภทของรางวัล
            </Button>
          )}
        </div>
      </div>

      <Card className="p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            label="เลือกกิจกรรม"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            {events.length === 0 && <option value="">ยังไม่มีกิจกรรม</option>}
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                [{ev.event_code}] {ev.name}
              </option>
            ))}
          </Select>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#4D4861]">
              ค้นหาประเภทหรือรายการของขวัญ
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9D97AD]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="พิมพ์ชื่อประเภทของรางวัล หรือชื่อรายการของขวัญ..."
                className="block w-full rounded-xl border border-[#E5DDF0] bg-white/95 py-2.5 pr-3.5 pl-10 text-sm text-[#3D3A4B] placeholder:text-[#9D97AD] focus:border-[#92A8D1] focus:outline-none focus:ring-3 focus:ring-[#C5B4E3]/30"
              />
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner />
      ) : filteredCategories.length === 0 ? (
        <EmptyState
          title="ยังไม่มีประเภทของรางวัลในกิจกรรมนี้"
          description="คลิกปุ่ม 'เพิ่มประเภทของรางวัล' เพื่อเริ่มต้นสร้างประเภทและรายการของขวัญ"
          icon={<Gift className="h-6 w-6" />}
          action={
            canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                เพิ่มประเภทของรางวัลแรก
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filteredCategories.map((cat) => {
            const eligible = eligibleCounts.get(cat.id) ?? 0
            const drawn = drawnCounts.get(cat.id) ?? 0
            const depts = cat.eligibility_filter?.departments ?? []
            const giftItems = itemsByCategory.get(cat.id) ?? []
            const totalUnits = giftItems.reduce((sum, it) => sum + it.quantity, 0)

            return (
              <Card key={cat.id} className="flex flex-col justify-between p-5">
                <div>
                  {/* Category Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFF3E6] to-[#FDF0F1] text-2xl shadow-2xs ring-1 ring-[#F2DCE0]">
                        {cat.icon || '🎁'}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#EEF3FB] px-1.5 text-[11px] font-bold text-[#5A74A6]">
                            #{cat.draw_order}
                          </span>
                          <h3 className="text-base font-bold text-[#353A36]">{cat.name}</h3>
                        </div>
                        {cat.prize_value && (
                          <p className="mt-0.5 text-xs font-semibold text-[#C87D52]">
                            มูลค่า: {cat.prize_value}
                          </p>
                        )}
                        {cat.description && (
                          <p className="mt-1 text-xs text-[#6E6880]">{cat.description}</p>
                        )}
                      </div>
                    </div>
                    <Badge variant={cat.status === 'open' ? 'success' : 'default'}>
                      {cat.status === 'open' ? 'เปิดสุ่มอยู่' : 'ปิดแล้ว'}
                    </Badge>
                  </div>

                  {/* Category Metrics */}
                  <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-2xl bg-[#FAF7FC] p-3 text-xs ring-1 ring-[#EFE8F4]">
                    <div>
                      <span className="text-[#7D778F]">จำนวน/รอบ</span>
                      <p className="mt-0.5 text-base font-bold text-[#353A36]">
                        {cat.winner_count} คน
                      </p>
                    </div>
                    <div>
                      <span className="text-[#7D778F]">แจกไปแล้ว</span>
                      <p className="mt-0.5 text-base font-bold text-[#6E5B96]">{drawn} คน</p>
                    </div>
                    <div>
                      <span className="text-[#7D778F]">ผู้มีสิทธิ์</span>
                      <p className="mt-0.5 flex items-center gap-1 text-base font-bold text-[#3B7D67]">
                        <Users className="h-3.5 w-3.5" />
                        {eligible} คน
                      </p>
                    </div>
                  </div>

                  {/* Rules */}
                  <div className="mt-3 space-y-1 text-xs text-[#6B657C]">
                    <p>
                      <span className="font-semibold text-[#353A36]">กติกา:</span>{' '}
                      {REPEAT_POLICY_LABELS[cat.repeat_policy]}
                      {cat.repeat_policy === 'allow_repeat' &&
                        ` (สูงสุด ${cat.max_wins_per_participant} ครั้ง)`}
                    </p>
                    <p>
                      <span className="font-semibold text-[#353A36]">กลุ่มเป้าหมาย:</span>{' '}
                      {depts.length > 0 ? `เฉพาะหน่วยงาน: ${depts.join(', ')}` : 'ผู้เข้าร่วมทุกหน่วยงาน'}
                      {cat.eligibility_filter?.require_checked_in
                        ? ' • เฉพาะผู้ยืนยันเข้าร่วม (Checked-in)'
                        : ''}
                    </p>
                  </div>

                  {/* Gift Items List inside this Prize Category */}
                  <div className="mt-4 rounded-2xl border border-[#EAE1F0] bg-[#FDFBFE] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#4D4861]">
                        <Package className="h-4 w-4 text-[#7E6BA8]" />
                        <span>
                          รายการของขวัญในประเภทนี้ ({giftItems.length} รายการ
                          {totalUnits > 0 ? ` • รวม ${totalUnits} ชิ้น` : ''})
                        </span>
                      </div>
                      {canManage && (
                        <Button size="sm" variant="secondary" onClick={() => openCreateItem(cat)}>
                          <Plus className="h-3.5 w-3.5" />
                          เพิ่มของขวัญ
                        </Button>
                      )}
                    </div>

                    {giftItems.length === 0 ? (
                      <p className="py-2 text-center text-xs text-[#9D97AD]">
                        ยังไม่มีรายการของขวัญย่อย กดปุ่ม &quot;เพิ่มของขวัญ&quot; ด้านบนเพื่อเพิ่ม
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EFE8F4]">
                        {giftItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="text-lg">{item.icon || '🎁'}</span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#353A36]">{item.name}</p>
                                <p className="truncate text-[11px] text-[#7D778F]">
                                  คงเหลือ {item.remaining_quantity}/{item.quantity} ชิ้น
                                  {item.item_value ? ` • มูลค่า ${item.item_value}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <Badge variant={ITEM_STATUS_META[item.status].variant}>
                                {ITEM_STATUS_META[item.status].label}
                              </Badge>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditItem(cat, item)}
                                    className="cursor-pointer rounded-lg p-1.5 text-[#6E6880] hover:bg-[#EFE9F7] hover:text-[#5E4D87]"
                                    title="แก้ไขรายการของขวัญ"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteItemTarget(item)}
                                    className="cursor-pointer rounded-lg p-1.5 text-[#C46674] hover:bg-[#FCEBED]"
                                    title="ลบรายการของขวัญ"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Category Actions Footer */}
                {canManage && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8F2] pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={togglingId === cat.id}
                      onClick={() => void handleToggleStatus(cat)}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {cat.status === 'open' ? 'ปิดรับสุ่ม' : 'เปิดรับสุ่ม'}
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => openEdit(cat)}>
                        <Edit2 className="h-3.5 w-3.5" />
                        แก้ไขประเภท
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(cat)}>
                        <Trash2 className="h-3.5 w-3.5 text-[#C46674]" />
                        ลบ
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Create / Edit Prize Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'แก้ไขประเภทของรางวัล' : 'เพิ่มประเภทของรางวัลใหม่ 🎁'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#4D4861]">สัญลักษณ์</label>
            <div className="flex flex-wrap gap-2">
              {PRIZE_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setValue('icon', em)}
                  className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-xl transition ${
                    selectedIcon === em
                      ? 'bg-[#EFE9F7] ring-2 ring-[#7E6BA8]'
                      : 'bg-[#FAF8FC] hover:bg-[#F2ECFA]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="ชื่อประเภทของรางวัล"
              required
              placeholder="เช่น รางวัลที่ 1 หรือ รางวัลพิเศษ"
              error={errors.name?.message}
              {...register('name')}
            />
            <Input
              label="มูลค่ารวม/โดยประมาณ (ถ้ามี)"
              placeholder="เช่น 45,000 บาท"
              {...register('prize_value')}
            />
          </div>

          <Textarea
            label="รายละเอียดประเภทของรางวัล"
            rows={2}
            placeholder="รายละเอียดเพิ่มเติม"
            {...register('description')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="จำนวนผู้ได้รับรางวัลต่อรอบ"
              type="number"
              min={1}
              required
              error={errors.winner_count?.message}
              {...register('winner_count')}
            />
            <Input
              label="ลำดับการจับรางวัล"
              type="number"
              min={1}
              required
              error={errors.draw_order?.message}
              {...register('draw_order')}
            />
            <Select label="สถานะการจับรางวัล" {...register('status')}>
              <option value="open">เปิดจับรางวัล (Open)</option>
              <option value="closed">ปิดจับรางวัล (Closed)</option>
            </Select>
          </div>

          <Select label="กติกาการสุ่มซ้ำ / ตัดสิทธิ์" {...register('repeat_policy')}>
            <option value="once_per_event">
              ตัดสิทธิ์ทุกประเภทรางวัลในกิจกรรม (ได้รับรางวัล 1 ครั้ง/กิจกรรม)
            </option>
            <option value="once_per_category">
              ตัดสิทธิ์เฉพาะประเภทรางวัลเดิม (ลุ้นรางวัลประเภทอื่นได้)
            </option>
            <option value="allow_repeat">
              อนุญาตให้สุ่มซ้ำได้ (กำหนดจำนวนครั้งสูงสุดได้)
            </option>
          </Select>

          {repeatPolicyWatch === 'allow_repeat' && (
            <Input
              label="จำนวนครั้งสูงสุดที่ผู้เข้าร่วม 1 คนมีสิทธิ์ได้รับรางวัล"
              type="number"
              min={1}
              error={errors.max_wins_per_participant?.message}
              {...register('max_wins_per_participant')}
            />
          )}

          <Input
            label="จำกัดเฉพาะหน่วยงาน/แผนก (คั่นด้วยเครื่องหมายจุลภาค , )"
            placeholder="เว้นว่างหากสุ่มจากทุกหน่วยงาน เช่น ฝ่ายไอที, ฝ่ายการตลาด"
            {...register('departments_text')}
          />

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5DDF0] p-3 text-sm text-[#4D4861]">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-[#C5B4E3] text-[#7E6BA8]"
              {...register('require_checked_in')}
            />
            <span>สุ่มเฉพาะผู้ที่มีสถานะ &quot;ยืนยันเข้าร่วมแล้ว&quot; (Checked-in) เท่านั้น</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'บันทึกการแก้ไข' : 'เพิ่มประเภทของรางวัล'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Gift Item Modal (inside Prize Category) */}
      <Modal
        open={Boolean(itemModalCategory)}
        onClose={() => {
          setItemModalCategory(null)
          setEditingItem(null)
        }}
        title={
          editingItem
            ? `แก้ไขรายการของขวัญ — ${itemModalCategory?.name ?? ''}`
            : `เพิ่มรายการของขวัญลงใน "${itemModalCategory?.name ?? ''}"`
        }
        size="md"
      >
        <form onSubmit={handleSubmitItem(onSubmitItem)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#4D4861]">สัญลักษณ์ของขวัญ</label>
            <div className="flex flex-wrap gap-2">
              {PRIZE_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setItemValue('icon', em)}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-lg transition ${
                    selectedItemIcon === em
                      ? 'bg-[#EFE9F7] ring-2 ring-[#7E6BA8]'
                      : 'bg-[#FAF8FC] hover:bg-[#F2ECFA]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="ชื่อรายการของขวัญ"
            required
            placeholder="เช่น หูฟังไร้สาย, เครื่องชงกาแฟ, บัตรกำนัล 1,000 บาท"
            error={itemErrors.name?.message}
            {...registerItem('name')}
          />

          <Input
            label="มูลค่าของขวัญ (ถ้ามี)"
            placeholder="เช่น 3,500 บาท"
            {...registerItem('item_value')}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="จำนวนทั้งหมด (ชิ้น)"
              type="number"
              min={1}
              required
              error={itemErrors.quantity?.message}
              {...registerItem('quantity')}
            />
            <Input
              label="จำนวนคงเหลือ (ชิ้น)"
              type="number"
              min={0}
              required
              error={itemErrors.remaining_quantity?.message}
              {...registerItem('remaining_quantity')}
            />
            <Select label="สถานะของขวัญ" {...registerItem('status')}>
              <option value="available">พร้อมแจก</option>
              <option value="claimed">แจกครบแล้ว</option>
              <option value="disabled">ปิดใช้งาน</option>
            </Select>
          </div>

          <Textarea
            label="รายละเอียดเพิ่มเติม"
            rows={2}
            placeholder="ระบุรุ่น สี หรือเงื่อนไขการรับของขวัญ"
            {...registerItem('description')}
          />

          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setItemModalCategory(null)
                setEditingItem(null)
              }}
            >
              ยกเลิก
            </Button>
            <Button type="submit" loading={isSubmittingItem}>
              {editingItem ? 'บันทึกการแก้ไข' : 'เพิ่มรายการของขวัญ'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Prize Category Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="ยืนยันการลบประเภทของรางวัล"
        description={`คุณต้องการลบ "${deleteTarget?.name ?? ''}" และรายการของขวัญย่อยทั้งหมดในประเภทนี้ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
      />

      {/* Delete Gift Item Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteItemTarget)}
        onClose={() => setDeleteItemTarget(null)}
        onConfirm={handleDeleteItem}
        loading={deletingItem}
        title="ยืนยันการลบรายการของขวัญ"
        description={`คุณต้องการลบของขวัญ "${deleteItemTarget?.name ?? ''}" ออกจากประเภทนี้ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
      />
    </div>
  )
}
