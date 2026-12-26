'use client'

/* ------------------------------------------------------------------ */
/*  Фирменный квадратный 2D-фрактал лоадер («ковёр Серпинского»)        */
/*  Сетка 3×3 с вырезанным центром, рекурсия в 3 уровня вложенности.   */
/*  Бесшовная анимация бесконечного погружения (zoom-in) через CSS     */
/*  @keyframes fractal-dive (см. globals.css). Цвет — акцент темы      */
/*  (--accent / --app-accent).                                         */
/* ------------------------------------------------------------------ */

type FractalLoaderProps = {
  size?: number
  className?: string
  /** Текст-подпись под анимацией (необязательно) */
  label?: string
}

/** Уровень 0 — просто залитый квадрат */
function Cell({ x, y, s }: { x: number; y: number; s: number }) {
  return <rect x={x} y={y} width={s} height={s} rx={s * 0.12} fill="currentColor" />
}

/** Уровень 1 — квадрат, разбитый на 9 мелких с вырезанным центром */
function Level1({ x, y, s }: { x: number; y: number; s: number }) {
  const c = s / 3
  return (
    <>
      {[0, 1, 2].map((i) =>
        [0, 1, 2].map((j) =>
          i === 1 && j === 1 ? null : <Cell key={`${i}-${j}`} x={x + i * c} y={y + j * c} s={c} />
        )
      )}
    </>
  )
}

/** Уровень 2 — каждый из 8 квадратов повторно дробится (ковёр 3 уровней) */
function Level2({ x, y, s }: { x: number; y: number; s: number }) {
  const c = s / 3
  return (
    <>
      {[0, 1, 2].map((i) =>
        [0, 1, 2].map((j) =>
          i === 1 && j === 1 ? null : <Level1 key={`${i}-${j}`} x={x + i * c} y={y + j * c} s={c} />
        )
      )}
    </>
  )
}

export default function FractalLoader({ size = 48, className = '', label }: FractalLoaderProps) {
  return (
    <div className={`inline-flex flex-col items-center gap-2.5 ${className}`}>
      <svg
        viewBox="0 0 81 81"
        width={size}
        height={size}
        role="img"
        aria-label="Загрузка"
        style={{ color: 'var(--accent, var(--app-accent, #0EA5E9))', overflow: 'hidden', borderRadius: 12 }}
      >
        {/* Маска-окно: всё, что выходит за пределы кадра, обрезается */}
        <defs>
          <clipPath id="fractal-loader-clip">
            <rect x="0" y="0" width="81" height="81" rx="6" />
          </clipPath>
        </defs>
        <g clipPath="url(#fractal-loader-clip)">
          {/*
            Движок бесшовного зума: группа масштабируется от 1 до 3.
            Через 1/3 цикла картинка совпадает сама с собой (самоподобие),
            поэтому анимация зацикливается без «прыжка».
            Фокус приближения — правый верхний периферийный квадрат (54..81, 0..27).
          */}
          <g className="fractal-dive">
            <Level2 x={0} y={0} s={81} />
          </g>
        </g>
      </svg>
      {label && (
        <span className="text-[11px] font-medium tracking-wide opacity-60 select-none">{label}</span>
      )}
    </div>
  )
}
