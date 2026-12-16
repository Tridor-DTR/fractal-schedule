'use client'

import React, { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AppShell from '@/components/AppShell'
import CardsManagerTab from '@/components/CardsManagerTab'
import AutoGeneratorModal from '@/components/AutoGeneratorModal'
import { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

const DAYS = [
  { id: 1, label: 'Понедельник', short: 'Пн' },
  { id: 2, label: 'Вторник', short: 'Вт' },
  { id: 3, label: 'Среда', short: 'Ср' },
  { id: 4, label: 'Четверг', short: 'Чт' },
  { id: 5, label: 'Пятница', short: 'Пт' },
  { id: 6, label: 'Суббота', short: 'Сб' },
]
const SLOTS = Array.from({ length: 8 }, (_, i) => i + 1)

type EntrySnapshot = Array<{
  card_id: string
  day_of_week: number
  slot_number: number
  override_teacher_id?: string | null
  override_room_id?: string | null
}>

export default function ScheduleBuilderPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEMES.dark.config)

  // Главные вкладки конструктора
  const [builderTab, setBuilderTab] = useState<'main' | 'date_changes' | 'cards'>('main')
  const [viewScope, setViewScope] = useState<'day' | 'week'>('day')
  const [targetMode, setTargetMode] = useState<'school' | 'class'>('school')
  const [rightPanelTab, setRightPanelTab] = useState<'cards' | 'bells'>('cards')
  const [zoomPercent, setZoomPercent] = useState<number>(100)
  const wheelLockRef = React.useRef<number>(0)
  const [selectedDay, setSelectedDay] = useState<number>(1)
  const [weekClassId, setWeekClassId] = useState<string>('')
  const [targetDate, setTargetDate] = useState<string>('')

  // Данные БД
  const [template, setTemplate] = useState<any>(null)
  const [allTemplates, setAllTemplates] = useState<any[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [splits, setSplits] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [bellTemplates, setBellTemplates] = useState<any[]>([])
  const [bellAssignments, setBellAssignments] = useState<any[]>([])
  const [cards, setCards] = useState<any[]>([])
  const [entries, setEntries] = useState<any[]>([])
  const [dateOverrides, setDateOverrides] = useState<any[]>([])

  // История действий (Ctrl+Z / Ctrl+Y)
  const [undoStack, setUndoStack] = useState<EntrySnapshot[]>([])
  const [redoStack, setRedoStack] = useState<EntrySnapshot[]>([])

  // Mouse-based Drag-and-Drop карточек и шаблонов звонков
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)
  const [draggedEntryId, setDraggedEntryId] = useState<string | null>(null)
  const [draggedBellId, setDraggedBellId] = useState<string | null>(null)

  const hoveredCellRef = React.useRef<{ classId: string; day: number; slot: number } | null>(null)
  const hoveredBellClassRef = React.useRef<{ classId: string; day: number } | null>(null)
  const dragStartOriginRef = React.useRef<{ x: number; y: number } | null>(null)
  const didDragMoveRef = React.useRef<boolean>(false)

  const [showVersionDrawer, setShowVersionDrawer] = useState<boolean>(false)
  const [isGridEditing, setIsGridEditing] = useState<boolean>(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false)
  const [savedBaselineEntries, setSavedBaselineEntries] = useState<EntrySnapshot>([])
  const [tplNameDraft, setTplNameDraft] = useState<string>('')
  const [newDraftTitle, setNewDraftTitle] = useState<string>('')
  const [cardFilterClassId, setCardFilterClassId] = useState<string>('all')

  // Локальная правка ячейки по клику
  const [editingCell, setEditingCell] = useState<{
    entry?: any
    card?: any
    classId: string
    day: number
    slot: number
  } | null>(null)
  const [cellEditForm, setCellEditForm] = useState({
    teacher_id: '',
    room_id: '',
    action: 'replace' as 'replace' | 'cancel',
    subject_id: '',
  })

  // Панель ошибок, модалка автогенератора и подтверждение публикации
  const [showErrorsPanel, setShowErrorsPanel] = useState(true)
  const [showAutoGen, setShowAutoGen] = useState(false)
  const [showPublishConfirm, setShowPublishConfirm] = useState(false)
  const [loading, setLoading] = useState(true)

  function getDayOfWeekFromDate(dateStr: string) {
    const d = new Date(dateStr + 'T12:00:00')
    const day = d.getDay()
    return day === 0 ? 7 : day
  }

  async function loadDateOverrides(sid: string, dateStr: string) {
    if (!dateStr) return
    const { data } = await supabase
      .from('schedule_overrides')
      .select('*')
      .eq('school_id', sid)
      .eq('target_date', dateStr)
    setDateOverrides(data || [])
  }

  async function loadAll(sid: string, preferredTplId?: string) {
    let { data: tpls } = await supabase
      .from('schedule_templates')
      .select('*')
      .eq('school_id', sid)
      .order('created_at', { ascending: false })

    const tplList = tpls || []
    setAllTemplates(tplList)

    let activeTpl =
      (preferredTplId ? tplList.find((t) => t.id === preferredTplId) : null) ||
      tplList.find((t) => t.id === template?.id) ||
      tplList.find((t) => t.status === 'published') ||
      tplList[0]

    if (!activeTpl) {
      const { data: created } = await supabase
        .from('schedule_templates')
        .insert({ school_id: sid, name: 'Основное расписание', status: 'draft' })
        .select()
        .single()
      activeTpl = created
      if (created) setAllTemplates([created])
    }
    setTemplate(activeTpl)
    if (activeTpl) setTplNameDraft(activeTpl.name || '')

    const [clsRes, splRes, subRes, tchRes, rmRes, bellRes, asgRes, crdRes, entRes] = await Promise.all([
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_splits').select('*, class_subgroups(*)').eq('school_id', sid),
      supabase.from('subjects').select('*').eq('school_id', sid).order('name'),
      supabase.from('teachers').select('*').eq('school_id', sid).order('full_name'),
      supabase.from('rooms').select('*').eq('school_id', sid).order('name'),
      supabase.from('bell_templates').select('*').eq('school_id', sid),
      supabase.from('class_bell_assignments').select('*').eq('school_id', sid),
      supabase.from('lesson_cards').select('*').eq('school_id', sid),
      activeTpl
        ? supabase.from('schedule_entries').select('*').eq('template_id', activeTpl.id)
        : Promise.resolve({ data: [] }),
    ])

    const clsList = clsRes.data || []
    setClasses(clsList)
    setSplits(splRes.data || [])
    setSubjects(subRes.data || [])
    setTeachers(tchRes.data || [])
    setRooms(rmRes.data || [])
    setBellTemplates(bellRes.data || [])
    setBellAssignments(asgRes.data || [])
    setCards(crdRes.data || [])

    const loadedEntries = entRes.data || []
    setEntries(loadedEntries)
    setSavedBaselineEntries(makeSnapshot(loadedEntries))
    setHasUnsavedChanges(false)

    if (clsList.length > 0 && !weekClassId) {
      setWeekClassId(clsList[0].id)
    }
  }

  useEffect(() => {
    async function init() {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      const initDate = tomorrow.toISOString().split('T')[0]
      setTargetDate(initDate)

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
      await loadAll(prof.school_id)
      await loadDateOverrides(prof.school_id, initDate)
      setLoading(false)
    }
    init()
  }, [])

  // --- ИСТОРИЯ ДЕЙСТВИЙ (Ctrl+Z / Ctrl+Y) ---
  function makeSnapshot(list: any[]): EntrySnapshot {
    return list.map((e) => ({
      card_id: e.card_id,
      day_of_week: e.day_of_week,
      slot_number: e.slot_number,
      override_teacher_id: e.override_teacher_id || null,
      override_room_id: e.override_room_id || null,
    }))
  }

  function pushUndoHistory() {
    setUndoStack((prev) => [...prev.slice(-24), makeSnapshot(entries)])
    setRedoStack([])
    setHasUnsavedChanges(true)
  }

  async function restoreSnapshot(snap: EntrySnapshot) {
    if (!template || !schoolId) return
    await supabase.from('schedule_entries').delete().eq('template_id', template.id)
    if (snap.length > 0) {
      await supabase.from('schedule_entries').insert(
        snap.map((s) => ({
          template_id: template.id,
          card_id: s.card_id,
          day_of_week: s.day_of_week,
          slot_number: s.slot_number,
          override_teacher_id: s.override_teacher_id || null,
          override_room_id: s.override_room_id || null,
        }))
      )
    }
    await loadAll(schoolId)
  }

  async function handleUndo() {
    if (undoStack.length === 0 || builderTab !== 'main') return
    const prevSnap = undoStack[undoStack.length - 1]
    setRedoStack((r) => [...r, makeSnapshot(entries)])
    setUndoStack((u) => u.slice(0, -1))
    setHasUnsavedChanges(true)
    await restoreSnapshot(prevSnap)
  }

  async function handleRedo() {
    if (redoStack.length === 0 || builderTab !== 'main') return
    const nextSnap = redoStack[redoStack.length - 1]
    setUndoStack((u) => [...u, makeSnapshot(entries)])
    setRedoStack((r) => r.slice(0, -1))
    setHasUnsavedChanges(true)
    await restoreSnapshot(nextSnap)
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (builderTab !== 'main') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (hasUnsavedChanges) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  // --- ГЛОБАЛЬНЫЙ MOUSE MOVE / MOUSE UP ДЛЯ ПЕРЕТАСКИВАНИЯ ---
  useEffect(() => {
    if (!draggedCardId && !draggedEntryId && !draggedBellId) return

    function handleMouseMove(e: MouseEvent) {
      if (dragStartOriginRef.current) {
        const dx = Math.abs(e.clientX - dragStartOriginRef.current.x)
        const dy = Math.abs(e.clientY - dragStartOriginRef.current.y)
        if (dx > 4 || dy > 4) {
          didDragMoveRef.current = true
        }
      }
      setDragPos({ x: e.clientX, y: e.clientY })
    }

    async function handleMouseUp() {
      const targetCell = hoveredCellRef.current
      const targetBell = hoveredBellClassRef.current
      const moved = didDragMoveRef.current

      if (draggedBellId) {
        if (targetBell) {
          await handleDropBellToClass(targetBell.classId, targetBell.day)
        }
        setDraggedBellId(null)
      } else if (draggedEntryId) {
        if (moved) {
          if (targetCell) {
            await handleDropCard(targetCell.classId, targetCell.day, targetCell.slot)
          } else {
            await removeEntry(draggedEntryId)
            setDraggedEntryId(null)
          }
        } else {
          setDraggedEntryId(null)
        }
      } else if (draggedCardId) {
        if (targetCell) {
          await handleDropCard(targetCell.classId, targetCell.day, targetCell.slot)
        }
        setDraggedCardId(null)
      }

      setDragPos(null)
      dragStartOriginRef.current = null
      setTimeout(() => {
        didDragMoveRef.current = false
      }, 0)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  })

  function beginMouseDrag(e: React.MouseEvent, type: 'card' | 'entry' | 'bell', id: string) {
    if (e.button !== 0) return
    e.stopPropagation()
    dragStartOriginRef.current = { x: e.clientX, y: e.clientY }
    didDragMoveRef.current = false
    setDragPos({ x: e.clientX, y: e.clientY })
    if (type === 'card') setDraggedCardId(id)
    if (type === 'entry') setDraggedEntryId(id)
    if (type === 'bell') setDraggedBellId(id)
  }

  async function handleResetGrid() {
    if (!template || !schoolId) return
    if (!confirm('Очистить всю текущую сетку расписания? (Можно будет отменить через Ctrl+Z)')) return
    pushUndoHistory()
    setHasUnsavedChanges(true)
    await supabase.from('schedule_entries').delete().eq('template_id', template.id)
    await loadAll(schoolId)
  }

  // --- ПРОВЕРКА ПРОТИВОРЕЧИЙ ДЛЯ ЯЧЕЙКИ И КАРТОЧКИ ---
  function evaluatePlacement(card: any, day: number, slot: number, ignoreEntryId?: string): string[] {
    const issues: string[] = []
    if (!card) return issues

    const sameTime = entries.filter(
      (e) => e.id !== ignoreEntryId && e.day_of_week === day && e.slot_number === slot
    )

    const tchId = card.teacher_id
    if (tchId) {
      const busyTch = sameTime.find((e) => {
        const c = cards.find((x) => x.id === e.card_id)
        return (e.override_teacher_id || c?.teacher_id) === tchId
      })
      if (busyTch) {
        const busyCard = cards.find((x) => x.id === busyTch.card_id)
        const busyCls = classes.find((x) => x.id === busyCard?.class_ids?.[0])
        issues.push(`Учитель занят (${busyCls?.name || 'др. класс'})`)
      }
      const tchObj = teachers.find((t) => t.id === tchId)
      if (tchObj?.availability?.[`${day}_${slot}`]) {
        issues.push('Метод. день / окно учителя')
      }
    }

    const rmId = card.room_id
    if (rmId) {
      const busyRm = sameTime.find((e) => {
        const c = cards.find((x) => x.id === e.card_id)
        return (e.override_room_id || c?.room_id) === rmId
      })
      if (busyRm) {
        issues.push('Кабинет занят')
      }
      const rmObj = rooms.find((r) => r.id === rmId)
      const clsObj = classes.find((c) => c.id === card.class_ids?.[0])
      const needed = card.subgroup_id
        ? Math.ceil((clsObj?.student_count || 25) / 2)
        : clsObj?.student_count || 25
      if (rmObj && typeof rmObj.capacity === 'number' && rmObj.capacity < needed) {
        issues.push(`Мал кабинет (${needed} > ${rmObj.capacity} мест)`)
      }
    }

    return issues
  }

  const allGridConflicts = useMemo(() => {
    const list: Array<{ entryId: string; day: number; slot: number; className: string; subjectName: string; reason: string }> = []
    entries.forEach((ent) => {
      const card = cards.find((x) => x.id === ent.card_id)
      if (!card) return
      const effectiveCard = {
        ...card,
        teacher_id: ent.override_teacher_id || card.teacher_id,
        room_id: ent.override_room_id || card.room_id,
      }
      const reasons = evaluatePlacement(effectiveCard, ent.day_of_week, ent.slot_number, ent.id)
      const cls = classes.find((c) => c.id === card.class_ids?.[0])
      const sub = subjects.find((s) => s.id === card.subject_id)
      reasons.forEach((r) => {
        list.push({
          entryId: ent.id,
          day: ent.day_of_week,
          slot: ent.slot_number,
          className: cls?.name || '—',
          subjectName: sub?.name || '—',
          reason: r,
        })
      })
    })
    return list
  }, [entries, cards, classes, subjects, teachers, rooms])

  // --- РАЗМЕЩЕНИЕ КАРТОЧЕК И ЗВОНКОВ ПРИ ОТПУСКАНИИ МЫШИ ---
  async function handleDropCard(classId: string, day: number, slot: number) {
    if (!schoolId) return
    if (builderTab === 'main' && !isGridEditing) return

    // СЛУЧАЙ 1: Перестановка уже поставленного урока внутри самой таблицы
    if (draggedEntryId) {
      const movingEntry = entries.find((e) => e.id === draggedEntryId)
      const movingCard = cards.find((c) => c.id === movingEntry?.card_id)
      setDraggedEntryId(null)

      if (!movingEntry || !movingCard || !movingCard.class_ids?.includes(classId)) return
      if (movingEntry.day_of_week === day && movingEntry.slot_number === slot) return

      const occupied = entries.some((e) => {
        if (e.id === movingEntry.id) return false
        const c = cards.find((x) => x.id === e.card_id)
        if (e.day_of_week !== day || e.slot_number !== slot || !c?.class_ids?.includes(classId)) return false
        return c?.subgroup_id === movingCard.subgroup_id || !c?.subgroup_id || !movingCard.subgroup_id
      })
      if (occupied) return

      pushUndoHistory()
      setHasUnsavedChanges(true)
      setEntries((prev) =>
        prev.map((e) => (e.id === movingEntry.id ? { ...e, day_of_week: day, slot_number: slot } : e))
      )
      if (!movingEntry.id.startsWith('temp_')) {
        await supabase
          .from('schedule_entries')
          .update({ day_of_week: day, slot_number: slot })
          .eq('id', movingEntry.id)
      }
      return
    }

    // СЛУЧАЙ 2: Новая карточка из правой панели
    if (!draggedCardId) return
    const card = cards.find((c) => c.id === draggedCardId)
    setDraggedCardId(null)
    if (!card || !card.class_ids?.includes(classId)) return

    if (builderTab === 'date_changes') {
      const optimisticOvr = {
        id: `temp_ovr_${Date.now()}`,
        school_id: schoolId,
        target_date: targetDate,
        class_id: classId,
        slot_number: slot,
        action: 'replace',
        subject_id: card.subject_id,
        teacher_id: card.teacher_id || null,
        room_id: card.room_id || null,
      }
      setDateOverrides((prev) => [
        ...prev.filter((o) => !(o.class_id === classId && o.slot_number === slot)),
        optimisticOvr,
      ])
      await supabase
        .from('schedule_overrides')
        .delete()
        .eq('school_id', schoolId)
        .eq('target_date', targetDate)
        .eq('class_id', classId)
        .eq('slot_number', slot)
      await supabase.from('schedule_overrides').insert({
        school_id: schoolId,
        target_date: targetDate,
        class_id: classId,
        slot_number: slot,
        action: 'replace',
        subject_id: card.subject_id,
        teacher_id: card.teacher_id || null,
        room_id: card.room_id || null,
      })
      await loadDateOverrides(schoolId, targetDate)
      return
    }

    if (!template) return
    const hasSameShare = entries.some((e) => {
      const c = cards.find((x) => x.id === e.card_id)
      if (e.day_of_week !== day || e.slot_number !== slot || !c?.class_ids?.includes(classId)) return false
      return c?.subgroup_id === card.subgroup_id || !c?.subgroup_id || !card.subgroup_id
    })
    if (hasSameShare) return

    pushUndoHistory()
    setHasUnsavedChanges(true)
    const tempId = `temp_${Date.now()}`
    const optimisticEntry = {
      id: tempId,
      template_id: template.id,
      card_id: card.id,
      day_of_week: day,
      slot_number: slot,
    }
    setEntries((prev) => [...prev, optimisticEntry])

    const { data: inserted } = await supabase
      .from('schedule_entries')
      .insert({
        template_id: template.id,
        card_id: card.id,
        day_of_week: day,
        slot_number: slot,
      })
      .select()
      .single()

    if (inserted) {
      setEntries((prev) => prev.map((e) => (e.id === tempId ? inserted : e)))
    }
  }

  async function handleDropBellToClass(classId: string, day: number) {
    if (!draggedBellId || !schoolId) return
    await supabase.from('class_bell_assignments').upsert(
      {
        school_id: schoolId,
        class_id: classId,
        day_of_week: day,
        bell_template_id: draggedBellId,
      },
      { onConflict: 'school_id,class_id,day_of_week' }
    )
    setDraggedBellId(null)
    await loadAll(schoolId)
  }

  async function applyBellToAllClasses(bellTplId: string) {
    if (!schoolId || classes.length === 0) return
    const day = builderTab === 'date_changes' ? getDayOfWeekFromDate(targetDate) : selectedDay
    const rows = classes.map((c) => ({
      school_id: schoolId,
      class_id: c.id,
      day_of_week: day,
      bell_template_id: bellTplId,
    }))
    await supabase.from('class_bell_assignments').upsert(rows, { onConflict: 'school_id,class_id,day_of_week' })
    await loadAll(schoolId)
  }

  async function removeEntry(entryId: string) {
    pushUndoHistory()
    setHasUnsavedChanges(true)
    setEntries((prev) => prev.filter((e) => e.id !== entryId))
    if (!entryId.startsWith('temp_')) {
      await supabase.from('schedule_entries').delete().eq('id', entryId)
    }
  }

  async function handleApplyGenerated(generated: any[], clearExisting: boolean) {
    if (!template || !schoolId) return
    pushUndoHistory()
    setHasUnsavedChanges(true)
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

  async function handleRenameTemplate() {
    if (!schoolId || !template || !tplNameDraft.trim()) return
    await supabase.from('schedule_templates').update({ name: tplNameDraft.trim() }).eq('id', template.id)
    await loadAll(schoolId, template.id)
  }

  async function handleDeleteTemplate(tpl: any) {
    if (!schoolId || tpl.status === 'published') return
    if (!confirm(`Удалить «${tpl.name}»? Это действие нельзя отменить.`)) return
    await supabase.from('schedule_templates').delete().eq('id', tpl.id)
    const nextTpl = allTemplates.find((t) => t.id !== tpl.id)
    await loadAll(schoolId, nextTpl?.id)
  }

  async function handleCreateDraftFromUI(copyEntries: boolean) {
    if (!schoolId) return
    const title = newDraftTitle.trim() || `Черновик №${allTemplates.length + 1}`
    const { data: created } = await supabase
      .from('schedule_templates')
      .insert({ school_id: schoolId, name: title, status: 'draft' })
      .select()
      .single()

    if (created) {
      if (copyEntries && entries.length > 0) {
        await supabase.from('schedule_entries').insert(
          entries.map((e) => ({
            template_id: created.id,
            card_id: e.card_id,
            day_of_week: e.day_of_week,
            slot_number: e.slot_number,
            override_teacher_id: e.override_teacher_id || null,
            override_room_id: e.override_room_id || null,
          }))
        )
      }
      setNewDraftTitle('')
      setUndoStack([])
      setRedoStack([])
      await loadAll(schoolId, created.id)
    }
  }

  async function handleSaveGridChanges() {
    if (!schoolId || !template) return
    setSavedBaselineEntries(makeSnapshot(entries))
    setHasUnsavedChanges(false)
    setIsGridEditing(false)
    await supabase.rpc('increment_schedule_version', { p_school_id: schoolId })
    alert('Изменения в расписании сохранены!')
  }

  async function handleCancelGridEditing() {
    if (hasUnsavedChanges) {
      if (!confirm('Отменить все несохранённые изменения и вернуть сетку к последнему сохранению?')) return
      await restoreSnapshot(savedBaselineEntries)
    }
    setHasUnsavedChanges(false)
    setIsGridEditing(false)
  }

  async function executePublish() {
    if (!schoolId) return
    if (builderTab === 'date_changes') {
      await supabase.rpc('increment_schedule_version', { p_school_id: schoolId })
      setShowPublishConfirm(false)
      alert('Изменения на дату сохранены и применены!')
      return
    }
    if (!template) return

    await supabase
      .from('schedule_templates')
      .update({ status: 'archived' })
      .eq('school_id', schoolId)
      .eq('status', 'published')
      .neq('id', template.id)

    await supabase.from('schedule_templates').update({ status: 'published' }).eq('id', template.id)
    await supabase.rpc('increment_schedule_version', { p_school_id: schoolId })
    setShowPublishConfirm(false)
    await loadAll(schoolId, template.id)
    alert('Расписание сохранено и установлено как основное для школы!')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: theme.bg, color: theme.text }}>
        Загрузка конструктора...
      </div>
    )
  }

  const activeDay = builderTab === 'date_changes' ? getDayOfWeekFromDate(targetDate) : selectedDay
  const isDragging = Boolean(draggedCardId || draggedEntryId || draggedBellId)

  const draggedCard =
    cards.find((c) => c.id === draggedCardId) ||
    cards.find((c) => c.id === entries.find((e) => e.id === draggedEntryId)?.card_id)

  const draggedBell = bellTemplates.find((b) => b.id === draggedBellId)

  const sortedTemplates = [...allTemplates].sort((a, b) => {
    if (a.status === 'published' && b.status !== 'published') return -1
    if (b.status === 'published' && a.status !== 'published') return 1
    return (a.name || '').localeCompare(b.name || '', 'ru')
  })

  const sidebarCards =
    cardFilterClassId === 'all'
      ? cards
      : cards.filter((c) => Array.isArray(c.class_ids) && c.class_ids.includes(cardFilterClassId))

  function renderCellContent(clsId: string, day: number, slot: number) {
    const isMovingFromHere =
      draggedEntryId &&
      entries.some((e) => e.id === draggedEntryId && e.day_of_week === day && e.slot_number === slot)

    const cellEntries = entries.filter((e) => {
      if (e.id === draggedEntryId) return false
      const c = cards.find((x) => x.id === e.card_id)
      return e.day_of_week === day && e.slot_number === slot && c?.class_ids?.includes(clsId)
    })

    const canDrop =
      (isGridEditing || builderTab === 'date_changes') &&
      draggedCard &&
      draggedCard.class_ids?.includes(clsId) &&
      !isMovingFromHere

    const isOccupiedForWholeClass = cellEntries.some((e) => {
      const c = cards.find((x) => x.id === e.card_id)
      return !c?.subgroup_id || !draggedCard?.subgroup_id || c?.subgroup_id === draggedCard?.subgroup_id
    })

    let dropHintNode: React.ReactNode = null
    if (canDrop && draggedCard && !isOccupiedForWholeClass) {
      const issues = evaluatePlacement(draggedCard, day, slot, draggedEntryId || undefined)
      if (issues.length === 0) {
        dropHintNode = React.createElement(
          'div',
          {
            className:
              'p-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[10px] font-semibold text-center',
          },
          '✓ Доступно'
        )
      } else {
        dropHintNode = React.createElement(
          'div',
          {
            className:
              'p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[10px] font-semibold truncate',
          },
          `⚠️ ${issues[0]}`
        )
      }
    }

    if (builderTab === 'date_changes') {
      const ovr = dateOverrides.find((o) => o.class_id === clsId && o.slot_number === slot)
      if (ovr) {
        const sub = subjects.find((s) => s.id === ovr.subject_id)
        const tch = teachers.find((t) => t.id === ovr.teacher_id)
        const rm = rooms.find((r) => r.id === ovr.room_id)
        return React.createElement(
          'div',
          { className: 'space-y-1' },
          ovr.action === 'cancel'
            ? React.createElement(
                'div',
                { className: 'p-1.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold' },
                '🚫 Отменён'
              )
            : React.createElement(
                'div',
                {
                  onClick: () => {
                    if (didDragMoveRef.current) return
                    setEditingCell({ classId: clsId, day, slot })
                    setCellEditForm({
                      action: 'replace',
                      subject_id: ovr.subject_id || '',
                      teacher_id: ovr.teacher_id || '',
                      room_id: ovr.room_id || '',
                    })
                  },
                  className: 'p-1.5 rounded bg-amber-500/15 border border-amber-500/40 cursor-pointer',
                },
                React.createElement('div', { className: 'font-bold truncate text-amber-300' }, `✏️ ${sub?.name || 'Замена'}`),
                React.createElement(
                  'div',
                  { className: 'text-[10px] opacity-75 truncate' },
                  `${tch?.full_name || '—'} • ${rm?.name || '—'}`
                )
              ),
          dropHintNode
        )
      }
    }

    return React.createElement(
      'div',
      { className: 'space-y-1' },
      cellEntries.map((ent) => {
        const card = cards.find((x) => x.id === ent.card_id)
        if (!card) return null
        const sub = subjects.find((s) => s.id === card.subject_id)
        const tch = teachers.find((t) => t.id === (ent.override_teacher_id || card.teacher_id))
        const rm = rooms.find((r) => r.id === (ent.override_room_id || card.room_id))
        const effectiveCard = {
          ...card,
          teacher_id: ent.override_teacher_id || card.teacher_id,
          room_id: ent.override_room_id || card.room_id,
        }
        const conflicts = evaluatePlacement(effectiveCard, day, slot, ent.id)

        return React.createElement(
          'div',
          {
            key: ent.id,
            onMouseDown: (e: React.MouseEvent) => {
              if (builderTab === 'main' && isGridEditing) {
                beginMouseDrag(e, 'entry', ent.id)
              }
            },
            onClick: () => {
              if (didDragMoveRef.current) return
              if (builderTab === 'main' && !isGridEditing) return
              setEditingCell({ entry: ent, card, classId: clsId, day, slot })
              setCellEditForm({
                action: 'replace',
                subject_id: card.subject_id || '',
                teacher_id: ent.override_teacher_id || card.teacher_id || '',
                room_id: ent.override_room_id || card.room_id || '',
              })
            },
            className: `p-1.5 rounded-lg border relative group transition-all ${
              builderTab === 'main' && isGridEditing ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            } ${
              conflicts.length > 0
                ? 'bg-rose-500/15 border-rose-500/50 text-rose-100'
                : 'bg-indigo-500/20 border-indigo-500/40'
            }`,
          },
          React.createElement(
            'div',
            { className: 'flex items-start justify-between gap-1 font-bold leading-tight' },
            React.createElement('span', { className: 'truncate' }, sub?.name || '—'),
            builderTab === 'main' && isGridEditing
              ? React.createElement(
                  'button',
                  {
                    type: 'button',
                    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation()
                      removeEntry(ent.id)
                    },
                    className: 'opacity-0 group-hover:opacity-100 text-rose-400 text-[10px]',
                  },
                  '✕'
                )
              : null
          ),
          React.createElement(
            'div',
            { className: 'text-[10px] opacity-75 truncate mt-0.5' },
            `${tch?.full_name || '—'} • ${rm?.name || '—'}`
          ),
          conflicts.length > 0
            ? React.createElement('div', { className: 'text-[9px] text-rose-300 mt-0.5 truncate' }, `⚠️ ${conflicts[0]}`)
            : null
        )
      }),
      dropHintNode
    )
  }

  function renderSingleDayTable(dayId: number) {
    return React.createElement(
      'table',
      {
        className: 'w-full border-collapse text-xs table-fixed',
        style: zoomPercent > 100 ? { minWidth: `${zoomPercent * 10}px` } : undefined,
      },
      React.createElement(
        'thead',
        null,
        React.createElement(
          'tr',
          null,
          React.createElement('th', { className: 'p-2 border border-slate-500/20 bg-black/30 w-10 text-center' }, '№'),
          classes.map((cls) => {
            const asg = bellAssignments.find((a) => a.class_id === cls.id && a.day_of_week === dayId)
            const bellObj = bellTemplates.find((b) => b.id === asg?.bell_template_id)
            return React.createElement(
              'th',
              {
                key: cls.id,
                onMouseEnter: () => {
                  hoveredBellClassRef.current = { classId: cls.id, day: dayId }
                },
                onMouseLeave: () => {
                  if (hoveredBellClassRef.current?.classId === cls.id && hoveredBellClassRef.current?.day === dayId) {
                    hoveredBellClassRef.current = null
                  }
                },
                className: `p-2 border border-slate-500/20 bg-black/30 transition ${
                  draggedBellId ? 'ring-2 ring-amber-400 bg-amber-500/10' : ''
                }`,
              },
              React.createElement('div', { className: 'font-bold text-xs truncate' }, cls.name),
              React.createElement(
                'div',
                { className: 'text-[9px] opacity-55 font-normal truncate' },
                bellObj ? `🔔 ${bellObj.name}` : '🔔 —'
              )
            )
          })
        )
      ),
      React.createElement(
        'tbody',
        null,
        SLOTS.map((slot) =>
          React.createElement(
            'tr',
            { key: slot },
            React.createElement(
              'td',
              { className: 'p-1.5 border border-slate-500/20 text-center font-bold opacity-60 h-14' },
              slot
            ),
            classes.map((cls) => {
              const canDrop = (isGridEditing || builderTab === 'date_changes') && draggedCard && draggedCard.class_ids?.includes(cls.id)
              const issues = canDrop && draggedCard ? evaluatePlacement(draggedCard, dayId, slot, draggedEntryId || undefined) : []
              const tdBg = canDrop
                ? issues.length === 0
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
                : ''

              return React.createElement(
                'td',
                {
                  key: `${cls.id}_${slot}`,
                  onMouseEnter: () => {
                    hoveredCellRef.current = { classId: cls.id, day: dayId, slot }
                  },
                  onMouseLeave: () => {
                    const cur = hoveredCellRef.current
                    if (cur && cur.classId === cls.id && cur.day === dayId && cur.slot === slot) {
                      hoveredCellRef.current = null
                    }
                  },
                  className: `p-1 border border-slate-500/20 align-middle h-14 overflow-hidden transition ${tdBg}`,
                },
                renderCellContent(cls.id, dayId, slot)
              )
            })
          )
        )
      )
    )
  }

  function renderClassWeekTable(clsId: string) {
    const clsObj = classes.find((c) => c.id === clsId)
    return React.createElement(
      'table',
      {
        className: 'w-full border-collapse text-xs table-fixed',
        style: zoomPercent > 100 ? { minWidth: `${zoomPercent * 10}px` } : undefined,
      },
      React.createElement(
        'thead',
        null,
        React.createElement(
          'tr',
          null,
          React.createElement('th', { className: 'p-2 border border-slate-500/20 bg-black/30 w-10 text-center' }, '№'),
          DAYS.map((d) => {
            const asg = bellAssignments.find((a) => a.class_id === clsId && a.day_of_week === d.id)
            const bellObj = bellTemplates.find((b) => b.id === asg?.bell_template_id)
            return React.createElement(
              'th',
              {
                key: d.id,
                onMouseEnter: () => {
                  hoveredBellClassRef.current = { classId: clsId, day: d.id }
                },
                onMouseLeave: () => {
                  if (hoveredBellClassRef.current?.classId === clsId && hoveredBellClassRef.current?.day === d.id) {
                    hoveredBellClassRef.current = null
                  }
                },
                className: `p-2 border border-slate-500/20 bg-black/30 min-w-[155px] transition ${
                  draggedBellId ? 'ring-2 ring-amber-400 bg-amber-500/10' : ''
                }`,
              },
              React.createElement('div', { className: 'font-bold text-xs' }, `${d.label} (${clsObj?.name || ''})`),
              React.createElement(
                'div',
                { className: 'text-[9px] opacity-55 font-normal truncate' },
                bellObj ? `🔔 ${bellObj.name}` : '🔔 —'
              )
            )
          })
        )
      ),
      React.createElement(
        'tbody',
        null,
        SLOTS.map((slot) =>
          React.createElement(
            'tr',
            { key: slot },
            React.createElement(
              'td',
              { className: 'p-1.5 border border-slate-500/20 text-center font-bold opacity-60 h-14' },
              slot
            ),
            DAYS.map((d) => {
              const canDrop = (isGridEditing || builderTab === 'date_changes') && draggedCard && draggedCard.class_ids?.includes(clsId)
              const issues = canDrop && draggedCard ? evaluatePlacement(draggedCard, d.id, slot, draggedEntryId || undefined) : []
              const tdBg = canDrop
                ? issues.length === 0
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
                : ''

              return React.createElement(
                'td',
                {
                  key: `${d.id}_${slot}`,
                  onMouseEnter: () => {
                    hoveredCellRef.current = { classId: clsId, day: d.id, slot }
                  },
                  onMouseLeave: () => {
                    const cur = hoveredCellRef.current
                    if (cur && cur.classId === clsId && cur.day === d.id && cur.slot === slot) {
                      hoveredCellRef.current = null
                    }
                  },
                  className: `p-1 border border-slate-500/20 align-middle h-14 overflow-hidden transition ${tdBg}`,
                },
                renderCellContent(clsId, d.id, slot)
              )
            })
          )
        )
      )
    )
  }

  function handleCarouselWheel(e: React.WheelEvent) {
    if (builderTab !== 'main' || viewScope !== 'week') return
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return

    const now = Date.now()
    if (now - wheelLockRef.current < 320) return
    wheelLockRef.current = now

    if (e.deltaY > 15 && selectedDay < 6) {
      setSelectedDay((d) => Math.min(6, d + 1))
    } else if (e.deltaY < -15 && selectedDay > 1) {
      setSelectedDay((d) => Math.max(1, d - 1))
    }
  }

  return (
    <AppShell profile={profile} school={school} theme={theme}>
      <div className={`space-y-3 ${isDragging ? 'select-none' : ''}`}>
        {/* ВЕРХНЯЯ ПАНЕЛЬ: ТОЛЬКО 3 ВКЛАДКИ (И ПОДСКАЗКА ПРИ ВЫКИДЫВАНИИ КАРТОЧКИ) */}
        <div
          className="border rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="flex flex-wrap gap-1.5 bg-black/25 p-1 rounded-xl border border-slate-500/20 text-xs">
            {[
              ['main', '📅 Основное расписание'],
              ['date_changes', '🔄 Изменения на дату'],
              ['cards', `🗂️ Карточки нагрузки (${cards.length})`],
            ].map(([id, title]) => (
              <button
                key={id}
                type="button"
                onClick={() => setBuilderTab(id as any)}
                className="px-3.5 py-1.5 rounded-lg font-semibold transition"
                style={{
                  backgroundColor: builderTab === id ? theme.accent : 'transparent',
                  color: builderTab === id ? '#ffffff' : theme.text,
                  opacity: builderTab === id ? 1 : 0.75,
                }}
              >
                {title}
              </button>
            ))}
          </div>

          {draggedEntryId && (
            <div className="px-3.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-300 text-xs font-bold animate-pulse">
              🗑️ Отпустите карточку в любом месте за пределами таблицы, чтобы удалить её из сетки
            </div>
          )}
        </div>

        {/* ВКЛАДКА 3: ОТДЕЛЬНОЕ УПРАВЛЕНИЕ КАРТОЧКАМИ НАГРУЗКИ */}
        {builderTab === 'cards' && (
          <CardsManagerTab
            classes={classes}
            splits={splits}
            subjects={subjects}
            teachers={teachers}
            rooms={rooms}
            cards={cards}
            entries={entries}
            theme={theme}
            onCreateCard={async (payload) => {
              if (!schoolId) return
              await supabase.from('lesson_cards').insert({ school_id: schoolId, ...payload })
              await loadAll(schoolId)
            }}
            onUpdateCardHours={async (cardId, newHours) => {
              if (!schoolId) return
              await supabase.from('lesson_cards').update({ hours_per_week: newHours }).eq('id', cardId)
              await loadAll(schoolId)
            }}
            onDeleteCard={async (cardId) => {
              if (!schoolId) return
              await supabase.from('lesson_cards').delete().eq('id', cardId)
              await loadAll(schoolId)
            }}
          />
        )}

        {/* ВКЛАДКИ 1 И 2: ОСНОВНОЙ WORKSPACE */}
        {builderTab !== 'cards' && (
          <div className="grid lg:grid-cols-12 gap-3 lg:h-[calc(100vh-7.2rem)] lg:overflow-hidden">
            {/* ЛЕВАЯ ЧАСТЬ (9 КОЛОНОК): ПАНЕЛЬ ИНСТРУМЕНТОВ СЕТКИ + СЕТКА */}
            <div className="lg:col-span-9 flex flex-col gap-3 min-w-0 lg:h-full lg:overflow-hidden">
              {/* Панель инструментов сетки: Охват, Дни, История (Ctrl+Z), Автогенератор и Зум */}
              <div
                className="border rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
                style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
              >
                {builderTab === 'date_changes' ? (
                  <div className="flex items-center gap-2 bg-black/25 px-3 py-1.5 rounded-xl border border-slate-500/25">
                    <span className="opacity-70">📅 Дата изменений:</span>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={async (e) => {
                        setTargetDate(e.target.value)
                        if (schoolId) await loadDateOverrides(schoolId, e.target.value)
                      }}
                      className="bg-transparent font-bold focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex gap-1 bg-black/25 p-1 rounded-xl border border-slate-500/20">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('school')
                          setCardFilterClassId('all')
                        }}
                        className="px-2.5 py-1 rounded-lg font-semibold transition"
                        style={{
                          backgroundColor: targetMode === 'school' ? theme.accent : 'transparent',
                          color: targetMode === 'school' ? '#ffffff' : theme.text,
                        }}
                      >
                        🏫 Вся школа
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('class')
                          const cid = weekClassId || classes[0]?.id || ''
                          setWeekClassId(cid)
                          if (cid) setCardFilterClassId(cid)
                        }}
                        className="px-2.5 py-1 rounded-lg font-semibold transition"
                        style={{
                          backgroundColor: targetMode === 'class' ? theme.accent : 'transparent',
                          color: targetMode === 'class' ? '#ffffff' : theme.text,
                        }}
                      >
                        🎓 Один класс
                      </button>
                    </div>

                    {targetMode === 'class' ? (
                      <select
                        value={weekClassId || classes[0]?.id || ''}
                        onChange={(e) => {
                          setWeekClassId(e.target.value)
                          setCardFilterClassId(e.target.value)
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-black/25 border border-slate-500/25 font-bold"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id} className="bg-slate-900">
                            Класс: {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <>
                        <div className="flex gap-1 bg-black/25 p-1 rounded-xl border border-slate-500/20">
                          <button
                            type="button"
                            onClick={() => setViewScope('week')}
                            className="px-2.5 py-1 rounded-lg font-semibold transition"
                            style={{
                              backgroundColor: viewScope === 'week' ? theme.accent : 'transparent',
                              color: viewScope === 'week' ? '#ffffff' : theme.text,
                            }}
                          >
                            Вся неделя
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewScope('day')}
                            className="px-2.5 py-1 rounded-lg font-semibold transition"
                            style={{
                              backgroundColor: viewScope === 'day' ? theme.accent : 'transparent',
                              color: viewScope === 'day' ? '#ffffff' : theme.text,
                            }}
                          >
                            По дням
                          </button>
                        </div>

                        <div
                          className={`flex gap-1 transition-all duration-300 overflow-hidden ${
                            viewScope === 'day' ? 'max-w-[360px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
                          }`}
                        >
                          {DAYS.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => setSelectedDay(d.id)}
                              className="px-2 py-1 rounded-lg font-semibold border transition shrink-0"
                              style={{
                                backgroundColor: selectedDay === d.id ? theme.accent : 'rgba(0,0,0,0.2)',
                                borderColor: selectedDay === d.id ? theme.accent : 'rgba(148,163,184,0.2)',
                                color: selectedDay === d.id ? '#ffffff' : theme.text,
                              }}
                            >
                              {d.short}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Правая группа инструментов сетки: Ctrl+Z, Ctrl+Y, Сброс, Автогенератор и Зум */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {builderTab === 'main' && (
                    <>
                      <button
                        type="button"
                        disabled={undoStack.length === 0}
                        onClick={handleUndo}
                        title="Отменить (Ctrl+Z)"
                        className="px-2 py-1.5 rounded-xl bg-black/25 border border-slate-500/25 font-semibold disabled:opacity-35 hover:opacity-85"
                      >
                        ↶
                      </button>
                      <button
                        type="button"
                        disabled={redoStack.length === 0}
                        onClick={handleRedo}
                        title="Повторить (Ctrl+Y)"
                        className="px-2 py-1.5 rounded-xl bg-black/25 border border-slate-500/25 font-semibold disabled:opacity-35 hover:opacity-85"
                      >
                        ↷
                      </button>
                      <button
                        type="button"
                        onClick={handleResetGrid}
                        title="Сбросить всю сетку"
                        className="px-2 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold hover:opacity-85"
                      >
                        🗑️
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAutoGen(true)}
                        className="px-3 py-1.5 rounded-xl text-white font-semibold"
                        style={{ backgroundColor: theme.accent }}
                      >
                        ✨ Автогенератор
                      </button>
                    </>
                  )}
                  <div className="flex items-center gap-1 bg-black/25 px-1.5 py-0.5 rounded-lg border border-slate-500/20">
                    <button
                      type="button"
                      onClick={() => setZoomPercent((z) => Math.max(70, z - 10))}
                      className="px-1.5 font-bold hover:opacity-75"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPercent(100)}
                      className="px-1.5 font-mono font-semibold"
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPercent((z) => Math.min(150, z + 10))}
                      className="px-1.5 font-bold hover:opacity-75"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* ОБЛАСТЬ ТАБЛИЦ */}
              <div
                onWheel={handleCarouselWheel}
                className="flex-1 min-h-0 relative overflow-x-auto lg:overflow-hidden"
                style={{
                  WebkitMaskImage:
                    builderTab === 'main' && targetMode === 'school'
                      ? 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 7%, black 15%, black 85%, rgba(0,0,0,0.45) 93%, transparent 100%)'
                      : undefined,
                  maskImage:
                    builderTab === 'main' && targetMode === 'school'
                      ? 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 7%, black 15%, black 85%, rgba(0,0,0,0.45) 93%, transparent 100%)'
                      : undefined,
                }}
              >
                {builderTab === 'date_changes' ? (
                  <div className={`h-full flex flex-col justify-center ${zoomPercent > 100 ? 'overflow-x-auto custom-scroll' : ''}`}>
                    <div className="text-xs font-extrabold mb-2 px-1" style={{ color: theme.accent }}>
                      {DAYS.find((d) => d.id === activeDay)?.label} ({targetDate})
                    </div>
                    {renderSingleDayTable(activeDay)}
                  </div>
                ) : targetMode === 'class' ? (
                  <div className={`h-full flex flex-col justify-center ${zoomPercent > 100 ? 'overflow-x-auto custom-scroll' : ''}`}>
                    <div
                      className="rounded-2xl p-3 border-2 shadow-2xl transition-all duration-300"
                      style={{ borderColor: theme.accent, backgroundColor: theme.card }}
                    >
                      <div className="text-xs font-extrabold mb-2 px-1 flex items-center justify-between">
                        <span style={{ color: theme.accent }}>
                          Недельное расписание класса: {classes.find((c) => c.id === (weekClassId || classes[0]?.id))?.name}
                        </span>
                        <span className="text-[10px] opacity-60 font-normal">
                          Перетаскивайте карточки или звонки на нужный день недели
                        </span>
                      </div>
                      {renderClassWeekTable(weekClassId || classes[0]?.id || '')}
                    </div>
                  </div>
                ) : (
                 <div className="h-[560px] lg:h-full relative overflow-hidden flex items-center">
                    <div
                      className="w-full transition-transform duration-500 ease-out space-y-4"
                      style={{
                        transform: `translateY(${(3.5 - selectedDay) * 535}px)`,
                      }}
                    >
                      {DAYS.map((d) => {
                        const isFocused = d.id === selectedDay
                        return (
                          <div
                            key={d.id}
                            onClick={() => !isFocused && setSelectedDay(d.id)}
                            className={`rounded-2xl p-2.5 transition-all duration-500 border ${
                              isFocused
                                ? 'opacity-100 scale-100 border-2 shadow-2xl'
                                : 'opacity-45 hover:opacity-75 scale-[0.985] cursor-pointer'
                            } ${zoomPercent > 100 && isFocused ? 'overflow-x-auto custom-scroll' : ''}`}
                            style={{
                              borderColor: isFocused ? theme.accent : 'rgba(148,163,184,0.25)',
                              backgroundColor: isFocused ? theme.card : 'transparent',
                            }}
                          >
                            <div className="text-xs font-extrabold mb-1.5 px-1 flex items-center justify-between">
                              <span style={{ color: isFocused ? theme.accent : theme.text }}>{d.label}</span>
                              {!isFocused ? (
                                <span className="text-[10px] opacity-70">
                                  {viewScope === 'week' ? 'Крутите колёсико или нажмите' : 'Нажмите, чтобы перейти'}
                                </span>
                              ) : (
                                <span className="text-[10px] opacity-60 font-normal">
                                  {viewScope === 'week' ? '🖱️ Листайте колёсиком мыши' : '📌 День зафиксирован'}
                                </span>
                              )}
                            </div>
                            <div className={!isFocused ? 'pointer-events-none' : ''}>
                              {renderSingleDayTable(d.id)}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ПРАВАЯ КОЛОНКА (3 КОЛОНКИ): КАРТОЧКИ/ЗВОНКИ + КОНФЛИКТЫ + ШТОРКА ВЕРСИЙ */}
            <div className="lg:col-span-3 flex flex-col gap-3 text-xs h-full overflow-hidden">
              {/* Верхний блок с переключателем: Карточки / Звонки */}
              <div
                className="border rounded-2xl p-3.5 flex-1 min-h-0 flex flex-col gap-2.5"
                style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
              >
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <div className="flex gap-1 bg-black/25 p-1 rounded-xl border border-slate-500/20">
                    <button
                      type="button"
                      onClick={() => setRightPanelTab('cards')}
                      className="px-2.5 py-1 rounded-lg font-semibold transition"
                      style={{
                        backgroundColor: rightPanelTab === 'cards' ? theme.accent : 'transparent',
                        color: rightPanelTab === 'cards' ? '#ffffff' : theme.text,
                      }}
                    >
                      🗂️ Карточки ({sidebarCards.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightPanelTab('bells')}
                      className="px-2.5 py-1 rounded-lg font-semibold transition"
                      style={{
                        backgroundColor: rightPanelTab === 'bells' ? theme.accent : 'transparent',
                        color: rightPanelTab === 'bells' ? '#ffffff' : theme.text,
                      }}
                    >
                      🔔 Звонки ({bellTemplates.length})
                    </button>
                  </div>
                  {rightPanelTab === 'cards' && (
                    <button
                      type="button"
                      onClick={() => setBuilderTab('cards')}
                      className="underline font-semibold shrink-0"
                      style={{ color: theme.accent }}
                    >
                      + Все
                    </button>
                  )}
                </div>

                {rightPanelTab === 'cards' ? (
                  <>
                    <select
                      value={cardFilterClassId}
                      onChange={(e) => setCardFilterClassId(e.target.value)}
                      className="w-full p-2 rounded-xl bg-black/25 border border-slate-500/25 font-semibold shrink-0"
                    >
                      <option value="all" className="bg-slate-900">Фильтр: Все классы</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id} className="bg-slate-900">
                          Класс: {c.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex-1 min-h-0 overflow-y-auto custom-scroll space-y-2 pr-1">
                      {sidebarCards.map((c) => {
                        const cls = classes.find((x) => x.id === c.class_ids?.[0])
                        const sub = subjects.find((x) => x.id === c.subject_id)
                        const tch = teachers.find((x) => x.id === c.teacher_id)
                        const rm = rooms.find((x) => x.id === c.room_id)
                        const placed = entries.filter((e) => e.card_id === c.id).length
                        const remaining = c.hours_per_week - placed
                        const canStartDrag = isGridEditing || builderTab === 'date_changes'
                        return (
                          <div
                            key={c.id}
                            onMouseDown={(e) => {
                              if (canStartDrag) beginMouseDrag(e, 'card', c.id)
                            }}
                            className={`p-2 rounded-xl border transition select-none ${
                              remaining > 0 || builderTab === 'date_changes'
                                ? `bg-black/25 border-slate-500/30 hover:border-indigo-400 ${
                                    canStartDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                                  }`
                                : 'bg-black/10 border-slate-800 opacity-45'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-0.5">
                              <div className="font-semibold truncate text-[11px]">
                                {cls?.name} • {sub?.name}
                              </div>
                              <span className={`text-[10px] ${remaining > 0 ? 'text-emerald-400 shrink-0 ml-1' : 'opacity-50 shrink-0 ml-1'}`}>
                                {remaining}/{c.hours_per_week}
                              </span>
                            </div>
                            <div className="text-[10px] opacity-70 truncate">
                              {tch?.full_name || '—'} • {rm ? `каб. ${rm.name}` : '—'}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto custom-scroll space-y-2 pr-1">
                    <div className="text-[11px] opacity-60">
                      Перетащите нужный шаблон звонков на столбец класса или примените ко всем:
                    </div>
                    {bellTemplates.map((b) => (
                      <div
                        key={b.id}
                        onMouseDown={(e) => beginMouseDrag(e, 'bell', b.id)}
                        className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 cursor-grab active:cursor-grabbing space-y-1.5 select-none"
                      >
                        <div className="font-semibold text-amber-200">🔔 {b.name}</div>
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={() => applyBellToAllClasses(b.id)}
                          className="w-full py-1 px-2 rounded-lg bg-black/25 hover:bg-black/40 text-[11px] font-semibold transition"
                        >
                          Применить ко всем классам
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Средний блок: Конфликты */}
              <div
                className="border rounded-2xl p-3 h-40 shrink-0 flex flex-col gap-1.5"
                style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
              >
                <div className="flex items-center justify-between font-bold text-xs shrink-0">
                  <span className={allGridConflicts.length > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                    {allGridConflicts.length > 0
                      ? `⚠️ Конфликты (${allGridConflicts.length})`
                      : '✓ Конфликтов нет'}
                  </span>
                </div>

                {allGridConflicts.length === 0 ? (
                  <div className="text-[11px] opacity-60">Все уроки расставлены без накладок.</div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                    {allGridConflicts.map((err, idx) => (
                      <div
                        key={`${err.entryId}_${idx}`}
                        onClick={() => {
                          setBuilderTab('main')
                          setTargetMode('school')
                          setViewScope('day')
                          setSelectedDay(err.day)
                        }}
                        className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 cursor-pointer hover:bg-rose-500/20 transition"
                      >
                        <div className="font-semibold text-[11px]">
                          {DAYS.find((d) => d.id === err.day)?.short}, {err.slot} ур. • {err.className} ({err.subjectName})
                        </div>
                        <div className="text-[10px] opacity-80">{err.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Переключатель Режим редактирования / Сохранить изменения (только вкладка main) */}
              {builderTab === 'main' && (
                isGridEditing ? (
                  <div className="grid grid-cols-2 gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveGridChanges}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg"
                    >
                      💾 Сохранить
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelGridEditing}
                      className="py-2.5 px-3 rounded-xl bg-black/30 border border-slate-500/30 font-semibold text-xs hover:opacity-80"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsGridEditing(true)}
                    className="w-full py-2.5 rounded-xl text-white font-bold text-xs shadow-lg shrink-0"
                    style={{ backgroundColor: theme.accent }}
                  >
                    ✏️ Редактировать сетку
                  </button>
                )
              )}

              {/* НИЖНИЙ ВЫДВИЖНОЙ ВВЕРХ ВИДЖЕТ: ВЕРСИИ И СОХРАНЕНИЕ */}
              {builderTab === 'date_changes' ? (
                <button
                  type="button"
                  onClick={() => setShowPublishConfirm(true)}
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shrink-0 transition"
                >
                  💾 Сохранить изменения на дату
                </button>
              ) : (
                <div
                  className="border rounded-2xl p-3 shrink-0 transition-all duration-300 space-y-2.5"
                  style={{ backgroundColor: theme.card, borderColor: showVersionDrawer ? theme.accent : 'rgba(148,163,184,0.25)' }}
                >
                  <button
                    type="button"
                    onClick={() => setShowVersionDrawer(!showVersionDrawer)}
                    className="w-full flex items-center justify-between text-left font-bold text-xs"
                  >
                    <span className="truncate">
                      📦 {template?.name || 'Версия'} ({template?.status === 'published' ? 'Активно' : template?.status === 'archived' ? 'Архив' : 'Черновик'})
                    </span>
                    <span className="ml-2 px-2 py-0.5 rounded bg-black/25">{showVersionDrawer ? '▾' : '▴'}</span>
                  </button>

                  {showVersionDrawer && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-500/20">
                      <div className="text-[11px] opacity-75">
                        Сейчас открыто: <b style={{ color: theme.accent }}>{template?.name}</b>
                      </div>

                      <div className="flex gap-1.5">
                        <input
                          value={tplNameDraft}
                          onChange={(e) => setTplNameDraft(e.target.value)}
                          placeholder="Название версии"
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/25 border border-slate-500/25 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={handleRenameTemplate}
                          title="Переименовать"
                          className="px-2.5 py-1.5 rounded-lg bg-black/30 border border-slate-500/30 font-bold hover:opacity-80"
                        >
                          ✓
                        </button>
                      </div>

                      <div className="space-y-1 max-h-32 overflow-y-auto custom-scroll pr-1">
                        {sortedTemplates.map((t) => {
                          const isCurrent = t.id === template?.id
                          const isMain = t.status === 'published'
                          const badge = isMain ? '🟢' : t.status === 'archived' ? '🗄️' : '🟡'
                          return (
                            <div
                              key={t.id}
                              onClick={async () => {
                                if (!schoolId || isCurrent) return
                                setUndoStack([])
                                setRedoStack([])
                                await loadAll(schoolId, t.id)
                              }}
                              className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-1.5 cursor-pointer transition ${
                                isCurrent ? 'font-bold text-white' : 'bg-black/20 hover:bg-black/30 opacity-85'
                              }`}
                              style={isCurrent ? { backgroundColor: theme.accent } : undefined}
                            >
                              <span className="truncate flex-1">{badge} {t.name}</span>
                              <span className="text-[10px] opacity-75 shrink-0">
                                {isMain ? 'Основное' : t.status === 'archived' ? 'Архив' : 'Черновик'}
                              </span>
                              {!isMain && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDeleteTemplate(t)
                                  }}
                                  title="Удалить черновик"
                                  className="ml-1 px-1 text-rose-300 hover:text-rose-100 font-bold shrink-0"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      <div className="flex gap-1.5">
                        <input
                          value={newDraftTitle}
                          onChange={(e) => setNewDraftTitle(e.target.value)}
                          placeholder="Название..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/25 border border-slate-500/25 text-xs min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() => handleCreateDraftFromUI(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-black/30 border border-slate-500/30 font-semibold shrink-0 hover:opacity-85"
                        >
                          + Новый
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateDraftFromUI(true)}
                          className="px-2.5 py-1.5 rounded-lg bg-black/30 border border-slate-500/30 font-semibold shrink-0 hover:opacity-85"
                        >
                          + Копия
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowPublishConfirm(true)}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
                      >
                        🟢 Сделать основным для школы
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* МОДАЛКА ЛОКАЛЬНОГО РЕДАКТИРОВАНИЯ ЯЧЕЙКИ ПО КЛИКУ */}
        {editingCell && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div
              className="border rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl text-xs"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm">
                  Редактирование урока ({classes.find((c) => c.id === editingCell.classId)?.name} • {editingCell.slot}-й ур.)
                </div>
                <button type="button" onClick={() => setEditingCell(null)} className="opacity-60 hover:opacity-100">
                  ✕
                </button>
              </div>

              <div>
                <div className="opacity-70 mb-1">Учитель на этот урок:</div>
                <select
                  value={cellEditForm.teacher_id}
                  onChange={(e) => setCellEditForm({ ...cellEditForm, teacher_id: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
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
                <div className="opacity-70 mb-1">Кабинет на этот урок:</div>
                <select
                  value={cellEditForm.room_id}
                  onChange={(e) => setCellEditForm({ ...cellEditForm, room_id: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
                >
                  <option value="" className="bg-slate-900">Без кабинета</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id} className="bg-slate-900">
                      Каб. {r.name} ({r.capacity ?? 30} мест)
                    </option>
                  ))}
                </select>
              </div>

              {builderTab === 'date_changes' && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!schoolId) return
                    await supabase.from('schedule_overrides').delete().eq('school_id', schoolId).eq('target_date', targetDate).eq('class_id', editingCell.classId).eq('slot_number', editingCell.slot)
                    await supabase.from('schedule_overrides').insert({
                      school_id: schoolId,
                      target_date: targetDate,
                      class_id: editingCell.classId,
                      slot_number: editingCell.slot,
                      action: 'cancel',
                    })
                    setEditingCell(null)
                    await loadDateOverrides(schoolId, targetDate)
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-rose-600 text-white font-semibold"
                >
                  🚫 Отменить урок
                </button>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="flex-1 py-2 rounded-xl bg-black/25"
                >
                  Закрыть
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!schoolId) return
                    if (builderTab === 'date_changes') {
                      await supabase.from('schedule_overrides').delete().eq('school_id', schoolId).eq('target_date', targetDate).eq('class_id', editingCell.classId).eq('slot_number', editingCell.slot)
                      await supabase.from('schedule_overrides').insert({
                        school_id: schoolId,
                        target_date: targetDate,
                        class_id: editingCell.classId,
                        slot_number: editingCell.slot,
                        action: 'replace',
                        subject_id: cellEditForm.subject_id || editingCell.card?.subject_id || null,
                        teacher_id: cellEditForm.teacher_id || null,
                        room_id: cellEditForm.room_id || null,
                      })
                      setEditingCell(null)
                      await loadDateOverrides(schoolId, targetDate)
                    } else if (editingCell.entry) {
                      pushUndoHistory()
                      await supabase
                        .from('schedule_entries')
                        .update({
                          override_teacher_id: cellEditForm.teacher_id || null,
                          override_room_id: cellEditForm.room_id || null,
                        })
                        .eq('id', editingCell.entry.id)
                      setEditingCell(null)
                      await loadAll(schoolId)
                    }
                  }}
                  className="flex-1 py-2 rounded-xl text-white font-semibold"
                  style={{ backgroundColor: theme.accent }}
                >
                  Сохранить
                </button>
              </div>
            </div>
          </div>
        )}

        {/* МОДАЛКА ПОДТВЕРЖДЕНИЯ ПУБЛИКАЦИИ */}
        {showPublishConfirm && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div
              className="border rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
              style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
            >
              <div className="font-bold text-sm">Подтверждение публикации</div>

              {allGridConflicts.length > 0 ? (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] space-y-1.5">
                  <div>⚠️ В расписании найдено предупреждений: {allGridConflicts.length}</div>
                  <div>
                    Например: {allGridConflicts[0].className} ({allGridConflicts[0].subjectName}) — {allGridConflicts[0].reason}.
                  </div>
                  <div>Вы уверены, что хотите опубликовать расписание с этими предупреждениями?</div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px]">
                  ✓ Конфликтов не обнаружено. Расписание готово к публикации для учеников и учителей.
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPublishConfirm(false)}
                  className="flex-1 py-2.5 rounded-xl bg-black/25 hover:bg-black/35 font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={executePublish}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Подтвердить и опубликовать
                </button>
              </div>
            </div>
          </div>
        )}

        <AutoGeneratorModal
          open={showAutoGen}
          onClose={() => setShowAutoGen(false)}
          subjects={subjects}
          teachers={teachers}
          cards={cards}
          entries={entries}
          onApply={handleApplyGenerated}
        />

        {/* ПЛОТНАЯ 100%-НЕПРОЗРАЧНАЯ ЛЕТЯЩАЯ КАРТОЧКА РОВНО ПО КУРСОРУ */}
        {dragPos && draggedCard && (
          <div
            style={{
              position: 'fixed',
              left: dragPos.x,
              top: dragPos.y,
              transform: 'translate(-50%, -50%)',
              backgroundColor: theme.accent,
              color: '#ffffff',
              zIndex: 9999,
            }}
            className="pointer-events-none px-3 py-2 rounded-xl shadow-2xl border border-white/30 text-xs w-44 cursor-grabbing"
          >
            <div className="font-bold truncate">
              {classes.find((x) => x.id === draggedCard.class_ids?.[0])?.name} •{' '}
              {subjects.find((x) => x.id === draggedCard.subject_id)?.name}
            </div>
            <div className="text-[10px] opacity-90 truncate mt-0.5">
              {teachers.find((x) => x.id === draggedCard.teacher_id)?.full_name || '—'} •{' '}
              {rooms.find((x) => x.id === draggedCard.room_id)?.name || '—'}
            </div>
          </div>
        )}

        {/* ЛЕТЯЩИЙ ШАБЛОН ЗВОНКОВ РОВНО ПО КУРСОРУ */}
        {dragPos && draggedBell && (
          <div
            style={{
              position: 'fixed',
              left: dragPos.x,
              top: dragPos.y,
              transform: 'translate(-50%, -50%)',
              zIndex: 9999,
            }}
            className="pointer-events-none px-3 py-2 rounded-xl shadow-2xl bg-amber-600 border border-amber-300/50 text-white text-xs font-bold"
          >
            🔔 {draggedBell.name}
          </div>
        )}
      </div>
    </AppShell>
  )
}