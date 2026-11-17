export interface ActivityRecord {
  activity_date: string // YYYY-MM-DD
  duration_seconds: number
  pages_studied?: number
  xp_earned?: number
}

export interface HeatmapDay {
  date: string // YYYY-MM-DD
  month: string // Jan, Feb...
  dayOfWeek: number // 0-6
  active: boolean
  intensity: 0 | 1 | 2 | 3 // 0 = empty, 1 = low, 2 = medium, 3 = high
}

export interface StreakStats {
  currentStreak: number
  longestStreak: number
  totalActiveDays: number
  heatmap: HeatmapDay[]
}

/**
 * Normalizes Date object to UTC midnight YYYY-MM-DD string.
 */
export function formatDateKey(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Calculates user streak, longest streak, and heatmap matrix.
 */
export function calculateStreakStats(
  activities: ActivityRecord[],
  referenceDate: Date = new Date()
): StreakStats {
  if (!activities || activities.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      heatmap: generateHeatmap([], referenceDate),
    }
  }

  // Filter unique dates with non-zero activity
  const activeDateSet = new Set<string>()
  for (const act of activities) {
    if (act.duration_seconds > 0 || (act.pages_studied && act.pages_studied > 0) || (act.xp_earned && act.xp_earned > 0)) {
      activeDateSet.add(act.activity_date)
    }
  }

  const sortedDates = Array.from(activeDateSet).sort()
  const totalActiveDays = sortedDates.length

  if (totalActiveDays === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      heatmap: generateHeatmap([], referenceDate),
    }
  }

  // Calculate current streak
  const todayStr = formatDateKey(referenceDate)
  const yesterday = new Date(referenceDate)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayStr = formatDateKey(yesterday)

  let currentStreak = 0

  // If user was active today or yesterday, count streak backward
  if (activeDateSet.has(todayStr) || activeDateSet.has(yesterdayStr)) {
    const checkDate = new Date(activeDateSet.has(todayStr) ? referenceDate : yesterday)

    while (activeDateSet.has(formatDateKey(checkDate))) {
      currentStreak++
      checkDate.setDate(checkDate.getDate() - 1)
    }
  } else {
    currentStreak = 0
  }

  // Calculate longest streak across all history
  let longestStreak = 0
  let tempStreak = 0
  let prevDate: Date | null = null

  for (const dateStr of sortedDates) {
    const [y, m, d] = dateStr.split('-').map(Number)
    const currentDate = new Date(y, m - 1, d)

    if (!prevDate) {
      tempStreak = 1
    } else {
      const diffMs = currentDate.getTime() - prevDate.getTime()
      const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000))

      if (diffDays === 1) {
        tempStreak++
      } else if (diffDays > 1) {
        tempStreak = 1
      }
    }

    if (tempStreak > longestStreak) {
      longestStreak = tempStreak
    }

    prevDate = currentDate
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    totalActiveDays,
    heatmap: generateHeatmap(activities, referenceDate),
  }
}

/**
 * Generates past 60 days activity heatmap data.
 */
function generateHeatmap(activities: ActivityRecord[], referenceDate: Date): HeatmapDay[] {
  const activityMap = new Map<string, number>()
  for (const act of activities) {
    activityMap.set(act.activity_date, act.duration_seconds || 60)
  }

  const days: HeatmapDay[] = []
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  // 40 days back to current date
  for (let i = 39; i >= 0; i--) {
    const d = new Date(referenceDate)
    d.setDate(d.getDate() - i)
    const dateKey = formatDateKey(d)
    const duration = activityMap.get(dateKey) || 0
    const active = duration > 0

    let intensity: 0 | 1 | 2 | 3 = 0
    if (active) {
      if (duration > 3600) intensity = 3
      else if (duration > 1800) intensity = 2
      else intensity = 1
    }

    days.push({
      date: dateKey,
      month: monthNames[d.getMonth()],
      dayOfWeek: d.getDay(),
      active,
      intensity,
    })
  }

  return days
}
