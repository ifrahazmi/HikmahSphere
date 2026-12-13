import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import { Notification } from '../../contexts/NotificationContext';

const mockUseAuth = jest.fn();
const mockUseNotification = jest.fn();

jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock('../../contexts/NotificationContext', () => ({
  useNotification: () => mockUseNotification(),
}));

jest.mock('react-hot-toast', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('NotificationBell', () => {
  const buildNotifications = (count: number): Notification[] => {
    const now = Date.now();
    return Array.from({ length: count }, (_, idx) => ({
      id: `notif-${idx + 1}`,
      title: `Alert #${idx + 1}`,
      body: `Notification body ${idx + 1}`,
      timestamp: new Date(now - idx * 10 * 60 * 1000).toISOString(),
      read: idx > 2,
      type: 'info',
    }));
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ user: { id: 'user-1', name: 'Test User' } });
  });

  it('shows up to 30 notifications in scrollable dropdown popup', () => {
    const items = buildNotifications(35);
    const mockRefreshHistory = jest.fn().mockResolvedValue(undefined);

    mockUseNotification.mockReturnValue({
      notifications: items,
      unreadCount: 3,
      markAsRead: jest.fn(),
      markAllAsRead: jest.fn(),
      deleteNotification: jest.fn(),
      refreshHistory: mockRefreshHistory,
    });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NotificationBell />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    expect(mockRefreshHistory).toHaveBeenCalled();
    expect(screen.getByText('Showing 30 of 35')).toBeInTheDocument();

    const scrollArea = screen.getByTestId('notification-dropdown-scroll');
    expect(scrollArea).toHaveClass('overflow-y-auto');
    expect(within(scrollArea).getByText('Alert #1')).toBeInTheDocument();
    expect(within(scrollArea).getByText('Alert #30')).toBeInTheDocument();
    expect(within(scrollArea).queryByText('Alert #31')).not.toBeInTheDocument();
  });

  it('opens Notification History modal via portal into document.body when View all history is clicked', () => {
    const items = buildNotifications(8);
    const mockMarkAsRead = jest.fn();
    const mockRefreshHistory = jest.fn().mockResolvedValue(undefined);

    mockUseNotification.mockReturnValue({
      notifications: items,
      unreadCount: 3,
      markAsRead: mockMarkAsRead,
      markAllAsRead: jest.fn(),
      deleteNotification: jest.fn(),
      refreshHistory: mockRefreshHistory,
    });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <nav data-testid="navbar-container">
          <NotificationBell />
        </nav>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /view all history/i }));

    const dialog = screen.getByRole('dialog', { name: /notification history/i });
    expect(dialog).toBeInTheDocument();

    // Must be rendered outside <nav> via portal so backdrop-blur on <nav> cannot clip it
    const navEl = screen.getByTestId('navbar-container');
    expect(navEl.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);

    // Verify detail view transition works cleanly
    fireEvent.click(within(dialog).getByText('Alert #1'));
    expect(mockMarkAsRead).toHaveBeenCalledWith('notif-1');
    expect(screen.getByRole('dialog', { name: /message details/i })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /back to list/i })[0]);
    expect(screen.getByRole('dialog', { name: /notification history/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /close notification history/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows Clear previous button when older notifications exist and keeps current-day items untouched', async () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 1, 0, 0).toISOString();
    const yesterdayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).getTime() - 60_000;
    const mockClearPrevious = jest.fn().mockResolvedValue(1);

    mockUseNotification.mockReturnValue({
      notifications: [
        {
          id: 'today-1',
          title: 'Today Fajr',
          body: 'Prayer time',
          timestamp: todayIso,
          read: false,
          type: 'info',
        },
        {
          id: 'old-1',
          title: 'Yesterday Isha',
          body: 'Old prayer notification',
          timestamp: new Date(yesterdayIso).toISOString(),
          read: true,
          type: 'info',
        },
      ],
      unreadCount: 1,
      markAsRead: jest.fn(),
      markAllAsRead: jest.fn(),
      deleteNotification: jest.fn(),
      clearPreviousNotifications: mockClearPrevious,
      refreshHistory: jest.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NotificationBell />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    const clearBtn = screen.getByRole('button', { name: /clear previous notifications/i });
    expect(clearBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(clearBtn);
    });
    expect(mockClearPrevious).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /view all history/i }));
    const dialog = screen.getByRole('dialog', { name: /notification history/i });
    expect(within(dialog).getByRole('button', { name: /clear previous notifications/i })).toBeInTheDocument();
  });

  it('hides Clear previous button when all notifications are from the current day', () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 1, 0, 0).toISOString();

    mockUseNotification.mockReturnValue({
      notifications: [
        {
          id: 'today-1',
          title: 'Today Fajr',
          body: 'Prayer time',
          timestamp: todayIso,
          read: false,
          type: 'info',
        },
      ],
      unreadCount: 1,
      markAsRead: jest.fn(),
      markAllAsRead: jest.fn(),
      deleteNotification: jest.fn(),
      clearPreviousNotifications: jest.fn(),
      refreshHistory: jest.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NotificationBell />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    expect(screen.queryByRole('button', { name: /clear previous notifications/i })).not.toBeInTheDocument();
  });
});