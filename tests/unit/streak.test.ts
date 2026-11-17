import { describe, it, expect } from 'vitest'
import {
  calculateStreakStats,
  type ActivityRecord,
} from '@/lib/dashboard/streak'

describe('Study Streak & Activity Analytics', () => {
  const refDate = new Date('2026-11-17T12:00:00Z')

  it('returns zeros for empty activity records', () => {
    const stats = calculateStreakStats([], refDate)
    expect(stats.currentStreak).toBe(0)
    expect(stats.longestStreak).toBe(0)
    expect(stats.totalActiveDays).toBe(0)
    expect(stats.heatmap.length).toBe(40)
  })

  it('recognizes 1-day streak when active today', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-17', duration_seconds: 1800, pages_studied: 5 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(1)
    expect(stats.longestStreak).toBe(1)
    expect(stats.totalActiveDays).toBe(1)
  })

  it('preserves streak when active yesterday but not yet today', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-16', duration_seconds: 1200, pages_studied: 3 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(1)
    expect(stats.longestStreak).toBe(1)
    expect(stats.totalActiveDays).toBe(1)
  })

  it('accurately counts multi-day consecutive streaks ending today', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-17', duration_seconds: 900 },
      { activity_date: '2026-11-16', duration_seconds: 1200 },
      { activity_date: '2026-11-15', duration_seconds: 1500 },
      { activity_date: '2026-11-14', duration_seconds: 1800 },
      { activity_date: '2026-11-13', duration_seconds: 2400 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(5)
    expect(stats.longestStreak).toBe(5)
    expect(stats.totalActiveDays).toBe(5)
  })

  it('preserves multi-day consecutive streak ending yesterday', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-16', duration_seconds: 1200 },
      { activity_date: '2026-11-15', duration_seconds: 1500 },
      { activity_date: '2026-11-14', duration_seconds: 1800 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(3)
    expect(stats.longestStreak).toBe(3)
  })

  it('breaks streak to 0 if last active day was 2 or more days ago', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-15', duration_seconds: 1500 },
      { activity_date: '2026-11-14', duration_seconds: 1800 },
      { activity_date: '2026-11-13', duration_seconds: 2400 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(0)
    expect(stats.longestStreak).toBe(3)
    expect(stats.totalActiveDays).toBe(3)
  })

  it('handles month boundary transitions seamlessly (Oct 31 to Nov 1)', () => {
    const novRefDate = new Date('2026-11-02T12:00:00Z')
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-02', duration_seconds: 1200 },
      { activity_date: '2026-11-01', duration_seconds: 1500 },
      { activity_date: '2026-10-31', duration_seconds: 1800 },
      { activity_date: '2026-10-30', duration_seconds: 2400 },
    ]
    const stats = calculateStreakStats(activities, novRefDate)
    expect(stats.currentStreak).toBe(4)
    expect(stats.longestStreak).toBe(4)
  })

  it('ignores activity records with zero duration, pages, and xp', () => {
    const activities: ActivityRecord[] = [
      { activity_date: '2026-11-17', duration_seconds: 0, pages_studied: 0, xp_earned: 0 },
      { activity_date: '2026-11-16', duration_seconds: 1200, pages_studied: 2 },
    ]
    const stats = calculateStreakStats(activities, refDate)
    expect(stats.currentStreak).toBe(1)
    expect(stats.totalActiveDays).toBe(1)
  })
})
