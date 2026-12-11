import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrayerTimes from './PrayerTimes';
import { LAST_LOCATION_CHECK_KEY, TWO_HOURS_MS } from '../utils/locationManager';

const mockUseAuth = jest.fn();

jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock('../hooks/useUserPreferences', () => ({
  useUserPreferences: () => ({
    preferences: { asrMethod: 'standard' },
    updatePreference: jest.fn(),
  }),
}));

jest.mock('../components/PageSEO', () => () => null);
jest.mock('../components/LoadingSpinner', () => ({ text }: { text?: string }) => <div>{text || 'Loading...'}</div>);
jest.mock('../components/IslamicCalendar', () => () => null);
jest.mock('../components/mosques/MosqueFinder', () => () => null);

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const MOCK_WEATHER_RESPONSE = {
  status: 'success',
  data: {
    current: {
      temperature_2m: 26,
      relative_humidity_2m: 55,
      apparent_temperature: 27,
      is_day: 1,
      weather_code: 0,
      wind_speed_10m: 6,
    },
    hourly: { time: [], temperature_2m: [], weather_code: [] },
    daily: { temperature_2m_max: [30], temperature_2m_min: [20] },
  },
};

const MOCK_FASTING_RESPONSE = {
  status: 'success',
  data: {
    fasting: [{ time: { suhur: '04:50', iftar: '17:55' } }],
  },
};

describe('PrayerTimes location permission persistence and re-prompt flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
    window.localStorage.setItem('token', 'fake-jwt');
    mockUseAuth.mockReturnValue({
      user: { id: 'user-123', name: 'Test User', role: 'user' },
      loading: false,
    });
  });

  it('does NOT ask location permission on revisit when backend already saved location and permission, even if >= 2 hours passed and browser is prompt', async () => {
    window.localStorage.setItem(LAST_LOCATION_CHECK_KEY, String(Date.now() - (TWO_HOURS_MS + 5000)));

    const mockGetCurrentPosition = jest.fn();
    // @ts-ignore
    navigator.geolocation = { getCurrentPosition: mockGetCurrentPosition };
    // @ts-ignore
    navigator.permissions = {
      query: jest.fn().mockResolvedValue({ state: 'prompt' }),
    };

    global.fetch = jest.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/users/user-123/location')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            locationPermission: 'granted',
            location: {
              latitude: 17.385,
              longitude: 78.4867,
              city: 'Hyderabad',
              country: 'India',
              mode: 'gps',
            },
          }),
        } as Response);
      }
      if (url.includes('/prayers/times')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            status: 'success',
            data: {
              timings: {
                Fajr: '05:00',
                Sunrise: '06:20',
                Dhuhr: '12:15',
                Asr: '15:30',
                Maghrib: '17:55',
                Isha: '19:15',
              },
              date: {
                readable: '11 Dec 2026',
                hijri: {
                  day: '1',
                  month: { number: 6, en: 'Jumada al-Thani' },
                  year: '1448',
                },
              },
              meta: {
                timezone: 'Asia/Kolkata',
                method: { id: 1, name: 'Karachi' },
              },
            },
          }),
        } as Response);
      }
      if (url.includes('/prayers/fasting')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_FASTING_RESPONSE,
        } as Response);
      }
      if (url.includes('/prayers/weather')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_WEATHER_RESPONSE,
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', data: {} }),
      } as Response);
    }) as jest.Mock;

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PrayerTimes />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Hyderabad, India/i)).toBeInTheDocument();
    expect(mockGetCurrentPosition).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks once when permission is not saved in backend, and re-opens Allow/Deny popup when clicking Allow location after denial', async () => {
    const mockGetCurrentPosition = jest.fn((_, error) => {
      error({
        code: 1,
        PERMISSION_DENIED: 1,
        message: 'User denied Geolocation',
      });
    });
    // @ts-ignore
    navigator.geolocation = { getCurrentPosition: mockGetCurrentPosition };
    // @ts-ignore
    navigator.permissions = {
      query: jest.fn().mockResolvedValue({ state: 'denied' }),
    };

    const fetchMock = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/users/user-123/location-permission') && init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ message: 'Location permission saved', locationPermission: 'denied' }),
        } as Response);
      }
      if (url.includes('/users/user-123/location')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            locationPermission: 'denied',
            location: null,
          }),
        } as Response);
      }
      if (url.includes('/prayers/fasting')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_FASTING_RESPONSE,
        } as Response);
      }
      if (url.includes('/prayers/weather')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_WEATHER_RESPONSE,
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', data: {} }),
      } as Response);
    });
    global.fetch = fetchMock as jest.Mock;

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PrayerTimes />
      </MemoryRouter>
    );

    // Since permission is already saved as 'denied' in backend, modal must NOT auto-open on revisit
    expect(await screen.findByText('Location permission needed')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // User clicks "Allow location" -> Allow/Deny popup comes back up
    fireEvent.click(screen.getByRole('button', { name: /^allow location$/i }));

    const modalDialog = await screen.findByRole('dialog');
    expect(within(modalDialog).getByRole('button', { name: /^allow location$/i })).toBeInTheDocument();
    expect(within(modalDialog).getByRole('button', { name: /^deny$/i })).toBeInTheDocument();

    // Clicking Allow Location attempts geolocation, detects browser block, and shows unblock guidance
    fireEvent.click(within(modalDialog).getByRole('button', { name: /^allow location$/i }));

    expect(await screen.findByText('Allow Location in Browser')).toBeInTheDocument();
    expect(mockGetCurrentPosition).toHaveBeenCalled();

    // Clicking Deny closes popup and persists denied state
    fireEvent.click(screen.getByRole('button', { name: /^deny$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens permission popup once automatically when location permission has never been saved in backend', async () => {
    // @ts-ignore
    navigator.geolocation = { getCurrentPosition: jest.fn() };
    // @ts-ignore
    navigator.permissions = {
      query: jest.fn().mockResolvedValue({ state: 'prompt' }),
    };

    global.fetch = jest.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/users/user-123/location')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            locationPermission: 'unknown',
            location: null,
          }),
        } as Response);
      }
      if (url.includes('/prayers/fasting')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_FASTING_RESPONSE,
        } as Response);
      }
      if (url.includes('/prayers/weather')) {
        return Promise.resolve({
          ok: true,
          json: async () => MOCK_WEATHER_RESPONSE,
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', data: {} }),
      } as Response);
    }) as jest.Mock;

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PrayerTimes />
      </MemoryRouter>
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Allow Location Access')).toBeInTheDocument();
  });
});
