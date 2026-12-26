'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AppShell from '@/components/AppShell'
import { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

const DAYS_WEEK = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const SLOTS = Array.from({ length: 8 }, (_, i) => i + 1)

type BellRow = {
  number?: number
  type?: string
  title: string
  start: string
  end: string
  duration: number
}

export default function SchoolManagePage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEMES.dark.config)
  const [activeTab, setActiveTab] = useState<'classes' | 'subjects' | 'rooms' | 'teachers' | 'bells'>('classes')
  const [loading, setLoading] = useState(true)

  // Данные справочников
  const [classes, setClasses] = useState<any[]>([])
  const [splits, setSplits] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [bellTemplates, setBellTemplates] = useState<any[]>([])

  // Редактирование строк в таблицах
  const [editingRow, setEditingRow] = useState<{ tab: string; id: string } | null>(null)
  const [editDraft, setEditDraft] = useState<any>({})

  // Вкладка 1: Классы и сплиты
  const [newClassName, setNewClassName] = useState('')
  const [newClassStudents, setNewClassStudents] = useState(25)
  const [newClassSplitName, setNewClassSplitName] = useState('')
  const [newClassSplitCount, setNewClassSplitCount] = useState(0)
  const [inlineSplitName, setInlineSplitName] = useState('')
  const [inlineSplitCount, setInlineSplitCount] = useState(2)

  // Вкладка 2: Предметы
  const [newSubjectName, setNewSubjectName] = useState('')
  const [newSubjectScore, setNewSubjectScore] = useState(7)

  // Вкладка 3: Кабинеты и общий справочник хэштегов
  const [availableTags, setAvailableTags] = useState<string[]>([])
  const [selectedNewTags, setSelectedNewTags] = useState<string[]>([])
  const [showTagManager, setShowTagManager] = useState(false)
  const [newTagInput, setNewTagInput] = useState('')
  const [newRoomName, setNewRoomName] = useState('')
  const [newRoomCapacity, setNewRoomCapacity] = useState(30)

  // Вкладка 4: Учителя и защита сетки доступности
  const [newTeacherName, setNewTeacherName] = useState('')
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('')
  const [isGridEditing, setIsGridEditing] = useState(false)
  const [availabilityDraft, setAvailabilityDraft] = useState<Record<string, boolean>>({})

  // Вкладка 5: Звонки и смены
  const [selectedBellTplId, setSelectedBellTplId] = useState<string>('')
  const [bellRowsDraft, setBellRowsDraft] = useState<BellRow[]>([])
  const [bellTplNameDraft, setBellTplNameDraft] = useState('')

  function parseTimeStr(str: string) {
    const m = String(str || '').match(/^(\d{1,2}):(\d{2})$/)
    if (!m) return null
    const hh = Number(m[1])
    const mm = Number(m[2])
    if (hh > 23 || mm > 59) return null
    return hh * 60 + mm
  }

  function minsToTime(m: number) {
    const safe = Math.max(0, Math.min(23 * 60 + 59, m))
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
  }

  function syncBellEditor(tpl: any) {
    if (!tpl) return
    setSelectedBellTplId(tpl.id)
    setBellTplNameDraft(tpl.name || '')
    const rawSlots = Array.isArray(tpl.slots) ? tpl.slots : []
    const mapped: BellRow[] = rawSlots.map((s: any, idx: number) => {
      const st = s.start || '08:30'
      const en = s.end || '09:15'
      const sM = parseTimeStr(st) ?? 510
      const eM = parseTimeStr(en) ?? 555
      return {
        number: s.number || idx + 1,
        type: s.type || 'lesson',
        title: s.title || `${s.number || idx + 1}-й урок`,
        start: st,
        end: en,
        duration: Math.max(1, eM - sM),
      }
    })
    setBellRowsDraft(mapped)
  }

  async function loadAll(sid: string) {
    const [schRes, clsRes, splRes, rmRes, subRes, tchRes, bellRes] = await Promise.all([
      supabase.from('schools').select('*').eq('id', sid).single(),
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_splits').select('*, class_subgroups(*)').eq('school_id', sid),
      supabase.from('rooms').select('*').eq('school_id', sid).order('name'),
      supabase.from('subjects').select('*').eq('school_id', sid).order('name'),
      supabase.from('teachers').select('*').eq('school_id', sid).order('full_name'),
      supabase.from('bell_templates').select('*').eq('school_id', sid),
    ])

    const schData = schRes.data
    setSchool(schData)
    setAvailableTags(
      Array.isArray(schData?.room_tags) && schData.room_tags.length > 0
        ? schData.room_tags
        : ['#Электронная_Доска', '#Меловая_Доска', '#Маркерная_Доска', '#Проектор', '#Компьютеры']
    )

    setClasses(clsRes.data || [])
    setSplits(splRes.data || [])
    setRooms(rmRes.data || [])
    setSubjects(subRes.data || [])

    const tchList = tchRes.data || []
    setTeachers(tchList)
    if (tchList.length > 0 && !selectedTeacherId) {
      setSelectedTeacherId(tchList[0].id)
    }

    const bList = bellRes.data || []
    setBellTemplates(bList)
    if (bList.length > 0) {
      const currentTpl = bList.find((b) => b.id === selectedBellTplId) || bList[0]
      syncBellEditor(currentTpl)
    }
  }

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id || !prof.roles?.includes('scheduler')) return router.push('/schedule')

      setProfile(prof)
      if (prof.theme_config?.bg) {
        setTheme({ ...DEFAULT_THEMES.dark.config, ...prof.theme_config })
      }
      setSchoolId(prof.school_id)
      await loadAll(prof.school_id)
      setLoading(false)
    }
    init()
  }, [])

  function handleTabSwitch(nextTab: 'classes' | 'subjects' | 'rooms' | 'teachers' | 'bells') {
    if (isGridEditing) {
      if (confirm('У вас есть несохранённые изменения в сетке доступности учителя. Сохранить перед переходом?')) {
        saveTeacherAvailability()
      } else {
        setIsGridEditing(false)
      }
    }
    setEditingRow(null)
    setActiveTab(nextTab)
  }

  // --- КЛАССЫ И СПЛИТЫ ---
  async function createSplitForClass(classId: string, name: string, partsCount: number) {
    if (!schoolId || partsCount < 2) return
    const { data: createdSplit } = await supabase
      .from('class_splits')
      .insert({
        school_id: schoolId,
        class_id: classId,
        name: name.trim() || 'Подгруппы',
        total_parts: partsCount,
      })
      .select()
      .single()

    if (createdSplit) {
      const subRows = Array.from({ length: partsCount }, (_, idx) => ({
        split_id: createdSplit.id,
        name: `Группа ${idx + 1}`,
        part_index: idx + 1,
      }))
      await supabase.from('class_subgroups').insert(subRows)
    }
  }

  async function handleAddClass(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newClassName.trim()) return
    const { data: createdCls } = await supabase
      .from('classes')
      .insert({
        school_id: schoolId,
        name: newClassName.trim(),
        student_count: Math.max(1, Number(newClassStudents) || 25),
      })
      .select()
      .single()

    if (createdCls && newClassSplitCount >= 2) {
      await createSplitForClass(createdCls.id, newClassSplitName, newClassSplitCount)
    }

    setNewClassName('')
    setNewClassSplitName('')
    setNewClassSplitCount(0)
    await loadAll(schoolId)
  }

  async function handleSaveClassEdit(classId: string) {
    if (!schoolId) return
    if (!confirm('Сохранить изменения класса?')) return
    await supabase
      .from('classes')
      .update({
        name: editDraft.name.trim(),
        student_count: Math.max(1, Number(editDraft.student_count) || 25),
      })
      .eq('id', classId)
    setEditingRow(null)
    await loadAll(schoolId)
  }

  // --- ПРЕДМЕТЫ ---
  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newSubjectName.trim()) return
    await supabase.from('subjects').insert({
      school_id: schoolId,
      name: newSubjectName.trim(),
      difficulty_score: newSubjectScore,
    })
    setNewSubjectName('')
    await loadAll(schoolId)
  }

  async function handleSaveSubjectEdit(subId: string) {
    if (!schoolId) return
    if (!confirm('Сохранить изменения предмета?')) return
    await supabase
      .from('subjects')
      .update({
        name: editDraft.name.trim(),
        difficulty_score: Number(editDraft.difficulty_score) || 7,
      })
      .eq('id', subId)
    setEditingRow(null)
    await loadAll(schoolId)
  }

  // --- КАБИНЕТЫ И ОБЩИЙ БАНК ХЭШТЕГОВ ---
  async function syncSchoolTags(nextTags: string[]) {
    if (!schoolId) return
    setAvailableTags(nextTags)
    await supabase.from('schools').update({ room_tags: nextTags }).eq('id', schoolId)
  }

  async function handleAddTagToBank() {
    let clean = newTagInput.trim().slice(0, 25)
    if (!clean) return
    if (!clean.startsWith('#')) clean = '#' + clean
    if (!availableTags.includes(clean)) {
      await syncSchoolTags([...availableTags, clean])
    }
    if (!selectedNewTags.includes(clean)) {
      setSelectedNewTags([...selectedNewTags, clean])
    }
    setNewTagInput('')
  }

  async function handleRenameTagGlobally(oldTag: string) {
    if (!schoolId) return
    const nextRaw = prompt('Новое название хэштега (до 25 символов):', oldTag)
    if (!nextRaw || !nextRaw.trim()) return
    let clean = nextRaw.trim().slice(0, 25)
    if (!clean.startsWith('#')) clean = '#' + clean
    const nextBank = availableTags.map((t) => (t === oldTag ? clean : t))
    await syncSchoolTags(nextBank)
    // Обновляем хэштег во всех кабинетах, где он был выбран
    for (const r of rooms) {
      if (Array.isArray(r.tags) && r.tags.includes(oldTag)) {
        const updatedTags = r.tags.map((t: string) => (t === oldTag ? clean : t))
        await supabase.from('rooms').update({ tags: updatedTags }).eq('id', r.id)
      }
    }
    await loadAll(schoolId)
  }

  async function handleDeleteTagGlobally(tagToRemove: string) {
    if (!schoolId) return
    if (!confirm(`Удалить хэштег ${tagToRemove} из справочника и всех кабинетов?`)) return
    await syncSchoolTags(availableTags.filter((t) => t !== tagToRemove))
    for (const r of rooms) {
      if (Array.isArray(r.tags) && r.tags.includes(tagToRemove)) {
        await supabase
          .from('rooms')
          .update({ tags: r.tags.filter((t: string) => t !== tagToRemove) })
          .eq('id', r.id)
      }
    }
    await loadAll(schoolId)
  }

  async function handleAddRoom(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newRoomName.trim()) return
    await supabase.from('rooms').insert({
      school_id: schoolId,
      name: newRoomName.trim(),
      capacity: Math.max(1, Number(newRoomCapacity) || 30),
      tags: selectedNewTags,
    })
    setNewRoomName('')
    await loadAll(schoolId)
  }

  async function handleSaveRoomEdit(roomId: string) {
    if (!schoolId) return
    if (!confirm('Сохранить изменения кабинета?')) return
    await supabase
      .from('rooms')
      .update({
        name: editDraft.name.trim(),
        capacity: Math.max(1, Number(editDraft.capacity) || 30),
        tags: editDraft.tags || [],
      })
      .eq('id', roomId)
    setEditingRow(null)
    await loadAll(schoolId)
  }

  // --- УЧИТЕЛЯ И СЕТКА ДОСТУПНОСТИ ---
  function generatePinCode(): string {
    return String(Math.floor(100000 + Math.random() * 900000))
  }

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Фолбэк для окружений без Clipboard API
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newTeacherName.trim()) return
    const pinCode = generatePinCode()
    const { data: created, error } = await supabase
      .from('teachers')
      .insert({
        school_id: schoolId,
        full_name: newTeacherName.trim(),
        availability: {},
        pin_code: pinCode,
      })
      .select()
      .single()

    if (error) {
      alert(`Ошибка БД (teachers): ${error.message}`)
      return
    }
    setNewTeacherName('')
    await loadAll(schoolId)
    if (created) {
      setSelectedTeacherId(created.id)
      alert(`Учитель добавлен! PIN-код для регистрации: ${created.pin_code ?? pinCode}`)
    }
  }

  async function handleRenameTeacher(t: any) {
    if (!schoolId) return
    const next = prompt('Изменить ФИО учителя:', t.full_name)
    if (!next || !next.trim()) return
    await supabase.from('teachers').update({ full_name: next.trim() }).eq('id', t.id)
    await loadAll(schoolId)
  }

  function handleSelectTeacher(nextId: string) {
    if (isGridEditing) {
      if (confirm('Сохранить изменения в сетке текущего учителя перед переходом?')) {
        saveTeacherAvailability()
      } else {
        setIsGridEditing(false)
      }
    }
    setSelectedTeacherId(nextId)
  }

  async function saveTeacherAvailability() {
    if (!schoolId || !selectedTeacherId) return
    await supabase.from('teachers').update({ availability: availabilityDraft }).eq('id', selectedTeacherId)
    setIsGridEditing(false)
    await loadAll(schoolId)
  }

  // --- ЗВОНКИ И СМЕНЫ ---
  function updateBellRow(idx: number, field: keyof BellRow, rawVal: any) {
    const rows = bellRowsDraft.map((r) => ({ ...r }))
    const row = rows[idx]
    if (!row) return

    if (field === 'title') {
      row.title = rawVal
      setBellRowsDraft(rows)
      return
    }

    if (field === 'duration') {
      const dur = Math.max(1, Number(rawVal) || 1)
      row.duration = dur
      row.end = minsToTime((parseTimeStr(row.start) ?? 510) + dur)
    } else if (field === 'start') {
      const newStart = parseTimeStr(rawVal)
      if (newStart === null) {
        alert('Введите время в формате ЧЧ:ММ (например, 08:30)')
        return
      }
      if (idx > 0) {
        const prevStart = parseTimeStr(rows[idx - 1].start) ?? 0
        if (newStart <= prevStart) {
          alert('Начало не может быть раньше начала предыдущей строки!')
          return
        }
        rows[idx - 1].end = minsToTime(newStart)
        rows[idx - 1].duration = newStart - prevStart
      }
      row.start = minsToTime(newStart)
      row.end = minsToTime(newStart + row.duration)
    } else if (field === 'end') {
      const sMins = parseTimeStr(row.start) ?? 510
      const eMins = parseTimeStr(rawVal)
      if (eMins === null || eMins <= sMins) {
        alert('Время окончания должно быть позже времени начала (формат ЧЧ:ММ)!')
        return
      }
      row.end = minsToTime(eMins)
      row.duration = eMins - sMins
    }

    for (let i = idx + 1; i < rows.length; i++) {
      const prevEnd = parseTimeStr(rows[i - 1].end) ?? 510
      rows[i].start = minsToTime(prevEnd)
      rows[i].end = minsToTime(prevEnd + rows[i].duration)
    }
    setBellRowsDraft(rows)
  }

  async function handleSaveBellTemplate() {
    if (!schoolId || !selectedBellTplId) return
    if (!confirm('Сохранить изменения в шаблоне звонков?')) return
    let lessonCounter = 0
    const serializedSlots = bellRowsDraft.map((r) => {
      const isLesson = /урок/i.test(r.title)
      if (isLesson) lessonCounter++
      return {
        type: isLesson ? 'lesson' : 'break',
        number: isLesson ? lessonCounter : undefined,
        title: r.title,
        start: r.start,
        end: r.end,
      }
    })
    await supabase
      .from('bell_templates')
      .update({ name: bellTplNameDraft.trim() || 'Шаблон звонков', slots: serializedSlots })
      .eq('id', selectedBellTplId)
    await loadAll(schoolId)
    alert('Шаблон звонков сохранён!')
  }

  async function handleCreateBellTemplate() {
    if (!schoolId) return
    const { data: created, error } = await supabase
      .from('bell_templates')
      .insert({
        school_id: schoolId,
        name: `Новый шаблон (${bellTemplates.length + 1})`,
        slots: [{ type: 'lesson', number: 1, title: '1-й урок', start: '08:30', end: '09:15' }],
      })
      .select()
      .single()

    if (error) {
      alert(`Ошибка БД (bell_templates): ${error.message}`)
      return
    }
    await loadAll(schoolId)
    if (created) syncBellEditor(created)
  }

  async function deleteEntity(table: string, id: string, label: string) {
    if (!schoolId) return
    if (!confirm(`Удалить «${label}»? Это действие нельзя отменить.`)) return
    await supabase.from(table).delete().eq('id', id)
    await loadAll(schoolId)
  }

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        Загрузка базы школы...
      </div>
    )
  }

  const tabsList: Array<{ id: 'classes' | 'subjects' | 'rooms' | 'teachers' | 'bells'; label: string }> = [
    { id: 'classes', label: 'Классы и подгруппы' },
    { id: 'subjects', label: 'Предметы' },
    { id: 'rooms', label: 'Кабинеты' },
    { id: 'teachers', label: 'Учителя и окна' },
    { id: 'bells', label: 'Звонки и смены' },
  ]

  // 1. ТАБЛИЦА КЛАССОВ И ПОДГРУПП
  const classesTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['Класс', 'Учеников', 'Деление на подгруппы (2, 3 или более групп)', 'Действия'].map((col) =>
          React.createElement('th', { key: col, className: 'p-2.5 border border-slate-500/20 bg-black/25 text-left' }, col)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      classes.map((c) => {
        const isEdit = editingRow?.tab === 'classes' && editingRow?.id === c.id
        const classSplits = splits.filter((s) => s.class_id === c.id)

        const splitsNode =
          classSplits.length === 0
            ? React.createElement('span', { className: 'opacity-50' }, 'Весь класс целиком')
            : classSplits.map((sp) =>
                React.createElement(
                  'div',
                  {
                    key: sp.id,
                    className: 'flex items-center justify-between gap-2 bg-black/20 px-2.5 py-1 rounded-lg mb-1',
                  },
                  React.createElement(
                    'span',
                    null,
                    `${sp.name} (1/${sp.total_parts}): ${sp.class_subgroups?.map((g: any) => g.name).join(', ') || ''}`
                  ),
                  isEdit
                    ? React.createElement(
                        'button',
                        {
                          type: 'button',
                          onClick: () => deleteEntity('class_splits', sp.id, sp.name),
                          className: 'text-rose-400 hover:underline text-[10px]',
                        },
                        '✕'
                      )
                    : null
                )
              )

        if (isEdit) {
          return React.createElement(
            'tr',
            { key: c.id, className: 'bg-indigo-500/10 align-top' },
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                value: editDraft.name || '',
                onChange: (e: any) => setEditDraft({ ...editDraft, name: e.target.value }),
                className: 'w-20 p-1.5 rounded bg-black/40 border border-slate-500/30 font-bold',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                type: 'number',
                value: editDraft.student_count ?? 25,
                onChange: (e: any) => setEditDraft({ ...editDraft, student_count: e.target.value }),
                className: 'w-20 p-1.5 rounded bg-black/40 border border-slate-500/30',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              splitsNode,
              React.createElement(
                'div',
                { className: 'flex flex-wrap gap-1.5 pt-2 mt-2 border-t border-slate-500/20' },
                React.createElement('input', {
                  placeholder: 'Предмет (Профили)',
                  value: inlineSplitName,
                  onChange: (e: any) => setInlineSplitName(e.target.value),
                  className: 'p-1.5 rounded bg-black/40 border border-slate-500/30 w-36',
                }),
                React.createElement(
                  'select',
                  {
                    value: inlineSplitCount,
                    onChange: (e: any) => setInlineSplitCount(Number(e.target.value)),
                    className: 'p-1.5 rounded bg-black/40 border border-slate-500/30',
                  },
                  [2, 3, 4, 5].map((n) =>
                    React.createElement('option', { key: n, value: n, className: 'bg-slate-900' }, `${n} группы`)
                  )
                ),
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: async () => {
                      await createSplitForClass(c.id, inlineSplitName, inlineSplitCount)
                      setInlineSplitName('')
                      if (schoolId) await loadAll(schoolId)
                    },
                    className: 'px-2.5 py-1 rounded text-white font-semibold',
                    style: { backgroundColor: theme.accent },
                  },
                  '+ Добавить сплит'
                )
              )
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20 space-x-2 w-40' },
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => handleSaveClassEdit(c.id),
                  className: 'text-emerald-400 font-bold hover:underline',
                },
                'Сохранить'
              ),
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => setEditingRow(null),
                  className: 'opacity-60 hover:underline',
                },
                'Отмена'
              )
            )
          )
        }

        return React.createElement(
          'tr',
          { key: c.id, className: 'hover:bg-black/15 align-top' },
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20 font-bold' }, c.name),
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, `${c.student_count ?? 25} чел.`),
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, splitsNode),
          React.createElement(
            'td',
            { className: 'p-2.5 border border-slate-500/20 space-x-2 w-40' },
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  setEditingRow({ tab: 'classes', id: c.id })
                  setEditDraft({ name: c.name, student_count: c.student_count ?? 25 })
                },
                className: 'text-indigo-400 hover:underline',
              },
              '✏️ Изменить'
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => deleteEntity('classes', c.id, `класс ${c.name}`),
                className: 'text-rose-400 hover:underline',
              },
              'Удалить'
            )
          )
        )
      })
    )
  )

  // 2. ТАБЛИЦА ПРЕДМЕТОВ
  const subjectsTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['Предмет', 'Балл трудности (СанПиН)', 'Действия'].map((col) =>
          React.createElement('th', { key: col, className: 'p-2.5 border border-slate-500/20 bg-black/25 text-left' }, col)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      subjects.map((sub) => {
        const isEdit = editingRow?.tab === 'subjects' && editingRow?.id === sub.id
        if (isEdit) {
          return React.createElement(
            'tr',
            { key: sub.id, className: 'bg-indigo-500/10' },
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                value: editDraft.name || '',
                onChange: (e: any) => setEditDraft({ ...editDraft, name: e.target.value }),
                className: 'w-full p-1.5 rounded bg-black/40 border border-slate-500/30 font-bold',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                type: 'number',
                min: 1,
                max: 13,
                value: editDraft.difficulty_score ?? 7,
                onChange: (e: any) => setEditDraft({ ...editDraft, difficulty_score: e.target.value }),
                className: 'w-20 p-1.5 rounded bg-black/40 border border-slate-500/30',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20 space-x-2 w-40' },
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => handleSaveSubjectEdit(sub.id),
                  className: 'text-emerald-400 font-bold hover:underline',
                },
                'Сохранить'
              ),
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => setEditingRow(null),
                  className: 'opacity-60 hover:underline',
                },
                'Отмена'
              )
            )
          )
        }
        return React.createElement(
          'tr',
          { key: sub.id, className: 'hover:bg-black/15' },
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20 font-semibold' }, sub.name),
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, `${sub.difficulty_score} баллов`),
          React.createElement(
            'td',
            { className: 'p-2.5 border border-slate-500/20 space-x-2 w-40' },
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  setEditingRow({ tab: 'subjects', id: sub.id })
                  setEditDraft({ name: sub.name, difficulty_score: sub.difficulty_score })
                },
                className: 'text-indigo-400 hover:underline',
              },
              '✏️ Изменить'
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => deleteEntity('subjects', sub.id, sub.name),
                className: 'text-rose-400 hover:underline',
              },
              'Удалить'
            )
          )
        )
      })
    )
  )

  // 3. ТАБЛИЦА КАБИНЕТОВ
  const roomsTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['Кабинет', 'Вместимость', 'Оснащение (хэштеги)', 'Действия'].map((col) =>
          React.createElement('th', { key: col, className: 'p-2.5 border border-slate-500/20 bg-black/25 text-left' }, col)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      rooms.map((rm) => {
        const isEdit = editingRow?.tab === 'rooms' && editingRow?.id === rm.id
        const rmTags: string[] = Array.isArray(rm.tags) ? rm.tags : []

        if (isEdit) {
          const draftTags: string[] = Array.isArray(editDraft.tags) ? editDraft.tags : []
          return React.createElement(
            'tr',
            { key: rm.id, className: 'bg-indigo-500/10 align-top' },
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                value: editDraft.name || '',
                onChange: (e: any) => setEditDraft({ ...editDraft, name: e.target.value }),
                className: 'w-24 p-1.5 rounded bg-black/40 border border-slate-500/30 font-bold',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement('input', {
                type: 'number',
                value: editDraft.capacity ?? 30,
                onChange: (e: any) => setEditDraft({ ...editDraft, capacity: e.target.value }),
                className: 'w-20 p-1.5 rounded bg-black/40 border border-slate-500/30',
              })
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20' },
              React.createElement(
                'div',
                { className: 'flex flex-wrap gap-1' },
                availableTags.map((tag) => {
                  const active = draftTags.includes(tag)
                  return React.createElement(
                    'button',
                    {
                      key: tag,
                      type: 'button',
                      onClick: () => {
                        const next = active ? draftTags.filter((x) => x !== tag) : [...draftTags, tag]
                        setEditDraft({ ...editDraft, tags: next })
                      },
                      className: `px-2 py-0.5 rounded text-[11px] border truncate max-w-[160px] ${
                        active ? 'text-white border-transparent font-semibold' : 'bg-black/30 border-slate-600 opacity-60'
                      }`,
                      style: active ? { backgroundColor: theme.accent } : undefined,
                    },
                    tag
                  )
                })
              )
            ),
            React.createElement(
              'td',
              { className: 'p-2 border border-slate-500/20 space-x-2 w-40' },
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => handleSaveRoomEdit(rm.id),
                  className: 'text-emerald-400 font-bold hover:underline',
                },
                'Сохранить'
              ),
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => setEditingRow(null),
                  className: 'opacity-60 hover:underline',
                },
                'Отмена'
              )
            )
          )
        }

        return React.createElement(
          'tr',
          { key: rm.id, className: 'hover:bg-black/15 align-top' },
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20 font-bold' }, `Каб. ${rm.name}`),
          React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, `${rm.capacity ?? 30} мест`),
          React.createElement(
            'td',
            { className: 'p-2.5 border border-slate-500/20' },
            rmTags.length === 0
              ? React.createElement('span', { className: 'opacity-45' }, '—')
              : React.createElement(
                  'div',
                  { className: 'flex flex-wrap gap-1' },
                  rmTags.map((t) =>
                    React.createElement(
                      'span',
                      {
                        key: t,
                        title: t,
                        className: 'px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[11px] truncate max-w-[160px]',
                      },
                      t
                    )
                  )
                )
          ),
          React.createElement(
            'td',
            { className: 'p-2.5 border border-slate-500/20 space-x-2 w-40' },
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  setEditingRow({ tab: 'rooms', id: rm.id })
                  setEditDraft({ name: rm.name, capacity: rm.capacity ?? 30, tags: rmTags })
                },
                className: 'text-indigo-400 hover:underline',
              },
              '✏️ Изменить'
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => deleteEntity('rooms', rm.id, `кабинет ${rm.name}`),
                className: 'text-rose-400 hover:underline',
              },
              'Удалить'
            )
          )
        )
      })
    )
  )

  // 4. СЕТКА ДОСТУПНОСТИ ВЫБРАННОГО УЧИТЕЛЯ
  const currentTeacher = teachers.find((t) => t.id === selectedTeacherId)
  const activeAvailMap = isGridEditing ? availabilityDraft : currentTeacher?.availability || {}

  const teacherAvailabilityTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        React.createElement('th', { className: 'p-2 border border-slate-500/20 bg-black/25 w-10' }, '№'),
        DAYS_WEEK.map((d) =>
          React.createElement('th', { key: d, className: 'p-2 border border-slate-500/20 bg-black/25' }, d)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      SLOTS.map((slot) =>
        React.createElement(
          'tr',
          { key: slot },
          React.createElement('td', { className: 'p-2 border border-slate-500/20 text-center font-bold opacity-60' }, slot),
          DAYS_WEEK.map((_, dIdx) => {
            const key = `${dIdx + 1}_${slot}`
            const closed = !!activeAvailMap[key]
            return React.createElement(
              'td',
              {
                key,
                onClick: () => {
                  if (!isGridEditing) return
                  setAvailabilityDraft({ ...availabilityDraft, [key]: !closed })
                },
                className: `p-2 border border-slate-500/20 text-center transition ${
                  isGridEditing ? 'cursor-pointer' : 'opacity-85'
                } ${closed ? 'bg-rose-500/20 text-rose-300 font-semibold' : 'bg-emerald-500/10 text-emerald-300'}`,
              },
              closed ? '✕ Недоступен' : '✓ Доступен'
            )
          })
        )
      )
    )
  )

  // 5. ТАБЛИЦА БЕСШОВНЫХ ЗВОНКОВ
  const bellsTable = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['Название (свободно редактируется)', 'Начало', 'Конец', 'Длительность', ''].map((col) =>
          React.createElement('th', { key: col, className: 'p-2 border border-slate-500/20 bg-black/25 text-left' }, col)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      bellRowsDraft.map((row, idx) =>
        React.createElement(
          'tr',
          { key: idx },
          React.createElement(
            'td',
            { className: 'p-2 border border-slate-500/20' },
            React.createElement('input', {
              type: 'text',
              value: row.title,
              onChange: (e: any) => updateBellRow(idx, 'title', e.target.value),
              className: 'w-full p-1.5 rounded bg-black/25 border border-slate-500/25 font-semibold',
            })
          ),
          React.createElement(
            'td',
            { className: 'p-2 border border-slate-500/20 w-24' },
            React.createElement('input', {
              type: 'text',
              maxLength: 5,
              value: row.start,
              onChange: (e: any) => {
                const next = [...bellRowsDraft]
                next[idx] = { ...next[idx], start: e.target.value }
                setBellRowsDraft(next)
              },
              onBlur: (e: any) => updateBellRow(idx, 'start', e.target.value),
              className: 'w-20 p-1.5 rounded bg-black/30 border border-slate-500/25 font-mono text-center',
            })
          ),
          React.createElement(
            'td',
            { className: 'p-2 border border-slate-500/20 w-24' },
            React.createElement('input', {
              type: 'text',
              maxLength: 5,
              value: row.end,
              onChange: (e: any) => {
                const next = [...bellRowsDraft]
                next[idx] = { ...next[idx], end: e.target.value }
                setBellRowsDraft(next)
              },
              onBlur: (e: any) => updateBellRow(idx, 'end', e.target.value),
              className: 'w-20 p-1.5 rounded bg-black/30 border border-slate-500/25 font-mono text-center',
            })
          ),
          React.createElement(
            'td',
            { className: 'p-2 border border-slate-500/20 w-28' },
            React.createElement('input', {
              type: 'number',
              min: 1,
              max: 180,
              value: row.duration,
              onChange: (e: any) => updateBellRow(idx, 'duration', e.target.value),
              className: 'w-16 p-1.5 rounded bg-black/30 border border-slate-500/25 font-bold text-center',
            }),
            ' мин'
          ),
          React.createElement(
            'td',
            { className: 'p-2 border border-slate-500/20 w-10 text-center' },
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  if (!confirm('Удалить строку из шаблона?')) return
                  setBellRowsDraft(bellRowsDraft.filter((_, i) => i !== idx))
                },
                className: 'text-rose-400 hover:underline',
              },
              '✕'
            )
          )
        )
      )
    )
  )

  return (
    <AppShell profile={profile} school={school} theme={theme}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold">База школы</h1>
          <p className="text-xs opacity-70 mt-1">
            Классы и подгруппы, предметы, кабинеты, учителя и шаблоны звонков
          </p>
        </div>

        {/* Подвкладки Базы школы */}
        <div className="flex flex-wrap gap-1.5 bg-black/25 p-1 rounded-xl border border-slate-500/20">
          {tabsList.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleTabSwitch(t.id)}
              className="px-3.5 py-1.5 rounded-lg font-semibold transition"
              style={{
                backgroundColor: activeTab === t.id ? theme.accent : 'transparent',
                color: activeTab === t.id ? '#ffffff' : theme.text,
                opacity: activeTab === t.id ? 1 : 0.75,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ВКЛАДКА 1: КЛАССЫ И ПОДГРУППЫ */}
        {activeTab === 'classes' && (
          <div
            className="border rounded-2xl p-4 space-y-4 text-xs max-w-5xl"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
          >
            <form onSubmit={handleAddClass} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Класс (например: 6В)"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <input
                type="number"
                min={1}
                max={60}
                placeholder="Учеников (25)"
                value={newClassStudents}
                onChange={(e) => setNewClassStudents(Number(e.target.value))}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <input
                placeholder="Сплит (необязательно)"
                value={newClassSplitName}
                onChange={(e) => setNewClassSplitName(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <select
                value={newClassSplitCount}
                onChange={(e) => setNewClassSplitCount(Number(e.target.value))}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              >
                <option value={0} className="bg-slate-900">Без деления</option>
                <option value={2} className="bg-slate-900">На 2 группы</option>
                <option value={3} className="bg-slate-900">На 3 группы</option>
                <option value={4} className="bg-slate-900">На 4 группы</option>
              </select>
              <button
                type="submit"
                className="py-2.5 px-4 rounded-xl text-white font-semibold"
                style={{ backgroundColor: theme.accent }}
              >
                + Добавить класс
              </button>
            </form>

            <div className="overflow-x-auto">{classesTable}</div>
          </div>
        )}

        {/* ВКЛАДКА 2: ПРЕДМЕТЫ */}
        {activeTab === 'subjects' && (
          <div
            className="border rounded-2xl p-4 space-y-4 text-xs max-w-3xl"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
          >
            <form onSubmit={handleAddSubject} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Название предмета"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <select
                value={newSubjectScore}
                onChange={(e) => setNewSubjectScore(Number(e.target.value))}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              >
                <option value={10} className="bg-slate-900">Высокая нагрузка (10 б.)</option>
                <option value={7} className="bg-slate-900">Средняя нагрузка (7 б.)</option>
                <option value={4} className="bg-slate-900">Лёгкий предмет (4 б.)</option>
              </select>
              <button
                type="submit"
                className="py-2.5 px-4 rounded-xl text-white font-semibold"
                style={{ backgroundColor: theme.accent }}
              >
                + Добавить предмет
              </button>
            </form>

            <div className="overflow-x-auto">{subjectsTable}</div>
          </div>
        )}

        {/* ВКЛАДКА 3: КАБИНЕТЫ И ОБЩИЙ БАНК ХЭШТЕГОВ */}
        {activeTab === 'rooms' && (
          <div
            className="border rounded-2xl p-4 space-y-3 text-xs max-w-4xl"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
          >
            <form onSubmit={handleAddRoom} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Номер кабинета (315)"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <input
                type="number"
                min={1}
                max={200}
                placeholder="Вместимость (30 мест)"
                value={newRoomCapacity}
                onChange={(e) => setNewRoomCapacity(Number(e.target.value))}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <button
                type="submit"
                className="py-2.5 px-4 rounded-xl text-white font-semibold"
                style={{ backgroundColor: theme.accent }}
              >
                + Добавить кабинет
              </button>
            </form>

            {/* Компактный выбор хэштегов */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="opacity-70 shrink-0">Теги нового каб.:</span>
              {availableTags.map((tag) => {
                const active = selectedNewTags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    title={tag}
                    onClick={() =>
                      setSelectedNewTags(
                        active ? selectedNewTags.filter((x) => x !== tag) : [...selectedNewTags, tag]
                      )
                    }
                    className={`px-2 py-0.5 rounded-md border text-[11px] truncate max-w-[160px] ${
                      active ? 'text-white border-transparent font-semibold' : 'bg-black/25 border-slate-600/40 opacity-65'
                    }`}
                    style={active ? { backgroundColor: theme.accent } : undefined}
                  >
                    {tag}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => setShowTagManager(!showTagManager)}
                className="px-2.5 py-1 rounded-lg bg-black/30 border border-slate-500/30 font-semibold shrink-0"
              >
                🏷️ Справочник тегов ({availableTags.length}) {showTagManager ? '▴' : '▾'}
              </button>
            </div>

            {showTagManager && (
              <div className="p-3 rounded-xl bg-black/20 border border-slate-500/25 space-y-2">
                <div className="text-[11px] opacity-70">
                  Общие хэштеги школы (переименование обновит тег во всех кабинетах):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableTags.map((tag) => (
                    <div
                      key={tag}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-slate-500/25"
                    >
                      <span className="text-[11px] truncate max-w-[160px]">{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRenameTagGlobally(tag)}
                        className="text-indigo-400 hover:underline"
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTagGlobally(tag)}
                        className="text-rose-400 hover:underline"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    maxLength={25}
                    placeholder="#Новый_Хэштег (до 25 симв.)"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    className="p-1.5 rounded-lg bg-black/35 border border-slate-500/25 flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddTagToBank}
                    className="px-3 py-1.5 rounded-lg text-white font-semibold"
                    style={{ backgroundColor: theme.accent }}
                  >
                    + Добавить в справочник
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">{roomsTable}</div>
          </div>
        )}

        {/* ВКЛАДКА 4: УЧИТЕЛЯ И СЕТКА ДОСТУПНОСТИ */}
        {activeTab === 'teachers' && (
          <div className="grid md:grid-cols-3 gap-3">
            <div
              className="border rounded-2xl p-4 space-y-3"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
            >
              <div className="font-bold text-sm">Список учителей</div>
              <form onSubmit={handleAddTeacher} className="flex gap-2">
                <input
                  required
                  placeholder="ФИО учителя"
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  className="flex-1 p-2 rounded-xl bg-black/25 border border-slate-500/25"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl text-white font-semibold"
                  style={{ backgroundColor: theme.accent }}
                >
                  +
                </button>
              </form>

              <div className="space-y-1.5">
                {teachers.map((t) => {
                  const selected = t.id === selectedTeacherId
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectTeacher(t.id)}
                      className="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition"
                      style={{
                        backgroundColor: selected ? theme.accent : 'rgba(0,0,0,0.2)',
                        color: selected ? '#ffffff' : theme.text,
                      }}
                    >
                      <div className="flex flex-col min-w-0 mr-2">
                        <span className="truncate text-xs font-medium">{t.full_name}</span>
                        {t.pin_code ? (
                          <span className="text-[10px] font-mono opacity-80 select-all">PIN: {t.pin_code}</span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {t.pin_code ? (
                          <button
                            type="button"
                            title="Скопировать PIN-код"
                            onClick={(e) => {
                              e.stopPropagation()
                              copyToClipboard(String(t.pin_code))
                            }}
                            className="opacity-75 hover:opacity-100"
                          >
                            📋
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleRenameTeacher(t)
                          }}
                          className="opacity-75 hover:opacity-100"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteEntity('teachers', t.id, t.full_name)
                          }}
                          className="opacity-75 hover:opacity-100"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div
              className="md:col-span-2 border rounded-2xl p-4 space-y-3 overflow-x-auto"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm">
                  Сетка доступности: {currentTeacher?.full_name || 'Выберите учителя'}
                </div>
                {isGridEditing ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Сохранить изменения доступности учителя?')) {
                          saveTeacherAvailability()
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                    >
                      ✓ Сохранить сетку
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsGridEditing(false)}
                      className="px-3 py-1.5 rounded-xl bg-black/30 border border-slate-500/30"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!currentTeacher}
                    onClick={() => {
                      setAvailabilityDraft({ ...(currentTeacher?.availability || {}) })
                      setIsGridEditing(true)
                    }}
                    className="px-3 py-1.5 rounded-xl text-white font-semibold disabled:opacity-40"
                    style={{ backgroundColor: theme.accent }}
                  >
                    ✏️ Изменить сетку
                  </button>
                )}
              </div>

              {teacherAvailabilityTable}
            </div>
          </div>
        )}

        {/* ВКЛАДКА 5: ЗВОНКИ И СМЕНЫ */}
        {activeTab === 'bells' && (
          <div className="grid md:grid-cols-3 gap-3">
            <div
              className="border rounded-2xl p-4 space-y-3"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
            >
              <div className="font-bold text-sm">Шаблоны звонков</div>

              <div className="space-y-1.5">
                {bellTemplates.map((tpl) => {
                  const selected = tpl.id === selectedBellTplId
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => syncBellEditor(tpl)}
                      className="p-2.5 rounded-xl cursor-pointer transition font-semibold truncate text-xs"
                      style={{
                        backgroundColor: selected ? theme.accent : 'rgba(0,0,0,0.2)',
                        color: selected ? '#ffffff' : theme.text,
                      }}
                    >
                      {tpl.name}
                    </div>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={handleCreateBellTemplate}
                className="w-full py-2 rounded-xl text-white text-xs font-semibold"
                style={{ backgroundColor: theme.accent }}
              >
                + Новый шаблон
              </button>
            </div>

            <div
              className="md:col-span-2 border rounded-2xl p-4 space-y-3 overflow-x-auto"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={bellTplNameDraft}
                  onChange={(e) => setBellTplNameDraft(e.target.value)}
                  className="font-bold text-sm bg-black/25 px-3 py-1.5 rounded-xl border border-slate-500/25 flex-1"
                />
                <button
                  type="button"
                  onClick={handleSaveBellTemplate}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold text-xs"
                >
                  ✓ Сохранить шаблон
                </button>
                {bellTemplates.length > 1 && selectedBellTplId && (
                  <button
                    type="button"
                    onClick={() => deleteEntity('bell_templates', selectedBellTplId, bellTplNameDraft)}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 font-semibold text-xs"
                  >
                    Удалить
                  </button>
                )}
              </div>

              {bellsTable}

              <button
                type="button"
                onClick={() => {
                  const last = bellRowsDraft[bellRowsDraft.length - 1]
                  const st = last ? last.end : '08:30'
                  const nextNum = bellRowsDraft.filter((x) => /урок/i.test(x.title)).length + 1
                  setBellRowsDraft([
                    ...bellRowsDraft,
                    {
                      title: `${nextNum}-й урок`,
                      start: st,
                      end: minsToTime((parseTimeStr(st) ?? 510) + 45),
                      duration: 45,
                    },
                  ])
                }}
                className="px-4 py-2 rounded-xl text-white font-semibold text-xs"
                style={{ backgroundColor: theme.accent }}
              >
                + Добавить строку
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}