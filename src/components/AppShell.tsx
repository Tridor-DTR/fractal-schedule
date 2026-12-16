'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Calendar,
  Wrench,
  ChevronDown,
  ChevronRight,
  Layers,
  Database,
  KeyRound,
  User,
} from 'lucide-react'
import { ThemeConfig, DEFAULT_THEMES } from '@/components/ScheduleToolbar'

type AppShellProps = {
  profile: any
  school: any
  theme?: ThemeConfig
  children: React.ReactNode
}

export default function AppShell({ profile, school, theme, children }: AppShellProps) {
  const pathname = usePathname()
  const [adminOpen, setAdminOpen] = useState(true)

  const activeTheme = theme || profile?.theme_config || DEFAULT_THEMES.dark.config

  // --- НАЧАЛО ЗАМЕНЫ ---
  const rolesArr: string[] = Array.isArray(profile?.roles)
    ? profile.roles
    : profile?.role
    ? [profile.role]
    : []

  const isStaff =
    rolesArr.includes('scheduler') ||
    rolesArr.includes('admin') ||
    rolesArr.includes('editor')

  const displayName = profile?.display_name || profile?.full_name || 'Пользователь'

  const roleTitle = isStaff
    ? 'Составитель (Завуч)'
    : rolesArr.includes('teacher')
    ? 'Учитель'
    : rolesArr.includes('parent')
    ? 'Родитель'
    : 'Ученик'
  // --- КОНЕЦ ЗАМЕНЫ ---

  const fontClass =
    activeTheme.font === 'mono'
      ? 'font-mono'
      : activeTheme.font === 'serif'
      ? 'font-serif'
      : 'font-sans'

  const adminLinks = [
    {
      href: '/school/builder',
      activePaths: ['/school/builder', '/school/overrides'],
      label: 'Сетка и замены',
      icon: Layers,
    },
    {
      href: '/school/manage',
      activePaths: ['/school/manage', '/school/teachers', '/school/bells'],
      label: 'База школы',
      icon: Database,
    },
    {
      href: '/school/invites',
      activePaths: ['/school/invites'],
      label: 'Коды приглашения',
      icon: KeyRound,
    },
  ]

  const isScheduleActive = pathname === '/schedule'
  const isProfileActive = pathname === '/profile'
  const isAdminSectionActive = pathname.startsWith('/school')

  return (
    <div
      className={`min-h-screen flex flex-col md:flex-row transition-colors duration-200 ${fontClass}`}
      style={{
        backgroundColor: activeTheme.bg,
        color: activeTheme.text,
        ['--app-bg' as any]: activeTheme.bg,
        ['--app-card' as any]: activeTheme.card,
        ['--app-accent' as any]: activeTheme.accent,
        ['--app-text' as any]: activeTheme.text,
      }}
    >
      {/* БОКОВАЯ ПАНЕЛЬ (ПК И ПЛАНШЕТ) */}
      <aside
        className="no-print hidden md:flex md:w-64 shrink-0 flex-col justify-between border-r p-4"
        style={{
          backgroundColor: activeTheme.card,
          borderColor: 'rgba(148, 163, 184, 0.2)',
        }}
      >
        <div className="space-y-6">
          {/* Логотип и школа */}
          <Link href="/schedule" className="flex items-center gap-2.5 group">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-base text-white shrink-0"
              style={{ backgroundColor: activeTheme.accent }}
            >
              Ф
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base leading-none">Фрактал</div>
              <div className="text-[11px] opacity-60 truncate mt-1">
                {school?.name || 'Учебное заведение'}
              </div>
            </div>
          </Link>

          {/* Главное меню */}
          <nav className="space-y-1.5">
            <Link
              href="/schedule"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition"
              style={{
                backgroundColor: isScheduleActive ? activeTheme.accent : 'transparent',
                color: isScheduleActive ? '#ffffff' : activeTheme.text,
              }}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>Расписание</span>
            </Link>

            {isStaff && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setAdminOpen(!adminOpen)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-black/20 opacity-85 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span>Управление школой</span>
                  </span>
                  {adminOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                  )}
                </button>

                {adminOpen && (
                  <div className="space-y-0.5 mt-1 pl-2">
                    {adminLinks.map((item) => {
                      const Icon = item.icon
                      const active = item.activePaths.some((p) => pathname.startsWith(p))
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition"
                          style={{
                            backgroundColor: active ? activeTheme.accent : 'transparent',
                            color: active ? '#ffffff' : activeTheme.text,
                            opacity: active ? 1 : 0.75,
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        {/* ЕДИНСТВЕННАЯ КНОПКА ПРОФИЛЯ ВНИЗУ ПАНЕЛИ */}
        <div className="pt-4 border-t" style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}>
          <Link
            href="/profile"
            className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition hover:bg-black/20"
            style={{
              backgroundColor: isProfileActive ? activeTheme.accent : 'transparent',
              color: isProfileActive ? '#ffffff' : activeTheme.text,
            }}
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 text-white"
              style={{
                backgroundColor: isProfileActive ? 'rgba(0,0,0,0.25)' : activeTheme.accent,
              }}
            >
              {displayName[0]?.toUpperCase() || 'П'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{displayName}</div>
              <div className="text-[10px] opacity-70 truncate">{roleTitle} • Настройки</div>
            </div>
          </Link>
        </div>
      </aside>

      {/* РАБОЧАЯ ОБЛАСТЬ */}
      <main className="flex-1 p-4 md:p-6 pb-24 md:pb-6 overflow-x-hidden max-w-[1500px] w-full mx-auto">
        {children}
      </main>

      {/* НИЖНЯЯ ПАНЕЛЬ НАВИГАЦИИ (ТЕЛЕФОН) */}
      <nav
        className="no-print md:hidden fixed bottom-0 inset-x-0 border-t px-2 py-2 flex items-center justify-around gap-1 z-40 overflow-x-auto no-scrollbar"
        style={{
          backgroundColor: activeTheme.card,
          borderColor: 'rgba(148, 163, 184, 0.2)',
        }}
      >
        <Link
          href="/schedule"
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2 shrink-0"
          style={{ color: isScheduleActive ? activeTheme.accent : activeTheme.text, opacity: isScheduleActive ? 1 : 0.65 }}
        >
          <Calendar className="w-4 h-4" />
          <span>Расписание</span>
        </Link>

        {isStaff &&
          adminLinks.map((item) => {
            const Icon = item.icon
            const active = item.activePaths.some((p) => pathname.startsWith(p))
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2 shrink-0"
                style={{ color: active ? activeTheme.accent : activeTheme.text, opacity: active ? 1 : 0.65 }}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label.split(' ')[0]}</span>
              </Link>
            )
          })}

        <Link
          href="/profile"
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2 shrink-0"
          style={{ color: isProfileActive ? activeTheme.accent : activeTheme.text, opacity: isProfileActive ? 1 : 0.65 }}
        >
          <User className="w-4 h-4" />
          <span>Профиль</span>
        </Link>
      </nav>
    </div>
  )
}
