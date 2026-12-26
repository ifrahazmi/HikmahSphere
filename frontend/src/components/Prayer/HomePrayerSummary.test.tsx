import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  HOME_PRAYER_CACHE_KEY,
  localDay,
  parseSchedule,
  prayerWindow,
  shiftDay,
} from '../../utils/homePrayer';
import { SAVED_LOCATION_STORAGE_KEY } from '../../utils/locationManager';
import HomePrayerSummary from './HomePrayerSummary';

const raw = {
  Fajr: '05:10 (IST)', Sunrise: '06:30', Dhuhr: '12:10',
  Asr: '15:30', Maghrib: '18:00', Isha: '19:15',
};
const day = '2026-12-18';
const today = parseSchedule(day, 'UTC', raw);

test('sunrise ends Fajr but is not the next prayer', () => {
  expect(prayerWindow(today.Fajr, today)).toMatchObject({ current: 'Fajr', next: 'Dhuhr' });
  expect(prayerWindow(today.Sunrise, today)).toMatchObject({ current: null, next: 'Dhuhr' });
  expect(prayerWindow(today.Dhuhr, today)).toMatchObject({ current: 'Dhuhr', next: 'Asr' });
  expect(prayerWindow(today.Maghrib, today)).toMatchObject({ current: 'Maghrib', next: 'Isha' });
});

test('uses real adjacent schedules across midnight and year boundaries', () => {
  const tomorrow = parseSchedule(shiftDay(day, 1), 'UTC', { ...raw, Fajr: '05:11' });
  expect(prayerWindow(today.Isha, today, tomorrow).target).toBe(tomorrow.Fajr);
  expect(prayerWindow(tomorrow.Fajr - 1, tomorrow, today)).toMatchObject({
    current: 'Isha', start: today.Isha, next: 'Fajr', target: tomorrow.Fajr,
  });
  expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  expect(localDay(Date.parse('2026-12-18T19:00Z'), 'Asia/Kolkata')).toBe('2026-12-19');
});

test('saved location can have a different timezone and daylight saving transition', () => {
  const times = parseSchedule('2026-03-08', 'America/New_York', raw);
  expect(times.Fajr).toBe(Date.parse('2026-03-08T09:10Z'));
  expect(() => parseSchedule(day, 'UTC', { ...raw, Fajr: '' })).toThrow();
});

function showCard() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <HomePrayerSummary />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const original = global.fetch;
afterEach(() => {
  global.fetch = original;
  jest.restoreAllMocks();
  localStorage.clear();
});

test('offers setup without requesting times for an unknown location', async () => {
  global.fetch = jest.fn();
  showCard();
  expect((await screen.findByText('Set location')).getAttribute('href')).toBe('/prayers');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('updates countdown and corrected Urdu date at Maghrib on resume', async () => {
  localStorage.setItem(SAVED_LOCATION_STORAGE_KEY, JSON.stringify({ lat: 10, lon: 70 }));
  const clock = jest.spyOn(Date, 'now').mockReturnValue(today.Maghrib - 1000);
  global.fetch = jest.fn(async input => {
    const url = String(input);
    const data = url.includes('hijri-date')
      ? { hijri: { day: url.includes('19-12-2026') ? '10' : '9', month: { number: 9 }, year: '1448' } }
      : { times: raw, meta: { timezone: 'UTC' } };
    return { ok: true, json: async () => ({ status: 'success', data }) } as Response;
  });
  showCard();
  expect((await screen.findByText('۹ رمضان ۱۴۴۸ھ')).dir).toBe('rtl');
  expect(screen.getByRole('timer').textContent).toBe('00:00:01');
  clock.mockReturnValue(today.Maghrib);
  fireEvent(window, new Event('pageshow'));
  await screen.findByText('۱۰ رمضان ۱۴۴۸ھ');
  expect(screen.getByRole('timer').textContent).toBe('01:15:00');
  expect(screen.getByText('Friday, 18 December 2026')).toBeTruthy();
});

test('does not fabricate timings after a failed request', async () => {
  localStorage.setItem(SAVED_LOCATION_STORAGE_KEY, JSON.stringify({ lat: 10, lon: 70 }));
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  showCard();
  await screen.findByText(/prayer times are unavailable/);
  expect(screen.queryByRole('timer')).toBeNull();
});

test('keeps cached prayer times on screen while a refresh request is still pending', async () => {
  localStorage.setItem(SAVED_LOCATION_STORAGE_KEY, JSON.stringify({ lat: 10, lon: 70 }));
  localStorage.setItem(HOME_PRAYER_CACHE_KEY, JSON.stringify({
    latitude: 10,
    longitude: 70,
    day: '2026-12-18',
    timeZone: 'UTC',
    times: today,
    hijriDay: '2026-12-18',
    hijri: '۹ رمضان ۱۴۴۸ھ',
  }));
  jest.spyOn(Date, 'now').mockReturnValue(today.Maghrib - 1000);
  global.fetch = jest.fn(() => new Promise(() => {}));
  showCard();
  expect(screen.getByText('Maghrib')).toBeTruthy();
  expect(screen.getByRole('timer').textContent).toBe('00:00:01');
  expect(screen.getByText('۹ رمضان ۱۴۴۸ھ')).toBeTruthy();
  expect(screen.queryByText(/Loading prayer times/)).toBeNull();
  expect(screen.queryByText(/Set your location/)).toBeNull();
});
