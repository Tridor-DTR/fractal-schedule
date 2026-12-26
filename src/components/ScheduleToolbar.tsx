'use client'

import { useState } from 'react'
import { Filter, Palette, Plus, Trash2, EyeOff, Sun, Moon, RotateCcw } from 'lucide-react'
import { PATTERNS, type PatternId } from './FractalPatterns'
import { FilterCondition, FilterField } from '@/lib/filterEngine'

export { PATTERNS }
export type { PatternId }

export type ThemeConfig = {
  bg: string
  card: string
  accent: string
  text: string
  font: 'sans' | 'mono' | 'serif'
  pattern?: PatternId
}

// Тема по умолчанию для новых пользователей — светлая «Telegram Sky»
export const DEFAULT_THEME_ID = 'sky'

export const DEFAULT_THEMES: Record<string, { name: string; config: ThemeConfig }> = {
  sky: {
    name: 'Telegram Sky',
    config: { bg: '#F4F7FB', card: '#FFFFFF', accent: '#0EA5E9', text: '#0F172A', font: 'sans' },
  },
  graphite: {
    name: 'Ночной графит',
    config: { bg: '#0F1117', card: '#171A23', accent: '#38BDF8', text: '#F1F5F9', font: 'sans' },
  },
  neon: {
    name: 'Неон (Киберпанк)',
    config: { bg: '#090A10', card: '#11131F', accent: '#00F0FF', text: '#E2F5FF', font: 'sans' },
  },
  emerald: {
    name: 'Изумруд',
    config: { bg: '#022c22', card: '#064e3b', accent: '#10b981', text: '#ecfdf5', font: 'sans' },
  },
}

/** Тема приложения по умолчанию (используется вместо удалённой тёмной «Космос») */
export const FALLBACK_THEME: ThemeConfig = DEFAULT_THEMES[DEFAULT_THEME_ID].config

/** Иконка для названия темы в списках пресетов */
export function themeEmoji(name: string): string {
  if (/sky|дневн|светл/i.test(name)) return '☀️'
  if (/неон|cyber|кибер/i.test(name)) return '⚡'
  if (/изумруд|emerald/i.test(name)) return '🌿'
  return '🌙'
}

/** Тонкая полупрозрачная рамка карточек в стиле Telegram/Linear (адаптивна к светлым темам) */
export function hairlineBorder(bg: string): string {
  const hex = (bg || '').replace('#', '')
  if (hex.length !== 6) return 'rgba(255, 255, 255, 0.08)'
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.55 ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)'
}

type Props = {
  teachers: any[]
  rooms: any[]
  subjects: any[]
  classes: any[]
  filters: FilterCondition[]
  setFilters: (f: FilterCondition[]) => void
  hideUnmatched: boolean
  setHideUnmatched: (v: boolean) => void
  theme: ThemeConfig
  onSaveTheme: (t: ThemeConfig) => void
}

