'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import ScheduleToolbar, { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'
import { FilterCondition, evaluateFilterChain } from '@/lib/filterEngine'
import {
  Pin, Plus, X, ChevronLeft, ChevronRight,
  Ban, LayoutGrid, User, Users, ArrowLeft, RefreshCw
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

  const [filters, setFilters] = useState<FilterCondition[]>([])
  const [hideUnmatched, setHideUnmatched] = useState<boolean>(false)
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEMES.dark.config)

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

  async function loadDateOverrides(sid: string, dateStr: string) {
    const [ovrRes, bellOvrRes] = await Promise.all([
      supabase.from('schedule_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr),
      supabase.from('date_bell_overrides').select('*').eq('school_id', sid).eq('target_date', dateStr).maybeSingle(),
    ])
    setOverrides(ovrRes.data || [])
    setDateBellOverride(bellOvrRes.data?.bell_template_id || null)
  }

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

      const now = new Date()
      const todayISO = now.toISOString().split('T')[0]
      const currentMins = now.getHours() * 60 + now.getMinutes()
      setTodayStr(todayISO)
      setNowMinutes(currentMins)

      const todayDow = getDayOfWeek(todayISO)
      const filledDays = Array.from(new Set(allEntries.map((e) => e.day_of_week))).sort()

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
      if (prof.theme_config && prof.theme_config.bg) {
        setTheme({ ...DEFAULT_THEMES.dark.config, ...prof.theme_config })
      }
      await loadSchoolData(prof.school_id, prof, true)
      setLoading(false)
    }
    init()
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date()
      setNowMinutes(now.getHours() * 60 + now.getMinutes())
      setTodayStr(now.toISOString().split('T')[0])
    }, 30000)
    return () => clearInterval(timer)
  }, [])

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

  async function handleSaveTheme(newTheme: ThemeConfig) {
    setTheme(newTheme)
    if (profile?.id) {
      await supabase.from('profiles').update({ theme_config: newTheme }).eq('id', profile.id)
    }
  }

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

  function getSlotTime(classId: string, slotNum: number) {
    const dow = getDayOfWeek(selectedDate)
    const tplId =
      dateBellOverride ||
      bellAssignments.find((a) => a.class_id === classId && a.day_of_week === dow)?.bell_template_id
    const tpl = bellTemplates.find((b) => b.id === tplId)
    return tpl?.slots?.find((s: any) => s.type === 'lesson' && Number(s.number) === slotNum)
  }

  function isSlotActiveNow(slotTime?: { start: string; end: string }) {
    if (!slotTime || selectedDate !== todayStr) return false
    const start = timeToMinutes(slotTime.start)
    const end = timeToMinutes(slotTime.end)
    return nowMinutes >= start && nowMinutes <= end
  }

  const fontClass =
    theme.font === 'mono' ? 'font-mono' : theme.font === 'serif' ? 'font-serif' : 'font-sans'

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${fontClass}`}
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        Загрузка расписания...
      </div>
    )
  }

  const currentDow = getDayOfWeek(selectedDate)
  const currentPin = typeof activeTab === 'number' ? pinnedTargets[activeTab] : null
  const hasFilters = filters.length > 0

  return (
    <div
      className={`min-h-screen p-4 md:p-6 transition-colors duration-200 ${fontClass}`}
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Верхняя навигация */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border p-4 rounded-2xl"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm opacity-70 hover:opacity-100"
            >
              <ArrowLeft className="w-4 h-4" /> Кабинет
            </Link>
            <div>
              <div className="text-xs opacity-70">{school?.name}</div>
              <h1 className="text-lg font-bold">Расписание занятий</h1>
            </div>
          </div>

          {justUpdated && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-white"
              style={{ backgroundColor: theme.accent }}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Расписание обновлено!
            </div>
          )}
        </div>

        {/* Панель фильтров и тем */}
        <ScheduleToolbar
          teachers={teachers}
          rooms={rooms}
          subjects={subjects}
          classes={classes}
          filters={filters}
          setFilters={setFilters}
          hideUnmatched={hideUnmatched}
          setHideUnmatched={setHideUnmatched}
          theme={theme}
          onSaveTheme={handleSaveTheme}
        />

        {/* Переключатель даты */}
        <div
          className="flex items-center justify-center gap-3 border p-3 rounded-2xl"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <button onClick={() => shiftDate(-1)} className="p-1.5 hover:bg-black/20 rounded-lg">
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
            <div className="text-sm font-semibold mt-0.5" style={{ color: theme.accent }}>
              {DAY_NAMES[currentDow]}
            </div>
          </div>
          <button onClick={() => shiftDate(1)} className="p-1.5 hover:bg-black/20 rounded-lg">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Вкладки мультипрофиля */}
        <div className="flex flex-wrap gap-2">
          {pinnedTargets.map((pin, idx) => (
            <div
              key={`${pin.type}_${pin.id}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition border"
              style={{
                backgroundColor: activeTab === idx ? theme.accent : theme.card,
                borderColor: activeTab === idx ? theme.accent : 'rgba(148,163,184,0.2)',
                color: activeTab === idx ? '#ffffff' : theme.text,
              }}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition border"
            style={{
              backgroundColor: activeTab === 'all' ? theme.accent : theme.card,
              borderColor: activeTab === 'all' ? theme.accent : 'rgba(148,163,184,0.2)',
              color: activeTab === 'all' ? '#ffffff' : theme.text,
            }}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Вся школа
          </button>
          <button
            onClick={() => setShowPinModal(true)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border border-dashed opacity-75 hover:opacity-100"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.35)' }}
          >
            <Plus className="w-3.5 h-3.5" /> Закрепить класс / учителя
          </button>
        </div>

        {/* РЕЖИМ 1: ПЕРСОНАЛЬНОЕ РАСПИСАНИЕ */}
        {currentPin && (
          <div className="space-y-2">
            {SLOTS.map((slot) => {
              let items: any[] = []
              if (currentPin.type === 'class') {
                const ovr = overrides.find((o) => o.class_id === currentPin.id && o.slot_number === slot)
                if (ovr) {
                  items = [{ isOverride: true, targetClassId: currentPin.id, ...ovr }]
                } else {
                  items = baseEntries
                    .filter((e) => {
                      const c = cards.find((x) => x.id === e.card_id)
                      return e.day_of_week === currentDow && e.slot_number === slot && c?.class_ids.includes(currentPin.id)
                    })
                    .map((e) => ({ isOverride: false, entry: e, card: cards.find((x) => x.id === e.card_id) }))
                }
              } else {
                classes.forEach((cls) => {
                  const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
                  if (ovr) {
                    if (ovr.action !== 'cancel' && ovr.teacher_id === currentPin.id) {
                      items.push({ isOverride: true, targetClassId: cls.id, className: cls.name, ...ovr })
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

              const evaluatedItems = items
                .map((it) => {
                  const subId = it.isOverride ? it.subject_id : it.card?.subject_id
                  const tchId = it.isOverride ? it.teacher_id : (it.entry?.override_teacher_id || it.card?.teacher_id)
                  const rmId = it.isOverride ? it.room_id : (it.entry?.override_room_id || it.card?.room_id)
                  const clsIds = it.isOverride ? [it.targetClassId] : (it.card?.class_ids || [])
                  const matched = evaluateFilterChain(filters, {
                    teacherId: tchId,
                    roomId: rmId,
                    subjectId: subId,
                    classIds: clsIds,
                  })
                  return { ...it, matched }
                })
                .filter((it) => !(hasFilters && hideUnmatched && !it.matched))

              if (evaluatedItems.length === 0) return null

              const slotTime = currentPin.type === 'class' ? getSlotTime(currentPin.id, slot) : undefined
              const isNow = isSlotActiveNow(slotTime)

              return (
                <div
                  key={slot}
                  className="p-4 rounded-2xl border transition flex items-center gap-4"
                  style={{
                    backgroundColor: theme.card,
                    borderColor: isNow ? theme.accent : 'rgba(148,163,184,0.2)',
                    boxShadow: isNow ? `0 0 0 1px ${theme.accent}` : undefined,
                  }}
                >
                  <div className="w-16 shrink-0 text-center">
                    <div className="text-lg font-extrabold" style={{ color: isNow ? theme.accent : theme.text }}>
                      {slot}
                    </div>
                    {slotTime && (
                      <div className="text-[10px] opacity-60 mt-0.5">
                        <div>{slotTime.start}</div>
                        <div>{slotTime.end}</div>
                      </div>
                    )}
                  </div>

                  {isNow && (
                    <div
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white"
                      style={{ backgroundColor: theme.accent }}
                    >
                      Сейчас
                    </div>
                  )}

                  <div className="flex-1 grid sm:grid-cols-2 gap-2">
                    {evaluatedItems.map((it, idx) => {
                      const filterStyle = hasFilters
                        ? it.matched
                          ? 'ring-2 ring-amber-400'
                          : 'opacity-25 grayscale transition-opacity'
                        : ''

                      if (it.isOverride && it.action === 'cancel') {
                        return (
                          <div
                            key={idx}
                            className={`p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-sm inline-flex items-center gap-1.5 ${filterStyle}`}
                          >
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
                        <div
                          key={idx}
                          className={`p-2.5 rounded-xl border bg-black/15 ${filterStyle}`}
                          style={{ borderColor: 'rgba(148,163,184,0.18)' }}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm">{sub?.name}</span>
                            {it.isOverride && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                style={{ backgroundColor: theme.accent + '33', color: theme.accent }}
                              >
                                Замена
                              </span>
                            )}
                          </div>

                          {sgName && (
                            <div className="text-[10px] font-medium" style={{ color: theme.accent }}>
                              {sgName}
                            </div>
                          )}

                          <div className="text-xs opacity-70 mt-0.5">
                            {currentPin.type === 'teacher' ? `Класс: ${it.className}` : tch?.full_name}
                          </div>

                          {rm && (
                            <div className="text-[10px] opacity-60 inline-flex items-center gap-1 mt-0.5">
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
          <div
            className="border p-4 rounded-2xl overflow-x-auto"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
          >
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-2 border w-12 opacity-70" style={{ borderColor: 'rgba(148,163,184,0.2)' }}>№</th>
                  {classes.map((c) => (
                    <th
                      key={c.id}
                      className="p-2 border font-medium min-w-[120px]"
                      style={{ borderColor: 'rgba(148,163,184,0.2)' }}
                    >
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SLOTS.map((slot) => (
                  <tr key={slot}>
                    <td
                      className="p-2 border font-medium opacity-60"
                      style={{ borderColor: 'rgba(148,163,184,0.2)' }}
                    >
                      {slot}
                    </td>
                    {classes.map((cls) => {
                      const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
                      const cellEntries = baseEntries.filter((e) => {
                        const c = cards.find((x) => x.id === e.card_id)
                        return e.day_of_week === currentDow && e.slot_number === slot && c?.class_ids.includes(cls.id)
                      })

                      const slotTime = getSlotTime(cls.id, slot)
                      const isNow = isSlotActiveNow(slotTime)

                      if (ovr) {
                        const matched = evaluateFilterChain(filters, {
                          teacherId: ovr.teacher_id,
                          roomId: ovr.room_id,
                          subjectId: ovr.subject_id,
                          classIds: [cls.id],
                        })
                        if (hasFilters && hideUnmatched && !matched) {
                          return (
                            <td
                              key={`${cls.id}_${slot}`}
                              className="p-1.5 border align-top h-20"
                              style={{ borderColor: 'rgba(148,163,184,0.2)' }}
                            />
                          )
                        }
                        const filterStyle = hasFilters
                          ? matched
                            ? 'ring-2 ring-amber-400 rounded-lg p-1'
                            : 'opacity-25 grayscale'
                          : ''

                        return (
                          <td
                            key={`${cls.id}_${slot}`}
                            className="p-1.5 border align-top h-20"
                            style={{
                              borderColor: 'rgba(148,163,184,0.2)',
                              backgroundColor: isNow ? theme.accent + '15' : undefined,
                            }}
                          >
                            <div className={`h-full flex flex-col justify-center ${filterStyle}`}>
                              {ovr.action === 'cancel' ? (
                                <div className="flex flex-col items-center justify-center text-rose-400">
                                  <Ban className="w-4 h-4" />
                                  <span className="text-[10px] mt-1">Отменён</span>
                                </div>
                              ) : (
                                <>
                                  <div className="font-semibold truncate" style={{ color: theme.accent }}>
                                    {subjects.find((s) => s.id === ovr.subject_id)?.name || '—'}
                                  </div>
                                  <div className="text-[10px] opacity-70 truncate">
                                    {teachers.find((t) => t.id === ovr.teacher_id)?.full_name || '—'}
                                  </div>
                                  <div className="text-[10px] mt-0.5" style={{ color: theme.accent }}>
                                    Замена
                                  </div>
                                </>
                              )}
                            </div>
                          </td>
                        )
                      }

                      const filteredEntries = cellEntries
                        .map((entry) => {
                          const card = cards.find((x) => x.id === entry.card_id)
                          const matched = evaluateFilterChain(filters, {
                            teacherId: entry.override_teacher_id || card?.teacher_id,
                            roomId: entry.override_room_id || card?.room_id,
                            subjectId: card?.subject_id,
                            classIds: card?.class_ids || [cls.id],
                          })
                          return { entry, card, matched }
                        })
                        .filter((item) => !(hasFilters && hideUnmatched && !item.matched))

                      return (
                        <td
                          key={`${cls.id}_${slot}`}
                          className="p-1.5 border align-top h-20"
                          style={{
                            borderColor: 'rgba(148,163,184,0.2)',
                            backgroundColor: isNow ? theme.accent + '15' : undefined,
                          }}
                        >
                          {filteredEntries.length > 0 ? (
                            <div className="space-y-1">
                              {filteredEntries.map(({ entry, card, matched }) => {
                                const sub = subjects.find((s) => s.id === card?.subject_id)
                                const tch = teachers.find((t) => t.id === (entry.override_teacher_id || card?.teacher_id))
                                const rm = rooms.find((r) => r.id === (entry.override_room_id || card?.room_id))
                                const filterStyle = hasFilters
                                  ? matched
                                    ? 'ring-2 ring-amber-400'
                                    : 'opacity-25 grayscale'
                                  : ''
                                return (
                                  <div
                                    key={entry.id}
                                    className={`p-1 rounded border bg-black/15 ${filterStyle}`}
                                    style={{ borderColor: 'rgba(148,163,184,0.18)' }}
                                  >
                                    <div className="font-semibold truncate">{sub?.name}</div>
                                    <div className="text-[10px] opacity-70 truncate">{tch?.full_name || '—'}</div>
                                    {rm && <div className="text-[10px] opacity-60 truncate">каб. {rm.name}</div>}
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <div className="h-full flex items-center justify-center opacity-40">—</div>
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

        {/* Модальное окно закрепления */}
        {showPinModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div
              className="border rounded-2xl max-w-md w-full p-5 shadow-2xl"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-base inline-flex items-center gap-2">
                  <Pin className="w-4 h-4" style={{ color: theme.accent }} /> Закрепить вкладку
                </h3>
                <button onClick={() => setShowPinModal(false)} className="opacity-60 hover:opacity-100">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                <div>
                  <div className="text-xs font-medium opacity-70 mb-2">Классы:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {classes.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => addPin({ type: 'class', id: c.id, label: c.name })}
                        className="px-3 py-1.5 bg-black/20 hover:opacity-80 border border-slate-500/25 rounded-xl text-xs font-semibold transition"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium opacity-70 mb-2">Учителя:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {teachers.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => addPin({ type: 'teacher', id: t.id, label: t.full_name })}
                        className="px-3 py-1.5 bg-black/20 hover:opacity-80 border border-slate-500/25 rounded-xl text-xs font-medium transition"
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