'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  Shield, CheckCircle, XCircle, LogOut, KeyRound, Building2,
  Copy, Check, Eye, EyeOff, RefreshCw, Link2, Settings, CalendarRange, Calendar
} from 'lucide-react'

export default function DashboardPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [allSchools, setAllSchools] = useState<any[]>([])
  const [inviteCode, setInviteCode] = useState('')
  const [msg, setMsg] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    return `${part1}-${part2}`
  }

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/auth')
      return
    }

    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    setProfile(prof)

    if (prof?.school_id) {
      const { data: sch } = await supabase.from('schools').select('*').eq('id', prof.school_id).single()
      setSchool(sch)
    }

    if (prof?.is_superadmin) {
      const { data: schoolsList } = await supabase
        .from('schools')
        .select('*')
        .order('created_at', { ascending: false })
      setAllSchools(schoolsList || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  async function handleJoinSchool(e: React.FormEvent) {
    e.preventDefault()
    setMsg('')
    const { data, error } = await supabase.rpc('join_school_by_code', {
      p_code: inviteCode,
    })
    if (error || !data?.success) {
      setMsg(data?.error || error?.message || 'Ошибка активации')
    } else {
      setInviteCode('')
      loadData()
    }
  }

  async function handleSchoolStatus(id: string, status: 'approved' | 'rejected') {
    await supabase.from('schools').update({ status }).eq('id', id)
    loadData()
  }

  async function handleRegenerateStudentCode() {
    if (!school) return
    const newCode = generateCode()
    await supabase.from('schools').update({ student_invite_code: newCode }).eq('id', school.id)
    loadData()
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/')
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка...</div>
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Верхняя панель */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <div>
            <h1 className="text-xl font-bold">{profile?.full_name}</h1>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {profile?.is_superadmin && (
                <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Суперадмин
                </span>
              )}
              {profile?.roles?.map((r: string) => (
                <span key={r} className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  {r === 'scheduler' ? 'Составитель' : r === 'teacher' ? 'Учитель' : 'Ученик / Родитель'}
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-sm font-medium transition"
          >
            <LogOut className="w-4 h-4" /> Выйти
          </button>
        </div>

        {/* Текущая школа */}
        {school ? (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
            <div className="flex items-center gap-2 text-indigo-400 text-sm font-medium mb-1">
              <Building2 className="w-4 h-4" /> Учебное заведение
            </div>
            <h2 className="text-2xl font-bold">{school.name} ({school.city})</h2>

            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/schedule"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-xl transition shadow-lg shadow-emerald-600/20"
              >
                <Calendar className="w-4 h-4" /> Открыть расписание
              </Link>

              {profile?.roles?.includes('scheduler') && (
                <>
                  <Link
                    href="/school/manage"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold rounded-xl transition"
                  >
                    <Settings className="w-4 h-4 text-indigo-400" /> Справочники и звонки
                  </Link>
                  <Link
                    href="/school/builder"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition"
                  >
                    <CalendarRange className="w-4 h-4" /> Конструктор расписания
                  </Link>
                </>
              )}
            </div>

            {profile?.roles?.includes('scheduler') && (
              <div className="mt-5 p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400 mb-1">Код доступа для учеников и родителей:</div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-lg font-bold tracking-wider text-emerald-400">
                      {revealedIds['student'] ? school.student_invite_code : '••••-••••'}
                    </span>
                    <button
                      onClick={() => toggleReveal('student')}
                      title={revealedIds['student'] ? 'Скрыть код' : 'Показать код'}
                      className="p-1.5 text-slate-400 hover:text-white bg-slate-900 rounded-lg"
                    >
                      {revealedIds['student'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => copyText(school.student_invite_code, 'student')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs"
                  >
                    {copiedId === 'student' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'student' ? 'Скопировано' : 'Код'}
                  </button>
                  <button
                    onClick={() => copyText(`${window.location.origin}/auth?code=${school.student_invite_code}`, 'link')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs"
                  >
                    {copiedId === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                    {copiedId === 'link' ? 'Ссылка скопирована' : 'Ссылка'}
                  </button>
                  <button
                    onClick={handleRegenerateStudentCode}
                    title="Сгенерировать новый код"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 rounded-lg text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Обновить
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-lg">
            <h2 className="text-lg font-bold flex items-center gap-2 mb-2">
              <KeyRound className="w-5 h-5 text-indigo-400" /> Привязка к школе
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              Введите ваш код приглашения, чтобы открыть доступ к расписанию.
            </p>
            <form onSubmit={handleJoinSchool} className="space-y-3">
              <input
                required
                placeholder="XXXX-XXXX"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm font-mono tracking-wider uppercase"
              />
              {msg && <p className="text-sm text-red-400">{msg}</p>}
              <button type="submit" className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-semibold">
                Активировать доступ
              </button>
            </form>
          </div>
        )}

        {/* ПАНЕЛЬ СУПЕРАДМИНА */}
        {profile?.is_superadmin && (
          <div className="bg-slate-900 border border-amber-500/30 p-6 rounded-2xl">
            <h2 className="text-lg font-bold flex items-center gap-2 text-amber-300 mb-4">
              <Shield className="w-5 h-5" /> Панель Суперадмина: Заявки школ
            </h2>
            <div className="space-y-3">
              {allSchools.map((s) => (
                <div key={s.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold">{s.name} — {s.city}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Email: {s.contact_email} • Тел: {s.director_phone}
                    </div>
                    <div className="text-xs font-mono text-indigo-300 mt-1.5 flex items-center gap-2">
                      Код доступа:
                      <span className="bg-slate-900 px-2 py-0.5 rounded tracking-wider">
                        {revealedIds[s.id] ? s.admin_activation_code : '••••-••••'}
                      </span>
                      <button onClick={() => toggleReveal(s.id)} className="text-slate-400 hover:text-white">
                        {revealedIds[s.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => copyText(s.admin_activation_code, s.id)} className="text-slate-400 hover:text-white">
                        {copiedId === s.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.status === 'pending' ? (
                      <>
                        <button
                          onClick={() => handleSchoolStatus(s.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-medium"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Одобрить
                        </button>
                        <button
                          onClick={() => handleSchoolStatus(s.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600/80 hover:bg-red-600 rounded-lg text-xs font-medium"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Отклонить
                        </button>
                      </>
                    ) : (
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${s.status === 'approved' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                        {s.status === 'approved' ? 'Одобрена' : 'Отклонена'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}