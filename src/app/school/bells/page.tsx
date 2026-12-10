'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Plus, Trash2, Clock, GripVertical } from 'lucide-react'

const DAYS = [
  { id: 1, label: 'Пн' },
  { id: 2, label: 'Вт' },
  { id: 3, label: 'Ср' },
  { id: 4, label: 'Чт' },
  { id: 5, label: 'Пт' },
  { id: 6, label: 'Сб' },
]

export default function BellsPage() {
  const supabase = createClient()
  const router = useRouter()

  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [templates, setTemplates] = useState<any[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [assignments, setAssignments] = useState<any[]>([])
  const [draggedTemplateId, setDraggedTemplateId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Форма нового шаблона звонков
  const [tplName, setTplName] = useState('')
  const [slots, setSlots] = useState([
    { number: 1, label: '1 урок', start: '08:00', end: '08:45', type: 'lesson' },
    { number: 2, label: '2 урок', start: '08:55', end: '09:40', type: 'lesson' },
    { number: 3, label: '3 урок', start: '09:55', end: '10:40', type: 'lesson' },
    { number: 4, label: '4 урок', start: '10:55', end: '11:40', type: 'lesson' },
    { number: 5, label: '5 урок', start: '11:50', end: '12:35', type: 'lesson' },
    { number: 6, label: '6 урок', start: '12:45', end: '13:30', type: 'lesson' },
  ])

  async function loadAll(sid: string) {
    const [tplRes, clsRes, asgRes] = await Promise.all([
      supabase.from('bell_templates').select('*').eq('school_id', sid),
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_bell_assignments').select('*').eq('school_id', sid),
    ])
    setTemplates(tplRes.data || [])
    setClasses(clsRes.data || [])
    setAssignments(asgRes.data || [])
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

  function addSlotRow() {
    const nextNum = slots.filter((s) => s.type === 'lesson').length + 1
    setSlots([...slots, { number: nextNum, label: `${nextNum} урок`, start: '13:40', end: '14:25', type: 'lesson' }])
  }

  async function saveTemplate(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !tplName.trim()) return
    await supabase.from('bell_templates').insert({
      school_id: schoolId,
      name: tplName.trim(),
      slots,
    })
    setTplName('')
    loadAll(schoolId)
  }

  async function deleteTemplate(id: string) {
    if (!schoolId) return
    await supabase.from('bell_templates').delete().eq('id', id)
    loadAll(schoolId)
  }

  // Назначение шаблона на класс и день (через Drag-and-Drop или клик)
  async function assignTemplate(classId: string, day: number, templateId: string) {
    if (!schoolId) return
    await supabase.from('class_bell_assignments').upsert(
      { school_id: schoolId, class_id: classId, day_of_week: day, bell_template_id: templateId },
      { onConflict: 'class_id,day_of_week' }
    )
    loadAll(schoolId)
  }

  async function assignTemplateToAllClasses(day: number, templateId: string) {
    if (!schoolId || classes.length === 0) return
    const rows = classes.map((c) => ({
      school_id: schoolId,
      class_id: c.id,
      day_of_week: day,
      bell_template_id: templateId,
    }))
    await supabase.from('class_bell_assignments').upsert(rows, { onConflict: 'class_id,day_of_week' })
    loadAll(schoolId)
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка...</div>
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/school/manage" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" /> Назад к справочникам
          </Link>
          <Link href="/school/teachers" className="text-sm text-indigo-400 hover:underline">
            ← К учителям
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Clock className="w-6 h-6 text-indigo-400" /> Расписание звонков
          </h1>
          <p className="text-sm text-slate-400">Создайте шаблоны звонков и перетащите их на нужные классы и дни недели.</p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Конструктор шаблона (5 колонок) */}
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
            <h2 className="font-bold text-lg">Новый шаблон звонков</h2>
            <form onSubmit={saveTemplate} className="space-y-3">
              <input
                required
                placeholder="Название (например: Пн с линейкой)"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              />

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {slots.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 bg-slate-950 p-2 rounded-xl border border-slate-800 text-xs">
                    <select
                      value={s.type}
                      onChange={(e) => {
                        const copy = [...slots]
                        copy[idx].type = e.target.value
                        setSlots(copy)
                      }}
                      className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1"
                    >
                      <option value="lesson">Урок</option>
                      <option value="event">Событие</option>
                    </select>
                    <input
                      value={s.label}
                      onChange={(e) => {
                        const copy = [...slots]
                        copy[idx].label = e.target.value
                        setSlots(copy)
                      }}
                      className="w-24 bg-slate-900 border border-slate-800 rounded px-2 py-1"
                    />
                    <input
                      type="time"
                      value={s.start}
                      onChange={(e) => {
                        const copy = [...slots]
                        copy[idx].start = e.target.value
                        setSlots(copy)
                      }}
                      className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={s.end}
                      onChange={(e) => {
                        const copy = [...slots]
                        copy[idx].end = e.target.value
                        setSlots(copy)
                      }}
                      className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => setSlots(slots.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-red-400 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={addSlotRow}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Добавить слот
                </button>
                <button type="submit" className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-semibold">
                  Сохранить шаблон
                </button>
              </div>
            </form>
          </div>

          {/* Плашки шаблонов + Drag-and-Drop матрица (7 колонок) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Плашки для перетаскивания */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
              <div className="text-xs text-slate-400 mb-2.5">
                Перетащите шаблон в ячейку таблицы ниже (или на заголовок дня, чтобы применить ко всем классам):
              </div>
              <div className="flex flex-wrap gap-2">
                {templates.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDraggedTemplateId(t.id)}
                    className="inline-flex items-center gap-2 px-3 py-2 bg-indigo-600/20 border border-indigo-500/40 text-indigo-200 rounded-xl text-xs font-semibold cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className="w-3.5 h-3.5 opacity-60" />
                    {t.name}
                    <button onClick={() => deleteTemplate(t.id)} className="text-slate-400 hover:text-red-400 ml-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {templates.length === 0 && (
                  <span className="text-xs text-slate-500">Создайте первый шаблон слева</span>
                )}
              </div>
            </div>

            {/* Матрица Классы × Дни */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-xs font-medium text-slate-500">Класс</th>
                    {DAYS.map((d) => (
                      <th
                        key={d.id}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => draggedTemplateId && assignTemplateToAllClasses(d.id, draggedTemplateId)}
                        className="p-2 border border-slate-800 bg-slate-950 hover:bg-indigo-950/40 transition"
                      >
                        {d.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {classes.map((c) => (
                    <tr key={c.id}>
                      <td className="p-2 text-xs font-semibold text-slate-300 whitespace-nowrap">{c.name}</td>
                      {DAYS.map((d) => {
                        const asg = assignments.find((a) => a.class_id === c.id && a.day_of_week === d.id)
                        const tpl = templates.find((t) => t.id === asg?.bell_template_id)
                        return (
                          <td
                            key={`${c.id}_${d.id}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => draggedTemplateId && assignTemplate(c.id, d.id, draggedTemplateId)}
                            className="p-1.5 border border-slate-800 min-w-[90px] h-11 bg-slate-950/30 hover:bg-indigo-500/10 transition"
                          >
                            {tpl ? (
                              <span className="inline-block px-2 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-200 text-xs font-medium">
                                {tpl.name}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-600">—</span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}