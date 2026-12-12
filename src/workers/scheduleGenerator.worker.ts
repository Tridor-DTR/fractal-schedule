export type GeneratorWeights = {
  teacherWindows: number
  classWindows: number
  sanpin: number
  pairedLessons: number
}

export type GeneratorInput = {
  days: number[]
  slots: number[]
  subjects: any[]
  teachers: any[]
  cards: any[]
  fixedEntries: any[]
  weights: GeneratorWeights
}

export type GeneratedEntry = {
  card_id: string
  day_of_week: number
  slot_number: number
}

type LessonUnit = {
  unitId: number
  card: any
  fixed: boolean
  day: number
  slot: number
}

function getSubjectDifficulty(subject: any): number {
  if (typeof subject?.difficulty_score === 'number') return subject.difficulty_score
  const name = (subject?.name || '').toLowerCase()
  if (/(матем|алгебр|геометр|физик|хими|иностран|англ|немец|франц|информат)/.test(name)) return 10
  if (/(русск|биолог|истор|обществозн|географ|литератур)/.test(name)) return 7
  return 4
}

self.onmessage = (e: MessageEvent<GeneratorInput>) => {
  const { days, slots, subjects, teachers, cards, fixedEntries, weights } = e.data

  const subjectMap = new Map(subjects.map((s) => [s.id, s]))
  const teacherMap = new Map(teachers.map((t) => [t.id, t]))

  const units: LessonUnit[] = []
  let uid = 1

  const placedByCard = new Map<string, number>()
  fixedEntries.forEach((fe) => {
    placedByCard.set(fe.card_id, (placedByCard.get(fe.card_id) || 0) + 1)
    const card = cards.find((c) => c.id === fe.card_id)
    if (card) {
      units.push({
        unitId: uid++,
        card,
        fixed: true,
        day: fe.day_of_week,
        slot: fe.slot_number,
      })
    }
  })

  const unplacedUnits: LessonUnit[] = []
  cards.forEach((card) => {
    const already = placedByCard.get(card.id) || 0
    const left = Math.max(0, (card.hours_per_week || 0) - already)
    for (let i = 0; i < left; i++) {
      unplacedUnits.push({
        unitId: uid++,
        card,
        fixed: false,
        day: -1,
        slot: -1,
      })
    }
  })

  function canPlace(unit: LessonUnit, day: number, slot: number, currentUnits: LessonUnit[]): boolean {
    const card = unit.card
    const teacher = card.teacher_id ? teacherMap.get(card.teacher_id) : null

    if (teacher?.availability?.[`${day}_${slot}`]) {
      return false
    }

    let sameSubjectCountToday = 0

    for (let i = 0; i < currentUnits.length; i++) {
      const other = currentUnits[i]
      if (other.unitId === unit.unitId || other.day === -1) continue

      const oc = other.card
      const sameClass = card.class_ids.some((cid: string) => oc.class_ids.includes(cid))

      if (other.day === day && sameClass && oc.subject_id === card.subject_id && oc.subgroup_id === card.subgroup_id) {
        sameSubjectCountToday++
        if (!card.prefer_paired || sameSubjectCountToday >= 2) return false
        if (Math.abs(other.slot - slot) !== 1) return false
      }

      if (other.day === day && other.slot === slot) {
        if (card.teacher_id && oc.teacher_id === card.teacher_id) return false
        if (card.room_id && oc.room_id === card.room_id) return false
        if (sameClass) {
          if (!card.subgroup_id || !oc.subgroup_id || card.subgroup_id === oc.subgroup_id) {
            return false
          }
        }
      }
    }

    return true
  }

  unplacedUnits.sort((a, b) => {
    const tA = a.card.teacher_id ? Object.keys(teacherMap.get(a.card.teacher_id)?.availability || {}).length : 0
    const tB = b.card.teacher_id ? Object.keys(teacherMap.get(b.card.teacher_id)?.availability || {}).length : 0
    return tB - tA
  })

  const allPossibleSlots: Array<{ day: number; slot: number }> = []
  for (const d of days) {
    for (const s of slots) {
      allPossibleSlots.push({ day: d, slot: s })
    }
  }

  for (const unit of unplacedUnits) {
    const candidates = [...allPossibleSlots].sort((a, b) => a.slot - b.slot + (Math.random() - 0.5) * 0.5)
    for (const cand of candidates) {
      if (canPlace(unit, cand.day, cand.slot, units)) {
        unit.day = cand.day
        unit.slot = cand.slot
        units.push(unit)
        break
      }
    }
    if (unit.day === -1) {
      units.push(unit)
    }
  }

  function calculatePenalty(state: LessonUnit[]): number {
    let penalty = 0
    const classDaySlots = new Map<string, number[]>()
    const teacherDaySlots = new Map<string, number[]>()

    for (const u of state) {
      if (u.day === -1) {
        penalty += 5000
        continue
      }

      const sub = subjectMap.get(u.card.subject_id)
      const diff = getSubjectDifficulty(sub)

      if (weights.sanpin > 0) {
        if (diff >= 8 && (u.slot === 1 || u.slot >= 6)) {
          penalty += weights.sanpin * 3
        }
        if (diff <= 4 && (u.slot === 2 || u.slot === 3)) {
          penalty += weights.sanpin * 1
        }
      }

      for (const cid of u.card.class_ids) {
        const key = `${cid}_${u.day}`
        const arr = classDaySlots.get(key) || []
        arr.push(u.slot)
        classDaySlots.set(key, arr)
      }

      if (u.card.teacher_id) {
        const tKey = `${u.card.teacher_id}_${u.day}`
        const arr = teacherDaySlots.get(tKey) || []
        arr.push(u.slot)
        teacherDaySlots.set(tKey, arr)
      }
    }

    if (weights.classWindows > 0) {
      classDaySlots.forEach((sl) => {
        const uniq = Array.from(new Set(sl)).sort((a, b) => a - b)
        if (uniq.length > 0) {
          const minS = uniq[0]
          const maxS = uniq[uniq.length - 1]
          const windows = maxS - minS + 1 - uniq.length
          penalty += windows * weights.classWindows * 12
          if (minS > 1) penalty += (minS - 1) * weights.classWindows * 6
        }
      })
    }

    if (weights.teacherWindows > 0) {
      teacherDaySlots.forEach((sl) => {
        const uniq = Array.from(new Set(sl)).sort((a, b) => a - b)
        if (uniq.length > 1) {
          const windows = uniq[uniq.length - 1] - uniq[0] + 1 - uniq.length
          penalty += windows * weights.teacherWindows * 8
        }
      })
    }

    if (weights.pairedLessons > 0) {
      for (let i = 0; i < state.length; i++) {
        for (let j = i + 1; j < state.length; j++) {
          const a = state[i]
          const b = state[j]
          if (
            a.day !== -1 &&
            a.day === b.day &&
            a.card.subject_id === b.card.subject_id &&
            a.card.subgroup_id === b.card.subgroup_id &&
            a.card.class_ids[0] === b.card.class_ids[0]
          ) {
            const isAdjacent = Math.abs(a.slot - b.slot) === 1
            if (a.card.prefer_paired && isAdjacent) {
              penalty -= weights.pairedLessons * 10
            } else if (!a.card.prefer_paired) {
              penalty += weights.pairedLessons * 15
            }
          }
        }
      }
    }

    return penalty
  }

  const movable = units.filter((u) => !u.fixed)
  if (movable.length > 0 && allPossibleSlots.length > 0) {
    let currentPenalty = calculatePenalty(units)
    const iterations = 25000

    for (let step = 0; step < iterations; step++) {
      const idx = Math.floor(Math.random() * movable.length)
      const target = movable[idx]
      const oldDay = target.day
      const oldSlot = target.slot

      const randSlot = allPossibleSlots[Math.floor(Math.random() * allPossibleSlots.length)]
      if (randSlot.day === oldDay && randSlot.slot === oldSlot) continue

      if (canPlace(target, randSlot.day, randSlot.slot, units)) {
        target.day = randSlot.day
        target.slot = randSlot.slot
        const newPenalty = calculatePenalty(units)

        const temp = Math.max(0.1, 1 - step / iterations) * 15
        if (newPenalty <= currentPenalty || Math.random() < Math.exp((currentPenalty - newPenalty) / temp)) {
          currentPenalty = newPenalty
        } else {
          target.day = oldDay
          target.slot = oldSlot
        }
      }
    }
  }

  const generated: GeneratedEntry[] = units
    .filter((u) => !u.fixed && u.day !== -1 && u.slot !== -1)
    .map((u) => ({
      card_id: u.card.id,
      day_of_week: u.day,
      slot_number: u.slot,
    }))

  self.postMessage({ generated })
}
