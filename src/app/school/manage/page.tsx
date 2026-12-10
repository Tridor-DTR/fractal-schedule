'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Plus, Trash2, Users, DoorOpen, BookOpen, Layers } from 'lucide-react'

export default function SchoolManagePage() {
  const supabase = createClient()
  const router = useRouter()

  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'classes' | 'rooms' | 'subjects'>('classes')
  const [loading, setLoading] = useState(true)

  // Данные справочников
  const [classes, setClasses] = useState<any[]>([])
  const [splits, setSplits] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])

  // Формы добавления
  const [newClassName, setNewClassName] = useState('')
  const [newRoomName, setNewRoomName] = useState('')
  const [newSubjectName, setNewSubjectName] = useState('')
  const [newSubjectScore, setNewSubjectScore] = useState(6)

  // Форма добавления сплита (групп) к классу
  const [selectedClassId, setSelectedClassId] = useState<string>('')
  const [splitName, setSplitName] = useState('')
  const [splitPartsCount, setSplitPartsCount] = useState(2)
  const [subgroupNames, setSubgroupNames] = useState<string[]>(['Группа 1', 'Группа 2'])

  async function loadAll(sid: string) {
    const [clsRes, splRes, rmRes, subRes] = await Promise.all([
      supabase.from('classes').select('*').eq('school_id', sid).order('sort_order').order('name'),
      supabase.from('class_splits').select('*, class_subgroups(*)').eq('school_id', sid),
      supabase.from('rooms').select('*').eq('school_id', sid).order('name'),
      supabase.from('subjects').select('*').eq('school_id', sid).order('name'),
    ])
    setClasses(clsRes.data || [])
    setSplits(splRes.data || [])
    setRooms(rmRes.data || [])
    setSubjects(subRes.data || [])
    if (clsRes.data?.length && !selectedClassId) {
      setSelectedClassId(clsRes.data[0].id)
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

  // Изменение числа групп в форме сплита
  function handlePartsCountChange(count: number) {
    const safeCount = Math.max(2, Math.min(10, count))
    setSplitPartsCount(safeCount)
    setSubgroupNames((prev) =>
      Array.from({ length: safeCount }, (_, i) => prev[i] || `Группа ${i + 1}`)
    )
  }

  async function addClass(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newClassName.trim()) return
    await supabase.from('classes').insert({ school_id: schoolId, name: newClassName.trim() })
    setNewClassName('')
    loadAll(schoolId)
  }

  async function addSplit(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !selectedClassId || !splitName.trim()) return
    const { data: createdSplit } = await supabase
      .from('class_splits')
      .insert({
        school_id: schoolId,
        class_id: selectedClassId,
        name: splitName.trim(),
        total_parts: splitPartsCount,
      })
      .select()
      .single()

    if (createdSplit) {
      const rows = subgroupNames.map((name, idx) => ({
        split_id: createdSplit.id,
        name: name.trim() || `Группа ${idx + 1}`,
        part_index: idx + 1,
      }))
      await supabase.from('class_subgroups').insert(rows)
    }
    setSplitName('')
    loadAll(schoolId)
  }

  async function addRoom(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newRoomName.trim()) return
    await supabase.from('rooms').insert({ school_id: schoolId, name: newRoomName.trim() })
    setNewRoomName('')
    loadAll(schoolId)
  }

  async function addSubject(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newSubjectName.trim()) return
    await supabase.from('subjects').insert({
      school_id: schoolId,
      name: newSubjectName.trim(),
      difficulty_score: newSubjectScore,
    })
    setNewSubjectName('')
    loadAll(schoolId)
  }

  async function deleteItem(table: string, id: string) {
    if (!schoolId) return
    await supabase.from(table).delete().eq('id', id)
    loadAll(schoolId)
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка справочников...</div>
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" /> В личный кабинет
          </Link>
          <div className="flex gap-2">
            <Link href="/school/teachers" className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-medium">
              Учителя и доступность →
            </Link>
            <Link href="/school/bells" className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-medium">
              Звонки →
            </Link>
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-bold">Справочники учебного заведения</h1>
          <p className="text-sm text-slate-400">Настройте классы, деление на группы, кабинеты и предметы.</p>
        </div>

        {/* Вкладки */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setActiveTab('classes')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === 'classes' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" /> Классы и группы ({classes.length})
          </button>
          <button
            onClick={() => setActiveTab('rooms')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === 'rooms' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <DoorOpen className="w-4 h-4" /> Кабинеты ({rooms.length})
          </button>
          <button
            onClick={() => setActiveTab('subjects')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === 'subjects' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" /> Предметы ({subjects.length})
          </button>
        </div>

        {/* ВКЛАДКА 1: КЛАССЫ И СПЛИТЫ */}
        {activeTab === 'classes' && (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Левая колонка: Список классов */}
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
              <h2 className="font-bold text-lg">Классы</h2>
              <form onSubmit={addClass} className="flex gap-2">
                <input
                  required
                  placeholder="Например: 9А"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                />
                <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-medium inline-flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Добавить
                </button>
              </form>

              <div className="space-y-2">
                {classes.map((c) => {
                  const classSplits = splits.filter((s) => s.class_id === c.id)
                  return (
                    <div key={c.id} className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-base">{c.name}</span>
                        <button onClick={() => deleteItem('classes', c.id)} className="text-slate-500 hover:text-red-400">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {classSplits.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {classSplits.map((sp) => (
                            <div key={sp.id} className="flex items-center justify-between text-xs bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-800">
                              <div>
                                <span className="text-indigo-300 font-medium">{sp.name}</span>{' '}
                                <span className="text-slate-500">(1/{sp.total_parts}): </span>
                                <span className="text-slate-300">
                                  {sp.class_subgroups?.map((g: any) => g.name).join(', ')}
                                </span>
                              </div>
                              <button onClick={() => deleteItem('class_splits', sp.id)} className="text-slate-500 hover:text-red-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Правая колонка: Настройка деления на группы */}
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-400" /> Деление класса на группы
              </h2>
              <p className="text-xs text-slate-400">
                Создайте набор групп (на 2, 3 и более частей), чтобы карточки автоматически делились на 1/2, 1/3 и т.д.
              </p>

              {classes.length === 0 ? (
                <div className="text-sm text-slate-500">Сначала добавьте хотя бы один класс слева.</div>
              ) : (
                <form onSubmit={addSplit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Класс</label>
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Название деления</label>
                    <input
                      required
                      placeholder="Например: Английский язык"
                      value={splitName}
                      onChange={(e) => setSplitName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Кол-во групп</label>
                    <input
                      type="number"
                      min={2}
                      max={10}
                      value={splitPartsCount}
                      onChange={(e) => handlePartsCountChange(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-400">Названия подгрупп:</label>
                    {subgroupNames.map((gName, idx) => (
                      <input
                        key={idx}
                        required
                        value={gName}
                        onChange={(e) => {
                          const updated = [...subgroupNames]
                          updated[idx] = e.target.value
                          setSubgroupNames(updated)
                        }}
                        className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-sm"
                      />
                    ))}
                  </div>

                  <button type="submit" className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-semibold">
                    Сохранить деление (1/{splitPartsCount})
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ВКЛАДКА 2: КАБИНЕТЫ */}
        {activeTab === 'rooms' && (
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
            <h2 className="font-bold text-lg">Кабинеты</h2>
            <form onSubmit={addRoom} className="flex gap-2">
              <input
                required
                placeholder="Например: 111 или Спортзал"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              />
              <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-medium inline-flex items-center gap-1">
                <Plus className="w-4 h-4" /> Добавить
              </button>
            </form>

            <div className="grid sm:grid-cols-2 gap-2">
              {rooms.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                  <span className="text-sm">{r.name}</span>
                  <button onClick={() => deleteItem('rooms', r.id)} className="text-slate-500 hover:text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ВКЛАДКА 3: ПРЕДМЕТЫ */}
        {activeTab === 'subjects' && (
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
            <h2 className="font-bold text-lg">Предметы и баллы трудности (СанПиН)</h2>
            <form onSubmit={addSubject} className="flex flex-wrap gap-2 items-center">
              <input
                required
                placeholder="Название предмета (например: Математика)"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="flex-1 min-w-[200px] px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              />
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400">СанПиН (1–13):</span>
                <input
                  type="number"
                  min={1}
                  max={13}
                  value={newSubjectScore}
                  onChange={(e) => setNewSubjectScore(Number(e.target.value))}
                  className="w-12 py-2 bg-transparent text-sm text-center focus:outline-none"
                />
              </div>
              <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-medium inline-flex items-center gap-1">
                <Plus className="w-4 h-4" /> Добавить
              </button>
            </form>

            <div className="grid sm:grid-cols-2 gap-2">
              {subjects.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                  <div>
                    <div className="text-sm font-medium">{sub.name}</div>
                    <div className="text-xs text-slate-500">Трудность: {sub.difficulty_score} б.</div>
                  </div>
                  <button onClick={() => deleteItem('subjects', sub.id)} className="text-slate-500 hover:text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}