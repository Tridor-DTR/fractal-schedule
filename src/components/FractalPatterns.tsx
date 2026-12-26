'use client'

/* ------------------------------------------------------------------ */
/*  Фоновые SVG-паттерны в духе Telegram (очень низкая непрозрачность) */
/* ------------------------------------------------------------------ */

export type PatternId = 'none' | 'geometry' | 'winter' | 'school'

export const PATTERNS: { id: PatternId; name: string }[] = [
  { id: 'none', name: 'Без узора' },
  { id: 'geometry', name: 'Геометрия / Фракталы' },
  { id: 'winter', name: 'Зима (снежинки и ёлки)' },
  { id: 'school', name: 'Школа (книги и формулы)' },
]

type TileDef = { size: number; body: string }

const TILES: Record<Exclude<PatternId, 'none'>, TileDef> = {
  // Ковер Серпинского 3 уровня + акцентные квадраты (сетка 96×96)
  geometry: {
    size: 96,
    body: `
      <g fill="currentColor" opacity="0.55">
        ${[0, 1, 2]
          .map((i) =>
            [0, 1, 2]
              .map((j) =>
                i === 1 && j === 1
                  ? ''
                  : `<rect x="${i * 32 + 8}" y="${j * 32 + 8}" width="16" height="16" rx="2"/>`
              )
              .join('')
          )
          .join('')}
      </g>
      <g stroke="currentColor" stroke-width="1.4" fill="none">
        ${[0, 1, 2]
          .map((i) =>
            [0, 1, 2]
              .map((j) =>
                i === 1 && j === 1
                  ? ''
                  : `<rect x="${i * 32 + 11}" y="${j * 32 + 11}" width="10" height="10" rx="1.5"/>`
              )
              .join('')
          )
          .join('')}
        <circle cx="48" cy="48" r="7"/>
        <circle cx="48" cy="48" r="2.5" fill="currentColor" stroke="none"/>
      </g>`,
  },
  // Снежинки и ёлки (сетка 110×110)
  winter: {
    size: 110,
    body: `
      <g stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round">
        <!-- снежинка 1 -->
        <g transform="translate(24,26)">
          <line x1="-10" y1="0" x2="10" y2="0"/>
          <line x1="-5" y1="-8.66" x2="5" y2="8.66"/>
          <line x1="-5" y1="8.66" x2="5" y2="-8.66"/>
          <path d="M -6 -2 L -8.5 -4.5 M -6 2 L -8.5 4.5 M 6 -2 L 8.5 -4.5 M 6 2 L 8.5 4.5"/>
        </g>
        <!-- снежинка 2 (малая) -->
        <g transform="translate(86,84) scale(0.7)">
          <line x1="-10" y1="0" x2="10" y2="0"/>
          <line x1="-5" y1="-8.66" x2="5" y2="8.66"/>
          <line x1="-5" y1="8.66" x2="5" y2="-8.66"/>
        </g>
        <!-- ёлка -->
        <g transform="translate(80,28)">
          <path d="M 0 -14 L 8 -2 L 4 -2 L 11 8 L -11 8 L -4 -2 L -8 -2 Z"/>
          <line x1="0" y1="8" x2="0" y2="13"/>
        </g>
        <!-- ёлка малая -->
        <g transform="translate(26,86) scale(0.75)">
          <path d="M 0 -14 L 8 -2 L 4 -2 L 11 8 L -11 8 L -4 -2 L -8 -2 Z"/>
          <line x1="0" y1="8" x2="0" y2="13"/>
        </g>
      </g>
      <circle cx="55" cy="55" r="2" fill="currentColor" opacity="0.6"/>`,
  },
  // Книги, ручка и формулы (сетка 120×120)
  school: {
    size: 120,
    body: `
      <g stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <!-- открытая книга -->
        <g transform="translate(26,28)">
          <path d="M 0 0 C -7 -5 -15 -5 -21 -3 L -21 15 C -15 13 -7 13 0 18 C 7 13 15 13 21 15 L 21 -3 C 15 -5 7 -5 0 0 Z"/>
          <line x1="0" y1="0" x2="0" y2="18"/>
        </g>
        <!-- стопка книг -->
        <g transform="translate(88,88)">
          <rect x="-18" y="-3" width="36" height="8" rx="1.5"/>
          <rect x="-15" y="-12" width="31" height="8" rx="1.5" transform="rotate(-4)"/>
          <rect x="-16" y="-21" width="32" height="8" rx="1.5" transform="rotate(3)"/>
        </g>
        <!-- ручка -->
        <g transform="translate(92,26) rotate(35)">
          <path d="M -3 -14 L 3 -14 L 3 6 L 0 13 L -3 6 Z"/>
          <line x1="-3" y1="-8" x2="3" y2="-8"/>
        </g>
        <!-- формула: E = mc² -->
        <text x="14" y="98" font-size="15" font-style="italic" fill="currentColor" stroke="none" font-family="Georgia, serif">E=mc²</text>
        <!-- формула: π ≈ 3.14 -->
        <text x="66" y="58" font-size="12" font-style="italic" fill="currentColor" stroke="none" font-family="Georgia, serif">πr²</text>
        <!-- знак «+» как меловая пометка -->
        <g transform="translate(58,14)">
          <line x1="-5" y1="0" x2="5" y2="0"/>
          <line x1="0" y1="-5" x2="0" y2="5"/>
        </g>
      </g>`,
  },
}

/**
 * Контурный фоновый паттерн поверх всего AppShell.
 * Непрозрачность намеренно минимальна (0.03–0.04), чтобы не мешать чтению.
 */
export default function BackgroundPattern({
  pattern,
  color,
}: {
  pattern?: PatternId | string | null
  color: string
}) {
  if (!pattern || pattern === 'none' || !(pattern in TILES)) return null
  const tile = TILES[pattern as Exclude<PatternId, 'none'>]
  const svg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${tile.size}" height="${tile.size}" viewBox="0 0 ${tile.size} ${tile.size}" color="${color}">${tile.body}</svg>`
  )
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 opacity-[0.04]"
      style={{ backgroundImage: `url("data:image/svg+xml,${svg}")`, backgroundSize: `${tile.size}px ${tile.size}px` }}
    />
  )
}
