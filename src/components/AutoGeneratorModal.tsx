'use client'

import { useState } from 'react'
import { Sparkles, X, Loader2 } from 'lucide-react'
import { GeneratorWeights, GeneratedEntry } from '@/workers/scheduleGenerator.worker'

type Props = {
  open: boolean
  onClose: () => void
  subjects: any[]
  teachers: any[]
  cards: any[]
  entries: any[]
  onApply: (generated: GeneratedEntry[], clearExisting: boolean) => Promise<void>
}

export default function AutoGeneratorModal({
  open,
  onClose,
  subjects,
  teachers,
  cards,
  entries,
  onApply,
}: Props) {
  const [sixDays, setSixDays] = useState(false)
  const [clearExisting, setClearExisting] = useState(false)
  const [running, setRunning] = useState(false)
  const [weights, setWeights] = useState<GeneratorWeights>({
    teacherWindows: 8,
    classWindows: 9,
    sanpin: 7,
    pairedLessons: 8,
  })

  if (!open) return null

  function runGenerator() {
    setRunning(true)
    const worker = new Worker(new URL('@/workers/scheduleGenerator.worker.ts', import.meta.url))

    worker.onmessage = async (e: MessageEvent<{ generated: GeneratedEntry[] }>) => {
      await onApply(e.data.generated, clearExisting)
      worker.terminate()
      setRunning(false)
      onClose()
    }

    worker.postMessage({
      days: Array.from({ length: sixDays ? 6 : 5 }, (_, i) => i + 1),
      slots: Array.from({ length: 8 }, (_, i) => i + 1),
      subjects,
      teachers,
      cards,
      fixedEntries: clearExisting ? [] : entries,
      weights,
    })
  }

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg flex items-center gap-2 text-indigo-300">
            <Sparkles className="w-5 h-5" /> Автогенератор расписания
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Расчёт идёт прямо в вашем браузере с учётом методических дней учителей, часов в неделю и деления на группы.
          Фиксированные уроки («Разговоры о важном» и др.) поставьте в сетку заранее.
        </p>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div
            onClick={() => setSixDays(!sixDays)}
            className="flex items-center gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={sixDays}
              onChange={() => {}}
              className="accent-indigo-500 pointer-events-none"
            />
            <span>6-дневная неделя (с Сб)</span>
          </div>

          <div
            onClick={() => setClearExisting(!clearExisting)}
            className="flex items-center gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={clearExisting}
              onChange={() => {}}
              className="accent-rose-500 pointer-events-none"
            />
            <span>Очистить текущую сетку</span>
          </div>
        </div>

        <div className="space-y-3 bg-slate-950 border border-slate-800 p-4 rounded-xl text-xs">
          <div className="font-semibold text-slate-300 mb-1">Приоритеты мягких правил (0 – 10):</div>

          {[
            { key: 'classWindows', title: 'Минимизация «окон» у классов и старт с 1-го урока' },
            { key: 'teacherWindows', title: 'Минимизация «окон» у учителей' },
            { key: 'sanpin', title: 'Нормы СанПиН (сложные предметы на 2–4 уроках)' },
            { key: 'pairedLessons', title: 'Склейка спаренных уроков (с отметкой «Пара»)' },
          ].map((item) => {
            const val = weights[item.key as keyof GeneratorWeights]
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>{item.title}</span>
                  <span className="font-mono font-bold text-indigo-400">{val} / 10</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={val}
                  onChange={(e) => setWeights({ ...weights, [item.key]: Number(e.target.value) })}
                  className="w-full accent-indigo-500"
                />
              </div>
            )
          })}
        </div>

        <button
          disabled={running || cards.length === 0}
          onClick={runGenerator}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 text-white shadow-lg shadow-indigo-600/25"
        >
          {running ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Оптимизируем сетку...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" /> Сгенерировать расписание
            </>
          )}
        </button>
      </div>
    </div>
  )
}
