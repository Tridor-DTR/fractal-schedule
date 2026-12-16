'use client'

import React, { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AppShell from '@/components/AppShell'
import ScheduleToolbar, { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'
import { FilterCondition, evaluateFilterChain } from '@/lib/filterEngine'

const DAY_NAMES: Record<number, string> = {
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
  7: 'Воскресенье',
}

const MONTHS_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
]

const SLOTS = Array.from({ length: 8 }, (_, i) => i + 1)
const WEEK_DAYS = Array.from({ length: 6 }, (_, i) => i + 1)

type PinnedTarget = {
  type: 'class' | 'teacher'
  id: string
  label: string
  schoolId?: string
  schoolName?: string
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
  const [periodMode, setPeriodMode] = useState<'day' | 'week'>('day')
  const [weekSchoolDay, setWeekSchoolDay] = useState<number>(1)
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
  const loadedSchoolIdRef = useRef<string | null>(null)

  function getDayOfWeek(dateStr: string) {
    const d = new Date(dateStr + 'T12:00:00')
    const day = d.getDay()
    return day === 0 ? 7 : day
  }

  function formatFullDate(dateStr: string) {
    if (!dateStr) return { weekday: '', dateText: '' }
    const d = new Date(dateStr + 'T12:00:00')
    const dow = getDayOfWeek(dateStr)
    return {
      weekday: DAY_NAMES[dow],
      dateText: `${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]} ${d.getFullYear()}`,
    }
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
    loadedSchoolIdRef.current = sid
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
      const myTeacher = allTeachers.find((t) => t.user_id === userProfile.id || t.id === userProfile.teacher_id)
      if (myTeacher) {
        pins.push({ type: 'teacher', id: myTeacher.id, label: 'Мои уроки', schoolId: sid, schoolName: sch?.name })
        if (userProfile.lead_class_id) {
          const leadCls = allClasses.find((c) => c.id === userProfile.lead_class_id)
          if (leadCls) {
            pins.push({ type: 'class', id: leadCls.id, label: `Класс ${leadCls.name}`, schoolId: sid, schoolName: sch?.name })
          }
        }
      } else if (allClasses.length > 0) {
        const defCls = allClasses.find((c) => c.id === userProfile.lead_class_id) || allClasses[0]
        pins.push({ type: 'class', id: defCls.id, label: defCls.name, schoolId: sid, schoolName: sch?.name })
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
      const startDow = getDayOfWeek(startDate)
      setWeekSchoolDay(startDow <= 6 ? startDow : 1)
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

  async function handleSelectTab(tab: 'all' | number) {
    setActiveTab(tab)
    if (typeof tab === 'number') {
      const target = pinnedTargets[tab]
      const targetSchoolId = target?.schoolId || profile?.school_id
      if (targetSchoolId && targetSchoolId !== loadedSchoolIdRef.current) {
        setLoading(true)
        await loadSchoolData(targetSchoolId, profile, false)
        if (selectedDate) await loadDateOverrides(targetSchoolId, selectedDate)
        setLoading(false)
      }
    } else if (profile?.school_id && profile.school_id !== loadedSchoolIdRef.current) {
      setLoading(true)
      await loadSchoolData(profile.school_id, profile, false)
      if (selectedDate) await loadDateOverrides(profile.school_id, selectedDate)
      setLoading(false)
    }
  }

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
    const enriched: PinnedTarget = { ...target, schoolId: school?.id, schoolName: school?.name }
    const updated = [...pinnedTargets, enriched]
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

  function getSlotTime(classId: string, slotNum: number, dowOverride?: number) {
    const dow = dowOverride || getDayOfWeek(selectedDate)
    const tplId =
      (!dowOverride ? dateBellOverride : null) ||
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

  function getDayItemsForPin(pin: PinnedTarget, dow: number, slot: number, useDateOverrides: boolean) {
    let items: any[] = []
    if (pin.type === 'class') {
      const ovr = useDateOverrides ? overrides.find((o) => o.class_id === pin.id && o.slot_number === slot) : null
      if (ovr) {
        items = [{ isOverride: true, targetClassId: pin.id, ...ovr }]
      } else {
        items = baseEntries
          .filter((e) => {
            const c = cards.find((x) => x.id === e.card_id)
            return e.day_of_week === dow && e.slot_number === slot && c?.class_ids.includes(pin.id)
          })
          .map((e) => ({ isOverride: false, entry: e, card: cards.find((x) => x.id === e.card_id) }))
      }
    } else {
      classes.forEach((cls) => {
        const ovr = useDateOverrides ? overrides.find((o) => o.class_id === cls.id && o.slot_number === slot) : null
        if (ovr) {
          if (ovr.action !== 'cancel' && ovr.teacher_id === pin.id) {
            items.push({ isOverride: true, targetClassId: cls.id, className: cls.name, ...ovr })
          }
        } else {
          baseEntries.forEach((e) => {
            const c = cards.find((x) => x.id === e.card_id)
            const tId = e.override_teacher_id || c?.teacher_id
            if (e.day_of_week === dow && e.slot_number === slot && c?.class_ids.includes(cls.id) && tId === pin.id) {
              items.push({ isOverride: false, className: cls.name, entry: e, card: c })
            }
          })
        }
      })
    }
    return items
  }

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        Загрузка расписания...
      </div>
    )
  }

  const currentDow = getDayOfWeek(selectedDate)
  const currentPin = typeof activeTab === 'number' ? pinnedTargets[activeTab] : null
  const hasFilters = filters.length > 0
  const dateInfo = formatFullDate(selectedDate)
  const isToday = selectedDate === todayStr
  const isArchive = selectedDate < todayStr

  // 1. Рендер чистого печатного листа А4
  let printTableNode: React.ReactNode = null
  if (currentPin && periodMode === 'day') {
    const thead = React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['№', 'Время', 'Предмет', 'Учитель / Класс', 'Каб.', 'Статус'].map((col) =>
          React.createElement('th', { key: col, className: 'border border-black p-1.5 bg-slate-200 text-left' }, col)
        )
      )
    )
    const tbodyRows: React.ReactNode[] = []
    SLOTS.forEach((slot) => {
      const items = getDayItemsForPin(currentPin, currentDow, slot, true)
      const st = currentPin.type === 'class' ? getSlotTime(currentPin.id, slot) : undefined
      items.forEach((it, idx) => {
        const subId = it.isOverride ? it.subject_id : it.card?.subject_id
        const tchId = it.isOverride ? it.teacher_id : (it.entry?.override_teacher_id || it.card?.teacher_id)
        const rmId = it.isOverride ? it.room_id : (it.entry?.override_room_id || it.card?.room_id)
        tbodyRows.push(
          React.createElement(
            'tr',
            { key: `${slot}_${idx}` },
            React.createElement('td', { className: 'border border-black p-1.5 text-center font-bold' }, slot),
            React.createElement('td', { className: 'border border-black p-1.5 text-center' }, st ? `${st.start}–${st.end}` : '—'),
            React.createElement('td', { className: 'border border-black p-1.5 font-semibold' }, subjects.find((s) => s.id === subId)?.name || '—'),
            React.createElement('td', { className: 'border border-black p-1.5' }, currentPin.type === 'teacher' ? it.className : teachers.find((t) => t.id === tchId)?.full_name || '—'),
            React.createElement('td', { className: 'border border-black p-1.5 text-center' }, rooms.find((r) => r.id === rmId)?.name || '—'),
            React.createElement('td', { className: 'border border-black p-1.5 text-center' }, it.isOverride ? (it.action === 'cancel' ? 'ОТМЕНЁН' : 'ЗАМЕНА') : '')
          )
        )
      })
    })
    printTableNode = React.createElement('table', { className: 'w-full border-collapse text-xs' }, thead, React.createElement('tbody', null, tbodyRows))
  } else if (currentPin && periodMode === 'week') {
    const thead = React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        React.createElement('th', { className: 'border border-black p-1 bg-slate-200 w-8' }, '№'),
        WEEK_DAYS.map((d) => React.createElement('th', { key: d, className: 'border border-black p-1 bg-slate-200' }, DAY_NAMES[d]))
      )
    )
    const tbodyRows = SLOTS.slice(0, 7).map((slot) =>
      React.createElement(
        'tr',
        { key: slot },
        React.createElement('td', { className: 'border border-black p-1 text-center font-bold' }, slot),
        WEEK_DAYS.map((d) => {
          const items = getDayItemsForPin(currentPin, d, slot, false)
          return React.createElement(
            'td',
            { key: d, className: 'border border-black p-1 align-top' },
            items.map((it, idx) => {
              const sub = subjects.find((s) => s.id === it.card?.subject_id)
              const rm = rooms.find((r) => r.id === (it.entry?.override_room_id || it.card?.room_id))
              return React.createElement('div', { key: idx }, `${sub?.name || ''} ${rm ? '(' + rm.name + ')' : ''}`)
            })
          )
        })
      )
    )
    printTableNode = React.createElement('table', { className: 'w-full border-collapse text-[11px]' }, thead, React.createElement('tbody', null, tbodyRows))
  } else {
    const targetDow = periodMode === 'week' ? weekSchoolDay : currentDow
    const thead = React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        React.createElement('th', { className: 'border border-black p-1 bg-slate-200 w-8' }, '№'),
        classes.map((c) => React.createElement('th', { key: c.id, className: 'border border-black p-1 bg-slate-200' }, c.name))
      )
    )
    const tbodyRows = SLOTS.slice(0, 7).map((slot) =>
      React.createElement(
        'tr',
        { key: slot },
        React.createElement('td', { className: 'border border-black p-1 text-center font-bold' }, slot),
        classes.map((cls) => {
          const entries = baseEntries.filter((e) => {
            const c = cards.find((x) => x.id === e.card_id)
            return e.day_of_week === targetDow && e.slot_number === slot && c?.class_ids.includes(cls.id)
          })
          return React.createElement(
            'td',
            { key: cls.id, className: 'border border-black p-1 align-top' },
            entries.map((e) => {
              const c = cards.find((x) => x.id === e.card_id)
              const sub = subjects.find((s) => s.id === c?.subject_id)
              const rm = rooms.find((r) => r.id === (e.override_room_id || c?.room_id))
              return React.createElement('div', { key: e.id }, `${sub?.name || ''} ${rm ? '(' + rm.name + ')' : ''}`)
            })
          )
        })
      )
    )
    printTableNode = React.createElement('table', { className: 'w-full border-collapse text-[10px]' }, thead, React.createElement('tbody', null, tbodyRows))
  }

  // 2. Рендер общей экранной таблицы школы
  const schoolGridHead = React.createElement(
    'thead',
    null,
    React.createElement(
      'tr',
      null,
      React.createElement('th', { className: 'p-2 border border-slate-500/25 bg-black/20 w-12 opacity-75' }, '№'),
      classes.map((c) =>
        React.createElement('th', { key: c.id, className: 'p-2 border border-slate-500/25 bg-black/20 font-medium min-w-[125px]' }, c.name)
      )
    )
  )

  const schoolGridBody = React.createElement(
    'tbody',
    null,
    SLOTS.map((slot) => {
      const targetDow = periodMode === 'week' ? weekSchoolDay : currentDow
      const useOvr = periodMode === 'day'
      return React.createElement(
        'tr',
        { key: slot },
        React.createElement('td', { className: 'p-2 border border-slate-500/25 bg-black/10 opacity-70 font-medium text-center' }, slot),
        classes.map((cls) => {
          const ovr = useOvr ? overrides.find((o) => o.class_id === cls.id && o.slot_number === slot) : null
          const cellEntries = baseEntries.filter((e) => {
            const c = cards.find((x) => x.id === e.card_id)
            return e.day_of_week === targetDow && e.slot_number === slot && c?.class_ids.includes(cls.id)
          })

          if (ovr) {
            const matched = evaluateFilterChain(filters, {
              teacherId: ovr.teacher_id,
              roomId: ovr.room_id,
              subjectId: ovr.subject_id,
              classIds: [cls.id],
            })
            if (hasFilters && hideUnmatched && !matched) {
              return React.createElement('td', { key: `${cls.id}_${slot}`, className: 'p-1.5 border border-slate-500/25 align-top h-20 text-center opacity-25' }, '—')
            }
            const fCls = hasFilters ? (matched ? 'ring-2 ring-amber-400 rounded-lg p-1' : 'opacity-25 grayscale') : ''
            return React.createElement(
              'td',
              { key: `${cls.id}_${slot}`, className: 'p-1.5 border border-slate-500/25 align-top h-20' },
              ovr.action === 'cancel'
                ? React.createElement('div', { className: `text-rose-400 text-[10px] ${fCls}` }, '🚫 Отменён')
                : React.createElement(
                    'div',
                    { className: fCls },
                    React.createElement('div', { className: 'font-semibold truncate', style: { color: theme.accent } }, subjects.find((s) => s.id === ovr.subject_id)?.name || '—'),
                    React.createElement('div', { className: 'opacity-75 text-[10px] truncate' }, teachers.find((t) => t.id === ovr.teacher_id)?.full_name || '—'),
                    React.createElement('div', { className: 'text-amber-400 text-[10px]' }, 'Замена')
                  )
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

          return React.createElement(
            'td',
            { key: `${cls.id}_${slot}`, className: 'p-1.5 border border-slate-500/25 align-top h-20' },
            filteredEntries.length > 0
              ? React.createElement(
                  'div',
                  { className: 'space-y-1' },
                  filteredEntries.map(({ entry, card, matched }) => {
                    const sub = subjects.find((s) => s.id === card?.subject_id)
                    const tch = teachers.find((t) => t.id === (entry.override_teacher_id || card?.teacher_id))
                    const rm = rooms.find((r) => r.id === (entry.override_room_id || card?.room_id))
                    const fCls = hasFilters ? (matched ? 'ring-2 ring-amber-400' : 'opacity-25 grayscale') : ''
                    return React.createElement(
                      'div',
                      { key: entry.id, className: `p-1 rounded bg-black/15 border border-slate-500/20 ${fCls}` },
                      React.createElement('div', { className: 'font-semibold truncate' }, sub?.name),
                      React.createElement('div', { className: 'text-[10px] opacity-70 truncate' }, tch?.full_name || '—'),
                      rm ? React.createElement('div', { className: 'text-[10px] opacity-55 truncate' }, `каб. ${rm.name}`) : null
                    )
                  })
                )
              : React.createElement('div', { className: 'h-full flex items-center justify-center opacity-25' }, '—')
          )
        })
      )
    })
  )

  const schoolGridTable = React.createElement('table', { className: 'w-full border-collapse text-xs' }, schoolGridHead, schoolGridBody)

  return (
    <div>
      {/* 1. ПЕЧАТНЫЙ ЛИСТ А4 */}
      <div id="print-sheet" className="p-4 text-black bg-white">
        <div className="border-b-2 border-black pb-2 mb-3 flex justify-between items-end">
          <div>
            <div className="text-base font-bold">
              {school?.name} — Расписание ({currentPin ? currentPin.label : 'Вся школа'})
            </div>
            <div className="text-xs">
              {dateInfo.weekday}, {dateInfo.dateText} • {periodMode === 'week' ? 'На неделю' : 'На день'}
            </div>
          </div>
          <div className="text-[10px] text-slate-600">Фрактал</div>
        </div>
        {printTableNode}
      </div>

      {/* 2. ЭКРАННОЕ ПРИЛОЖЕНИЕ */}
      <div className="no-print">
        <AppShell profile={profile} school={school} theme={theme}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold">
                  {school?.name} — Расписание ({currentPin ? currentPin.label : 'Вся школа'})
                </h1>
                <div className="text-xs opacity-70 mt-1">
                  {dateInfo.weekday}, {dateInfo.dateText} • {periodMode === 'week' ? 'На неделю' : 'На день'}
                </div>
              </div>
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
            </div>

            {/* Экранный заголовок */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{dateInfo.weekday}, {dateInfo.dateText}</span>
              {isToday && (
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                  style={{ backgroundColor: theme.accent }}
                >
                  Сегодня
                </span>
              )}
              {isArchive && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400">
                  Архив (версия №{school?.schedule_version ?? 1})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">
                {school?.name} • Основная сетка №{school?.schedule_version ?? 1}
              </div>
              <div className="flex items-center gap-2">
                {justUpdated && (
                  <span className="text-xs text-emerald-400 font-semibold">🔄 Обновлено</span>
                )}
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-85 transition"
                  style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
                >
                  🖨️ Печать / PDF (А4)
                </button>
              </div>
            </div>

            {overrides.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex flex-wrap items-center gap-2">
                <span>⚠️ На выбранную дату внесены изменения в расписание ({overrides.length})</span>
                {!isToday && (
                  <button
                    onClick={async () => {
                      setSelectedDate(todayStr)
                      if (school?.id) await loadDateOverrides(school.id, todayStr)
                    }}
                    className="underline font-semibold"
                  >
                    Вернуться в сегодня
                  </button>
                )}
              </div>
            )}

            {/* Панель вкладок */}
            <div
              className="border p-3.5 rounded-2xl space-y-3"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {pinnedTargets.map((pin, idx) => (
                  <div
                    key={`${pin.type}_${pin.id}_${idx}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition border"
                    style={{
                      backgroundColor: activeTab === idx ? theme.accent : 'rgba(0,0,0,0.2)',
                      borderColor: activeTab === idx ? theme.accent : 'rgba(148,163,184,0.2)',
                      color: activeTab === idx ? '#ffffff' : theme.text,
                    }}
                    onClick={() => handleSelectTab(idx)}
                  >
                    {pin.label}
                    {pinnedTargets.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          removePin(idx)
                        }}
                        className="opacity-60 hover:opacity-100 ml-0.5"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <button
                  onClick={() => handleSelectTab('all')}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold transition border"
                  style={{
                    backgroundColor: activeTab === 'all' ? theme.accent : 'rgba(0,0,0,0.2)',
                    borderColor: activeTab === 'all' ? theme.accent : 'rgba(148,163,184,0.2)',
                    color: activeTab === 'all' ? '#ffffff' : theme.text,
                  }}
                >
                  Вся школа
                </button>
                <button
                  onClick={() => setShowPinModal(true)}
                  className="px-2.5 py-1.5 rounded-xl text-xs border border-dashed opacity-75 hover:opacity-100"
                  style={{ borderColor: 'rgba(148,163,184,0.35)' }}
                >
                  + Закрепить
                </button>
              </div>

              {/* ПРАВКА 1: адаптивная панель «На день / На неделю» и календарь */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex p-0.5 rounded-lg bg-black/25 self-start">
                  <button
                    onClick={() => setPeriodMode('day')}
                    className="px-3 py-1 rounded-lg text-xs font-semibold transition"
                    style={{
                      backgroundColor: periodMode === 'day' ? theme.accent : 'transparent',
                      color: periodMode === 'day' ? '#ffffff' : theme.text,
                      opacity: periodMode === 'day' ? 1 : 0.7,
                    }}
                  >
                    На день
                  </button>
                  <button
                    onClick={() => setPeriodMode('week')}
                    className="px-3 py-1 rounded-lg text-xs font-semibold transition"
                    style={{
                      backgroundColor: periodMode === 'week' ? theme.accent : 'transparent',
                      color: periodMode === 'week' ? '#ffffff' : theme.text,
                      opacity: periodMode === 'week' ? 1 : 0.7,
                    }}
                  >
                    На неделю
                  </button>
                </div>

                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <button onClick={() => shiftDate(-1)} className="px-2.5 py-1.5 bg-black/25 hover:bg-black/40 rounded-lg shrink-0">
                    ◀
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={async (e) => {
                      setSelectedDate(e.target.value)
                      if (school?.id) await loadDateOverrides(school.id, e.target.value)
                    }}
                    className="flex-1 sm:flex-initial min-w-0 px-2.5 py-1 bg-black/25 border border-slate-500/25 rounded-lg text-xs font-semibold focus:outline-none text-center"
                  />
                  <button onClick={() => shiftDate(1)} className="px-2.5 py-1.5 bg-black/25 hover:bg-black/40 rounded-lg shrink-0">
                    ▶
                  </button>
                  {!isToday && todayStr && (
                    <button
                      onClick={async () => {
                        setSelectedDate(todayStr)
                        if (school?.id) await loadDateOverrides(school.id, todayStr)
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0"
                      style={{ backgroundColor: theme.accent }}
                    >
                      Сегодня
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Дневной вид по закреплённой вкладке */}
            {currentPin && periodMode === 'day' && (
              <div className="space-y-2">
                {SLOTS.map((slot) => {
                  const items = getDayItemsForPin(currentPin, currentDow, slot, true)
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
                      className="p-3 sm:p-4 rounded-2xl border transition flex items-center gap-2.5 sm:gap-4"
                      style={{
                        backgroundColor: theme.card,
                        borderColor: isNow ? theme.accent : 'rgba(148,163,184,0.2)',
                      }}
                    >
                      <div className="w-12 sm:w-16 shrink-0 text-center">
                        <div className="text-base sm:text-lg font-extrabold" style={{ color: isNow ? theme.accent : theme.text }}>
                          {slot}
                        </div>
                        {slotTime && (
                          <div className="text-[10px] opacity-60 mt-0.5 leading-tight">
                            <div>{slotTime.start}</div>
                            <div>{slotTime.end}</div>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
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
                                className={`p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-sm ${filterStyle}`}
                              >
                                🚫 Урок отменён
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
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">{sub?.name}</span>
                                {isNow && (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                    style={{ backgroundColor: theme.accent }}
                                  >
                                    Идёт сейчас
                                  </span>
                                )}
                                {it.isOverride && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400">
                                    Замена
                                  </span>
                                )}
                              </div>
                              {sgName && (
                                <div className="text-[10px] font-medium mt-0.5" style={{ color: theme.accent }}>
                                  {sgName}
                                </div>
                              )}
                              <div className="text-xs opacity-75 mt-1">
                                {currentPin.type === 'teacher' ? `Класс: ${it.className}` : tch?.full_name}
                              </div>
                              {rm && (
                                <div className="text-[11px] opacity-55 mt-0.5">каб. {rm.name}</div>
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

            {/* Недельный вид по закреплённой вкладке */}
            {currentPin && periodMode === 'week' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {WEEK_DAYS.map((dow) => (
                  <div
                    key={dow}
                    className="border rounded-2xl p-4 space-y-2.5"
                    style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
                  >
                    <div className="font-bold text-sm">{DAY_NAMES[dow]}</div>
                    <div className="space-y-1.5">
                      {SLOTS.map((slot) => {
                        const items = getDayItemsForPin(currentPin, dow, slot, false)
                        if (items.length === 0) return null
                        return items.map((it, idx) => {
                          const sub = subjects.find((s) => s.id === it.card?.subject_id)
                          const tch = teachers.find((t) => t.id === (it.entry?.override_teacher_id || it.card?.teacher_id))
                          const rm = rooms.find((r) => r.id === (it.entry?.override_room_id || it.card?.room_id))
                          const matched = evaluateFilterChain(filters, {
                            teacherId: it.entry?.override_teacher_id || it.card?.teacher_id,
                            roomId: it.entry?.override_room_id || it.card?.room_id,
                            subjectId: it.card?.subject_id,
                            classIds: it.card?.class_ids || [],
                          })
                          if (hasFilters && hideUnmatched && !matched) return null
                          return (
                            <div
                              key={`${slot}_${idx}`}
                              className={`p-2 rounded-xl bg-black/20 flex items-center justify-between gap-2 ${
                                hasFilters ? (matched ? 'ring-2 ring-amber-400' : 'opacity-25 grayscale') : ''
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold opacity-60 w-4">{slot}.</span>
                                <span className="text-sm font-semibold truncate">{sub?.name}</span>
                              </div>
                              <div className="text-right min-w-0">
                                <div className="text-[11px] opacity-75 truncate">
                                  {currentPin.type === 'teacher' ? it.className : tch?.full_name}
                                </div>
                                {rm && <div className="text-[10px] opacity-55">каб. {rm.name}</div>}
                              </div>
                            </div>
                          )
                        })
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Вся школа */}
            {activeTab === 'all' && (
              <div
                className="border p-4 rounded-2xl overflow-x-auto space-y-3"
                style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
              >
                {periodMode === 'week' && (
                  <div className="flex flex-wrap gap-1.5">
                    {WEEK_DAYS.map((d) => (
                      <button
                        key={d}
                        onClick={() => setWeekSchoolDay(d)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold transition"
                        style={{
                          backgroundColor: weekSchoolDay === d ? theme.accent : 'rgba(0,0,0,0.25)',
                          color: weekSchoolDay === d ? '#ffffff' : theme.text,
                        }}
                      >
                        {DAY_NAMES[d]}
                      </button>
                    ))}
                  </div>
                )}
                {schoolGridTable}
              </div>
            )}

            {/* Модалка закрепления */}
            {showPinModal && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                {/* ПРАВКА 3: прокрутка модалки «Закрепить вкладку» на телефоне */}
                <div
                  className="border rounded-2xl max-w-md w-full max-h-[85vh] overflow-y-auto p-5 shadow-2xl"
                  style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="font-bold">📌 Закрепить вкладку</div>
                    <button onClick={() => setShowPinModal(false)} className="opacity-60 hover:opacity-100">
                      ✕
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold opacity-70">Классы:</div>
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

                  <div className="space-y-2 mt-4">
                    <div className="text-xs font-semibold opacity-70">Учителя:</div>
                    <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto">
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
            )}
          </div>
        </AppShell>
      </div>
    </div>
  )
}