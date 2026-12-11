import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import User from '../models/User';
import UserNotification from '../models/UserNotification';
import { sendMulticastNotification } from '../config/firebaseAdmin';
import {
  startPrayerNotificationScheduler,
  stopPrayerNotificationScheduler,
} from './prayerNotificationScheduler';

jest.mock('../config/redis', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    setEx: jest.fn(),
  },
}));

jest.mock('../models/User', () => ({
  __esModule: true,
  default: {
    find: jest.fn(),
  },
}));

jest.mock('../models/UserNotification', () => ({
  __esModule: true,
  default: {
    create: jest.fn(),
  },
}));

jest.mock('../config/firebaseAdmin', () => ({
  sendMulticastNotification: jest.fn(),
}));

const mockedUser = User as unknown as { find: jest.Mock };
const mockedUserNotification = UserNotification as unknown as { create: jest.Mock };
const mockedSendMulticast = sendMulticastNotification as jest.Mock;

describe('prayerNotificationScheduler minute-aligned live dispatch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockedUserNotification.create.mockResolvedValue({});
    mockedSendMulticast.mockResolvedValue({ successCount: 1, failureCount: 0, responses: [] });
  });

  afterEach(() => {
    stopPrayerNotificationScheduler();
    jest.useRealTimers();
  });

  it('fires push immediately at :00.050s when prayer minute arrives without waiting 60s', async () => {
    // 12:14:57.000 UTC -> 3 seconds before 12:15 UTC
    jest.setSystemTime(new Date('2026-12-11T12:14:57.000Z'));

    mockedUser.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: '507f1f77bcf86cd799439011',
            fcmTokens: ['token-1'],
            prayerPush: {
              enabled: true,
              latitude: 51.5074,
              longitude: -0.1278,
              timezone: 'UTC',
              timesDate: '2026-12-11',
              times: {
                Fajr: '06:00',
                Dhuhr: '12:15',
                Asr: '14:15',
                Maghrib: '15:55',
                Isha: '17:30',
              },
            },
            preferences: {
              notifications: {
                prayerAlerts: {
                  dhuhr: { enabled: true },
                },
              },
            },
          },
        ]),
      }),
    });

    startPrayerNotificationScheduler();

    // Flush initial 12:14:57 tick (Dhuhr is 12:15, so nothing yet)
    await jest.advanceTimersByTimeAsync(100);
    expect(mockedSendMulticast).not.toHaveBeenCalled();

    // Advance 3.1 seconds to 12:15:00.200 UTC -> exact minute top fires immediately
    await jest.advanceTimersByTimeAsync(3100);

    expect(mockedSendMulticast).toHaveBeenCalledTimes(1);
    expect(mockedSendMulticast).toHaveBeenCalledWith(
      ['token-1'],
      expect.any(String),
      expect.any(String),
      expect.objectContaining({
        type: 'adhan',
        prayer: 'Dhuhr',
        playAdhan: '1',
      }),
      { dataOnly: true }
    );
  });
});
