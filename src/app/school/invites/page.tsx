'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AppShell from '@/components/AppShell'
import { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

export default function SchoolInvitesPage() {
  const supabase = createClient()
  const router = useRouter()

  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEMES.dark.config)
  const [revealed, setRevealed] = useState(false)
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null)
  const [loading, setLoading] = useState(true)

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    return `${part1}-${part2}`
  }

  async function init() {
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
    setLoading(false)
  }

  useEffect(() => {
    init()
  }, [])

  async function handleRegenerate() {
    if (!school) return
    if (!confirm('Сгенерировать новый код? Старый код перестанет работать для новых пользователей.')) return
    const nextCode = generateCode()
    await supabase.from('schools').update({ student_invite_code: nextCode }).eq('id', school.id)
    setSchool({ ...school, student_invite_code: nextCode })
  }

  function copyValue(val: string, kind: 'code' | 'link') {
    navigator.clipboard.writeText(val)
    setCopiedType(kind)
    setTimeout(() => setCopiedType(null), 2000)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: theme.bg, color: theme.text }}>
        Загрузка...
      </div>
    )
  }

  return (
    <AppShell profile={profile} school={school} theme={theme}>
      <div className="max-w-2xl space-y-5">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold">🔑 Коды приглашения в школу</h1>
          <p className="text-xs opacity-70 mt-1">
            Передайте этот код или прямую ссылку ученикам, родителям и учителям для подключения к расписанию {school?.name}.
          </p>
        </div>

        <div
          className="border rounded-2xl p-5 space-y-4 text-xs"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div>
            <div className="opacity-70 mb-1.5">Единый код подключения к школе:</div>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="font-mono text-2xl font-extrabold tracking-widest px-4 py-2 rounded-xl bg-black/25 border border-slate-500/25"
                style={{ color: theme.accent }}
              >
                {revealed ? school?.student_invite_code : '••••-••••'}
              </span>
              <button
                type="button"
                onClick={() => setRevealed(!revealed)}
                className="px-3 py-2 rounded-xl bg-black/25 border border-slate-500/25 font-semibold hover:opacity-80"
              >
                {revealed ? 'Скрыть' : 'Показать код'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-500/15">
            <button
              type="button"
              onClick={() => copyValue(school?.student_invite_code || '', 'code')}
              className="px-4 py-2.5 rounded-xl text-white font-semibold"
              style={{ backgroundColor: theme.accent }}
            >
              {copiedType === 'code' ? '✓ Код скопирован!' : '📋 Скопировать код'}
            </button>

            <button
              type="button"
              onClick={() =>
                copyValue(`${typeof window !== 'undefined' ? window.location.origin : ''}/auth?code=${school?.student_invite_code}`, 'link')
              }
              className="px-4 py-2.5 rounded-xl bg-black/25 border border-slate-500/25 font-semibold hover:opacity-80"
            >
              {copiedType === 'link' ? '✓ Ссылка скопирована!' : '🔗 Скопировать ссылку для входа'}
            </button>

            <button
              type="button"
              onClick={handleRegenerate}
              className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-semibold hover:opacity-80"
            >
              🔄 Обновить код
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
