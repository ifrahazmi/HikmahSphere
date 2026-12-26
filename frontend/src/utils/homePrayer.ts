import { API_URL } from '../config';
import { SavedUserLocation } from './savedUserLocation';
import { formatUrduHijri } from './urduHijri';

const names = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
type Name = typeof names[number];
export type Times = Record<Name, number>;

export const HOME_PRAYER_CACHE_KEY = 'hikmah-home-prayer-cache';

export type HomePrayerCache = {
  latitude: number;
  longitude: number;
  day: string;
  timeZone: string;
  times: Times;
  adjacentDay?: string;
  adjacentTimes?: Times;
  hijriDay?: string;
  hijri?: string;
};

const validTimes = (times: unknown): times is Times =>
  !!times
  && typeof times === 'object'
  && names.every(name => Number.isFinite((times as Times)[name]));

export function readHomePrayerCache(): HomePrayerCache | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(HOME_PRAYER_CACHE_KEY) || 'null');
    if (
      !parsed
      || !validTimes(parsed.times)
      || typeof parsed.day !== 'string'
      || typeof parsed.timeZone !== 'string'
      || !Number.isFinite(parsed.latitude)
      || !Number.isFinite(parsed.longitude)
    ) {
      return null;
    }
    return parsed as HomePrayerCache;
  } catch {
    return null;
  }
}

export function writeHomePrayerCache(cache: HomePrayerCache) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(HOME_PRAYER_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Prayer times can still load from the network if storage is full.
  }
}

export function cacheMatchesLocation(cache: HomePrayerCache, location: SavedUserLocation) {
  return Math.abs(cache.latitude - location.latitude) < 0.05
    && Math.abs(cache.longitude - location.longitude) < 0.05;
}

export function localDay(now: number, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function parseSchedule(day: string, timeZone: string, raw: Record<Name, string>): Times {
  const clock = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const times = {} as Times;
  for (const name of names) {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)\b/.exec(raw?.[name]);
    if (!match) throw new Error(`Missing or invalid ${name} time`);
    // Convert wall time at the saved location, including any DST change on this date.
    const wall = Date.parse(`${day}T${match[1].padStart(2, '0')}:${match[2]}:00Z`);
    let instant = wall;
    for (let i = 0; i < 2; i++) {
      const displayed = clock.format(instant).replace(' ', 'T');
      instant += wall - Date.parse(`${displayed}:00Z`);
    }
    if (!Number.isFinite(instant)) throw new Error('Invalid prayer date');
    times[name] = instant;
  }
  return times;
}

export function prayerWindow(now: number, today: Times, adjacent?: Times) {
  const upcoming = names.find(name => name !== 'Sunrise' && today[name] > now);
  const latest = [...names].reverse().find(name => today[name] <= now);
  const current = latest === 'Sunrise' ? null : latest ?? 'Isha';
  return {
    current,
    start: current && (latest ? today[current] : adjacent?.Isha),
    next: upcoming ?? 'Fajr',
    target: upcoming ? today[upcoming] : adjacent?.Fajr,
  };
}

async function request(path: string, params: URLSearchParams, signal: AbortSignal) {
  const response = await fetch(`${API_URL}/prayers/${path}?${params}`, { signal });
  if (!response.ok) throw new Error('Prayer request failed');
  const body = await response.json();
  if (body.status !== 'success' || !body.data) throw new Error('Missing prayer data');
  return body.data;
}

function coordinates(loc: SavedUserLocation, day: string) {
  return {
    latitude: String(loc.latitude), longitude: String(loc.longitude),
    date: day.split('-').reverse().join('-'),
  };
}

export async function getSchedule(loc: SavedUserLocation, day: string, signal: AbortSignal) {
  const { city, country } = loc;
  const params = new URLSearchParams({
    ...coordinates(loc, day), method: String(loc.method || 1), school: String(loc.school || 1),
  });
  const load = async (byCity: boolean) => {
    const query = new URLSearchParams(params);
    if (byCity) {
      query.delete('latitude');
      query.delete('longitude');
      query.set('city', city!);
      query.set('country', country!);
    }
    const data = await request(byCity ? 'timesByCity' : 'times', query, signal);
    const timeZone = data.meta?.timezone || data.timezone?.name || Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { timeZone, times: parseSchedule(day, timeZone, data.times || data.timings) };
  };
  if (city && country && city !== 'Unknown' && country !== 'Unknown') {
    try {
      return await load(true);
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  return load(false);
}

export async function getHijri(loc: SavedUserLocation, day: string, signal: AbortSignal) {
  const query = new URLSearchParams({ ...coordinates(loc, day), country: loc.country || '' });
  const data = await request('hijri-date', query, signal);
  return formatUrduHijri(data.hijri);
}
