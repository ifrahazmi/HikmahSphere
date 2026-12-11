import User from '../models/User';
import UserNotification from '../models/UserNotification';
import { sendMulticastNotification } from '../config/firebaseAdmin';
import {
  getTodayPrayerTimes,
  getCurrentHHMMInTimezone,
  getCurrentDateKeyInTimezone,
  type ProviderPrayerTimes,
} from './prayerTimesProvider';
import { getPrayerNotificationCopy, isFridayInTimezone } from '../utils/fridayPrayerNotification';

const SECOND_GUARD_INTERVAL_MS = 20 * 1000;
let minuteAlignedTimeout: NodeJS.Timeout | null = null;
let safetyIntervalHandle: NodeJS.Timeout | null = null;
let isRunning = false;

const PRAYERS: Array<keyof ProviderPrayerTimes> = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// In-memory de-duplication so a user is notified at most once per prayer per
// local day. Key: `${userId}|${localDate}|${prayer}`. Pruned every tick.
const sentRegistry = new Map<string, number>();
const DEDUPE_RETENTION_MS = 25 * 60 * 60 * 1000; // a little over a day

const pruneRegistry = () => {
  const cutoff = Date.now() - DEDUPE_RETENTION_MS;
  for (const [key, ts] of sentRegistry.entries()) {
    if (ts < cutoff) sentRegistry.delete(key);
  }
};

const collectTokens = (user: any): string[] => {
  const tokens = new Set<string>();
  if (Array.isArray(user?.fcmTokens)) {
    user.fcmTokens.forEach((token: unknown) => {
      if (typeof token === 'string' && token.trim()) tokens.add(token.trim());
    });
  }
  if (Array.isArray(user?.notificationDevices)) {
    user.notificationDevices.forEach((device: any) => {
      if (typeof device?.token === 'string' && device.token.trim()) tokens.add(device.token.trim());
    });
  }
  return Array.from(tokens);
};

// Per-prayer toggle. Defaults to enabled when no preference has been saved.
const isPrayerEnabled = (prayerAlerts: any, prayer: string): boolean => {
  if (!prayerAlerts || typeof prayerAlerts !== 'object') return true;
  const pref = prayerAlerts[prayer.toLowerCase()];
  if (!pref || typeof pref !== 'object') return true;
  return pref.enabled !== false;
};

