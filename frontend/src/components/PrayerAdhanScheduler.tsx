import { useEffect, useState } from 'react';
import usePrayerNotificationChecker from '../hooks/usePrayerNotificationChecker';
import { useNotificationPreferences } from '../hooks/useNotificationPreferences';
import { useAuth } from '../hooks/useAuth';
import { API_URL } from '../config';
import { readTodayAdhanTimes, StoredAdhanTimes, writeTodayAdhanTimes, getLocalDateKey } from '../utils/adhanStorage';

const formatDDMMYYYY = (date: Date): string => {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

/**
 * Headless component mounted once at the app root. It keeps today's prayer
 * times in sync from localStorage (written by the Prayer Times page or hydrated
 * from the backend /api/users/:id/location & /api/prayers/times) and feeds them
 * to the Adhan checker so notifications + audio fire right on time on any page.
 */
const PrayerAdhanScheduler: React.FC = () => {
  const { user } = useAuth();
  const { preferences } = useNotificationPreferences();
  const [times, setTimes] = useState<StoredAdhanTimes | null>(() => readTodayAdhanTimes());

  useEffect(() => {
    if (!user?.id) return;

    let cancelled = false;

    const hydrateFromBackend = async () => {
      const token = localStorage.getItem('token');
      if (!token) return;

      try {
        const response = await fetch(`${API_URL}/users/${user.id}/location`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok || cancelled) return;

        const data = await response.json();
        const push = data?.prayerPush;
        const todayKey = getLocalDateKey();

        if (
          push?.times &&
          push?.timesDate === todayKey &&
          typeof push.times === 'object'
        ) {
          writeTodayAdhanTimes(push.times);
          if (!cancelled) {
            setTimes(readTodayAdhanTimes());
          }
          return;
        }

        // Fallback: if saved times are from an earlier day (or not cached yet),
        // fetch today's prayer times directly from saved user coordinates so live
        // notifications fire on time without needing to open /prayers first.
        const loc = data?.location;
        if (
          loc &&
          Number.isFinite(Number(loc.latitude)) &&
          Number.isFinite(Number(loc.longitude))
        ) {
          const method = Number(loc.method) || 1;
          const school = Number(loc.school) === 2 ? 2 : 1;
          const dateStr = formatDDMMYYYY(new Date());
          const timesRes = await fetch(
            `${API_URL}/prayers/times?latitude=${encodeURIComponent(String(loc.latitude))}&longitude=${encodeURIComponent(String(loc.longitude))}&method=${method}&school=${school}&date=${encodeURIComponent(dateStr)}`
          );
          if (!timesRes.ok || cancelled) return;
          const timesJson = await timesRes.json();
          const fetchedTimings = timesJson?.data?.timings || timesJson?.data?.times;
          if (fetchedTimings && !cancelled) {
            writeTodayAdhanTimes(fetchedTimings);
            setTimes(readTodayAdhanTimes());
          }
        }
      } catch {
        // Best-effort hydration; Prayer Times page still writes local times.
      }
    };

    void hydrateFromBackend();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const refresh = () => {
      const next = readTodayAdhanTimes();
      setTimes((prev) => {
        if (prev && next && JSON.stringify(prev) === JSON.stringify(next)) {
          return prev;
        }
        return next;
      });
    };

    refresh();

    // Re-read periodically (covers day rollover) and when another tab updates.
    const interval = window.setInterval(refresh, 60 * 1000);
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hs-adhan-today') refresh();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  usePrayerNotificationChecker(
    times,
    preferences as unknown as Parameters<typeof usePrayerNotificationChecker>[1]
  );

  return null;
};

export default PrayerAdhanScheduler;
