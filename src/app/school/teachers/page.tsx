'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Plus, Trash2, UserCheck, Eye, EyeOff, Copy, Check, CalendarOff, Link2 } from 'lucide-react'

const DAYS = [
  { id: 1, label: 'Пн' },
  { id: 2, label: 'Вт' },
  { id: 3, label: 'Ср' },
  { id: 4, label: 'Чт' },
  { id: 5, label: 'Пт' },
  { id: 6, label: 'Сб' },
]
const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

export default function TeachersPage() {
  const supabase = createClient()
  const router = useRouter()

  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [teachers, setTeachers] = useState<any[]>([])
  const [selectedTeacher, setSelectedTeacher] = useState<any | null>(null)
  const [newName, setNewName] = useState('')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const p1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    const p2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    return `${p1}-${p2}`
  }

  async function loadTeachers(sid: string) {
    const { data } = await supabase
      .from('teachers')
      .select('*')
      .eq('school_id', sid)
      .order('full_name')
    setTeachers(data || [])
    if (selectedTeacher) {
      const updated = (data || []).find((t) => t.id === selectedTeacher.id)
      setSelectedTeacher(updated || null)
    }
  }

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/auth')
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!prof?.school_id || !prof.roles?.includes('scheduler')) return router.push('/dashboard')
      setSchoolId(prof.school_id)
      await loadTeachers(prof.school_id)
      setLoading(false)
    }
    init()
  }, [])

  async function addTeacher(e: React.FormEvent) {
    e.preventDefault()
    if (!schoolId || !newName.trim()) return
    await supabase.from('teachers').insert({
      school_id: schoolId,
      full_name: newName.trim(),
      pin_code: generateCode(),
      availability: {},
    })
    setNewName('')
    loadTeachers(schoolId)
  }

  async function deleteTeacher(id: string) {
    if (!schoolId) return
    await supabase.from('teachers').delete().eq('id', id)
    if (selectedTeacher?.id === id) setSelectedTeacher(null)
    loadTeachers(schoolId)
  }

  // Переключение недоступности конкретного урока или всего дня
  async function toggleSlot(day: number, slot: number) {
    if (!selectedTeacher || !schoolId) return
    const key = `${day}_${slot}`
    const currentAvail = { ...(selectedTeacher.availability || {}) }
    if (currentAvail[key]) {
      delete currentAvail[key]
    } else {
      currentAvail[key] = true // true = недоступен (окно/метод.час)
    }
    await supabase.from('teachers').update({ availability: currentAvail }).eq('id', selectedTeacher.id)
    loadTeachers(schoolId)
  }

  async function toggleWholeDay(day: number) {
    if (!selectedTeacher || !schoolId) return
    const currentAvail = { ...(selectedTeacher.availability || {}) }
    const allClosed = SLOTS.every((s) => currentAvail[`${day}_${s}`])
    SLOTS.forEach((s) => {
      if (allClosed) delete currentAvail[`${day}_${s}`]
      else currentAvail[`${day}_${s}`] = true
    })
    await supabase.from('teachers').update({ availability: currentAvail }).eq('id', selectedTeacher.id)
    loadTeachers(schoolId)
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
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
          <Link href="/school/bells" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-medium">
            Перейти к звонкам →
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-bold">Учителя и сетка доступности</h1>
          <p className="text-sm text-slate-400">Добавьте педагогов, раздайте персональные коды входа и отметьте методические дни.</p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Список учителей (5 колонок) */}
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
            <form onSubmit={addTeacher} className="flex gap-2">
              <input
                required
                placeholder="ФИО учителя (например: Петрова А.С.)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm"
              />
              <button type="submit" className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-medium inline-flex items-center gap-1">
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {teachers.map((t) => {
                const isSelected = selectedTeacher?.id === t.id
                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTeacher(t)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition ${
                      isSelected ? 'bg-indigo-950/40 border-indigo-500' : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{t.full_name}</span>
                        {t.user_id && (
                          <span title="Аккаунт привязан" className="text-emerald-400">
                            <UserCheck className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteTeacher(t.id)
                        }}
                        className="text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1.5 font-mono text-slate-300">
                        <span>{revealed[t.id] ? t.pin_code : '••••-••••'}</span>
                        <button
                          onClick={() => setRevealed((p) => ({ ...p, [t.id]: !p[t.id] }))}
                          className="p-1 text-slate-400 hover:text-white"
                        >
                          {revealed[t.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => copyText(t.pin_code, t.id)}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded text-slate-300 inline-flex items-center gap-1"
                        >
                          {copiedId === t.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          Код
                        </button>
                        <button
                          onClick={() => copyText(`${window.location.origin}/auth?code=${t.pin_code}`, `${t.id}_link`)}
                          className="px-2 py-1 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded inline-flex items-center gap-1"
                        >
                          {copiedId === `${t.id}_link` ? <Check className="w-3 h-3 text-emerald-400" /> : <Link2 className="w-3 h-3" />}
                          Ссылка
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Сетка доступности выбранного учителя (7 колонок) */}
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            {selectedTeacher ? (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-bold text-lg flex items-center gap-2">
                      <CalendarOff className="w-5 h-5 text-rose-400" /> График доступности: {selectedTeacher.full_name}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Нажмите на ячейку, чтобы закрыть час, или на заголовок дня (Пн–Сб), чтобы отметить методический день.
                    </p>
                  </div>
                </div>

                {/* Сетка доступности */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        <th className="p-2 text-left text-xs font-medium text-slate-500">Урок</th>
                        {DAYS.map((d) => (
                          <th key={d.id} className="p-1">
                            <button
                              onClick={() => toggleWholeDay(d.id)}
                              className="w-full px-2 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs font-medium text-slate-300"
                            >
                              {d.label}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {SLOTS.map((slot) => (
                        <tr key={slot}>
                          <td className="p-2 text-xs text-slate-500 whitespace-nowrap">Урок {slot}</td>
                          {DAYS.map((d) => {
                            const isClosed = Boolean(selectedTeacher.availability?.[`${d.id}_${slot}`])
                            return (
                              <td key={`${d.id}_${slot}`} className="p-1">
                                <button
                                  onClick={() => toggleSlot(d.id, slot)}
                                  className={`w-full h-9 rounded-lg border text-xs font-medium transition ${
                                    isClosed
                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                      : 'bg-slate-950 border-slate-800 text-slate-600 hover:border-slate-700'
                                  }`}
                                >
                                  {isClosed ? '✕' : ''}
                                </button>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full min-h-[300px] text-sm text-slate-500">
                Выберите учителя слева, чтобы настроить его методические дни и рабочие часы
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}