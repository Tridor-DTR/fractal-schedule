'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Calendar as CalendarIcon, Ban, RotateCcw, DoorOpen, Clock, Send, Edit3 } from 'lucide-react'

const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

export default function OverridesPage() {
  const supabase = createClient()
  const router = useRouter()

  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [targetDate, setTargetDate] = useState(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return tomorrow.toISOString().split('T')[0]
  })

  const [classes, setClasses] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [bellTemplates, setBellTemplates] = useState<any[]>([])

  const [baseEntries, setBaseEntries] = useState<any[]>([])
  const [cards, setCards] = useState<any[]>([])
  const [overrides, setOverrides] = useState<any[]>([])
  const [dateBellOverride, setDateBellOverride] = useState<string>('')

  // Модальное окно редактирования ячейки
  const [editingCell, setEditingCell] = useState<{
    classId: string
    slot: number
    baseCard?: any
    existingOverride?: any
  } | null>(null)

  const [editForm, setEditForm] = useState({
    action: 'replace' as 'replace' | 'cancel',
    subject_id: '',
    teacher_id: '',
    room_id: '',
  })

  const [loading, setLoading] = useState(true)
  const [publishedToast, setPublishedToast] = useState(false)

  // Вычисляем день недели (1=Пн .. 7=Вс) из выбранной даты
  function getDayOfWeek(dateStr: string) {
    const d = new Date(dateStr + 'T12:00:00')
    const day = d.getDay()
    return day === 0 ? 7 : day
  }

  async function loadDateData(sid: string, dateStr: string) {
    const dayOfWeek = getDayOfWeek(dateStr)

    const { data: pubTpl } = await supabase
      .from('schedule_templates')
      .select('id')
      .eq('school_id', sid)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    const [clsRes, subRes, tchRes, rmRes, bellRes, crdRes, entRes, ovrRes, dateBellRes] = await Promise.all([
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('subjects').select('*').eq('school_id', sid).order('name'),
      supabase.from('teachers').select('*').eq('school_id', sid).order('full_name'),
      supabase.from('rooms').select('*').eq('school_id', sid).order('name'),
      supabase.from('bell_templates').select('*').eq('school_id', sid),
      supabase.from('lesson_cards').select('*').eq('school_id', sid),
      pubTpl
        ? supabase.from('schedule_entries').select('*').eq('template_id', pubTpl.id).eq('day_of_week', dayOfWeek)
        : Promise.resolve({ data: [] }),
      supabase.from('schedule_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr),
      supabase.from('date_bell_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr).maybeSingle(),
    ])

    setClasses(clsRes.data || [])
    setSubjects(subRes.data || [])
    setTeachers(tchRes.data || [])
    setRooms(rmRes.data || [])
    setBellTemplates(bellRes.data || [])
    setCards(crdRes.data || [])
    setBaseEntries(entRes.data || [])
    setOverrides(ovrRes.data || [])
    setDateBellOverride(dateBellRes.data?.bell_template_id || '')
  }

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id || !prof.roles?.includes('scheduler')) return router.push('/dashboard')
      setSchoolId(prof.school_id)
      await loadDateData(prof.school_id, targetDate)
      setLoading(false)
    }
    init()
  }, [])

  async function handleDateChange(newDate: string) {
    setTargetDate(newDate)
    if (schoolId) await loadDateData(schoolId, newDate)
  }

  // Сохранение временного шаблона звонков на дату
  async function handleDateBellChange(tplId: string) {
    if (!schoolId) return
    setDateBellOverride(tplId)
    if (!tplId) {
      await supabase.from('date_bell_overrides').delete().eq('school_id', schoolId).eq('target_date', targetDate)
    } else {
      await supabase.from('date_bell_overrides').upsert(
        { school_id: schoolId, target_date: targetDate, bell_template_id: tplId },
        { onConflict: 'school_id,target_date' }
      )
    }
  }

  function openEditModal(classId: string, slot: number, baseCard?: any, existingOverride?: any) {
    setEditingCell({ classId, slot, baseCard, existingOverride })
    setEditForm({
      action: existingOverride?.action === 'cancel' ? 'cancel' : 'replace',
      subject_id: existingOverride?.subject_id || baseCard?.subject_id || subjects[0]?.id || '',
      teacher_id: existingOverride?.teacher_id || baseCard?.teacher_id || '',
      room_id: existingOverride?.room_id || baseCard?.room_id || '',
    })
  }

  async function saveOverride(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !editingCell) return

    if (editingCell.existingOverride) {
      await supabase.from('schedule_overrides').delete().eq('id', editingCell.existingOverride.id)
    }

    await supabase.from('schedule_overrides').insert({
      school_id: schoolId,
      target_date: targetDate,
      class_id: editingCell.classId,
      slot_number: editingCell.slot,
      action: editForm.action,
      subject_id: editForm.action === 'cancel' ? null : editForm.subject_id || null,
      teacher_id: editForm.action === 'cancel' ? null : editForm.teacher_id || null,
      room_id: editForm.action === 'cancel' ? null : editForm.room_id || null,
    })

    setEditingCell(null)
    await loadDateData(schoolId, targetDate)
  }

  async function resetOverride(overrideId: string) {
    if (!schoolId) return
    await supabase.from('schedule_overrides').delete().eq('id', overrideId)
    setEditingCell(null)
    await loadDateData(schoolId, targetDate)
  }

  async function publishOverrides() {
    if (!schoolId) return
    await supabase.rpc('increment_schedule_version', { p_school_id: schoolId })
    setPublishedToast(true)
    setTimeout(() => setPublishedToast(false), 3000)
  }

  // Вычисляем свободные кабинеты на конкретный урок с учётом всех замен
  function getFreeRoomsForSlot(slot: number) {
    const busyRoomIds = new Set<string>()

    classes.forEach((cls) => {
      const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
      if (ovr) {
        if (ovr.action !== 'cancel' && ovr.room_id) busyRoomIds.add(ovr.room_id)
      } else {
        const slotEntries = baseEntries.filter((e) => {
          const c = cards.find((x) => x.id === e.card_id)
          return e.slot_number === slot && c?.class_ids.includes(cls.id)
        })
        slotEntries.forEach((e) => {
          const c = cards.find((x) => x.id === e.card_id)
          const rId = e.override_room_id || c?.room_id
          if (rId) busyRoomIds.add(rId)
        })
      }
    })

    return rooms.filter((r) => !busyRoomIds.has(r.id))
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка замен...</div>
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Верхняя панель */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/school/builder" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
              <ArrowLeft className="w-4 h-4" /> В конструктор
            </Link>
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl">
              <CalendarIcon className="w-4 h-4 text-indigo-400" />
              <span className="text-xs text-slate-400">Дата замен:</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="bg-transparent text-sm font-semibold focus:outline-none"
              />
            </div>

            {/* Временный шаблон звонков */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl">
              <Clock className="w-4 h-4 text-amber-400" />
              <select
                value={dateBellOverride}
                onChange={(e) => handleDateBellChange(e.target.value)}
                className="bg-transparent text-xs font-medium focus:outline-none text-slate-200"
              >
                <option value="" className="bg-slate-900">Звонки: по основному графику</option>
                {bellTemplates.map((b) => (
                  <option key={b.id} value={b.id} className="bg-slate-900">
                    Временные звонки: {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={publishOverrides}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20"
          >
            <Send className="w-3.5 h-3.5" />
            {publishedToast ? 'Замены опубликованы!' : 'Опубликовать замены'}
          </button>
        </div>

        {/* Сетка расписания на дату + Колонка свободных кабинетов */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-2 text-left text-slate-500 font-medium sticky left-0 bg-slate-900">№</th>
                  {classes.map((c) => (
                    <th key={c.id} className="p-2 border border-slate-800 bg-slate-950 text-slate-300 font-medium min-w-[120px]">
                      {c.name}
                    </th>
                  ))}
                  <th className="p-2 border border-slate-800 bg-slate-950 text-amber-300 font-medium min-w-[140px]">
                    <span className="inline-flex items-center gap-1"><DoorOpen className="w-3.5 h-3.5" /> Свободные кабинеты</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {SLOTS.map((slot) => {
                  const freeRooms = getFreeRoomsForSlot(slot)
                  return (
                    <tr key={slot}>
                      <td className="p-2 text-slate-500 font-medium sticky left-0 bg-slate-900">{slot}</td>
                      {classes.map((cls) => {
                        const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
                        const slotEntries = baseEntries.filter((e) => {
                          const c = cards.find((x) => x.id === e.card_id)
                          return e.slot_number === slot && c?.class_ids.includes(cls.id)
                        })
                        const firstBaseCard = slotEntries.length ? cards.find((x) => x.id === slotEntries[0].card_id) : undefined
                        const baseSubject = subjects.find((s) => s.id === firstBaseCard?.subject_id)
                        const baseTeacher = teachers.find((t) => t.id === (firstBaseCard?.teacher_id))
                        const overrideSubject = subjects.find((s) => s.id === ovr?.subject_id)
                        const overrideTeacher = teachers.find((t) => t.id === ovr?.teacher_id)

                        return (
                          <td
                            key={`${cls.id}_${slot}`}
                            onClick={() => openEditModal(cls.id, slot, firstBaseCard, ovr)}
                            className="p-1.5 border border-slate-800 align-top h-20 cursor-pointer hover:bg-slate-800/40 transition group"
                          >
                            {ovr ? (
                              ovr.action === 'cancel' ? (
                                <div className="h-full flex flex-col items-center justify-center text-rose-400">
                                  <Ban className="w-4 h-4" />
                                  <span className="text-[10px] mt-1">Отменён</span>
                                </div>
                              ) : (
                                <div className="h-full flex flex-col justify-center">
                                  <div className="text-indigo-300 font-semibold truncate">{overrideSubject?.name || '—'}</div>
                                  <div className="text-slate-400 text-[10px] truncate">{overrideTeacher?.full_name || '—'}</div>
                                  <div className="text-amber-300/80 text-[10px] mt-0.5 inline-flex items-center gap-0.5">
                                    <Edit3 className="w-2.5 h-2.5" /> Замена
                                  </div>
                                </div>
                              )
                            ) : slotEntries.length > 0 ? (
                              <div className="h-full flex flex-col justify-center">
                                <div className="text-slate-200 font-semibold truncate">{baseSubject?.name || '—'}</div>
                                <div className="text-slate-500 text-[10px] truncate">{baseTeacher?.full_name || '—'}</div>
                              </div>
                            ) : (
                              <div className="h-full flex items-center justify-center text-slate-700 group-hover:text-slate-500">
                                <Edit3 className="w-4 h-4 opacity-0 group-hover:opacity-100 transition" />
                              </div>
                            )}
                          </td>
                        )
                      })}
                      <td className="p-1.5 border border-slate-800 align-top h-20">
                        <div className="flex flex-wrap gap-1">
                          {freeRooms.length === 0 ? (
                            <span className="text-slate-600 text-[10px]">—</span>
                          ) : (
                            freeRooms.map((r) => (
                              <span key={r.id} className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px]">
                                {r.name}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Модальное окно внесения замены */}
        {editingCell && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-5 shadow-2xl">
              <h3 className="font-bold text-base mb-1">
                Замена: {classes.find((c) => c.id === editingCell.classId)?.name} • {editingCell.slot} урок ({targetDate})
              </h3>

              <div className="flex gap-2 my-3">
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, action: 'replace' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                    editForm.action === 'replace'
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Заменить / Поставить урок
                </button>
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, action: 'cancel' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                    editForm.action === 'cancel'
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Отменить урок
                </button>
              </div>

              {editForm.action === 'replace' && (
                <>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Предмет</label>
                      <select
                        value={editForm.subject_id}
                        onChange={(e) => setEditForm({ ...editForm, subject_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Учитель</label>
                      <select
                        value={editForm.teacher_id}
                        onChange={(e) => setEditForm({ ...editForm, teacher_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                      >
                        <option value="">Без учителя</option>
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>{t.full_name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Кабинет</label>
                      <select
                        value={editForm.room_id}
                        onChange={(e) => setEditForm({ ...editForm, room_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                      >
                        <option value="">Без кабинета</option>
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {editingCell.existingOverride && (
                <button
                  type="button"
                  onClick={() => resetOverride(editingCell.existingOverride.id)}
                  className="mt-3 inline-flex items-center gap-1 px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs text-slate-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Вернуть по шаблону
                </button>
              )}

              <form onSubmit={saveOverride} className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold"
                >
                  Сохранить замену
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}