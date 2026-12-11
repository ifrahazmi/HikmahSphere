import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from './useAuth';
import { useNotification } from '../contexts/NotificationContext';
import { playAdhanAudio, setupAdhanAudioUnlock } from '../utils/adhanAudio';
import { getLocalDateKey, hasAdhanFiredToday, markAdhanFiredToday } from '../utils/adhanStorage';
import { getPrayerNotificationCopy, isFridayLocal } from '../utils/fridayPrayerNotification';

interface PrayerTimes {
  Fajr: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

interface NotificationPreferences {
  [key: string]: {
    enabled: boolean;
    sound: boolean;
  };
}

const prayerOrder = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// Robustly parse prayer time strings. Handles 24h ("17:30"), values with a
// timezone suffix ("17:30 (EET)"), and 12h with meridian ("5:30 PM").
const timeStringToMinutes = (timeStr: string): number | null => {
  if (!timeStr) return null;

  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;

  if (/\b(am|pm)\b/i.test(timeStr)) {
    const meridian = (timeStr.match(/\b(am|pm)\b/i)?.[1] || '').toLowerCase();
    if (meridian === 'pm' && hours < 12) hours += 12;
    if (meridian === 'am' && hours === 12) hours = 0;
  }

  return (hours % 24) * 60 + minutes;
};

export const usePrayerNotificationChecker = (
  prayerTimes: PrayerTimes | null,
  notificationPrefs: NotificationPreferences | null
) => {
  const { user } = useAuth();
  const { addSystemNotification } = useNotification();
  const exactTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifiedPrayersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!prayerTimes || !user || !notificationPrefs) {
      return;
    }

    setupAdhanAudioUnlock();

    const checkUpcomingPrayers = () => {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const today = getLocalDateKey(now);
      const friday = isFridayLocal(now);

      prayerOrder.forEach((prayer) => {
        const timeStr = prayerTimes[prayer];
        if (!timeStr) return;

        const prayerMinutes = timeStringToMinutes(timeStr);
        if (prayerMinutes === null) return;

        // Fire live exactly at the prayer's start minute (HH:MM:00 - HH:MM:59)
        if (prayerMinutes === currentMinutes) {
          const prayerKey = `${today}-${prayer}`;

          if (!notifiedPrayersRef.current.has(prayerKey) && !hasAdhanFiredToday(prayer, now)) {
            const prefs = notificationPrefs[prayer.toLowerCase()];
            if (prefs?.enabled) {
              const copy = getPrayerNotificationCopy(prayer, friday);
              const adhanNotificationId = `adhan-${today}-${prayer.toLowerCase()}`;

              markAdhanFiredToday(prayer, now);
              notifiedPrayersRef.current.add(prayerKey);

              addSystemNotification(
                copy.title,
                copy.body,
                'info',
                { type: 'adhan', prayer, notificationId: adhanNotificationId }
              );

              toast(`Time for ${copy.toastLabel}`);

              if (prefs.sound) {
                playAdhanAudio();
              }

              if (notifiedPrayersRef.current.size > 20) {
                const arr = Array.from(notifiedPrayersRef.current);
                notifiedPrayersRef.current = new Set(arr.slice(-10));
              }
            }
          }
        }
      });
    };

    const scheduleExactNextPrayer = () => {
      if (exactTimeoutRef.current) {
        clearTimeout(exactTimeoutRef.current);
        exactTimeoutRef.current = null;
      }

      const now = new Date();
      const currentMs = now.getTime();
      let nearestDelayMs: number | null = null;

      prayerOrder.forEach((prayer) => {
        const timeStr = prayerTimes[prayer];
        if (!timeStr) return;
        const prayerMinutes = timeStringToMinutes(timeStr);
        if (prayerMinutes === null) return;

        const prefs = notificationPrefs[prayer.toLowerCase()];
        if (!prefs?.enabled) return;

        const targetDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          Math.floor(prayerMinutes / 60),
          prayerMinutes % 60,
          0,
          50
        );
        const delayMs = targetDate.getTime() - currentMs;
        if (delayMs > 0 && (nearestDelayMs === null || delayMs < nearestDelayMs)) {
          nearestDelayMs = delayMs;
        }
      });

      if (nearestDelayMs !== null) {
        // Clamp to 30 minutes max before re-evaluating to handle device sleep/clock drift
        const clampedDelay = Math.min(nearestDelayMs, 30 * 60 * 1000);
        exactTimeoutRef.current = setTimeout(() => {
          checkUpcomingPrayers();
          scheduleExactNextPrayer();
        }, clampedDelay);
      }
    };

    const runAndReschedule = () => {
      checkUpcomingPrayers();
      scheduleExactNextPrayer();
    };

    runAndReschedule();
    fallbackIntervalRef.current = setInterval(runAndReschedule, 15000);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        runAndReschedule();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      if (exactTimeoutRef.current) {
        clearTimeout(exactTimeoutRef.current);
      }
      if (fallbackIntervalRef.current) {
        clearInterval(fallbackIntervalRef.current);
      }
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [prayerTimes, user, notificationPrefs, addSystemNotification]);
};

export default usePrayerNotificationChecker;
