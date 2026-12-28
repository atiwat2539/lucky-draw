import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Edit2, Gift, Plus, Trash2, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { useSystemSettings } from '@/hooks/useSystemSettings'
import { Badge, Card } from '@/components/ui/Surface'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { EmptyState, LoadingSpinner } from '@/components/feedback/States'
import { REPEAT_POLICY_LABELS } from '@/utils/drawRules'
import { getFriendlyErrorMessage } from '@/utils/format'
import type { EventRecord, PrizeCategory } from '@/types/database'

const prizeSchema = z.object({
  name: z.string().trim().min(2, 'กรุณากรอกชื่อประเภทรางวัล'),
  description: z.string().optional(),
  winner_count: z.coerce.number().int().min(1, 'จำนวนผู้ได้รับรางวัลต้องมากกว่า 0'),
  draw_order: z.coerce.number().int().min(1, 'ลำดับการจับต้องมากกว่า 0'),
  repeat_policy: z.enum(['once_per_event', 'once_per_category', 'allow_repeat']),
  max_wins_per_participant: z.coerce.number().int().min(1, 'ต้องมากกว่า 0'),
  status: z.enum(['open', 'closed']),
  departments_text: z.string().optional(),
  require_checked_in: z.boolean().optional(),
})

type PrizeFormValues = z.infer<typeof prizeSchema>

export function PrizesPage() {
  const { canManageEvent } = useAuth()
  const { settings } = useSystemSettings()

  const [events, setEvents] = useState<EventRecord[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [categories, setCategories] = useState<PrizeCategory[]>([])
  const [eligibleCounts, setEligibleCounts] = useState<Map<string, number>>(new Map())
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PrizeCategory | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PrizeCategory | null>(null)
  const [deleting, setDeleting] = useState(false)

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
    formState: { errors, isSubmitting },
  } = useForm<PrizeFormValues>({
    resolver: zodResolver(prizeSchema),
    defaultValues: {
      name: '',
      description: '',
      winner_count: 1,
      draw_order: 1,
      repeat_policy: settings.draw_defaults.defaultRepeatPolicy,
      max_wins_per_participant: settings.draw_defaults.defaultMaxWinsPerParticipant,
      status: 'open',
      departments_text: '',
      require_checked_in: false,
    },
  })

  const repeatPolicyWatch = watch('repeat_policy')

  useEffect(() => {
    async function loadEvents() {
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
      const list = (data as EventRecord[]) ?? []
      setEvents(list)
      if (list.length > 0) {
        const active = list.find((e) => e.status === 'active') ?? list[0]
        setSelectedEventId(active.id)
      } else {
        setLoading(false)
      }
    }
    void loadEvents()
  }, [])

  const fetchCategories = useCallback(async () => {
    if (!selectedEventId) {
      setCategories([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('prize_categories')
        .select('*')
        .eq('event_id', selectedEventId)
        .order('draw_order', { ascending: true })
      if (error) throw error
      const list = (data as PrizeCategory[]) ?? []
      setCategories(list)

      // Fetch live eligible count for each category via authoritative DB RPC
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

  const openCreate = () => {
    setEditing(null)
    reset({
      name: '',
      description: '',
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
        toast.success('อัปเดตประเภทรางวัลสำเร็จ')
      } else {
        const { error } = await supabase.from('prize_categories').insert(payload)
        if (error) throw error
        toast.success('เพิ่มประเภทรางวัลสำเร็จ')
      }

      setModalOpen(false)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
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
      toast.success('ลบประเภทรางวัลสำเร็จ')
      setDeleteTarget(null)
      await fetchCategories()
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ประเภทการจับฉลากและรางวัล</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            กำหนดรายการรางวัล จำนวนผู้โชคดี เงื่อนไขสิทธิ์ และกติกาการสุ่มซ้ำ
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            เพิ่มประเภทรางวัล
          </Button>
        )}
      </div>

      <Card className="p-5">
        <div className="max-w-md">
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
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner />
      ) : categories.length === 0 ? (
        <EmptyState
          title="ยังไม่มีประเภทรางวัลในกิจกรรมนี้"
          description="เพิ่มรางวัลที่ 1 รางวัลพิเศษ หรือรางวัลเฉพาะหน่วยงานเพื่อเตรียมพร้อมก่อนสุ่ม"
          icon={<Gift className="h-6 w-6" />}
          action={
            canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                เพิ่มประเภทรางวัลแรก
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {categories.map((cat) => {
            const eligible = eligibleCounts.get(cat.id) ?? 0
            const depts = cat.eligibility_filter?.departments ?? []
            return (
              <Card key={cat.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">
                          {cat.draw_order}
                        </span>
                        <h3 className="text-base font-semibold text-slate-900">{cat.name}</h3>
                      </div>
                      {cat.description && (
                        <p className="mt-1 text-sm text-slate-500">{cat.description}</p>
                      )}
                    </div>
                    <Badge variant={cat.status === 'open' ? 'success' : 'default'}>
                      {cat.status === 'open' ? 'เปิดจับรางวัล' : 'ปิดแล้ว'}
                    </Badge>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">จำนวนผู้ได้รับรางวัล</span>
                      <p className="mt-0.5 text-base font-bold text-slate-900">
                        {cat.winner_count} คน/รอบ
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้มีสิทธิ์ ณ ปัจจุบัน</span>
                      <p className="mt-0.5 flex items-center gap-1 text-base font-bold text-emerald-700">
                        <Users className="h-4 w-4" />
                        {eligible} คน
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p>
                      <span className="font-medium text-slate-800">กติกา:</span>{' '}
                      {REPEAT_POLICY_LABELS[cat.repeat_policy]}
                      {cat.repeat_policy === 'allow_repeat' &&
                        ` (สูงสุด ${cat.max_wins_per_participant} ครั้ง)`}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800">กลุ่มเป้าหมาย:</span>{' '}
                      {depts.length > 0 ? `เฉพาะหน่วยงาน: ${depts.join(', ')}` : 'ผู้เข้าร่วมทุกหน่วยงาน'}
                      {cat.eligibility_filter?.require_checked_in
                        ? ' • เฉพาะผู้ยืนยันเข้าร่วม (Checked-in)'
                        : ''}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="outline" onClick={() => openEdit(cat)}>
                      <Edit2 className="h-3.5 w-3.5" />
                      แก้ไข
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(cat)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'แก้ไขประเภทรางวัล' : 'เพิ่มประเภทรางวัล'}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="ชื่อประเภท/ชื่อรางวัล"
            required
            placeholder="เช่น รางวัลที่ 1 ทองคำหนัก 1 บาท"
            error={errors.name?.message}
            {...register('name')}
          />

          <Textarea
            label="รายละเอียดรางวัล"
            rows={2}
            placeholder="รายละเอียดเพิ่มเติมของของรางวัล"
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

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              {...register('require_checked_in')}
            />
            <span>สุ่มเฉพาะผู้ที่มีสถานะ "ยืนยันเข้าร่วมแล้ว" (Checked-in) เท่านั้น</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={isSubmitting}>
              บันทึกประเภทรางวัล
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="ยืนยันการลบประเภทรางวัล"
        description={`คุณต้องการลบ "${deleteTarget?.name ?? ''}" ใช่หรือไม่? หากมีประวัติการสุ่มแล้วระบบจะป้องกันไม่ให้ลบ`}
      />
    </div>
  )
}
