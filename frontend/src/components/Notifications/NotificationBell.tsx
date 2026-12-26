import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Check, Trash2, MailOpen, X, ArrowLeft, User, Calendar, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useNotification, Notification } from '../../contexts/NotificationContext';
import { toast } from 'react-hot-toast';
import {
  formatNotificationAgeAndTime,
  groupNotificationsByDate,
  isPreviousDayNotification,
} from '../../utils/notificationTime';

const DROPDOWN_NOTIFICATION_LIMIT = 30;

const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
  const [isClearingPrevious, setIsClearingPrevious] = useState(false);
  const navigate = useNavigate();

  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearPreviousNotifications,
    refreshHistory,
  } = useNotification();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Lock body scroll and listen for Escape when history modal is open
  useEffect(() => {
    if (!showHistory) return undefined;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (selectedNotification) {
          setSelectedNotification(null);
        } else {
          setShowHistory(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showHistory, selectedNotification]);

  const dropdownNotifications = useMemo(
    () => notifications.slice(0, DROPDOWN_NOTIFICATION_LIMIT),
    [notifications]
  );

  const groupedDropdownNotifications = useMemo(
    () => groupNotificationsByDate(dropdownNotifications),
    [dropdownNotifications]
  );

  const groupedHistoryNotifications = useMemo(
    () => groupNotificationsByDate(notifications),
    [notifications]
  );

  const previousNotificationsCount = useMemo(
    () => notifications.filter((n) => isPreviousDayNotification(n.timestamp)).length,
    [notifications]
  );

  const handleToggleDropdown = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && typeof refreshHistory === 'function') {
      void refreshHistory();
    }
  };

  const handleMarkAllAsRead = () => {
    markAllAsRead();
  };

  const handleClearPreviousDays = async () => {
    if (previousNotificationsCount === 0 || isClearingPrevious) return;
    setIsClearingPrevious(true);
    try {
      const removedCount = typeof clearPreviousNotifications === 'function'
        ? await clearPreviousNotifications()
        : 0;
      const cleared = typeof removedCount === 'number' && removedCount > 0
        ? removedCount
        : previousNotificationsCount;
      toast.success(
        cleared === 1
          ? 'Cleared 1 previous notification'
          : `Cleared ${cleared} previous notifications`
      );
    } catch (error) {
      toast.error('Failed to clear previous notifications');
    } finally {
      setIsClearingPrevious(false);
    }
  };

  const handleViewHistory = () => {
    setIsOpen(false);
    setSelectedNotification(null);
    setShowHistory(true);
    if (typeof refreshHistory === 'function') {
      void refreshHistory();
    }
  };

  const openNotificationDetail = (notification: Notification) => {
    markAsRead(notification.id);
    const type = typeof notification.data?.type === 'string' ? notification.data.type : '';
    const url = typeof notification.data?.url === 'string' ? notification.data.url.trim() : '';
    if (type === 'muhasaba-reminder' || url === '/salah-tracker') {
      setIsOpen(false);
      setShowHistory(false);
      setSelectedNotification(null);
      navigate('/salah-tracker');
      return;
    }
    setSelectedNotification(notification);
    if (isOpen) {
      setIsOpen(false);
      setShowHistory(true);
    }
  };

  const formatFullTime = (dateString: string) => {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) {
      return 'Unknown date';
    }
    return date.toLocaleString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  if (!user) return null;

  const historyModal = showHistory ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={selectedNotification ? 'Message Details' : 'Notification History'}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity sm:p-4"
      onClick={() => setShowHistory(false)}
    >
      <div
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl animate-in zoom-in-95 duration-200 sm:h-[85vh] sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {selectedNotification ? (
              <button
                type="button"
                onClick={() => setSelectedNotification(null)}
                className="p-1.5 hover:bg-gray-200 rounded-full transition-colors group"
                title="Back to list"
                aria-label="Back to list"
              >
                <ArrowLeft className="w-5 h-5 text-gray-600 group-hover:text-gray-900" />
              </button>
            ) : (
              <div className="p-2 bg-emerald-100 rounded-lg">
                <Bell className="w-5 h-5 text-emerald-600" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-gray-800 truncate">
                {selectedNotification ? 'Message Details' : 'Notification History'}
              </h2>
              {!selectedNotification && notifications.length > 0 && (
                <p className="text-xs text-gray-500">
                  {notifications.length} {notifications.length === 1 ? 'notification' : 'notifications'}
                  {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {!selectedNotification && previousNotificationsCount > 0 && (
              <button
                type="button"
                onClick={handleClearPreviousDays}
                disabled={isClearingPrevious}
                title="Clear all previous-day notifications (keeps today)"
                aria-label="Clear previous notifications"
                className="text-xs text-rose-700 hover:text-rose-900 font-medium flex items-center gap-1 transition-colors px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 whitespace-nowrap disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear previous
              </button>
            )}
            {!selectedNotification && unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="text-xs text-emerald-700 hover:text-emerald-900 font-medium flex items-center gap-1 transition-colors px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded-full transition-colors"
              aria-label="Close notification history"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="relative flex-1 overflow-y-auto overscroll-contain bg-gray-50/30 custom-scrollbar">
          {selectedNotification ? (
            // Detail View
            <div className="animate-in slide-in-from-right-4 duration-300 p-4 sm:p-6 md:p-8">
              <div className="relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-8">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-bl-full -mr-10 -mt-10 opacity-50" />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4 mb-6 sm:mb-8 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-100 rounded-full flex items-center justify-center border-4 border-white shadow-sm flex-shrink-0">
                      <User className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Admin</h3>
                      <p className="text-sm text-emerald-600 font-medium">System Notification</p>
                    </div>
                  </div>
                  <div className="sm:ml-auto text-left sm:text-right">
                    <div className="inline-flex items-center gap-1.5 text-xs text-gray-500 bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {formatFullTime(selectedNotification.timestamp)}
                    </div>
                  </div>
                </div>

                <div className="relative z-10 border-t border-gray-100 pt-6">
                  <h1 className="text-xl md:text-2xl font-bold text-gray-900 mb-4 leading-tight">
                    {selectedNotification.title || 'Notification'}
                  </h1>
                  <div className="prose prose-emerald max-w-none text-gray-600 leading-relaxed whitespace-pre-wrap font-sans text-base">
                    {selectedNotification.body || ''}
                  </div>
                </div>

                <div className="relative z-10 mt-8 flex flex-col gap-3 border-t border-gray-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedNotification(null)}
                    className="rounded-lg px-4 py-2 text-left text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
                  >
                    Back to list
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteNotification(selectedNotification.id);
                      setSelectedNotification(null);
                      toast.success('Message deleted');
                    }}
                    className="flex items-center justify-center gap-2 rounded-lg border border-transparent px-5 py-2.5 text-sm font-medium text-red-600 transition-colors hover:border-red-100 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Message
                  </button>
                </div>
              </div>
            </div>
          ) : (
            // Date-Wise Grouped List View
            <div className="min-h-full space-y-5 p-4 md:p-6">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 py-20">
                  <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                    <MailOpen className="w-10 h-10 text-gray-300" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-600 mb-1">No notifications</h3>
                  <p className="text-sm">You&apos;re all caught up!</p>
                </div>
              ) : (
                groupedHistoryNotifications.map((group) => (
                  <div key={group.dateKey} className="space-y-2.5">
                    <div className="sticky top-0 z-[5] flex items-center justify-between rounded-lg bg-gray-100/95 backdrop-blur-sm px-3 py-1.5 text-xs font-semibold text-gray-600 border border-gray-200/70">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                        {group.headerLabel}
                      </span>
                      <span className="text-[11px] font-medium text-gray-500">
                        {group.items.length} {group.items.length === 1 ? 'alert' : 'alerts'}
                      </span>
                    </div>

                    {group.items.map((n) => {
                      const timeInfo = formatNotificationAgeAndTime(n.timestamp);
                      return (
                        <div
                          key={n.id}
                          onClick={() => openNotificationDetail(n)}
                          className={`group relative overflow-hidden rounded-xl border bg-white p-4 transition-all duration-200 cursor-pointer active:scale-[0.99] sm:p-5 sm:hover:-translate-y-0.5 sm:hover:shadow-md ${n.read ? 'border-gray-100' : 'border-emerald-200 shadow-sm ring-1 ring-emerald-50'
                            }`}
                        >
                          {!n.read && <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500" />}

                          <div className="flex justify-between items-start gap-3 mb-2 pl-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center flex-wrap gap-2 mb-1">
                                <h4 className={`text-sm md:text-base font-bold break-words ${n.read ? 'text-gray-700' : 'text-emerald-900'}`}>
                                  {n.title || 'Notification'}
                                </h4>
                                {!n.read && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800">
                                    NEW
                                  </span>
                                )}
                              </div>
                              <p className={`text-sm line-clamp-2 ${n.read ? 'text-gray-500' : 'text-gray-600'}`}>
                                {n.body || ''}
                              </p>
                            </div>
                            <div className="text-right flex-shrink-0 mt-0.5">
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full whitespace-nowrap">
                                <Clock className="w-3 h-3" />
                                {timeInfo.exactTime || timeInfo.relativeLabel}
                              </span>
                              <div className="mt-1 text-[11px] text-gray-400 whitespace-nowrap">
                                {timeInfo.relativeLabel}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 pl-2 flex items-center justify-between border-t border-gray-50 pt-3">
                            <div className="flex items-center gap-1.5">
                              <div className="w-5 h-5 bg-gray-100 rounded-full flex items-center justify-center">
                                <User className="w-3 h-3 text-gray-500" />
                              </div>
                              <span className="text-xs text-gray-500 font-medium">Admin</span>
                            </div>

                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteNotification(n.id);
                                  toast.success('Message deleted');
                                }}
                                className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                title="Delete notification"
                                aria-label="Delete notification"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                                Read more <ArrowLeft className="w-3 h-3 rotate-180" />
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        {/* Bell Icon Button */}
        <button
          type="button"
          onClick={handleToggleDropdown}
          className="relative inline-flex min-h-11 min-w-11 items-center justify-center p-2.5 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          aria-label="Notifications"
        >
          <Bell className="w-6 h-6" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center border-2 border-white animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Scrollable Dropdown Popup (up to 30 notifications, date-wise & time-wise) */}
        {isOpen && (
          <div className="fixed inset-x-3 top-20 z-50 overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-2xl ring-1 ring-black ring-opacity-5 transition-all sm:absolute sm:right-0 sm:top-full sm:mt-3 sm:w-96 sm:inset-x-auto sm:rounded-xl">
            {/* Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-100 flex flex-wrap justify-between items-center gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-emerald-900 flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  Notifications
                </h3>
                {notifications.length > 0 && (
                  <p className="text-[11px] text-emerald-700/80">
                    Showing {dropdownNotifications.length} of {notifications.length}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {previousNotificationsCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleClearPreviousDays();
                    }}
                    disabled={isClearingPrevious}
                    title="Clear all previous-day notifications (keeps today)"
                    aria-label="Clear previous notifications"
                    className="text-xs text-rose-600 hover:text-rose-800 font-medium flex items-center gap-1 transition-colors px-2 py-1 rounded hover:bg-rose-50 whitespace-nowrap disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear previous
                  </button>
                )}
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkAllAsRead();
                    }}
                    className="text-xs text-emerald-600 hover:text-emerald-800 font-medium flex items-center gap-1 transition-colors px-2 py-1 rounded hover:bg-emerald-100 whitespace-nowrap"
                  >
                    <Check className="w-3 h-3" />
                    Mark all read
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable List up to 30 Notifications Grouped Date-Wise */}
            <div
              data-testid="notification-dropdown-scroll"
              className="max-h-[min(28rem,calc(100dvh-12rem))] overflow-y-auto overscroll-contain custom-scrollbar sm:max-h-[60vh]"
            >
              {dropdownNotifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-gray-500">
                  <MailOpen className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                  <p className="text-sm">No notifications yet</p>
                </div>
              ) : (
                <div>
                  {groupedDropdownNotifications.map((group) => (
                    <div key={group.dateKey}>
                      <div className="sticky top-0 z-10 flex items-center justify-between bg-gray-50/95 backdrop-blur-sm px-4 py-1.5 border-y border-gray-100 text-[11px] font-semibold text-gray-600">
                        <span>{group.headerLabel}</span>
                        <span className="text-[10px] font-normal text-gray-400">
                          {group.items.length}
                        </span>
                      </div>
                      <div className="divide-y divide-gray-100">
                        {group.items.map((notification) => {
                          const timeInfo = formatNotificationAgeAndTime(notification.timestamp);
                          return (
                            <div
                              key={notification.id}
                              onClick={() => openNotificationDetail(notification)}
                              className={`group px-4 py-3 hover:bg-gray-50 transition-colors relative cursor-pointer ${!notification.read ? 'bg-emerald-50/30' : ''
                                }`}
                            >
                              <div className="flex justify-between items-start gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex justify-between items-start gap-2 mb-1">
                                    <h4
                                      className={`text-sm font-medium truncate ${!notification.read ? 'text-emerald-900' : 'text-gray-700'
                                        }`}
                                    >
                                      {notification.title || 'Notification'}
                                    </h4>
                                    <span className="text-[10px] text-gray-500 whitespace-nowrap flex-shrink-0 font-medium">
                                      {timeInfo.displayText}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                                    {notification.body || ''}
                                  </p>
                                  <div className="mt-1 flex items-center text-[10px] text-gray-400">
                                    <User className="w-3 h-3 mr-1" /> Admin
                                  </div>
                                </div>

                                {/* Delete Action */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteNotification(notification.id);
                                  }}
                                  className="opacity-75 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all"
                                  title="Delete"
                                  aria-label="Delete notification"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Unread Indicator */}
                              {!notification.read && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-emerald-500 rounded-r-full" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 text-center">
              <button
                type="button"
                onClick={handleViewHistory}
                className="text-xs text-gray-600 hover:text-emerald-600 transition-colors font-medium w-full block py-2 hover:bg-gray-100 rounded"
              >
                View all history
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Render History Modal via Portal to escape Navbar backdrop-blur containing block */}
      {historyModal && typeof document !== 'undefined' ? createPortal(historyModal, document.body) : historyModal}
    </>
  );
};

export default NotificationBell;
