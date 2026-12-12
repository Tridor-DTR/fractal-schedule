export type FilterField = 'teacher' | 'room' | 'subject' | 'class'

export type FilterCondition = {
  id: string
  operatorWithPrev: 'AND' | 'OR'
  negate: boolean
  field: FilterField
  value: string
}

export type LessonContext = {
  teacherId?: string | null
  roomId?: string | null
  subjectId?: string | null
  classIds: string[]
}

export function evaluateFilterChain(conditions: FilterCondition[], lesson: LessonContext): boolean {
  if (!conditions || conditions.length === 0) return true

  const checkSingle = (cond: FilterCondition): boolean => {
    if (!cond.value) return true
    let match = false
    if (cond.field === 'teacher') match = lesson.teacherId === cond.value
    if (cond.field === 'room') match = lesson.roomId === cond.value
    if (cond.field === 'subject') match = lesson.subjectId === cond.value
    if (cond.field === 'class') match = lesson.classIds.includes(cond.value)
    return cond.negate ? !match : match
  }

  let result = checkSingle(conditions[0])

  for (let i = 1; i < conditions.length; i++) {
    const cond = conditions[i]
    const currentMatch = checkSingle(cond)
    if (cond.operatorWithPrev === 'AND') {
      result = result && currentMatch
    } else {
      result = result || currentMatch
    }
  }

  return result
}
