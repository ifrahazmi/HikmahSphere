import { renderHook, act } from '@testing-library/react';
import { usePrayerNotificationChecker } from './usePrayerNotificationChecker';

const mockAddSystemNotification = jest.fn();

jest.mock('./useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1', name: 'Test' } }),
}));

jest.mock('../contexts/NotificationContext', () => ({
  useNotification: () => ({
    addSystemNotification: mockAddSystemNotification,
  }),
}));

jest.mock('../utils/adhanAudio', () => ({
  playAdhanAudio: jest.fn(),
  setupAdhanAudioUnlock: jest.fn(),
}));

jest.mock('react-hot-toast', () => jest.fn());

describe('usePrayerNotificationChecker live exact-second timing', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.localStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('fires live notification at exact :00 second of prayer time instead of polling late', () => {
    // 12:14:55.000 local time — 5 seconds before Dhuhr at 12:15
    const startTime = new Date(2026, 11, 11, 12, 14, 55, 0);
    jest.setSystemTime(startTime);

    const prayerTimes = {
      Fajr: '05:00',
      Dhuhr: '12:15',
      Asr: '15:30',
      Maghrib: '17:55',
      Isha: '19:15',
    };

    const prefs = {
      fajr: { enabled: true, sound: true },
      dhuhr: { enabled: true, sound: true },
      asr: { enabled: true, sound: true },
      maghrib: { enabled: true, sound: true },
      isha: { enabled: true, sound: true },
    };

    renderHook(() => usePrayerNotificationChecker(prayerTimes, prefs));

    expect(mockAddSystemNotification).not.toHaveBeenCalled();

    // Advance exactly 5.1 seconds to 12:15:00.100 (exact prayer start!)
    act(() => {
      jest.advanceTimersByTime(5100);
    });

    expect(mockAddSystemNotification).toHaveBeenCalledTimes(1);
    expect(mockAddSystemNotification).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      'info',
      expect.objectContaining({
        type: 'adhan',
        prayer: 'Dhuhr',
      })
    );

    // Advancing more time in same minute must NOT double-fire
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(mockAddSystemNotification).toHaveBeenCalledTimes(1);
  });
});
