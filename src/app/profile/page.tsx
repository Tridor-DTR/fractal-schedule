'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AppShell, { FullScreenLoader } from '@/components/AppShell'
import { ThemeConfig, FALLBACK_THEME, PATTERNS, themeEmoji, hairlineBorder, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

export default function ProfilePage() {
  const supabase = createClient()
  const router = useRouter()

  const [userEmail, setUserEmail] = useState('')
  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [classes, setClasses] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [displayName, setDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passMsg, setPassMsg] = useState('')

  const [theme, setTheme] = useState<ThemeConfig>(FALLBACK_THEME)
  const [notifications, setNotifications] = useState({
    overrides: true,
    bells: true,
    telegram: false,
  })

  // Модалка добавления ребёнка / другой школы
  const [showAddChild, setShowAddChild] = useState(false)
  const [childSchoolCode, setChildSchoolCode] = useState('')
  const [targetSchoolForChild, setTargetSchoolForChild] = useState<any>(null)
  const [targetClassesForChild, setTargetClassesForChild] = useState<any[]>([])
  const [selectedChildClassId, setSelectedChildClassId] = useState('')
  const [childLabelName, setChildLabelName] = useState('')
  const [childError, setChildError] = useState('')

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return router.push('/auth')
    setUserEmail(user.email || '')

    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    if (!prof?.school_id) return router.push('/dashboard')

    setProfile(prof)
    setDisplayName(prof.display_name || prof.full_name || '')
    if (prof.theme_config && prof.theme_config.bg) {
      setTheme({ ...FALLBACK_THEME, ...prof.theme_config })
    }
    if (prof.notification_settings) {
      setNotifications({ ...notifications, ...prof.notification_settings })
    }

    const [{ data: sch }, { data: cls }, { data: tch }] = await Promise.all([
      supabase.from('schools').select('*').eq('id', prof.school_id).single(),
      supabase.from('classes').select('*').eq('school_id', prof.school_id).order('sort_order').order('name'),
      supabase.from('teachers').select('*').eq('school_id', prof.school_id).order('full_name'),
    ])

    setSchool(sch)
    setClasses(cls || [])
    setTeachers(tch || [])
    setTargetSchoolForChild(sch)
    setTargetClassesForChild(cls || [])
    if (cls && cls.length > 0) setSelectedChildClassId(cls[0].id)

    setLoading(false)
  }

  useEffect(() => {
    init()
  }, [])

  async function saveProfilePatch(patch: Record<string, any>) {
    if (!profile) return
    const updated = { ...profile, ...patch }
    setProfile(updated)
    await supabase.from('profiles').update(patch).eq('id', profile.id)
  }

  async function handleSaveAccount() {
    await saveProfilePatch({ display_name: displayName.trim() || profile.full_name })
    alert('Данные профиля сохранены!')
  }

  async function handleChangePassword() {
    setPassMsg('')
    if (newPassword.length < 6) {
      setPassMsg('Пароль должен быть не короче 6 символов')
      return
    }
    if (newPassword !== confirmPassword) {
      setPassMsg('Пароли не совпадают')
      return
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) {
      setPassMsg(error.message)
    } else {
      setNewPassword('')
      setConfirmPassword('')
      setPassMsg('Пароль успешно обновлён!')
    }
  }

  async function handleFindOtherSchool() {
    setChildError('')
    const code = childSchoolCode.trim().toUpperCase()
    if (!code) return
    const { data: sch } = await supabase
      .from('schools')
      .select('*')
      .eq('student_invite_code', code)
      .maybeSingle()

    if (!sch) {
      setChildError('Школа с таким кодом не найдена')
      return
    }

    const { data: cls } = await supabase
      .from('classes')
      .select('*')
      .eq('school_id', sch.id)
      .order('sort_order')
      .order('name')

    setTargetSchoolForChild(sch)
    setTargetClassesForChild(cls || [])
    if (cls && cls.length > 0) setSelectedChildClassId(cls[0].id)
  }

  async function handleConfirmAddChild() {
    if (!profile || !targetSchoolForChild || !selectedChildClassId) return
    const cls = targetClassesForChild.find((c) => c.id === selectedChildClassId)
    const label = childLabelName.trim()
      ? `${cls?.name || ''} (${childLabelName.trim()})`
      : `${cls?.name || ''} • ${targetSchoolForChild.name}`

    const currentPins = Array.isArray(profile.pinned_targets) ? profile.pinned_targets : []
    const nextPins = [
      ...currentPins,
      {
        type: 'class',
        id: selectedChildClassId,
        label,
        schoolId: targetSchoolForChild.id,
        schoolName: targetSchoolForChild.name,
      },
    ]

    const nextRoles = Array.from(new Set([...(profile.roles || []), 'parent']))
    await saveProfilePatch({ pinned_targets: nextPins, roles: nextRoles })
    setShowAddChild(false)
    setChildLabelName('')
    setChildSchoolCode('')
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/')
  }

  if (loading) {
    return <FullScreenLoader label="Загрузка профиля..." theme={theme} />
  }

  const rolesArr: string[] = Array.isArray(profile?.roles) ? profile.roles : []
  const isStaff = rolesArr.includes('scheduler') || rolesArr.includes('teacher')
  const pins = Array.isArray(profile?.pinned_targets) ? profile.pinned_targets : []

  return (
    <AppShell profile={profile} school={school} theme={theme}>
      <div className="max-w-2xl space-y-5">
        <h1 className="text-xl md:text-2xl font-extrabold">Профиль, безопасность и оформление</h1>

        {/* Блок 1: Аккаунт, Email и смена пароля */}
        <div
          className="border rounded-2xl p-5 space-y-4 text-xs"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="font-bold text-sm">Аккаунт и безопасность</div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <div className="opacity-70 mb-1">Отображаемое имя</div>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
            </div>
            <div>
              <div className="opacity-70 mb-1">Электронная почта (Email)</div>
              <input
                type="email"
                disabled
                value={userEmail}
                className="w-full p-2.5 rounded-xl bg-black/15 border border-slate-500/15 opacity-70"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveAccount}
            className="px-4 py-2 rounded-xl text-white font-semibold"
            style={{ backgroundColor: theme.accent }}
          >
            Сохранить имя
          </button>

          <div className="pt-3 border-t border-slate-500/15 space-y-2">
            <div className="font-semibold opacity-80">Смена пароля</div>
            <div className="grid sm:grid-cols-3 gap-2">
              <input
                type="password"
                placeholder="Новый пароль"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <input
                type="password"
                placeholder="Повторите пароль"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
              <button
                type="button"
                onClick={handleChangePassword}
                className="p-2.5 rounded-xl bg-black/30 border border-slate-500/30 font-semibold hover:opacity-80"
              >
                Обновить пароль
              </button>
            </div>
            {passMsg && <div className="text-amber-400 font-medium">{passMsg}</div>}
          </div>
        </div>

        {/* Блок 2: Настройка главного экрана (Классы / Дети / Учитель) */}
        <div
          className="border rounded-2xl p-5 space-y-4 text-xs"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="font-bold text-sm">Настройка главного экрана при входе</div>

          {isStaff ? (
            <div className="space-y-3">
              <div>
                <div className="opacity-70 mb-1">Ваша карточка в списке учителей:</div>
                <select
                  value={profile.teacher_id || ''}
                  onChange={async (e) => {
                    const tid = e.target.value || null
                    await saveProfilePatch({ teacher_id: tid, pinned_targets: [] })
                  }}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
                >
                  <option value="">Не привязано</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id} className="bg-slate-900">
                      {t.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="opacity-70 mb-1">Классное руководство (отдельная вкладка в расписании):</div>
                <select
                  value={profile.lead_class_id || ''}
                  onChange={async (e) => {
                    const cid = e.target.value || null
                    await saveProfilePatch({ lead_class_id: cid, pinned_targets: [] })
                  }}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
                >
                  <option value="">Нет классного руководства</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-900">
                      {c.name} класс
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <div className="opacity-70 mb-1">Основной класс при входе:</div>
                <select
                  value={profile.lead_class_id || ''}
                  onChange={async (e) => {
                    const cid = e.target.value
                    const cls = classes.find((c) => c.id === cid)
                    const nextPins = cls
                      ? [{ type: 'class', id: cls.id, label: cls.name, schoolId: school?.id, schoolName: school?.name }, ...pins.slice(1)]
                      : pins
                    await saveProfilePatch({ lead_class_id: cid, pinned_targets: nextPins })
                  }}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-900">
                      {c.name} класс ({school?.name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="opacity-70 mb-1">Закреплённые вкладки детей / классов (включая другие школы):</div>
                <div className="space-y-1.5">
                  {pins.map((p: any, idx: number) => (
                    <div
                      key={`${p.id}_${idx}`}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-black/25 border border-slate-500/20"
                    >
                      <div>
                        <div className="font-semibold">{p.label}</div>
                        <div className="text-[10px] opacity-60">{p.schoolName || school?.name}</div>
                      </div>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const next = pins.filter((_: any, i: number) => i !== idx)
                            await saveProfilePatch({ pinned_targets: next })
                          }}
                          className="text-rose-400 hover:underline"
                        >
                          Удалить
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddChild(true)}
                  className="mt-2 px-3.5 py-2 rounded-xl text-white font-semibold"
                  style={{ backgroundColor: theme.accent }}
                >
                  + Добавить ребёнка / другую школу
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Блок 3: Уведомления */}
        <div
          className="border rounded-2xl p-5 space-y-2.5 text-xs"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="font-bold text-sm">Способы уведомлений</div>
          {[
            ['overrides', 'Уведомлять о заменах и отмене уроков'],
            ['bells', 'Уведомлять об изменении расписания звонков'],
            ['telegram', 'Дублировать уведомления в Telegram-бот'],
          ].map(([key, title]) => {
            const active = !!(notifications as any)[key]
            return (
              <div
                key={key}
                onClick={async () => {
                  const next = { ...notifications, [key]: !active }
                  setNotifications(next)
                  await saveProfilePatch({ notification_settings: next })
                }}
                className="flex items-center justify-between p-2.5 rounded-xl bg-black/20 cursor-pointer select-none"
              >
                <span>{title}</span>
                <input type="checkbox" checked={active} onChange={() => {}} className="pointer-events-none" />
              </div>
            )
          })}
        </div>

        {/* Блок 4: Оформление и цветовая схема */}
        <div
          className="border rounded-2xl p-5 space-y-4 text-xs"
          style={{ backgroundColor: theme.card, borderColor: hairlineBorder(theme.bg) }}
        >
          <div className="font-bold text-sm">Оформление и цветовая схема</div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {Object.entries(DEFAULT_THEMES).map(([k, item]) => {
              const active =
                theme.bg.toLowerCase() === item.config.bg.toLowerCase() &&
                theme.accent.toLowerCase() === item.config.accent.toLowerCase()
              return (
                <button
                  key={k}
                  type="button"
                  onClick={async () => {
                    const next = { ...theme, ...item.config }
                    setTheme(next)
                    await saveProfilePatch({ theme_config: next })
                  }}
                  className={`text-left rounded-2xl border p-3 transition-all duration-200 hover:-translate-y-0.5 ${
                    active ? 'ring-2' : ''
                  }`}
                  style={{
                    backgroundColor: item.config.bg,
                    color: item.config.text,
                    borderColor: hairlineBorder(item.config.bg),
                    ['--tw-ring-color' as any]: item.config.accent,
                  }}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <span>{themeEmoji(item.name)}</span>
                    <span className="truncate">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5">
                    <span
                      className="w-5 h-5 rounded-full border border-black/10"
                      style={{ backgroundColor: item.config.accent }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-black/10"
                      style={{ backgroundColor: item.config.card }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-black/10"
                      style={{ backgroundColor: item.config.text, opacity: 0.85 }}
                    />
                  </div>
                </button>
              )
            })}
          </div>

          <div>
            <div className="opacity-70 mb-1.5">Фоновый узор (как в Telegram)</div>
            <div className="flex flex-wrap gap-2">
              {PATTERNS.map((p) => {
                const active = (theme.pattern || 'none') === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={async () => {
                      const next = { ...theme, pattern: p.id }
                      setTheme(next)
                      await saveProfilePatch({ theme_config: next })
                    }}
                    className="px-3 py-1.5 rounded-xl border font-semibold transition-all duration-200"
                    style={{
                      borderColor: active ? theme.accent : hairlineBorder(theme.bg),
                      backgroundColor: active ? `${theme.accent}1F` : `${theme.text}08`,
                      color: active ? theme.accent : theme.text,
                    }}
                  >
                    {p.name}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['bg', 'Фон'],
              ['card', 'Карточки'],
              ['accent', 'Акцент'],
              ['text', 'Текст'],
            ].map(([k, name]) => (
              <div key={k}>
                <div className="opacity-70 mb-1">{name}</div>
                <input
                  type="color"
                  value={(theme as any)[k]}
                  onChange={async (e) => {
                    const next = { ...theme, [k]: e.target.value }
                    setTheme(next)
                    await saveProfilePatch({ theme_config: next })
                  }}
                  className="w-full h-9 rounded-lg cursor-pointer bg-transparent"
                />
              </div>
            ))}
          </div>

          <div>
            <div className="opacity-70 mb-1">Шрифт</div>
            <select
              value={theme.font}
              onChange={async (e) => {
                const next = { ...theme, font: e.target.value as ThemeConfig['font'] }
                setTheme(next)
                await saveProfilePatch({ theme_config: next })
              }}
              className="w-full h-9 px-2 rounded-lg bg-black/25 border border-slate-500/25"
            >
              <option value="sans">Sans</option>
              <option value="mono">Mono</option>
              <option value="serif">Serif</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="px-4 py-2 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 font-semibold hover:bg-rose-500/25"
        >
          Выйти из аккаунта
        </button>
      </div>

      {/* Модалка добавления ребёнка или другой школы по коду */}
      {showAddChild && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div
            className="border rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Добавить ребёнка / школу</div>
              <button onClick={() => setShowAddChild(false)} className="opacity-60 hover:opacity-100">
                ✕
              </button>
            </div>

            <div>
              <div className="opacity-70 mb-1">
                Если ребёнок учится в другой школе — введите её инвайт-код:
              </div>
              <div className="flex gap-2">
                <input
                  placeholder="XXXX-XXXX (необязательно)"
                  value={childSchoolCode}
                  onChange={(e) => setChildSchoolCode(e.target.value)}
                  className="flex-1 p-2.5 rounded-xl bg-black/25 border border-slate-500/25 font-mono uppercase"
                />
                <button
                  type="button"
                  onClick={handleFindOtherSchool}
                  className="px-3 py-2.5 rounded-xl bg-black/30 border border-slate-500/30 font-semibold hover:opacity-80"
                >
                  Найти
                </button>
              </div>
              {childError && <div className="text-rose-400 mt-1">{childError}</div>}
            </div>

            <div className="text-[11px] opacity-70">
              Выбранная школа: {targetSchoolForChild?.name}
            </div>

            <div>
              <div className="opacity-70 mb-1">Класс ребёнка:</div>
              <select
                value={selectedChildClassId}
                onChange={(e) => setSelectedChildClassId(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              >
                {targetClassesForChild.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900">
                    {c.name} класс
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="opacity-70 mb-1">Имя ребёнка (для подписи вкладки):</div>
              <input
                placeholder="Например: Катя"
                value={childLabelName}
                onChange={(e) => setChildLabelName(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25"
              />
            </div>

            <button
              type="button"
              onClick={handleConfirmAddChild}
              className="w-full py-2.5 rounded-xl text-white font-semibold"
              style={{ backgroundColor: theme.accent }}
            >
              Добавить вкладку в расписание
            </button>
          </div>
        </div>
      )}
    </AppShell>
  )
}