'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  Calendar, Clock, Pin, Plus, X, ChevronLeft, ChevronRight,
  Ban, Sparkles, LayoutGrid, User, Users, ArrowLeft, RefreshCw
} from 'lucide-react'

const DAY_NAMES: Record<number, string> = {
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
  7: 'Воскресенье',
}
const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

type PinnedTarget = {
  type: 'class' | 'teacher'
  id: string
  label: string
}

export default function ScheduleViewerPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [classes, setClasses] = useState<any[]>([])
  const [splits, setSplits] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [bellTemplates, setBellTemplates] = useState<any[]>([])
  const [bellAssignments, setBellAssignments] = useState<any[]>([])

  const [cards, setCards] = useState<any[]>([])
  const [baseEntries, setBaseEntries] = useState<any[]>([])
  const [overrides, setOverrides] = useState<any[]>([])
  const [dateBellOverride, setDateBellOverride] = useState<string | null>(null)

  const [selectedDate, setSelectedDate] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'all' | number>(0)
  const [pinnedTargets, setPinnedTargets] = useState<PinnedTarget[]>([])
  const [showPinModal, setShowPinModal] = useState(false)
  const [nowMinutes, setNowMinutes] = useState<number>(0)
  const [todayStr, setTodayStr] = useState<string>('')
  const [justUpdated, setJustUpdated] = useState(false)
  const [loading, setLoading] = useState(true)

  const versionRef = useRef<number | null>(null)

  function getDayOfWeek(dateStr: string) {
    const d = new Date(dateStr + 'T12:00:00')
    const day = d.getDay()
    return day === 0 ? 7 : day
  }

  function timeToMinutes(t: string) {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + m
  }

  // Загрузка замен и звонков на конкретную выбранную дату
  async function loadDateOverrides(sid: string, dateStr: string) {
    const [ovrRes, bellOvrRes] = await Promise.all([
      supabase.from('schedule_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr),
      supabase.from('date_bell_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr).maybeSingle(),
    ])
    setOverrides(ovrRes.data || [])
    setDateBellOverride(bellOvrRes.data?.bell_template_id || null)
  }

  // Полная загрузка базовых данных школы
  async function loadSchoolData(sid: string, userProfile: any, initialLoad = false) {
    const { data: sch } = await supabase.from('schools').select('*').eq('id', sid).single()
    setSchool(sch)
    versionRef.current = sch?.schedule_version ?? 1

    const { data: pubTpl } = await supabase
      .from('schedule_templates')
      .select('id')
      .eq('school_id', sid)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const [clsRes, splRes, subRes, tchRes, rmRes, bellRes, asgRes, crdRes, entRes] = await Promise.all([
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_splits').select('*, class_subgroups(*)').eq('school_id', sid),
      supabase.from('subjects').select('*').eq('school_id', sid),
      supabase.from('teachers').select('*').eq('school_id', sid).order('full_name'),
      supabase.from('rooms').select('*').eq('school_id', sid),
      supabase.from('bell_templates').select('*').eq('school_id', sid),
      supabase.from('class_bell_assignments').select('*').eq('school_id', sid),
      supabase.from('lesson_cards').select('*').eq('school_id', sid),
      pubTpl
        ? supabase.from('schedule_entries').select('*').eq('template_id', pubTpl.id)
        : Promise.resolve({ data: [] }),
    ])

    const allClasses = clsRes.data || []
    const allTeachers = tchRes.data || []
    const allEntries = entRes.data || []
    const allBells = bellRes.data || []
    const allAsg = asgRes.data || []

    setClasses(allClasses)
    setSplits(splRes.data || [])
    setSubjects(subRes.data || [])
    setTeachers(allTeachers)
    setRooms(rmRes.data || [])
    setBellTemplates(allBells)
    setBellAssignments(allAsg)
    setCards(crdRes.data || [])
    setBaseEntries(allEntries)

    // Настраиваем закреплённые вкладки мультипрофиля
    let pins: PinnedTarget[] = Array.isArray(userProfile.pinned_targets) ? userProfile.pinned_targets : []
    if (pins.length === 0) {
      const myTeacher = allTeachers.find((t) => t.user_id === userProfile.id)
      if (myTeacher) {
        pins = [{ type: 'teacher', id: myTeacher.id, label: 'Мои уроки' }]
      } else if (allClasses.length > 0) {
        pins = [{ type: 'class', id: allClasses[0].id, label: allClasses[0].name }]
      }
      if (pins.length > 0) {
        await supabase.from('profiles').update({ pinned_targets: pins }).eq('id', userProfile.id)
      }
    }
    setPinnedTargets(pins)
    if (initialLoad) {
      setActiveTab(pins.length > 0 ? 0 : 'all')

      // УМНЫЙ СТАРТ: определяем сегодняшнюю дату и время конца последнего урока
      const now = new Date()
      const todayISO = now.toISOString().split('T')[0]
      const currentMins = now.getHours() * 60 + now.getMinutes()
      setTodayStr(todayISO)
      setNowMinutes(currentMins)

      const todayDow = getDayOfWeek(todayISO)
      const filledDays = Array.from(new Set(allEntries.map((e) => e.day_of_week))).sort()

      // Находим максимальное время окончания уроков сегодня
      let maxEndMins = 0
      allAsg.filter((a) => a.day_of_week === todayDow).forEach((a) => {
        const tpl = allBells.find((b) => b.id === a.bell_template_id)
        tpl?.slots?.forEach((s: any) => {
          if (s.end) maxEndMins = Math.max(maxEndMins, timeToMinutes(s.end))
        })
      })

      let startDate = todayISO
      const isTodayFilled = filledDays.includes(todayDow)
      const isDayOver = maxEndMins > 0 ? currentMins > maxEndMins : currentMins > 15 * 60

      // Если сегодня выходной (не заполнен в таблице) или уроки уже закончились — ищем следующую заполненную колонку таблицы
      if ((!isTodayFilled || isDayOver) && filledDays.length > 0) {
        for (let offset = 1; offset <= 7; offset++) {
          const candidate = new Date(now)
          candidate.setDate(now.getDate() + offset)
          const candDow = getDayOfWeek(candidate.toISOString().split('T')[0])
          if (filledDays.includes(candDow)) {
            startDate = candidate.toISOString().split('T')[0]
            break
          }
        }
      }

      setSelectedDate(startDate)
      await loadDateOverrides(sid, startDate)
    }
  }

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id) return router.push('/dashboard')
      setProfile(prof)
      await loadSchoolData(prof.school_id, prof, true)
      setLoading(false)
    }
    init()
  }, [])

  // Живой таймер текущего времени (обновляется каждые 30 сек для подсветки текущего урока)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date()
      setNowMinutes(now.getHours() * 60 + now.getMinutes())
      setTodayStr(now.toISOString().split('T')[0])
    }, 30000)
    return () => clearInterval(timer)
  }, [])

  // SMART POLLING: раз в 60 сек проверяем schedule_version (защита от лимита 200 WebSocket)
  useEffect(() => {
    if (!school?.id) return
    const poll = setInterval(async () => {
      const { data } = await supabase.from('schools').select('schedule_version').eq('id', school.id).single()
      if (data && versionRef.current !== null && data.schedule_version !== versionRef.current) {
        versionRef.current = data.schedule_version
        await loadSchoolData(school.id, profile, false)
        if (selectedDate) await loadDateOverrides(school.id, selectedDate)
        setJustUpdated(true)
        setTimeout(() => setJustUpdated(false), 5000)
      }
    }, 60000)
    return () => clearInterval(poll)
  }, [school?.id, selectedDate, profile])

  async function shiftDate(days: number) {
    if (!selectedDate || !school?.id) return
    const d = new Date(selectedDate + 'T12:00:00')
    d.setDate(d.getDate() + days)
    const nextStr = d.toISOString().split('T')[0]
    setSelectedDate(nextStr)
    await loadDateOverrides(school.id, nextStr)
  }

  async function addPin(target: PinnedTarget) {
    if (!profile) return
    const exists = pinnedTargets.some((p) => p.type === target.type && p.id === target.id)
    if (exists) return setShowPinModal(false)
    const updated = [...pinnedTargets, target]
    setPinnedTargets(updated)
    setActiveTab(updated.length - 1)
    setShowPinModal(false)
    await supabase.from('profiles').update({ pinned_targets: updated }).eq('id', profile.id)
  }

  async function removePin(idx: number) {
    if (!profile) return
    const updated = pinnedTargets.filter((_, i) => i !== idx)
    setPinnedTargets(updated)
    setActiveTab(updated.length > 0 ? 0 : 'all')
    await supabase.from('profiles').update({ pinned_targets: updated }).eq('id', profile.id)
  }

  // Получение времени звонка для класса и номера урока
  function getSlotTime(classId: string, slotNum: number) {
    const dow = getDayOfWeek(selectedDate)
    const tplId =
      dateBellOverride ||
      bellAssignments.find((a) => a.class_id === classId && a.day_of_week === dow)?.bell_template_id
    const tpl = bellTemplates.find((b) => b.id === tplId)
    return tpl?.slots?.find((s: any) => s.type === 'lesson' && Number(s.number) === slotNum)
  }

  // Проверка, идёт ли урок прямо сейчас
  function isSlotActiveNow(slotTime?: { start: string; end: string }) {
    if (!slotTime || selectedDate !== todayStr) return false
    const start = timeToMinutes(slotTime.start)
    const end = timeToMinutes(slotTime.end)
    return nowMinutes >= start && nowMinutes <= end
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка расписания...</div>
  }

  const currentDow = getDayOfWeek(selectedDate)
  const currentPin = typeof activeTab === 'number' ? pinnedTargets[activeTab] : null

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Верхняя навигация */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
              <ArrowLeft className="w-4 h-4" /> Кабинет
            </Link>
            <div>
              <div className="text-xs text-slate-400">{school?.name}</div>
              <h1 className="text-lg font-bold">Расписание занятий</h1>
            </div>
          </div>

          {justUpdated && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
              <RefreshCw className="w-3.5 h-3.5" /> Расписание обновлено!
            </div>
          )}
        </div>

        {/* Переключатель даты */}
        <div className="flex items-center justify-center gap-3 bg-slate-900 border border-slate-800 p-3 rounded-2xl">
          <button onClick={() => shiftDate(-1)} className="p-1.5 hover:bg-slate-800 rounded-lg">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <input
              type="date"
              value={selectedDate}
              onChange={async (e) => {
                setSelectedDate(e.target.value)
                if (school?.id) await loadDateOverrides(school.id, e.target.value)
              }}
              className="bg-transparent text-xs font-bold focus:outline-none block mx-auto"
            />
            <div className="text-sm font-semibold text-indigo-300 mt-0.5">{DAY_NAMES[currentDow]}</div>
          </div>
          <button onClick={() => shiftDate(1)} className="p-1.5 hover:bg-slate-800 rounded-lg">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Вкладки мультипрофиля (Мои уроки / Классы детей / Общая сетка) */}
        <div className="flex flex-wrap gap-2">
          {pinnedTargets.map((pin, idx) => (
            <div
              key={`${pin.type}_${pin.id}`}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition border ${
                activeTab === idx
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/20'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              onClick={() => setActiveTab(idx)}
            >
              {pin.type === 'teacher' ? <User className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
              {pin.label}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  removePin(idx)
                }}
                className="opacity-60 hover:opacity-100 ml-1"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
              activeTab === 'all'
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Вся школа
          </button>
          <button
            onClick={() => setShowPinModal(true)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium bg-slate-900/60 hover:bg-slate-800 border border-dashed border-slate-700 text-slate-400 hover:text-white"
          >
            <Plus className="w-3.5 h-3.5" /> Закрепить класс / учителя
          </button>
        </div>

        {/* РЕЖИМ 1: ПЕРСОНАЛЬНОЕ РАСПИСАНИЕ (Выбран класс или учитель) */}
        {currentPin && (
          <div className="space-y-2">
            {SLOTS.map((slot) => {
              // Собираем уроки для этого слота
              let items: any[] = []
              if (currentPin.type === 'class') {
                const ovr = overrides.find((o) => o.class_id === currentPin.id && o.slot_number === slot)
                if (ovr) {
                  items = [{ isOverride: true, ...ovr }]
                } else {
                  items = baseEntries
                    .filter((e) => {
                      const c = cards.find((x) => x.id === e.card_id)
                      return e.day_of_week === currentDow && e.slot_number === slot && c?.class_ids.includes(currentPin.id)
                    })
                    .map((e) => ({ isOverride: false, entry: e, card: cards.find((x) => x.id === e.card_id) }))
                }
              } else {
                // Расписание учителя (с учётом замен по всей школе)
                classes.forEach((cls) => {
                  const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
                  if (ovr) {
                    if (ovr.action !== 'cancel' && ovr.teacher_id === currentPin.id) {
                      items.push({ isOverride: true, className: cls.name, ...ovr })
                    }
                  } else {
                    baseEntries.forEach((e) => {
                      const c = cards.find((x) => x.id === e.card_id)
                      const tId = e.override_teacher_id || c?.teacher_id
                      if (e.day_of_week === currentDow && e.slot_number === slot && c?.class_ids.includes(cls.id) && tId === currentPin.id) {
                        items.push({ isOverride: false, className: cls.name, entry: e, card: c })
                      }
                    })
                  }
                })
              }
              if (items.length === 0) return null
              const slotTime = currentPin.type === 'class' ? getSlotTime(currentPin.id, slot) : undefined
              const isNow = isSlotActiveNow(slotTime)
              return (
                <div
                  key={slot}
                  className={`p-4 rounded-2xl border transition flex items-center gap-4 ${
                    isNow
                      ? 'bg-indigo-950/50 border-indigo-500 shadow-lg shadow-indigo-500/15'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  {/* Номер и время урока */}
                  <div className="w-16 shrink-0 text-center">
                    <div className={`text-lg font-extrabold ${isNow ? 'text-indigo-400' : 'text-slate-200'}`}>
                      {slot}
                    </div>
                    {slotTime && (
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        <div>{slotTime.start}</div>
                        <div>{slotTime.end}</div>
                      </div>
                    )}
                  </div>

                  {isNow && (
                    <div className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-[10px] font-semibold">
                      Сейчас
                    </div>
                  )}

                  {/* Содержимое урока (1 или несколько групп) */}
                  <div className="flex-1 grid sm:grid-cols-2 gap-2">
                    {items.map((it, idx) => {
                      if (it.isOverride && it.action === 'cancel') {
                        return (
                          <div key={idx} className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm inline-flex items-center gap-1.5">
                            <Ban className="w-3.5 h-3.5" /> Урок отменён
                          </div>
                        )
                      }
                      const subId = it.isOverride ? it.subject_id : it.card?.subject_id
                      const tchId = it.isOverride ? it.teacher_id : (it.entry?.override_teacher_id || it.card?.teacher_id)
                      const rmId = it.isOverride ? it.room_id : (it.entry?.override_room_id || it.card?.room_id)
                      const sub = subjects.find((s) => s.id === subId)
                      const tch = teachers.find((t) => t.id === tchId)
                      const rm = rooms.find((r) => r.id === rmId)
                      let sgName = ''
                      if (!it.isOverride && it.card?.subgroup_id) {
                        const sp = splits.find((s) => s.class_subgroups?.some((g: any) => g.id === it.card.subgroup_id))
                        sgName = sp?.class_subgroups?.find((g: any) => g.id === it.card.subgroup_id)?.name || ''
                      }
                      return (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm">{sub?.name}</span>
                            {it.isOverride && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-medium">
                                Замена
                              </span>
                            )}
                          </div>
                          {sgName && <div className="text-[10px] text-indigo-300/80">{sgName}</div>}
                          <div className="text-xs text-slate-400 mt-0.5">
                            {currentPin.type === 'teacher' ? `Класс: ${it.className}` : tch?.full_name}
                          </div>
                          {rm && (
                            <div className="text-[10px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                              <Pin className="w-2.5 h-2.5" /> каб. {rm.name}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* РЕЖИМ 2: ОБЩАЯ ТАБЛИЦА ШКОЛЫ НА ДЕНЬ */}
        {activeTab === 'all' && (
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-2 border border-slate-800 bg-slate-950 w-12 text-slate-400">№</th>
                  {classes.map((c) => (
                    <th key={c.id} className="p-2 border border-slate-800 bg-slate-950 text-slate-300 font-medium min-w-[120px]">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SLOTS.map((slot) => (
                  <tr key={slot}>
                    <td className="p-2 border border-slate-800 bg-slate-900 text-slate-500 font-medium">{slot}</td>
                    {classes.map((cls) => {
                      const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
                      const cellEntries = baseEntries.filter((e) => {
                        const c = cards.find((x) => x.id === e.card_id)
                        return e.day_of_week === currentDow && e.slot_number === slot && c?.class_ids.includes(cls.id)
                      })
                      return (
                        <td
                          key={`${cls.id}_${slot}`}
                          className="p-1.5 border border-slate-800 align-top h-20"
                        >
                          {ovr ? (
                            ovr.action === 'cancel' ? (
                              <div className="h-full flex flex-col items-center justify-center text-rose-400">
                                <Ban className="w-4 h-4" />
                                <span className="text-[10px] mt-1">Отменён</span>
                              </div>
                            ) : (
                              <div className="h-full flex flex-col justify-center">
                                <div className="text-indigo-300 font-semibold truncate">
                                  {subjects.find((s) => s.id === ovr.subject_id)?.name || '—'}
                                </div>
                                <div className="text-slate-400 text-[10px] truncate">
                                  {teachers.find((t) => t.id === ovr.teacher_id)?.full_name || '—'}
                                </div>
                                <div className="text-amber-300/80 text-[10px] mt-0.5">Замена</div>
                              </div>
                            )
                          ) : cellEntries.length > 0 ? (
                            <div className="space-y-1">
                              {cellEntries.map((entry) => {
                                const card = cards.find((x) => x.id === entry.card_id)
                                const sub = subjects.find((s) => s.id === card?.subject_id)
                                const tch = teachers.find((t) => t.id === (entry.override_teacher_id || card?.teacher_id))
                                const rm = rooms.find((r) => r.id === (entry.override_room_id || card?.room_id))
                                return (
                                  <div key={entry.id} className="p-1 rounded bg-slate-950/60 border border-slate-800">
                                    <div className="font-semibold text-slate-200 truncate">{sub?.name}</div>
                                    <div className="text-[10px] text-slate-500 truncate">{tch?.full_name || '—'}</div>
                                    {rm && <div className="text-[10px] text-slate-600 truncate">каб. {rm.name}</div>}
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <div className="h-full flex items-center justify-center text-slate-700">—</div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Модальное окно закрепления класса или учителя */}
        {showPinModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-5 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-base inline-flex items-center gap-2">
                  <Pin className="w-4 h-4 text-indigo-400" /> Закрепить вкладку
                </h3>
                <button onClick={() => setShowPinModal(false)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                <div>
                  <div className="text-xs font-medium text-slate-400 mb-2">Классы:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {classes.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => addPin({ type: 'class', id: c.id, label: c.name })}
                        className="px-3 py-1.5 bg-slate-950 hover:bg-indigo-600 border border-slate-800 rounded-xl text-xs font-semibold transition"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-400 mb-2">Учителя:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {teachers.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => addPin({ type: 'teacher', id: t.id, label: t.full_name })}
                        className="px-3 py-1.5 bg-slate-950 hover:bg-indigo-600 border border-slate-800 rounded-xl text-xs font-medium transition"
                      >
                        {t.full_name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}