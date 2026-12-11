import {
  formatNotificationAgeAndTime,
  getStartOfCurrentDayIso,
  groupNotificationsByDate,
  isPreviousDayNotification,
} from './notificationTime';

describe('notificationTime utility', () => {
  const fixedNow = new Date('2026-12-11T18:00:00.000Z');

  it('formats notifications under 1 minute as Just now with clock time', () => {
    const ts = new Date(fixedNow.getTime() - 25 * 1000).toISOString();
    const formatted = formatNotificationAgeAndTime(ts, fixedNow);
    expect(formatted.isValid).toBe(true);
    expect(formatted.relativeLabel).toBe('Just now');
    expect(formatted.displayText).toContain('Just now · ');
  });

  it('formats notifications under 1 hour in mins ago with clock time', () => {
    const ts = new Date(fixedNow.getTime() - 15 * 60 * 1000).toISOString();
    const formatted = formatNotificationAgeAndTime(ts, fixedNow);
    expect(formatted.relativeLabel).toBe('15 mins ago');
    expect(formatted.displayText).toContain('15 mins ago · ');
  });

  it('formats notifications under 24 hours in hrs ago with clock time', () => {
    const ts = new Date(fixedNow.getTime() - 5 * 60 * 60 * 1000).toISOString();
    const formatted = formatNotificationAgeAndTime(ts, fixedNow);
    expect(formatted.relativeLabel).toBe('5 hrs ago');
    expect(formatted.displayText).toContain('5 hrs ago · ');
  });

  it('formats notifications between 1 and 6 days as day(s) ago with clock time', () => {
    const oneDayAgo = new Date(fixedNow.getTime() - 26 * 60 * 60 * 1000).toISOString();
    const threeDaysAgo = new Date(fixedNow.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();

    const f1 = formatNotificationAgeAndTime(oneDayAgo, fixedNow);
    const f3 = formatNotificationAgeAndTime(threeDaysAgo, fixedNow);

    expect(f1.relativeLabel).toBe('1 day ago');
    expect(f1.displayText).toContain('1 day ago · ');
    expect(f3.relativeLabel).toBe('3 days ago');
    expect(f3.displayText).toContain('3 days ago · ');
  });

  it('formats notifications 7+ days old with full date and clock time', () => {
    const tenDaysAgo = new Date(fixedNow.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();
    const formatted = formatNotificationAgeAndTime(tenDaysAgo, fixedNow);

    expect(formatted.relativeLabel).toBe(formatted.dateLabel);
    expect(formatted.displayText).toBe(`${formatted.dateLabel} · ${formatted.exactTime}`);
  });

  it('groups multiple notifications on the same day under date headers sorted newest-first', () => {
    const n1 = { id: '1', timestamp: '2026-12-11T17:30:00.000Z' };
    const n2 = { id: '2', timestamp: '2026-12-11T14:00:00.000Z' };
    const n3 = { id: '3', timestamp: '2026-12-09T12:00:00.000Z' };
    const n4 = { id: '4', timestamp: '2026-12-01T08:15:00.000Z' };

    const groups = groupNotificationsByDate([n2, n4, n1, n3], fixedNow);

    expect(groups.length).toBeGreaterThanOrEqual(3);
    expect(groups[0].items.map((item) => item.id)).toEqual(['1', '2']);
    expect(groups[0].headerLabel).toContain('Today');
  });

  it('handles invalid timestamps safely without throwing', () => {
    const formatted = formatNotificationAgeAndTime('not-a-date', fixedNow);
    expect(formatted.isValid).toBe(false);
    expect(formatted.displayText).toBe('Unknown time');
  });

  it('distinguishes previous-day notifications from current-day notifications using local midnight', () => {
    const localTodayStart = new Date(
      fixedNow.getFullYear(),
      fixedNow.getMonth(),
      fixedNow.getDate(),
      0,
      0,
      0,
      0
    );
    const justBeforeMidnight = new Date(localTodayStart.getTime() - 1).toISOString();
    const atMidnightToday = localTodayStart.toISOString();
    const laterToday = new Date(localTodayStart.getTime() + 60 * 60 * 1000).toISOString();

    expect(getStartOfCurrentDayIso(fixedNow)).toBe(atMidnightToday);
    expect(isPreviousDayNotification(justBeforeMidnight, fixedNow)).toBe(true);
    expect(isPreviousDayNotification(atMidnightToday, fixedNow)).toBe(false);
    expect(isPreviousDayNotification(laterToday, fixedNow)).toBe(false);
    expect(isPreviousDayNotification('invalid-ts', fixedNow)).toBe(false);
  });
});