const runTick = async () => {
  if (isRunning) return;
  isRunning = true;

  try {
    pruneRegistry();

    const users = await User.find({
      isBlocked: { $ne: true },
      'prayerPush.enabled': { $ne: false },
      'prayerPush.latitude': { $type: 'number' },
      'prayerPush.longitude': { $type: 'number' },
      'preferences.notifications.prayers': { $ne: false },
    })
      .select('_id fcmTokens notificationDevices prayerPush preferences.notifications.prayerAlerts')
      .lean();

    if (!users.length) return;

    const fallbackServerDateKey = new Date().toISOString().slice(0, 10);

    // Phase 1: Identify unique uncached locations and pre-fetch them in parallel
    // so later users never wait sequentially on upstream HTTP requests.
    const locationLookupQueue = new Map<
      string,
      { latitude: number; longitude: number; method: number; school: number; dateKey: string }
    >();

    for (const user of users) {
      const push = (user as any).prayerPush;
      if (!push) continue;
      if (collectTokens(user).length === 0) continue;

      const method = Number(push.method) || 1;
      const school = Number(push.school) || 1;
      const timezone = typeof push.timezone === 'string' && push.timezone ? push.timezone : null;
      const userLocalDateKey = timezone ? getCurrentDateKeyInTimezone(timezone) : fallbackServerDateKey;

      const hasFreshSavedTimes =
        Boolean(timezone && push.times && push.timesDate && push.timesDate === userLocalDateKey);
      if (hasFreshSavedTimes) continue;

      const locKey = `${push.latitude.toFixed(4)}:${push.longitude.toFixed(4)}:${method}:${school}:${userLocalDateKey}`;
      if (!locationLookupQueue.has(locKey)) {
        locationLookupQueue.set(locKey, {
          latitude: push.latitude,
          longitude: push.longitude,
          method,
          school,
          dateKey: userLocalDateKey,
        });
      }
    }

    const timesByLocation = new Map<string, Awaited<ReturnType<typeof getTodayPrayerTimes>>>();
    if (locationLookupQueue.size > 0) {
      const entries = Array.from(locationLookupQueue.entries());
      const resolved = await Promise.allSettled(
        entries.map(([, req]) =>
          getTodayPrayerTimes(req.latitude, req.longitude, req.method, req.school, req.dateKey)
        )
      );
      entries.forEach(([locKey], index) => {
        const outcome = resolved[index];
        timesByLocation.set(locKey, outcome && outcome.status === 'fulfilled' ? outcome.value : null);
      });
    }

    // Phase 2: Build notification tasks and dispatch concurrently so all users
    // receive live prayer pushes simultaneously at `:00` seconds.
    const dispatchTasks: Array<Promise<void>> = [];

    for (const user of users) {
      const push = (user as any).prayerPush;
      if (!push) continue;

      const tokens = collectTokens(user);
      if (tokens.length === 0) continue;

      const method = Number(push.method) || 1;
      const school = Number(push.school) || 1;

      let timezone: string | null =
        typeof push.timezone === 'string' && push.timezone ? push.timezone : null;
      const userLocalDateKey = timezone ? getCurrentDateKeyInTimezone(timezone) : fallbackServerDateKey;

      let prayerTimes: Partial<ProviderPrayerTimes> | null = null;
      if (timezone && push.times && push.timesDate && push.timesDate === userLocalDateKey) {
        prayerTimes = push.times as Partial<ProviderPrayerTimes>;
      }

      if (!prayerTimes) {
        const locKey = `${push.latitude.toFixed(4)}:${push.longitude.toFixed(4)}:${method}:${school}:${userLocalDateKey}`;
        const computed = timesByLocation.get(locKey);
        if (!computed) continue;
        prayerTimes = computed.times;
        if (!timezone) timezone = computed.timezone;
      }

      if (!timezone) continue;

      const nowHHMM = getCurrentHHMMInTimezone(timezone);
      if (!nowHHMM) continue;
      const localDateKey = getCurrentDateKeyInTimezone(timezone);
      const friday = isFridayInTimezone(timezone);
      const prayerAlerts = (user as any)?.preferences?.notifications?.prayerAlerts;

      for (const prayer of PRAYERS) {
        const prayerTime = prayerTimes[prayer];
        if (!prayerTime || prayerTime !== nowHHMM) continue;
        if (!isPrayerEnabled(prayerAlerts, prayer)) continue;

        const dedupeKey = `${user._id.toString()}|${localDateKey}|${prayer}`;
        if (sentRegistry.has(dedupeKey)) continue;
        sentRegistry.set(dedupeKey, Date.now());

        const notificationId = `adhan-${localDateKey}-${prayer.toLowerCase()}`;
        const { title, body } = getPrayerNotificationCopy(prayer, friday);
        const data = {
          type: 'adhan',
          prayer,
          title,
          body,
          url: `/prayers?playAdhan=1&prayer=${encodeURIComponent(prayer)}`,
          notificationId,
          playAdhan: '1',
          sentAt: String(Date.now()),
        };

        dispatchTasks.push(
          (async () => {
            try {
              await sendMulticastNotification(tokens, title, body, data, { dataOnly: true });
            } catch (err) {
              console.error(`Prayer push: FCM send failed for user ${user._id}:`, err);
            }

            try {
              await UserNotification.create({
                userId: user._id,
                title,
                body,
                data,
                source: 'prayer-adhan',
                read: false,
              });
            } catch (err) {
              console.error(`Prayer push: failed to store bell notification for user ${user._id}:`, err);
            }
          })()
        );
      }
    }

    if (dispatchTasks.length > 0) {
      await Promise.allSettled(dispatchTasks);
    }
  } catch (error) {
    console.error('Prayer notification scheduler tick failed:', error);
  } finally {
    isRunning = false;
  }
};

const scheduleNextMinuteTick = () => {
  if (!safetyIntervalHandle) return;
  // Fire right after the minute boundary (:00.050s) with zero cumulative drift.
  const msUntilNextMinute = 60000 - (Date.now() % 60000) + 50;
  minuteAlignedTimeout = setTimeout(() => {
    void runTick().finally(() => {
      scheduleNextMinuteTick();
    });
  }, msUntilNextMinute);
};

export const startPrayerNotificationScheduler = () => {
  if (safetyIntervalHandle) return;
  safetyIntervalHandle = setInterval(() => {
    void runTick();
  }, SECOND_GUARD_INTERVAL_MS);
  scheduleNextMinuteTick();
  void runTick();
  console.log('Prayer (Adhan) notification scheduler started (minute-aligned live delivery)');
};

export const stopPrayerNotificationScheduler = () => {
  if (minuteAlignedTimeout) {
    clearTimeout(minuteAlignedTimeout);
    minuteAlignedTimeout = null;
  }
  if (safetyIntervalHandle) {
    clearInterval(safetyIntervalHandle);
    safetyIntervalHandle = null;
  }
};
