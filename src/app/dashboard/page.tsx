'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function DashboardPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [allSchools, setAllSchools] = useState<any[]>([])
  const [inviteCode, setInviteCode] = useState('')
  const [msg, setMsg] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)

  const [onboardingSchool, setOnboardingSchool] = useState<any>(null)
  const [schoolClasses, setSchoolClasses] = useState<any[]>([])
  const [chosenRole, setChosenRole] = useState<'student' | 'parent'>('student')
  const [childrenDraft, setChildrenDraft] = useState<Array<{ classId: string; name: string }>>([
    { classId: '', name: '' },
  ])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/auth')
      return
    }

    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    setProfile(prof)

    if (prof?.school_id && !prof?.is_superadmin) {
      router.replace('/schedule')
      return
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
      setMsg(data?.error || error?.message || 'Ошибка активации кода')
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    if (!prof?.school_id) return

    const roles: string[] = prof.roles || []
    if (roles.includes('scheduler') || roles.includes('teacher')) {
      router.replace('/schedule')
      return
    }

    const [{ data: sch }, { data: cls }] = await Promise.all([
      supabase.from('schools').select('*').eq('id', prof.school_id).single(),
      supabase.from('classes').select('*').eq('school_id', prof.school_id).order('sort_order').order('name'),
    ])

    setProfile(prof)
    setOnboardingSchool(sch)
    setSchoolClasses(cls || [])
    if (cls && cls.length > 0) {
      setChildrenDraft([{ classId: cls[0].id, name: '' }])
    }
  }

  async function finishOnboarding() {
    if (!profile || !onboardingSchool) return

    const pins = childrenDraft
      .filter((item) => item.classId)
      .map((item) => {
        const cls = schoolClasses.find((c) => c.id === item.classId)
        const label =
          chosenRole === 'parent' && item.name.trim()
            ? `${cls?.name || ''} (${item.name.trim()})`
            : cls?.name || 'Мой класс'
        return {
          type: 'class',
          id: item.classId,
          label,
          schoolId: onboardingSchool.id,
          schoolName: onboardingSchool.name,
        }
      })

    const nextRoles = Array.from(new Set([...(profile.roles || []), chosenRole]))
    await supabase
      .from('profiles')
      .update({
        roles: nextRoles,
        lead_class_id: pins[0]?.id || null,
        pinned_targets: pins,
      })
      .eq('id', profile.id)

    router.replace('/schedule')
  }

  async function handleSchoolStatus(id: string, status: 'approved' | 'rejected') {
    await supabase.from('schools').update({ status }).eq('id', id)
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
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">
        Загрузка расписания...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <div>
            <h1 className="text-xl font-bold">{profile?.full_name}</h1>
            <div className="text-xs text-slate-400 mt-0.5">Настройка доступа к школе</div>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-sm font-medium transition"
          >
            Выйти
          </button>
        </div>

        {!onboardingSchool && !profile?.school_id && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-lg">
            <h2 className="text-lg font-bold mb-2">🔑 Привязка к школе</h2>
            <p className="text-sm text-slate-400 mb-4">
              Введите код приглашения, который выдал классный руководитель или администрация школы.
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
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-semibold"
              >
                Продолжить
              </button>
            </form>
          </div>
        )}

        {onboardingSchool && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-xl space-y-5">
            <div>
              <div className="text-xs text-indigo-400 font-semibold">{onboardingSchool.name}</div>
              <h2 className="text-xl font-bold mt-0.5">Кто будет пользоваться аккаунтом?</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <button
                type="button"
                onClick={() => {
                  setChosenRole('student')
                  setChildrenDraft((prev) => [prev[0] || { classId: schoolClasses[0]?.id || '', name: '' }])
                }}
                className={`p-3.5 rounded-xl border text-left transition ${
                  chosenRole === 'student'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white font-semibold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <div>🎓 Я ученик</div>
                <div className="text-[11px] opacity-70 mt-1 font-normal">Показывать расписание моего класса</div>
              </button>

              <button
                type="button"
                onClick={() => setChosenRole('parent')}
                className={`p-3.5 rounded-xl border text-left transition ${
                  chosenRole === 'parent'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white font-semibold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <div>👨‍👩‍👧‍👦 Я родитель</div>
                <div className="text-[11px] opacity-70 mt-1 font-normal">Можно добавить сразу несколько детей</div>
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-300">
                {chosenRole === 'student' ? 'Выберите ваш класс:' : 'Укажите классы ваших детей:'}
              </div>

              {childrenDraft.map((item, idx) => (
                <div key={idx} className="flex flex-wrap gap-2 items-center">
                  <select
                    value={item.classId}
                    onChange={(e) => {
                      const next = [...childrenDraft]
                      next[idx].classId = e.target.value
                      setChildrenDraft(next)
                    }}
                    className="px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm flex-1 min-w-[140px]"
                  >
                    {schoolClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} класс
                      </option>
                    ))}
                  </select>

                  {chosenRole === 'parent' && (
                    <input
                      placeholder="Имя ребёнка (необязательно)"
                      value={item.name}
                      onChange={(e) => {
                        const next = [...childrenDraft]
                        next[idx].name = e.target.value
                        setChildrenDraft(next)
                      }}
                      className="px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm flex-1 min-w-[160px]"
                    />
                  )}

                  {chosenRole === 'parent' && childrenDraft.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setChildrenDraft(childrenDraft.filter((_, i) => i !== idx))}
                      className="px-2.5 py-2 text-rose-400 hover:bg-rose-500/10 rounded-lg text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}

              {chosenRole === 'parent' && (
                <button
                  type="button"
                  onClick={() =>
                    setChildrenDraft([...childrenDraft, { classId: schoolClasses[0]?.id || '', name: '' }])
                  }
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
                >
                  + Добавить ещё одного ребёнка
                </button>
              )}
            </div>

            <button
              onClick={finishOnboarding}
              disabled={!childrenDraft.some((c) => c.classId)}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 rounded-xl font-semibold text-sm"
            >
              Открыть расписание →
            </button>
          </div>
        )}

        {profile?.is_superadmin && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">🛡️ Панель Суперадмина: Заявки школ</h2>

            {profile?.school_id && (
              <button
                onClick={() => router.push('/schedule')}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Перейти в расписание →
              </button>
            )}

            {allSchools.map((s) => (
              <div
                key={s.id}
                className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">
                      {s.name} — {s.city}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Email: {s.contact_email} • Тел: {s.director_phone}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                      s.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : s.status === 'rejected'
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {s.status === 'approved'
                      ? 'Одобрена'
                      : s.status === 'rejected'
                        ? 'Отклонена'
                        : 'На рассмотрении'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-400">Код доступа:</span>
                  <span className="font-mono text-slate-200">
                    {revealedIds[s.id] ? s.admin_activation_code : '••••-••••'}
                  </span>
                  <button onClick={() => toggleReveal(s.id)} className="text-slate-400 hover:text-white">
                    {revealedIds[s.id] ? 'Скрыть' : 'Показать'}
                  </button>
                  <button onClick={() => copyText(s.admin_activation_code, s.id)} className="text-slate-400 hover:text-white">
                    {copiedId === s.id ? 'Скопировано!' : 'Копировать'}
                  </button>
                </div>

                {s.status === 'pending' ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleSchoolStatus(s.id, 'approved')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-medium"
                    >
                      ✓ Одобрить
                    </button>
                    <button
                      onClick={() => handleSchoolStatus(s.id, 'rejected')}
                      className="px-3 py-1.5 bg-red-600/80 hover:bg-red-600 rounded-lg text-xs font-medium"
                    >
                      ✕ Отклонить
                    </button>
                  </div>
                ) : (
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                      s.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {s.status === 'approved' ? 'Одобрена' : 'Отклонена'}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}