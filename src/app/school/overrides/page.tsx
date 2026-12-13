'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import AppShell from '@/components/AppShell'
import { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

const SLOTS = Array.from({ length: 8 }, (_, i) => i + 1)

export default function OverridesPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEMES.dark.config)
  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [targetDate, setTargetDate] = useState<string>('')

  const [classes, setClasses] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [bellTemplates, setBellTemplates] = useState<any[]>([])

  const [baseEntries, setBaseEntries] = useState<any[]>([])
  const [cards, setCards] = useState<any[]>([])
  const [overrides, setOverrides] = useState<any[]>([])
  const [dateBellOverride, setDateBellOverride] = useState<string>('')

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

  function getDayOfWeek(dateStr: string) {
    const d = new Date(dateStr + 'T12:00:00')
    const day = d.getDay()
    return day === 0 ? 7 : day
  }

  async function loadDateData(sid: string, dateStr: string) {
    if (!dateStr) return
    const dayOfWeek = getDayOfWeek(dateStr)

    const { data: pubTpl } = await supabase
      .from('schedule_templates')
      .select('id')
      .eq('school_id', sid)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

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
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      const initialDate = tomorrow.toISOString().split('T')[0]
      setTargetDate(initialDate)

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id || !prof.roles?.includes('scheduler')) return router.push('/schedule')

      setProfile(prof)
      if (prof.theme_config?.bg) {
        setTheme({ ...DEFAULT_THEMES.dark.config, ...prof.theme_config })
      }
      const { data: sch } = await supabase.from('schools').select('*').eq('id', prof.school_id).single()
      setSchool(sch)
      setSchoolId(prof.school_id)
      await loadDateData(prof.school_id, initialDate)
      setLoading(false)
    }
    init()
  }, [])

  async function handleDateChange(newDate: string) {
    setTargetDate(newDate)
    if (schoolId) await loadDateData(schoolId, newDate)
  }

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
    if (!confirm('Вернуть урок по основному расписанию?')) return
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
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: theme.bg, color: theme.text }}>
        Загрузка замен...
      </div>
    )
  }

  const overridesTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        React.createElement('th', { className: 'p-2 border border-slate-500/25 bg-black/20 w-12 opacity-70' }, '№'),
        classes.map((c) =>
          React.createElement('th', { key: c.id, className: 'p-2 border border-slate-500/25 bg-black/20 font-medium min-w-[120px]' }, c.name)
        ),
        React.createElement('th', { className: 'p-2 border border-slate-500/25 bg-black/20 text-amber-300 font-medium min-w-[140px]' }, '🚪 Свободные кабинеты')
      )
    ),
    React.createElement(
      'tbody',
      null,
      SLOTS.map((slot) => {
        const freeRooms = getFreeRoomsForSlot(slot)
        return React.createElement(
          'tr',
          { key: slot },
          React.createElement('td', { className: 'p-2 border border-slate-500/25 bg-black/10 opacity-60 font-medium text-center' }, slot),
          classes.map((cls) => {
            const ovr = overrides.find((o) => o.class_id === cls.id && o.slot_number === slot)
            const slotEntries = baseEntries.filter((e) => {
              const c = cards.find((x) => x.id === e.card_id)
              return e.slot_number === slot && c?.class_ids.includes(cls.id)
            })
            const firstBaseCard = slotEntries.length ? cards.find((x) => x.id === slotEntries[0].card_id) : undefined
            const baseSubject = subjects.find((s) => s.id === firstBaseCard?.subject_id)
            const baseTeacher = teachers.find((t) => t.id === firstBaseCard?.teacher_id)
            const overrideSubject = subjects.find((s) => s.id === ovr?.subject_id)
            const overrideTeacher = teachers.find((t) => t.id === ovr?.teacher_id)

            let cellContent: React.ReactNode = React.createElement('div', { className: 'h-full flex items-center justify-center opacity-25' }, '+')
            if (ovr) {
              cellContent =
                ovr.action === 'cancel'
                  ? React.createElement('div', { className: 'h-full flex flex-col items-center justify-center text-rose-400 font-semibold' }, '🚫 Отменён')
                  : React.createElement(
                      'div',
                      { className: 'h-full flex flex-col justify-center' },
                      React.createElement('div', { className: 'font-semibold truncate', style: { color: theme.accent } }, overrideSubject?.name || '—'),
                      React.createElement('div', { className: 'opacity-70 text-[10px] truncate' }, overrideTeacher?.full_name || '—'),
                      React.createElement('div', { className: 'text-amber-300 text-[10px] mt-0.5' }, '✏️ Замена')
                    )
            } else if (slotEntries.length > 0) {
              cellContent = React.createElement(
                'div',
                { className: 'h-full flex flex-col justify-center' },
                React.createElement('div', { className: 'font-semibold truncate' }, baseSubject?.name || '—'),
                React.createElement('div', { className: 'opacity-60 text-[10px] truncate' }, baseTeacher?.full_name || '—')
              )
            }
            return React.createElement(
              'td',
              {
                key: `${cls.id}_${slot}`,
                onClick: () => openEditModal(cls.id, slot, firstBaseCard, ovr),
                className: 'p-1.5 border border-slate-500/25 align-top h-20 cursor-pointer hover:bg-black/25 transition',
              },
              cellContent
            )
          }),
          React.createElement(
            'td',
            { className: 'p-1.5 border border-slate-500/25 align-top h-20' },
            React.createElement(
              'div',
              { className: 'flex flex-wrap gap-1' },
              freeRooms.length === 0
                ? React.createElement('span', { className: 'opacity-40 text-[10px]' }, '—')
                : freeRooms.map((r) =>
                    React.createElement(
                      'span',
                      { key: r.id, className: 'px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px]' },
                      r.name
                    )
                  )
            )
          )
        )
      })
    )
  )

  return (
    <AppShell profile={profile} school={school} theme={theme}>
      <div className="space-y-4">
        {/* Единый переключатель раздела «Сетка и замены» */}
        <div className="flex p-0.5 rounded-xl bg-black/30 border border-slate-700 w-max">
          <Link
            href="/schedule"
            className="px-3.5 py-1.5 rounded-lg font-semibold opacity-70 hover:opacity-100"
          >
            🏗️ Основная сетка (Конструктор)
          </Link>
          <div
            className="px-3.5 py-1.5 rounded-lg font-semibold text-white"
            style={{ backgroundColor: theme.accent }}
          >
            🔄 Замены на дату
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold">Замены на выбранную дату</h1>
          <button
            onClick={publishOverrides}
            className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-90 transition"
            style={{ backgroundColor: theme.accent }}
          >
            {publishedToast ? '✓ Замены опубликованы!' : '🚀 Опубликовать замены'}
          </button>
        </div>

        {/* Выбор даты и временных звонков */}
        <div
          className="flex flex-wrap items-center gap-3 border p-3.5 rounded-2xl text-xs"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <label className="flex items-center gap-2">
            📅 Дата замен:
            <input
              type="date"
              value={targetDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-transparent font-semibold focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2">
            🔔 Звонки:
            <select
              value={dateBellOverride}
              onChange={(e) => handleDateBellChange(e.target.value)}
              className="bg-transparent font-medium focus:outline-none"
            >
              <option value="" className="bg-slate-900">По основному графику</option>
              {bellTemplates.map((b) => (
                <option key={b.id} value={b.id} className="bg-slate-900">
                  Временные: {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          className="border p-4 rounded-2xl overflow-x-auto"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          {overridesTable}
        </div>

        {editingCell && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <form
              onSubmit={saveOverride}
              className="border rounded-2xl max-w-md w-full p-5 shadow-2xl text-xs space-y-3"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm">
                  Замена: {classes.find((c) => c.id === editingCell.classId)?.name} • {editingCell.slot} урок ({targetDate})
                </div>
                <button type="button" onClick={() => setEditingCell(null)} className="opacity-60 hover:opacity-100">
                  ✕
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, action: 'replace' })}
                  className={`flex-1 py-2 rounded-xl font-semibold border ${
                    editForm.action === 'replace'
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-black/25 border-slate-700 opacity-70'
                  }`}
                >
                  Заменить / Поставить урок
                </button>
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, action: 'cancel' })}
                  className={`flex-1 py-2 rounded-xl font-semibold border ${
                    editForm.action === 'cancel'
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-black/25 border-slate-700 opacity-70'
                  }`}
                >
                  Отменить урок
                </button>
              </div>

              {editForm.action === 'replace' && (
                <div className="space-y-2">
                  <div>
                    <div className="opacity-70 mb-1">Предмет</div>
                    <select
                      value={editForm.subject_id}
                      onChange={(e) => setEditForm({ ...editForm, subject_id: e.target.value })}
                      className="w-full px-3 py-2 bg-black/25 border border-slate-500/25 rounded-xl text-sm"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id} className="bg-slate-900">
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="opacity-70 mb-1">Учитель</div>
                    <select
                      value={editForm.teacher_id}
                      onChange={(e) => setEditForm({ ...editForm, teacher_id: e.target.value })}
                      className="w-full px-3 py-2 bg-black/25 border border-slate-500/25 rounded-xl text-sm"
                    >
                      <option value="" className="bg-slate-900">Без учителя</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id} className="bg-slate-900">
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="opacity-70 mb-1">Кабинет</div>
                    <select
                      value={editForm.room_id}
                      onChange={(e) => setEditForm({ ...editForm, room_id: e.target.value })}
                      className="w-full px-3 py-2 bg-black/25 border border-slate-500/25 rounded-xl text-sm"
                    >
                      <option value="" className="bg-slate-900">Без кабинета</option>
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id} className="bg-slate-900">
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {editingCell.existingOverride && (
                <button
                  type="button"
                  onClick={() => resetOverride(editingCell.existingOverride.id)}
                  className="mt-3 px-3 py-2 bg-black/30 hover:bg-black/40 rounded-xl opacity-85"
                >
                  ↩️ Вернуть по шаблону
                </button>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="flex-1 py-2 bg-black/30 hover:bg-black/40 rounded-xl font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-white rounded-xl font-semibold"
                  style={{ backgroundColor: theme.accent }}
                >
                  Сохранить замену
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  )
}