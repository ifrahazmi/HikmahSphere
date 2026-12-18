import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStoredUserLocation } from '../utils/locationManager';
import { fetchSavedUserLocation, SavedUserLocation } from '../utils/savedUserLocation';
import { getHijri, getSchedule, localDay, prayerWindow, shiftDay } from '../utils/homePrayer';

async function resolveLocation(userId?: string): Promise<SavedUserLocation | null> {
  const stored = getStoredUserLocation();
  const token = localStorage.getItem('token');
  if (userId && token) {
    const saved = await fetchSavedUserLocation(userId, token).catch(error => {
      if (!stored) throw error;
      return null;
    });
    if (saved) return saved;
  }
  return stored && {
    latitude: stored.lat, longitude: stored.lon, city: stored.city, country: stored.country,
    school: localStorage.getItem('hikmah-asr-method') === 'hanafi' ? 2 : 1,
  };
}

function useSchedule(location: SavedUserLocation | null | undefined, day: string | null) {
  return useQuery({
    queryKey: ['home-prayers', location, day],
    enabled: !!location && !!day,
    queryFn: ({ signal }) => getSchedule(location!, day!, signal),
    retry: false,
  });
}

export function useHomePrayer(userId?: string) {
  const [now, setNow] = useState(Date.now);
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const saved = useQuery({
    queryKey: ['home-location', userId],
    queryFn: () => resolveLocation(userId),
    staleTime: 0,
    retry: false,
  });
  const { refetch } = saved;
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const refresh = () => {
      if (!document.hidden) {
        tick();
        void refetch();
      }
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [refetch]);

  const location = saved.data;
  const day = localDay(now, zone);
  const schedule = useSchedule(location, day);
  const timeZone = schedule.data?.timeZone;
  useEffect(() => {
    if (timeZone) setZone(timeZone);
  }, [timeZone]);

  const today = timeZone === zone ? schedule.data?.times : undefined;
  const offset = !today ? 0 : now < today.Fajr ? -1 : now >= today.Isha ? 1 : 0;
  const adjacent = useSchedule(location, offset ? shiftDay(day, offset) : null);
  const hijriDay = today && now >= today.Maghrib ? shiftDay(day, 1) : day;
  const hijri = useQuery({
    queryKey: ['home-hijri', location, hijriDay],
    enabled: !!location && !!today,
    queryFn: ({ signal }) => getHijri(location!, hijriDay, signal),
    retry: false,
  });
  return {
    now, zone, location, hijri: hijri.data, hijriError: hijri.isError,
    prayer: today && prayerWindow(now, today, adjacent.data?.times),
    error: saved.isError || schedule.isError || adjacent.isError,
  };
}
