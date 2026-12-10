'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Calendar, Sparkles, ShieldCheck, Building2, ArrowRight, CheckCircle2 } from 'lucide-react'

export default function HomePage() {
  const supabase = createClient()
  const [showSchoolModal, setShowSchoolModal] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    name: '',
    city: '',
    contact_email: '',
    director_phone: '',
  })

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
    return `${part1}-${part2}`
  }

  async function handleSchoolRequest(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error: insertError } = await supabase.from('schools').insert({
      name: form.name,
      city: form.city,
      contact_email: form.contact_email,
      director_phone: form.director_phone,
      admin_activation_code: generateCode(),
      student_invite_code: generateCode(),
    })

    setLoading(false)
    if (insertError) {
      setError('Ошибка отправки заявки: ' + insertError.message)
    } else {
      setSubmitted(true)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white">
      {/* Шапка */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl tracking-tight">Фрактал</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth"
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition"
            >
              Войти
            </Link>
            <Link
              href="/auth?mode=register"
              className="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition shadow-lg shadow-indigo-600/20"
            >
              Регистрация
            </Link>
          </div>
        </div>
      </header>

      {/* Главный блок */}
      <main className="max-w-6xl mx-auto px-4 py-16 md:py-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Умная платформа школьного расписания нового поколения
          </div>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-tight mb-6">
            Расписание, которое собирается за минуты и{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400">
              обновляется за секунду
            </span>
          </h1>
          <p className="text-lg text-slate-400 mb-10 leading-relaxed">
            Забудьте о старых программах и бесконечных PDF-файлах в мессенджерах. Единая система для
            составителей, учителей, учеников и родителей с автогенерацией, гибкими фильтрами и
            мгновенными заменами с телефона.
          </p>

          <div className="flex flex-wrap gap-4">
            <Link
              href="/auth"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl transition shadow-xl shadow-indigo-600/25"
            >
              Открыть расписание
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              onClick={() => {
                setSubmitted(false)
                setShowSchoolModal(true)
              }}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold rounded-xl transition"
            >
              <Building2 className="w-4 h-4 text-indigo-400" />
              Подключить учебное заведение
            </button>
          </div>
        </div>

        {/* Карточки преимуществ */}
        <div className="grid md:grid-cols-3 gap-6 mt-20">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Calendar className="w-8 h-8 text-indigo-400 mb-4" />
            <h3 className="font-semibold text-lg mb-2">Магнитный конструктор</h3>
            <p className="text-sm text-slate-400">
              Деление на 2, 3 и более групп, учёт методических дней, СанПиН и автогенерация прямо в браузере.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Sparkles className="w-8 h-8 text-cyan-400 mb-4" />
            <h3 className="font-semibold text-lg mb-2">Логические фильтры и темы</h3>
            <p className="text-sm text-slate-400">
              Подсветка уроков по тегам (И / ИЛИ / НЕ), живой индикатор текущего урока и настройка цветов в RGB/HEX.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <ShieldCheck className="w-8 h-8 text-emerald-400 mb-4" />
            <h3 className="font-semibold text-lg mb-2">Безопасный доступ по кодам</h3>
            <p className="text-sm text-slate-400">
              Закрытый контур школы по инвайт-кодам и мультипрофиль для учителей, которые также являются родителями.
            </p>
          </div>
        </div>
      </main>

      {/* Модальное окно заявки на подключение школы */}
      {showSchoolModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            {submitted ? (
              <div className="text-center py-6">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                <h3 className="text-xl font-bold mb-2">Заявка отправлена!</h3>
                <p className="text-sm text-slate-400 mb-6">
                  После проверки модератором код активации Главного составителя будет отправлен на указанную почту организации.
                </p>
                <button
                  onClick={() => setShowSchoolModal(false)}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-medium"
                >
                  Понятно
                </button>
              </div>
            ) : (
              <>
                <h3 className="text-xl font-bold mb-1">Заявка на подключение</h3>
                <p className="text-sm text-slate-400 mb-5">
                  Укажите данные учебного заведения для проверки и создания пространства.
                </p>
                <form onSubmit={handleSchoolRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Название школы / ВУЗа
                    </label>
                    <input
                      required
                      placeholder="МБОУ СОШ №1"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Город</label>
                    <input
                      required
                      placeholder="Альметьевск"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Официальная почта организации
                    </label>
                    <input
                      required
                      type="email"
                      placeholder="school1@edu.ru"
                      value={form.contact_email}
                      onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Телефон руководителя / завуча для связи
                    </label>
                    <input
                      required
                      type="tel"
                      placeholder="+7 (999) 000-00-00"
                      value={form.director_phone}
                      onChange={(e) => setForm({ ...form, director_phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  )}

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSchoolModal(false)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-sm font-medium transition"
                    >
                      Отмена
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl text-sm font-medium transition"
                    >
                      {loading ? 'Отправка...' : 'Отправить заявку'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Подвал */}
      <footer className="border-t border-slate-800/80 py-6">
        <div className="max-w-6xl mx-auto px-4 text-center text-xs text-slate-500">
          Проект «Фрактал» • Школьное расписание нового поколения
        </div>
      </footer>
    </div>
  )
}