export default function ScheduleToolbar({
  teachers,
  rooms,
  subjects,
  classes,
  filters,
  setFilters,
  hideUnmatched,
  setHideUnmatched,
  theme,
  onSaveTheme,
}: Props) {
  const [openPanel, setOpenPanel] = useState<'none' | 'filters' | 'theme'>('none')

  function addFilter() {
    const defaultVal = teachers[0]?.id || rooms[0]?.id || subjects[0]?.id || classes[0]?.id || ''
    const newCond: FilterCondition = {
      id: Math.random().toString(36).slice(2, 9),
      operatorWithPrev: 'AND',
      negate: false,
      field: 'teacher',
      value: defaultVal,
    }
    setFilters([...filters, newCond])
  }

  function updateFilter(id: string, patch: Partial<FilterCondition>) {
    setFilters(filters.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  }

  function removeFilter(id: string) {
    setFilters(filters.filter((f) => f.id !== id))
  }

  function getOptionsForField(field: FilterField) {
    if (field === 'teacher') return teachers.map((t) => ({ id: t.id, label: t.full_name }))
    if (field === 'room') return rooms.map((r) => ({ id: r.id, label: `Каб. ${r.name}` }))
    if (field === 'subject') return subjects.map((s) => ({ id: s.id, label: s.name }))
    return classes.map((c) => ({ id: c.id, label: c.name }))
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setOpenPanel(openPanel === 'filters' ? 'none' : 'filters')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition"
          style={{
            backgroundColor: filters.length > 0 || openPanel === 'filters' ? theme.accent : theme.card,
            borderColor: 'rgba(148,163,184,0.2)',
            color: filters.length > 0 || openPanel === 'filters' ? '#ffffff' : theme.text,
          }}
        >
          <Filter className="w-3.5 h-3.5" />
          Фильтры {filters.length > 0 && `(${filters.length})`}
        </button>

        <button
          onClick={() => setOpenPanel(openPanel === 'theme' ? 'none' : 'theme')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition"
          style={{
            backgroundColor: openPanel === 'theme' ? theme.accent : theme.card,
            borderColor: 'rgba(148,163,184,0.2)',
            color: openPanel === 'theme' ? '#ffffff' : theme.text,
          }}
        >
          <Palette className="w-3.5 h-3.5" /> Оформление и цвета
        </button>
      </div>

      {openPanel === 'filters' && (
        <div
          className="p-4 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold uppercase tracking-wider opacity-75">
              Логические фильтры (И / ИЛИ / НЕ)
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideUnmatched}
                onChange={(e) => setHideUnmatched(e.target.checked)}
                className="rounded accent-indigo-500"
              />
              <EyeOff className="w-3.5 h-3.5 opacity-70" />
              <span>Скрывать неподходящие (вместо затемнения)</span>
            </label>
          </div>

          <div className="space-y-2">
            {filters.map((f, idx) => {
              const opts = getOptionsForField(f.field)
              return (
                <div key={f.id} className="flex flex-wrap items-center gap-2 text-xs">
                  {idx > 0 && (
                    <select
                      value={f.operatorWithPrev}
                      onChange={(e) => updateFilter(f.id, { operatorWithPrev: e.target.value as 'AND' | 'OR' })}
                      className="px-2.5 py-1.5 rounded-lg font-bold bg-black/30 border border-white/15"
                    >
                      <option value="AND" className="bg-slate-900">И</option>
                      <option value="OR" className="bg-slate-900">ИЛИ</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => updateFilter(f.id, { negate: !f.negate })}
                    className={`px-2.5 py-1.5 rounded-lg font-bold border transition ${
                      f.negate ? 'bg-rose-600 border-rose-500 text-white' : 'bg-black/20 border-white/10 opacity-60'
                    }`}
                  >
                    НЕ
                  </button>

                  <select
                    value={f.field}
                    onChange={(e) => {
                      const newField = e.target.value as FilterField
                      const firstVal = getOptionsForField(newField)[0]?.id || ''
                      updateFilter(f.id, { field: newField, value: firstVal })
                    }}
                    className="px-3 py-1.5 rounded-lg bg-black/30 border border-white/15"
                  >
                    <option value="teacher" className="bg-slate-900">Учитель</option>
                    <option value="room" className="bg-slate-900">Кабинет</option>
                    <option value="subject" className="bg-slate-900">Предмет</option>
                    <option value="class" className="bg-slate-900">Класс</option>
                  </select>

                  <select
                    value={f.value}
                    onChange={(e) => updateFilter(f.id, { value: e.target.value })}
                    className="px-3 py-1.5 rounded-lg bg-black/30 border border-white/15 min-w-[160px]"
                  >
                    {opts.map((o) => (
                      <option key={o.id} value={o.id} className="bg-slate-900">
                        {o.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => removeFilter(f.id)}
                    className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={addFilter}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
              style={{ backgroundColor: theme.accent }}
            >
              <Plus className="w-3.5 h-3.5" /> Добавить условие
            </button>
            {filters.length > 0 && (
              <button
                type="button"
                onClick={() => setFilters([])}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-black/20 hover:bg-black/30"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Сбросить всё
              </button>
            )}
          </div>
        </div>
      )}

      {openPanel === 'theme' && (
        <div
          className="p-4 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75 mr-2">Готовые темы:</span>
            {Object.entries(DEFAULT_THEMES).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => onSaveTheme({ ...theme, ...item.config })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition hover:opacity-85"
                style={{ borderColor: hairlineBorder(theme.bg), backgroundColor: `${theme.text}14` }}
              >
                {(key === 'sky' || key === 'light') ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {item.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75 mr-2">Фон-паттерн:</span>
            {PATTERNS.map((p) => {
              const active = (theme.pattern || 'none') === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSaveTheme({ ...theme, pattern: p.id })}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium border transition hover:opacity-90"
                  style={{
                    borderColor: active ? theme.accent : hairlineBorder(theme.bg),
                    backgroundColor: active ? theme.accent : `${theme.text}10`,
                    color: active ? '#ffffff' : theme.text,
                  }}
                >
                  {p.name}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {[
              { key: 'bg', title: 'Фон страницы' },
              { key: 'card', title: 'Карточки' },
              { key: 'accent', title: 'Акцент' },
              { key: 'text', title: 'Текст' },
            ].map((c) => (
              <div key={c.key} className="space-y-1">
                <span className="block opacity-70">{c.title}</span>
                <div className="flex items-center gap-2 bg-black/20 p-1.5 rounded-lg border border-white/10">
                  <input
                    type="color"
                    value={theme[c.key as keyof ThemeConfig]}
                    onChange={(e) => onSaveTheme({ ...theme, [c.key]: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-[10px] opacity-80">
                    {theme[c.key as keyof ThemeConfig]}
                  </span>
                </div>
              </div>
            ))}

            <div className="space-y-1">
              <span className="block opacity-70">Шрифт</span>
              <select
                value={theme.font}
                onChange={(e) => onSaveTheme({ ...theme, font: e.target.value as ThemeConfig['font'] })}
                className="w-full px-2 py-2 rounded-lg bg-black/20 border border-white/10 text-xs"
              >
                <option value="sans" className="bg-slate-900">Sans (обычный)</option>
                <option value="mono" className="bg-slate-900">Mono</option>
                <option value="serif" className="bg-slate-900">Serif</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
