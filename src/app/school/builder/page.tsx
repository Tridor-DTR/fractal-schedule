'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Plus, Trash2, AlertTriangle, CheckCircle2, GripVertical, Send, Sparkles } from 'lucide-react'
import AutoGeneratorModal from '@/components/AutoGeneratorModal'

const DAYS = [
  { id: 1, label: 'Понедельник' },
  { id: 2, label: 'Вторник' },
  { id: 3, label: 'Среда' },
  { id: 4, label: 'Четверг' },
  { id: 5, label: 'Пятница' },
  { id: 6, label: 'Суббота' },
]
const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

export default function ScheduleBuilderPage() {
  const supabase = createClient()
  const router = useRouter()

  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [template, setTemplate] = useState<any>(null)
  const [classes, setClasses] = useState<any[]>([])
  const [splits, setSplits] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [cards, setCards] = useState<any[]>([])
  const [entries, setEntries] = useState<any[]>([])

  const [selectedDay, setSelectedDay] = useState(1)
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [showAutoGen, setShowAutoGen] = useState(false)

  async function handleApplyGenerated(generated: any[], clearExisting: boolean) {
    if (!template || !schoolId) return
    if (clearExisting) {
      await supabase.from('schedule_entries').delete().eq('template_id', template.id)
    }
    if (generated.length > 0) {
      await supabase.from('schedule_entries').insert(
        generated.map((g) => ({
          template_id: template.id,
          card_id: g.card_id,
          day_of_week: g.day_of_week,
          slot_number: g.slot_number,
        }))
      )
    }
    await loadAll(schoolId)
  }


  // Форма новой карточки
  const [cardForm, setCardForm] = useState({
    class_id: '',
    subgroup_id: '',
    subject_id: '',
    teacher_id: '',
    room_id: '',
    hours_per_week: 2,
    prefer_paired: false,
  })

  async function loadAll(sid: string) {
    // 1. Ищем активный черновик или опубликованный шаблон
    let { data: tpls } = await supabase
      .from('schedule_templates')
      .select('*')
      .eq('school_id', sid)
      .order('created_at', { ascending: false })

    let activeTpl = tpls?.find((t) => t.status === 'draft') || tpls?.[0]
    if (!activeTpl) {
      const { data: created } = await supabase
        .from('schedule_templates')
        .insert({ school_id: sid, name: 'Основное расписание', status: 'draft' })
        .select()
        .single()
      activeTpl = created
    }
    setTemplate(activeTpl)

    const [clsRes, splRes, subRes, tchRes, rmRes, crdRes, entRes] = await Promise.all([
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_splits').select('*, class_subgroups(*)').eq('school_id', sid),
      supabase.from('subjects').select('*').eq('school_id', sid).order('name'),
      supabase.from('teachers').select('*').eq('school_id', sid).order('full_name'),
      supabase.from('rooms').select('*').eq('school_id', sid).order('name'),
      supabase.from('lesson_cards').select('*').eq('school_id', sid),
      activeTpl
        ? supabase.from('schedule_entries').select('*').eq('template_id', activeTpl.id)
        : Promise.resolve({ data: [] }),
    ])

    setClasses(clsRes.data || [])
    setSplits(splRes.data || [])
    setSubjects(subRes.data || [])
    setTeachers(tchRes.data || [])
    setRooms(rmRes.data || [])
    setCards(crdRes.data || [])
    setEntries(entRes.data || [])

    if (clsRes.data?.length && !cardForm.class_id) {
      setCardForm((prev) => ({
        ...prev,
        class_id: clsRes.data![0].id,
        subject_id: subRes.data?.[0]?.id || '',
        teacher_id: tchRes.data?.[0]?.id || '',
        room_id: rmRes.data?.[0]?.id || '',
      }))
    }
  }

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id || !prof.roles?.includes('scheduler')) return router.push('/dashboard')
      setSchoolId(prof.school_id)
      await loadAll(prof.school_id)
      setLoading(false)
    }
    init()
  }, [])

  // Создание карточки нагрузки
  async function handleCreateCard(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !cardForm.class_id || !cardForm.subject_id) return
    await supabase.from('lesson_cards').insert({
      school_id: schoolId,
      class_ids: [cardForm.class_id],
      subgroup_id: cardForm.subgroup_id || null,
      subject_id: cardForm.subject_id,
      teacher_id: cardForm.teacher_id || null,
      room_id: cardForm.room_id || null,
      hours_per_week: cardForm.hours_per_week,
      prefer_paired: cardForm.prefer_paired,
    })
    loadAll(schoolId)
  }

  async function deleteCard(id: string) {
    if (!schoolId) return
    await supabase.from('lesson_cards').delete().eq('id', id)
    loadAll(schoolId)
  }

  // Постановка карточки в ячейку сетки (Drag-and-Drop)
  async function handleDropToCell(classId: string, slot: number) {
    if (!draggedCardId || !template || !schoolId) return
    const card = cards.find((c) => c.id === draggedCardId)
    if (!card || !card.class_ids.includes(classId)) return

    // Проверяем, не занят ли этот же слот этой же подгруппой или целым классом
    const existingInSlot = entries.filter((e) => {
      const c = cards.find((x) => x.id === e.card_id)
      return e.day_of_week === selectedDay && e.slot_number === slot && c?.class_ids.includes(classId)
    })

    const alreadySameSubgroup = existingInSlot.some((e) => {
      const c = cards.find((x) => x.id === e.card_id)
      return c?.subgroup_id === card.subgroup_id || !c?.subgroup_id || !card.subgroup_id
    })

    if (alreadySameSubgroup) return // Физически нельзя наложить две одинаковые карточки в одну долю

    await supabase.from('schedule_entries').insert({
      template_id: template.id,
      card_id: card.id,
      day_of_week: selectedDay,
      slot_number: slot,
    })
    setDraggedCardId(null)
    loadAll(schoolId)
  }

  async function removeEntry(entryId: string) {
    if (!schoolId) return
    await supabase.from('schedule_entries').delete().eq('id', entryId)
    loadAll(schoolId)
  }

  // Публикация расписания
  async function publishSchedule() {
    if (!template || !schoolId) return
    await supabase.from('schedule_templates').update({ status: 'published' }).eq('id', template.id)
    // Увеличиваем версию расписания школы для Smart Polling зрителей
    await supabase.rpc('increment_schedule_version', { p_school_id: schoolId })
    loadAll(schoolId)
  }

  // Проверка мягких конфликтов для конкретной ячейки
  function getConflicts(entry: any, card: any): string[] {
    const warnings: string[] = []
    if (!card) return warnings

    const sameTimeEntries = entries.filter(
      (e) => e.id !== entry.id && e.day_of_week === entry.day_of_week && e.slot_number === entry.slot_number
    )

    // 1. Конфликт учителя
    const teacherId = entry.override_teacher_id || card.teacher_id
    if (teacherId) {
      const busyTeacher = sameTimeEntries.some((e) => {
        const c = cards.find((x) => x.id === e.card_id)
        return (e.override_teacher_id || c?.teacher_id) === teacherId
      })
      if (busyTeacher) warnings.push('Учитель уже ведёт другой урок в это время')

      // Проверка сетки доступности учителя
      const teacher = teachers.find((t) => t.id === teacherId)
      if (teacher?.availability?.[`${entry.day_of_week}_${entry.slot_number}`]) {
        warnings.push('У учителя закрыт этот час (метод. день / ограничение)')
      }
    }

    // 2. Конфликт кабинета
    const roomId = entry.override_room_id || card.room_id
    if (roomId) {
      const busyRoom = sameTimeEntries.some((e) => {
        const c = cards.find((x) => x.id === e.card_id)
        return (e.override_room_id || c?.room_id) === roomId
      })
      if (busyRoom) warnings.push('Кабинет занят другим классом')
    }

    return warnings
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка конструктора...</div>
  }

  const availableSplitsForForm = splits.filter((s) => s.class_id === cardForm.class_id)

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Шапка */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
              <ArrowLeft className="w-4 h-4" /> Кабинет
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold">{template?.name}</h1>
                <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                  template?.status === 'published'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}>
                  {template?.status === 'published' ? 'Опубликовано' : 'Черновик'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAutoGen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/20"
            >
              <Sparkles className="w-3.5 h-3.5" /> Автогенератор
            </button>

            <Link
              href="/school/overrides"
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-semibold"
            >
              Замены на дату →
            </Link>
            <button
              onClick={publishSchedule}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20"
            >
              <Send className="w-3.5 h-3.5" /> Опубликовать расписание
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-4">
          {/* ЛЕВАЯ КОЛОНКА: Создание и список карточек нагрузки (3 колонки) */}
          <div className="lg:col-span-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3">
            <h2 className="font-bold text-sm">Новая карточка</h2>
            <form onSubmit={handleCreateCard} className="space-y-2">
              <select
                value={cardForm.class_id}
                onChange={(e) => setCardForm({ ...cardForm, class_id: e.target.value, subgroup_id: '' })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>Класс: {c.name}</option>
                ))}
              </select>

              {availableSplitsForForm.length > 0 && (
                <select
                  value={cardForm.subgroup_id}
                  onChange={(e) => setCardForm({ ...cardForm, subgroup_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-indigo-500/40 rounded-xl text-indigo-200 text-sm"
                >
                  <option value="">Весь класс (1/1)</option>
                  {availableSplitsForForm.map((sp) =>
                    sp.class_subgroups?.map((sg: any) => (
                      <option key={sg.id} value={sg.id}>
                        {sp.name}: {sg.name} (1/{sp.total_parts})
                      </option>
                    ))
                  )}
                </select>
              )}

              <select
                value={cardForm.subject_id}
                onChange={(e) => setCardForm({ ...cardForm, subject_id: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>

              <select
                value={cardForm.teacher_id}
                onChange={(e) => setCardForm({ ...cardForm, teacher_id: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              >
                <option value="">Без учителя</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.full_name}</option>
                ))}
              </select>

              <select
                value={cardForm.room_id}
                onChange={(e) => setCardForm({ ...cardForm, room_id: e.target.value })}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm w-full"
              >
                <option value="">Без каб.</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>Каб. {r.name}</option>
                ))}
              </select>

              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-xs text-slate-400 whitespace-nowrap">Часов:</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={cardForm.hours_per_week}
                  onChange={(e) => setCardForm({ ...cardForm, hours_per_week: Number(e.target.value) })}
                  className="w-full bg-transparent text-center focus:outline-none text-sm"
                />
              </div>

              <div
                onClick={() => setCardForm({ ...cardForm, prefer_paired: !cardForm.prefer_paired })}
                className="flex items-center gap-2 text-xs text-slate-300 px-1 py-1 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={cardForm.prefer_paired}
                  onChange={() => {}}
                  className="accent-indigo-500 pointer-events-none"
                />
                <span>Желательна пара (2 урока подряд)</span>
              </div>

              <button type="submit" className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1">
                <Plus className="w-4 h-4" /> Добавить карточку
              </button>
            </form>

            {/* Список карточек для перетаскивания */}
            <div className="pt-2 border-t border-slate-800">
              <div className="text-xs text-slate-400 mb-2">Перетащите карточку в сетку:</div>
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {cards.map((c) => {
                  const cls = classes.find((x) => x.id === c.class_ids[0])
                  const sub = subjects.find((x) => x.id === c.subject_id)
                  const tch = teachers.find((x) => x.id === c.teacher_id)
                  const rm = rooms.find((x) => x.id === c.room_id)
                  const placedCount = entries.filter((e) => e.card_id === c.id).length
                  const remaining = c.hours_per_week - placedCount

                  // Определяем размер карточки (1/1, 1/2, 1/3...)
                  let ratioLabel = '1/1'
                  let subgroupName = ''
                  if (c.subgroup_id) {
                    const parentSplit = splits.find((sp) => sp.class_subgroups?.some((sg: any) => sg.id === c.subgroup_id))
                    const sg = parentSplit?.class_subgroups?.find((sg: any) => sg.id === c.subgroup_id)
                    if (parentSplit && sg) {
                      ratioLabel = `1/${parentSplit.total_parts}`
                      subgroupName = sg.name
                    }
                  }

                  return (
                    <div
                      key={c.id}
                      draggable={remaining > 0}
                      onDragStart={() => setDraggedCardId(c.id)}
                      onDragEnd={() => setDraggedCardId(null)}
                      className={`p-2.5 rounded-xl border text-xs transition ${
                        remaining > 0
                          ? 'bg-slate-950 border-slate-800 hover:border-indigo-500 cursor-grab active:cursor-grabbing'
                          : 'bg-slate-950/40 border-slate-900 opacity-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <GripVertical className="w-3.5 h-3.5 text-slate-500" />
                          <span className="font-semibold">
                            {cls?.name} • {sub?.name}
                          </span>
                        </div>
                        <span className="px-1.5 py-0.5 bg-indigo-500/15 text-indigo-300 rounded text-[10px] font-medium">
                          {ratioLabel}
                        </span>
                      </div>

                      {subgroupName && (
                        <div className="text-[10px] text-indigo-300/80 mb-1">{subgroupName}</div>
                      )}

                      <div className="text-slate-400 text-[11px]">
                        {tch?.full_name || '—'} • {rm ? `каб. ${rm.name}` : '—'}
                      </div>

                      <div className="flex items-center justify-between mt-1.5">
                        <span className={remaining > 0 ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                          {remaining}/{c.hours_per_week}
                        </span>
                        <button onClick={() => deleteCard(c.id)} className="text-slate-600 hover:text-red-400">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* ПРАВАЯ КОЛОНКА: Интерактивная магнитная сетка (9 колонок) */}
          <div className="lg:col-span-9 bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-4">
            {/* Переключатель дней недели */}
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setSelectedDay(d.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                    selectedDay === d.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Таблица: слева уроки, сверху классы */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="p-2 border border-slate-800 bg-slate-950 text-slate-400 w-12">№</th>
                    {classes.map((c) => (
                      <th key={c.id} className="p-2.5 border border-slate-800 bg-slate-950 font-bold text-sm min-w-[160px]">
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SLOTS.map((slot) => (
                    <tr key={slot}>
                      <td className="p-2 border border-slate-800 bg-slate-950/60 text-center font-bold text-slate-400">
                        {slot}
                      </td>
                      {classes.map((cls) => {
                        const cellEntries = entries.filter((e) => {
                          const c = cards.find((x) => x.id === e.card_id)
                          return e.day_of_week === selectedDay && e.slot_number === slot && c?.class_ids.includes(cls.id)
                        })

                        const draggedCard = cards.find((c) => c.id === draggedCardId)
                        const canDropHere = draggedCard && draggedCard.class_ids.includes(cls.id)

                        let totalCols = 1
                        if (cellEntries.length > 0) {
                          const firstCard = cards.find((x) => x.id === cellEntries[0].card_id)
                          if (firstCard?.subgroup_id) {
                            const sp = splits.find((s) => s.class_subgroups?.some((g: any) => g.id === firstCard.subgroup_id))
                            if (sp) totalCols = sp.total_parts
                          }
                        }

                        return (
                          <td
                            key={cls.id}
                            onDragOver={(e) => canDropHere && e.preventDefault()}
                            onDrop={() => handleDropToCell(cls.id, slot)}
                            className={`p-1.5 border border-slate-800 align-top h-20 transition ${
                              canDropHere ? 'bg-indigo-500/10 border-indigo-500/50' : 'bg-slate-950/30'
                            }`}
                          >
                            {cellEntries.length === 0 ? (
                              <div className="h-full flex items-center justify-center text-slate-700 text-[11px]">
                                {canDropHere ? 'Отпустите здесь' : ''}
                              </div>
                            ) : (
                              <div
                                className="grid gap-1.5 h-full"
                                style={{ gridTemplateColumns: `repeat(${totalCols}, minmax(0, 1fr))` }}
                              >
                                {cellEntries.map((ent) => {
                                  const card = cards.find((x) => x.id === ent.card_id)
                                  const sub = subjects.find((x) => x.id === card?.subject_id)
                                  const tch = teachers.find((x) => x.id === (ent.override_teacher_id || card?.teacher_id))
                                  const rm = rooms.find((x) => x.id === (ent.override_room_id || card?.room_id))
                                  const sp = splits.find((s) => s.class_subgroups?.some((g: any) => g.id === card?.subgroup_id))
                                  const sg = sp?.class_subgroups?.find((g: any) => g.id === card?.subgroup_id)
                                  const conflicts = getConflicts(ent, card)

                                  return (
                                    <div
                                      key={ent.id}
                                      title={conflicts.join('\n')}
                                      className={`p-2 rounded-lg border flex flex-col justify-between relative group ${
                                        conflicts.length > 0
                                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                                          : 'bg-indigo-600/20 border-indigo-500/40 text-slate-100'
                                      }`}
                                    >
                                      <div>
                                        <div className="font-bold leading-tight flex items-start justify-between gap-1">
                                          <span>{sub?.name}</span>
                                          <button
                                            onClick={() => removeEntry(ent.id)}
                                            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-400 transition"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                        {sg && <div className="text-[10px] text-cyan-300 mt-0.5">{sg.name}</div>}
                                      </div>

                                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300">
                                        <span className="truncate">{tch?.full_name || '—'}</span>
                                        <span className="font-mono bg-slate-950/60 px-1 rounded">
                                          {rm?.name || '—'}
                                        </span>
                                      </div>

                                      {conflicts.length > 0 && (
                                        <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-300">
                                          <AlertTriangle className="w-3 h-3 shrink-0" />
                                          <span className="truncate">{conflicts[0]}</span>
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
      <AutoGeneratorModal
        open={showAutoGen}
        onClose={() => setShowAutoGen(false)}
        subjects={subjects}
        teachers={teachers}
        cards={cards}
        entries={entries}
        onApply={handleApplyGenerated}
      />

            </div>
          </div>
        </div>
      </div>
    </div>
  )
}