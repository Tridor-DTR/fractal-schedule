'use client'

import { useEffect, useState } from 'react'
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
import { ThemeConfig, FALLBACK_THEME, hairlineBorder } from '@/components/ScheduleToolbar'
import BackgroundPattern from '@/components/FractalPatterns'
import FractalLoader from '@/components/FractalLoader'

type AppShellProps = {
  profile: any
  school: any
  theme?: ThemeConfig
  children: React.ReactNode
}

export default function AppShell({ profile, school, theme, children }: AppShellProps) {
  const pathname = usePathname()
  const [adminOpen, setAdminOpen] = useState(true)
  const [contentKey, setContentKey] = useState(pathname)

  // Плавная смена контента при навигации (анимация появления)
  useEffect(() => {
    const t = setTimeout(() => setContentKey(pathname), 20)
    return () => clearTimeout(t)
  }, [pathname])

  const activeTheme = theme || profile?.theme_config || FALLBACK_THEME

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

  const fontClass =
    activeTheme.font === 'mono'
      ? 'font-mono'
      : activeTheme.font === 'serif'
      ? 'font-serif'
      : 'font-sans'

  const hair = hairlineBorder(activeTheme.bg)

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
  const isAdminSectionActive = adminLinks.some((item) =>
    item.activePaths.some((p) => pathname.startsWith(p))
  )

  return (
    <div
      className={`relative min-h-screen flex flex-col md:flex-row ${fontClass}`}
      style={{
        backgroundColor: activeTheme.bg,
        color: activeTheme.text,
        transition: 'background-color 0.3s ease, color 0.3s ease',
        ['--app-bg' as any]: activeTheme.bg,
        ['--app-card' as any]: activeTheme.card,
        ['--app-accent' as any]: activeTheme.accent,
        ['--accent' as any]: activeTheme.accent,
        ['--app-text' as any]: activeTheme.text,
        ['--app-hairline' as any]: hair,
      }}
    >
      {/* Минималистичный фоновый паттерн (как в Telegram) */}
      <BackgroundPattern pattern={activeTheme.pattern} color={activeTheme.text} />

      {/* БОКОВАЯ ПАНЕЛЬ (ПК И ПЛАНШЕТ) — лёгкая, в цвет фона, без визуальной тяжести */}
      <aside
        className="no-print hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col justify-between p-3.5"
        style={{ borderRight: `1px solid ${hair}` }}
      >
        <div className="space-y-5">
          {/* Логотип и школа */}
          <Link href="/schedule" className="flex items-center gap-2.5 group px-1.5 pt-1">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-base text-white shrink-0 transition-transform duration-300 group-hover:scale-105"
              style={{
                background: `linear-gradient(135deg, ${activeTheme.accent}, ${activeTheme.accent}CC)`,
                boxShadow: `0 6px 16px -8px ${activeTheme.accent}`,
              }}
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
          <nav className="space-y-1">
            <Link
              href="/schedule"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 hover:brightness-95"
              style={{
                backgroundColor: isScheduleActive ? activeTheme.accent : 'transparent',
                color: isScheduleActive ? '#ffffff' : activeTheme.text,
                boxShadow: isScheduleActive ? `0 6px 16px -8px ${activeTheme.accent}` : 'none',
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
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold opacity-85 transition-colors duration-200"
                  style={{
                    backgroundColor: isAdminSectionActive ? `${activeTheme.text}0A` : 'transparent',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${activeTheme.text}0D`)}
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = isAdminSectionActive
                      ? `${activeTheme.text}0A`
                      : 'transparent')
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span>Управление школой</span>
                  </span>
                  {adminOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-70 transition-transform duration-200" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 opacity-70 transition-transform duration-200" />
                  )}
                </button>

                {adminOpen && (
                  <div className="space-y-0.5 mt-1 pl-2 ml-3.5 border-l" style={{ borderColor: hair }}>
                    {adminLinks.map((item) => {
                      const Icon = item.icon
                      const active = item.activePaths.some((p) => pathname.startsWith(p))
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-200"
                          style={{
                            backgroundColor: active ? `${activeTheme.accent}1F` : 'transparent',
                            color: active ? activeTheme.accent : activeTheme.text,
                            opacity: active ? 1 : 0.7,
                          }}
                          onMouseEnter={(e) => {
                            if (!active) e.currentTarget.style.backgroundColor = `${activeTheme.text}0A`
                          }}
                          onMouseLeave={(e) => {
                            if (!active) e.currentTarget.style.backgroundColor = 'transparent'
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
        <div className="pt-3.5 border-t" style={{ borderColor: hair }}>
          <Link
            href="/profile"
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-all duration-200"
            style={{
              backgroundColor: isProfileActive ? `${activeTheme.accent}1F` : 'transparent',
              color: isProfileActive ? activeTheme.accent : activeTheme.text,
            }}
            onMouseEnter={(e) => {
              if (!isProfileActive) e.currentTarget.style.backgroundColor = `${activeTheme.text}0A`
            }}
            onMouseLeave={(e) => {
              if (!isProfileActive) e.currentTarget.style.backgroundColor = 'transparent'
            }}
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 text-white"
              style={{
                background: `linear-gradient(135deg, ${activeTheme.accent}, ${activeTheme.accent}BB)`,
                boxShadow: `0 4px 12px -6px ${activeTheme.accent}`,
              }}
            >
              {displayName[0]?.toUpperCase() || 'П'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate" style={{ color: activeTheme.text }}>
                {displayName}
              </div>
              <div className="text-[10px] opacity-70 truncate">{roleTitle} • Настройки</div>
            </div>
          </Link>
        </div>
      </aside>

      {/* РАБОЧАЯ ОБЛАСТЬ */}
      <main className="relative z-10 flex-1 p-4 md:p-6 pb-24 md:pb-8 overflow-x-hidden max-w-[1500px] w-full mx-auto">
        <div key={contentKey} className="app-content-enter">
          {children}
        </div>
      </main>

      {/* НИЖНЯЯ ПАНЕЛЬ НАВИГАЦИИ (ТЕЛЕФОН) — матовое стекло в стиле Telegram/iOS */}
      <nav
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch justify-around gap-1 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] overflow-x-auto no-scrollbar backdrop-blur-md"
        style={{
          backgroundColor: `${activeTheme.card}D9`,
          borderTop: `1px solid ${hair}`,
          boxShadow: '0 -8px 24px -16px rgba(0,0,0,0.25)',
        }}
      >
        <MobileTab
          href="/schedule"
          label="Расписание"
          icon={Calendar}
          active={isScheduleActive}
          accent={activeTheme.accent}
          textColor={activeTheme.text}
        />

        {isStaff &&
          adminLinks.map((item) => {
            const active = item.activePaths.some((p) => pathname.startsWith(p))
            return (
              <MobileTab
                key={item.href}
                href={item.href}
                label={item.label.split(' ')[0]}
                icon={item.icon}
                active={active}
                accent={activeTheme.accent}
                textColor={activeTheme.text}
              />
            )
          })}

        <MobileTab
          href="/profile"
          label="Профиль"
          icon={User}
          active={isProfileActive}
          accent={activeTheme.accent}
          textColor={activeTheme.text}
        />
      </nav>
    </div>
  )
}

/** Вкладка нижней мобильной навигации с плавным выделением активной */
function MobileTab({
  href,
  label,
  icon: Icon,
  active,
  accent,
  textColor,
}: {
  href: string
  label: string
  icon: any
  active: boolean
  accent: string
  textColor: string
}) {
  return (
    <Link
      href={href}
      className="relative flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2.5 py-1.5 rounded-2xl shrink-0 min-w-[64px] transition-all duration-200 active:scale-95"
      style={{
        color: active ? accent : textColor,
        opacity: active ? 1 : 0.6,
        backgroundColor: active ? `${accent}1A` : 'transparent',
      }}
    >
      <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 2} />
      <span>{label}</span>
      {/* Индикатор активной вкладки */}
      <span
        className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 h-[3px] rounded-full transition-all duration-300"
        style={{ backgroundColor: accent, width: active ? 16 : 0 }}
      />
    </Link>
  )
}

/** Полноэкранная заглушка загрузки с фирменным фрактал-лоадером */
export function FullScreenLoader({
  label = 'Загрузка...',
  theme,
}: {
  label?: string
  theme?: ThemeConfig
}) {
  const t = theme || FALLBACK_THEME
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center gap-4"
      style={{ backgroundColor: t.bg, color: t.text, ['--accent' as any]: t.accent }}
    >
      <FractalLoader size={56} />
      <div className="text-xs font-medium tracking-wide opacity-60 select-none">{label}</div>
    </div>
  )
}
