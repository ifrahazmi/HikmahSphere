import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getStoredUserLocation } from '../utils/locationManager';
import { fetchSavedUserLocation, SavedUserLocation } from '../utils/savedUserLocation';
import {
  cacheMatchesLocation,
  getHijri,
  getSchedule,
  localDay,
  prayerWindow,
  readHomePrayerCache,
  shiftDay,
  writeHomePrayerCache,
} from '../utils/homePrayer';

export function storedHomeLocation(): SavedUserLocation | null {
  const stored = getStoredUserLocation();
  if (!stored) return null;
  return {
    latitude: stored.lat,
    longitude: stored.lon,
    city: stored.city,
    country: stored.country,
    school: localStorage.getItem('hikmah-asr-method') === 'hanafi' ? 2 : 1,
  };
}

async function resolveLocation(userId?: string): Promise<SavedUserLocation | null> {
  const stored = storedHomeLocation();
  const token = localStorage.getItem('token');
  if (userId && token) {
    const saved = await fetchSavedUserLocation(userId, token).catch(error => {
      if (!stored) throw error;
      return null;
    });
    if (saved) return saved;
  }
  return stored;
}

function cachedSchedule(location: SavedUserLocation | null | undefined, day: string | null) {
  if (!location || !day) return undefined;
  const cache = readHomePrayerCache();
  if (!cache || !cacheMatchesLocation(cache, location)) return undefined;
  if (cache.day === day) return { timeZone: cache.timeZone, times: cache.times };
  if (cache.adjacentDay === day && cache.adjacentTimes) {
    return { timeZone: cache.timeZone, times: cache.adjacentTimes };
  }
  return undefined;
}

function useSchedule(location: SavedUserLocation | null | undefined, day: string | null) {
  return useQuery({
    queryKey: ['home-prayers', location, day],
    enabled: !!location && !!day,
    queryFn: ({ signal }) => getSchedule(location!, day!, signal),
    retry: false,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    initialData: () => cachedSchedule(location, day),
  });
}

export function useHomePrayer(userId?: string) {
  const [now, setNow] = useState(Date.now);
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const saved = useQuery({
    queryKey: ['home-location', userId],
    queryFn: () => resolveLocation(userId),
    staleTime: 5 * 60 * 1000,
    retry: false,
    placeholderData: () => storedHomeLocation() ?? undefined,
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
  const cache = readHomePrayerCache();
  const cachedForLocation = location && cache && cacheMatchesLocation(cache, location) ? cache : null;
  const zoneHint = cachedForLocation?.timeZone || browserZone;
  const dayHint = localDay(now, zoneHint);
  const hintedSchedule = useSchedule(location, dayHint);
  const zone = hintedSchedule.data?.timeZone || zoneHint;
  const day = localDay(now, zone);
  const todaySchedule = useSchedule(location, day);
  const today = todaySchedule.data?.times;
  const offset = !today ? 0 : now < today.Fajr ? -1 : now >= today.Isha ? 1 : 0;
  const adjacentDay = offset ? shiftDay(day, offset) : null;
  const adjacent = useSchedule(location, adjacentDay);
  const hijriDay = today && now >= today.Maghrib ? shiftDay(day, 1) : day;
  const hijri = useQuery({
    queryKey: ['home-hijri', location, hijriDay],
    enabled: !!location && !!today,
    queryFn: ({ signal }) => getHijri(location!, hijriDay, signal),
    retry: false,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    initialData: () => (
      cachedForLocation?.hijri && cachedForLocation.hijriDay === hijriDay
        ? cachedForLocation.hijri
        : undefined
    ),
  });

  useEffect(() => {
    if (!location || !today || !todaySchedule.data) return;
    writeHomePrayerCache({
      latitude: location.latitude,
      longitude: location.longitude,
      day,
      timeZone: todaySchedule.data.timeZone,
      times: today,
      ...(adjacent.data && adjacentDay
        ? { adjacentDay, adjacentTimes: adjacent.data.times }
        : {}),
      ...(hijri.data ? { hijriDay, hijri: hijri.data } : {}),
    });
  }, [adjacent.data, adjacentDay, day, hijri.data, hijriDay, location, today, todaySchedule.data]);

  return {
    now, zone, location, hijri: hijri.data, hijriError: hijri.isError && !hijri.data,
    prayer: today && prayerWindow(now, today, adjacent.data?.times),
    error: (saved.isError || todaySchedule.isError || adjacent.isError) && !today,
  };
}
