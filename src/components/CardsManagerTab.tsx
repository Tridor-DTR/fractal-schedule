'use client'

import React, { useState } from 'react'
import { ThemeConfig } from '@/components/ScheduleToolbar'

type Props = {
  classes: any[]
  splits: any[]
  subjects: any[]
  teachers: any[]
  rooms: any[]
  cards: any[]
  entries: any[]
  theme: ThemeConfig
  onCreateCard: (payload: {
    class_ids: string[]
    subgroup_id: string | null
    subject_id: string
    teacher_id: string | null
    room_id: string | null
    hours_per_week: number
    prefer_paired: boolean
  }) => Promise<void>
  onUpdateCardHours: (cardId: string, newHours: number) => Promise<void>
  onDeleteCard: (cardId: string) => Promise<void>
}

export default function CardsManagerTab({
  classes,
  splits,
  subjects,
  teachers,
  rooms,
  cards,
  entries,
  theme,
  onCreateCard,
  onUpdateCardHours,
  onDeleteCard,
}: Props) {
  const [filterClassId, setFilterClassId] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [duplicateWarningCard, setDuplicateWarningCard] = useState<any | null>(null)

  const [form, setForm] = useState({
    class_id: classes[0]?.id || '',
    subgroup_id: '',
    subject_id: subjects[0]?.id || '',
    teacher_id: teachers[0]?.id || '',
    room_id: rooms[0]?.id || '',
    hours_per_week: 2,
    prefer_paired: false,
  })

  const availableSplits = splits.filter((s) => s.class_id === form.class_id)
  const selectedClassObj = classes.find((c) => c.id === form.class_id)
  const selectedRoomObj = rooms.find((r) => r.id === form.room_id)

  const requiredSeats = form.subgroup_id
    ? Math.ceil((selectedClassObj?.student_count || 25) / 2)
    : selectedClassObj?.student_count || 25

  const isRoomTooSmall =
    selectedRoomObj &&
    typeof selectedRoomObj.capacity === 'number' &&
    selectedRoomObj.capacity < requiredSeats

  function openModal() {
    setDuplicateWarningCard(null)
    setForm({
      class_id: filterClassId !== 'all' ? filterClassId : classes[0]?.id || '',
      subgroup_id: '',
      subject_id: subjects[0]?.id || '',
      teacher_id: teachers[0]?.id || '',
      room_id: rooms[0]?.id || '',
      hours_per_week: 2,
      prefer_paired: false,
    })
    setShowCreateModal(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.class_id || !form.subject_id) return

    const existingDup = cards.find(
      (c) =>
        c.class_ids?.[0] === form.class_id &&
        (c.subgroup_id || '') === (form.subgroup_id || '') &&
        c.subject_id === form.subject_id &&
        (c.teacher_id || '') === (form.teacher_id || '')
    )

    if (existingDup && !duplicateWarningCard) {
      setDuplicateWarningCard(existingDup)
      return
    }

    await onCreateCard({
      class_ids: [form.class_id],
      subgroup_id: form.subgroup_id || null,
      subject_id: form.subject_id,
      teacher_id: form.teacher_id || null,
      room_id: form.room_id || null,
      hours_per_week: form.hours_per_week,
      prefer_paired: form.prefer_paired,
    })

    setDuplicateWarningCard(null)
    setShowCreateModal(false)
  }

  const visibleCards =
    filterClassId === 'all'
      ? cards
      : cards.filter((c) => Array.isArray(c.class_ids) && c.class_ids.includes(filterClassId))

  const tableNode = React.createElement(
    'table',
    { className: 'w-full border-collapse text-xs' },
    React.createElement(
      'thead',
      null,
      React.createElement(
        'tr',
        null,
        ['Класс', 'Группа', 'Предмет', 'Учитель', 'Кабинет', 'Часов в нед.', 'В сетке', 'Действие'].map((col) =>
          React.createElement('th', { key: col, className: 'p-2.5 border border-slate-500/20 bg-black/25 text-left' }, col)
        )
      )
    ),
    React.createElement(
      'tbody',
      null,
      visibleCards.length === 0
        ? React.createElement(
            'tr',
            null,
            React.createElement(
              'td',
              { colSpan: 8, className: 'p-6 text-center opacity-50 border border-slate-500/20' },
              'Карточек нагрузки пока нет. Нажмите «+ Создать карточку».'
            )
          )
        : visibleCards.map((c) => {
            const cls = classes.find((x) => x.id === c.class_ids?.[0])
            const sub = subjects.find((x) => x.id === c.subject_id)
            const tch = teachers.find((x) => x.id === c.teacher_id)
            const rm = rooms.find((x) => x.id === c.room_id)
            const placed = entries.filter((e) => e.card_id === c.id).length

            let groupText = 'Весь класс (1/1)'
            if (c.subgroup_id) {
              const sp = splits.find((s) => s.class_subgroups?.some((g: any) => g.id === c.subgroup_id))
              const sg = sp?.class_subgroups?.find((g: any) => g.id === c.subgroup_id)
              if (sp && sg) groupText = `${sg.name} (1/${sp.total_parts})`
            }

            return React.createElement(
              'tr',
              { key: c.id, className: 'hover:bg-black/15' },
              React.createElement('td', { className: 'p-2.5 border border-slate-500/20 font-bold' }, cls?.name || '—'),
              React.createElement('td', { className: 'p-2.5 border border-slate-500/20 opacity-80' }, groupText),
              React.createElement(
                'td',
                { className: 'p-2.5 border border-slate-500/20 font-semibold' },
                sub?.name || '—',
                c.prefer_paired
                  ? React.createElement(
                      'span',
                      { className: 'ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px]' },
                      'Пара'
                    )
                  : null
              ),
              React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, tch?.full_name || '—'),
              React.createElement('td', { className: 'p-2.5 border border-slate-500/20' }, rm ? `каб. ${rm.name}` : '—'),
              React.createElement(
                'td',
                { className: 'p-2.5 border border-slate-500/20' },
                React.createElement(
                  'div',
                  { className: 'inline-flex items-center gap-1.5 bg-black/25 px-2 py-1 rounded-lg border border-slate-500/20' },
                  React.createElement(
                    'button',
                    {
                      type: 'button',
                      onClick: () => c.hours_per_week > 1 && onUpdateCardHours(c.id, c.hours_per_week - 1),
                      className: 'px-1.5 font-bold hover:opacity-75',
                    },
                    '−'
                  ),
                  React.createElement('span', { className: 'font-bold w-4 text-center' }, c.hours_per_week),
                  React.createElement(
                    'button',
                    {
                      type: 'button',
                      onClick: () => onUpdateCardHours(c.id, c.hours_per_week + 1),
                      className: 'px-1.5 font-bold hover:opacity-75',
                    },
                    '+'
                  )
                )
              ),
              React.createElement(
                'td',
                { className: 'p-2.5 border border-slate-500/20 font-semibold' },
                React.createElement(
                  'span',
                  { className: placed === c.hours_per_week ? 'text-emerald-400' : 'text-amber-400' },
                  `${placed} / ${c.hours_per_week}`
                )
              ),
              React.createElement(
                'td',
                { className: 'p-2.5 border border-slate-500/20' },
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: () => {
                      if (confirm(`Удалить карточку «${cls?.name} • ${sub?.name}»?`)) {
                        onDeleteCard(c.id)
                      }
                    },
                    className: 'text-rose-400 hover:underline',
                  },
                  'Удалить'
                )
              )
            )
          })
    )
  )

  return (
    <div
      className="border rounded-2xl p-4 space-y-4 text-xs"
      style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.2)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterClassId('all')}
            className="px-3 py-1.5 rounded-xl font-semibold transition border"
            style={{
              backgroundColor: filterClassId === 'all' ? theme.accent : 'rgba(0,0,0,0.2)',
              borderColor: filterClassId === 'all' ? theme.accent : 'rgba(148,163,184,0.2)',
              color: filterClassId === 'all' ? '#ffffff' : theme.text,
            }}
          >
            Все классы ({cards.length})
          </button>
          {classes.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterClassId(c.id)}
              className="px-3 py-1.5 rounded-xl font-semibold transition border"
              style={{
                backgroundColor: filterClassId === c.id ? theme.accent : 'rgba(0,0,0,0.2)',
                borderColor: filterClassId === c.id ? theme.accent : 'rgba(148,163,184,0.2)',
                color: filterClassId === c.id ? '#ffffff' : theme.text,
              }}
            >
              {c.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openModal}
          className="px-4 py-2 rounded-xl text-white font-semibold shadow-lg"
          style={{ backgroundColor: theme.accent }}
        >
          + Создать карточку
        </button>
      </div>

      <div className="overflow-x-auto">{tableNode}</div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="border rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
            style={{ backgroundColor: theme.card, borderColor: 'rgba(148,163,184,0.25)' }}
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Новая карточка нагрузки</div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="opacity-60 hover:opacity-100">
                ✕
              </button>
            </div>

            <div>
              <div className="opacity-70 mb-1">Класс:</div>
              <select
                value={form.class_id}
                onChange={(e) => {
                  setDuplicateWarningCard(null)
                  setForm({ ...form, class_id: e.target.value, subgroup_id: '' })
                }}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900">
                    {c.name} ({c.student_count ?? 25} чел.)
                  </option>
                ))}
              </select>
            </div>

            {availableSplits.length > 0 && (
              <div>
                <div className="opacity-70 mb-1">Деление на подгруппы:</div>
                <select
                  value={form.subgroup_id}
                  onChange={(e) => {
                    setDuplicateWarningCard(null)
                    setForm({ ...form, subgroup_id: e.target.value })
                  }}
                  className="w-full p-2.5 rounded-xl bg-black/25 border border-indigo-500/40 text-sm"
                >
                  <option value="" className="bg-slate-900">Весь класс целиком (1/1)</option>
                  {availableSplits.map((sp) =>
                    sp.class_subgroups?.map((sg: any) => (
                      <option key={sg.id} value={sg.id} className="bg-slate-900">
                        {sp.name}: {sg.name} (1/{sp.total_parts})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div>
              <div className="opacity-70 mb-1">Предмет:</div>
              <select
                value={form.subject_id}
                onChange={(e) => {
                  setDuplicateWarningCard(null)
                  setForm({ ...form, subject_id: e.target.value })
                }}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="opacity-70 mb-1">Учитель:</div>
              <select
                value={form.teacher_id}
                onChange={(e) => {
                  setDuplicateWarningCard(null)
                  setForm({ ...form, teacher_id: e.target.value })
                }}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25 text-sm"
              >
                <option value="" className="bg-slate-900">Без учителя</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id} className="bg-slate-900">
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="opacity-70 mb-1">Кабинет по умолчанию:</div>
              <select
                value={form.room_id}
                onChange={(e) => setForm({ ...form, room_id: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25 text-sm"
              >
                <option value="" className="bg-slate-900">Без кабинета</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id} className="bg-slate-900">
                    Каб. {r.name} ({r.capacity ?? 30} мест)
                  </option>
                ))}
              </select>
            </div>

            {isRoomTooSmall && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px]">
                ⚠️ Внимание: в классе/группе ~{requiredSeats} чел., а в кабинете {selectedRoomObj.capacity} мест.
              </div>
            )}

            <div>
              <div className="opacity-70 mb-1">Часов в неделю:</div>
              <input
                type="number"
                min={1}
                max={20}
                value={form.hours_per_week}
                onChange={(e) => setForm({ ...form, hours_per_week: Number(e.target.value) })}
                className="w-full p-2.5 rounded-xl bg-black/25 border border-slate-500/25 text-sm font-bold text-center"
              />
            </div>

            <div
              onClick={() => setForm({ ...form, prefer_paired: !form.prefer_paired })}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-black/20 border border-slate-500/20 cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={form.prefer_paired}
                onChange={() => {}}
                className="pointer-events-none"
              />
              <span>Желательна пара</span>
            </div>

            {duplicateWarningCard && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] space-y-2">
                <div>
                  ⚠️ Такая карточка уже существует ({duplicateWarningCard.hours_per_week} ч/нед.)!
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateCardHours(
                      duplicateWarningCard.id,
                      duplicateWarningCard.hours_per_week + form.hours_per_week
                    )
                    setDuplicateWarningCard(null)
                    setShowCreateModal(false)
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold"
                >
                  Добавить +{form.hours_per_week} ч. к существующей
                </button>
              </div>
            )}

            {!duplicateWarningCard && (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-black/25 hover:bg-black/35 font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl text-white font-semibold"
                  style={{ backgroundColor: theme.accent }}
                >
                  Создать карточку
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  )
}