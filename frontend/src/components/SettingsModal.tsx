import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { XMarkIcon, BellIcon } from '@heroicons/react/24/outline';
import { useLanguage } from '../contexts/LanguageContext';
import { useNotificationPreferences } from '../hooks/useNotificationPreferences';
import { useNotification } from '../contexts/NotificationContext';
import { useAuth } from '../hooks/useAuth';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { useMuhasabaReminder } from '../hooks/useMuhasabaReminder';
import { requestNotificationPermissionFromUserGesture } from '../firebase';
import { PUSH_REGISTER_EVENT } from '../utils/dailyPromptSnooze';
import { playAdhanFromUserGesture } from '../utils/adhanAudio';
import toast from 'react-hot-toast';
import { canVibrate, isHapticEnabled, setHapticEnabled, triggerHaptic } from '../utils/hapticFeedback';
import { useMobileModalViewport } from '../hooks/useMobileModalViewport';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const { preferences: notifPrefs, updatePreference: updateNotif } = useNotificationPreferences();
  const { addSystemNotification } = useNotification();
  const { preferences: userPrefs, updatePreference: updateUserPref } = useUserPreferences();
  const { hasRole } = useAuth();
  const [saving, setSaving] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useState(() => isHapticEnabled());
  const modalViewportStyle = useMobileModalViewport(isOpen);
  const {
    isSignedIn: isReminderSignedIn,
    enabled: reminderEnabled,
    time: reminderTime,
    isSaving: isReminderSaving,
    toggle: toggleMuhasabaReminder,
    changeTime: changeMuhasabaReminderTime,
  } = useMuhasabaReminder({ hydrate: isOpen });

  if (!isOpen) return null;

  const handleAsrMethodChange = async (method: 'standard' | 'hanafi') => {
    setSaving(true);
    const success = await updateUserPref('asrMethod', method);
    setSaving(false);
    if (success) {
      toast.success(t('settings.save'));
    } else {
      toast.error(t('common.error'));
    }
  };

  const handleNotificationToggle = async (prayer: string, enabled: boolean) => {
    const success = await updateNotif(prayer as any, enabled);
    if (success) {
      toast.success(enabled ? t('notifications.enableNotification') : t('notifications.disableNotification'));
    } else {
      toast.error(t('common.error'));
    }
  };

  const handleSoundToggle = async (prayer: string, sound: boolean) => {
    const success = await updateNotif(prayer as any, undefined, sound);
    if (success) {
      toast.success(sound ? t('notifications.soundEnabled') : t('notifications.soundDisabled'));
    } else {
      toast.error(t('common.error'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4 overflow-hidden overscroll-contain"
      style={modalViewportStyle}
    >
      <div
        className={`w-full min-w-0 max-w-md rounded-t-2xl sm:rounded-xl bg-white p-4 sm:p-6 shadow-2xl dark:bg-gray-900 max-h-[calc(100%-0.5rem)] sm:max-h-[90dvh] flex flex-col overflow-hidden ${
          isRTL ? 'text-right' : 'text-left'
        }`}
      >
        {/* Header */}
        <div className="mb-4 sm:mb-6 flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white truncate">
            {t('header.settings')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 shrink-0 p-1 rounded-lg"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-6 min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pr-1">
          {/* Asr Method Section */}
          <div className="border-b border-gray-200 pb-4 dark:border-gray-700">
            <h3 className="mb-3 font-semibold text-gray-900 dark:text-white">
              {t('settings.asrMethod')}
            </h3>
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="asr-method"
                  value="standard"
                  checked={userPrefs.asrMethod === 'standard'}
                  onChange={() => handleAsrMethodChange('standard')}
                  disabled={saving}
                  className="h-4 w-4"
                />
                <span className="text-gray-700 dark:text-gray-300">{t('settings.standard')}</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="asr-method"
                  value="hanafi"
                  checked={userPrefs.asrMethod === 'hanafi'}
                  onChange={() => handleAsrMethodChange('hanafi')}
                  disabled={saving}
                  className="h-4 w-4"
                />
                <span className="text-gray-700 dark:text-gray-300">{t('settings.hanafi')}</span>
              </label>
            </div>
          </div>

          {/* Notifications Section */}
          <div>
            <h3 className="mb-3 font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <BellIcon className="h-5 w-5" />
              {t('settings.notifications')}
            </h3>
            <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              On phone, Adhan plays automatically when the app is open. From background,
              tap the prayer notification, then tap Play Adhan on the prompt.
            </p>
            <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Haptic feedback</p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  In-app taps (tasbih, toasts) use the Vibration API. That works on Android when
                  system vibration is on; iPhone Safari does not support it. Incoming push
                  notifications can still use iPhone&apos;s Taptic Engine.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !hapticsEnabled;
                  setHapticEnabled(next);
                  setHapticsEnabled(next);
                  if (next) {
                    if (!canVibrate()) {
                      toast('In-app vibration is not supported here. iPhone can still tap for incoming notifications.');
                    } else {
                      triggerHaptic('notify');
                    }
                  }
                }}
                className={`px-3 py-1 rounded text-sm font-medium transition ${
                  hapticsEnabled
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200'
                    : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                }`}
              >
                {hapticsEnabled ? t('settings.enable') : t('settings.disable')}
              </button>
            </div>
            <div className="mb-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Muhasabah daily reminder</p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    Once per day at your chosen local time, even if today is already logged.
                  </p>
                </div>
                {isReminderSignedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      void toggleMuhasabaReminder();
                    }}
                    disabled={isReminderSaving}
                    className={`shrink-0 px-3 py-1 rounded text-sm font-medium transition disabled:opacity-60 ${
                      reminderEnabled
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200'
                        : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                    }`}
                  >
                    {reminderEnabled ? t('settings.enable') : t('settings.disable')}
                  </button>
                ) : null}
              </div>
              {isReminderSignedIn ? (
                <label className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-sm text-gray-700 dark:text-gray-300">
                  <span>Time</span>
                  <input
                    type="time"
                    value={reminderTime}
                    disabled={!reminderEnabled || isReminderSaving}
                    onChange={(event) => changeMuhasabaReminderTime(event.target.value)}
                    className="min-w-0 max-w-full box-border rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                  />
                </label>
              ) : (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  Sign in to schedule a daily Muhasabah reminder.
                </p>
              )}
            </div>
            <div className="space-y-3">
              {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((prayer) => (
                <div key={prayer} className="flex items-center justify-between rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                  <span className="capitalize text-gray-700 dark:text-gray-300">
                    {t(`prayers.${prayer}`)}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        const nextEnabled = !notifPrefs[prayer]?.enabled;
                        if (
                          nextEnabled
                          && typeof Notification !== 'undefined'
                          && Notification.permission === 'default'
                        ) {
                          const permissionRequest = requestNotificationPermissionFromUserGesture();
                          void Promise.resolve(permissionRequest).then((result) => {
                            void handleNotificationToggle(prayer, nextEnabled);
                            if (result === 'granted') {
                              window.dispatchEvent(new Event(PUSH_REGISTER_EVENT));
                            }
                          });
                          return;
                        }
                        void handleNotificationToggle(prayer, nextEnabled);
                      }}
                      className={`px-3 py-1 rounded text-sm font-medium transition ${
                        notifPrefs[prayer]?.enabled
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200'
                          : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {notifPrefs[prayer]?.enabled ? t('settings.enable') : t('settings.disable')}
                    </button>
                    <button
                      onClick={() =>
                        handleSoundToggle(prayer, !notifPrefs[prayer]?.sound)
                      }
                      className={`px-3 py-1 rounded text-sm font-medium transition ${
                        notifPrefs[prayer]?.sound
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200'
                          : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {notifPrefs[prayer]?.sound ? '🔊' : '🔇'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            
            {hasRole(['admin']) && (
              <div className="mt-4">
                <button
                  onClick={() => {
                    const anyEnabled = Object.values(notifPrefs).some(p => p.enabled);
                    const anySound = Object.values(notifPrefs).some(p => p.sound);
                    
                    if (anyEnabled) {
                      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                        void requestNotificationPermissionFromUserGesture().then((result) => {
                          if (result === 'granted') {
                            window.dispatchEvent(new Event(PUSH_REGISTER_EVENT));
                          }
                        });
                      }
  
                      // Add to in-app bell and show system push
                      addSystemNotification(
                        'Test Adhan Notification',
                        'This is a test to verify your notification settings.',
                        'info',
                        { type: 'adhan-test' }
                      );
                      triggerHaptic('notify');

                      toast('Test successful: Notification displayed!');
                      if (anySound) {
                        try {
                          playAdhanFromUserGesture();
                          toast.success('Test successful: Audio playing for 20s!');
                        } catch (err) {
                          console.error('Audio playback error', err);
                        }
                      } else {
                        toast('Audio is muted in settings', { icon: '🔇' });
                      }
                    } else {
                      toast.error('All notifications are disabled. Enable one to test.');
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-blue-500 bg-blue-50 px-4 py-2 font-semibold text-blue-700 hover:bg-blue-100 transition dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
                >
                  <BellIcon className="h-5 w-5" /> Test Notifications & Sound
                </button>
              </div>
            )}
            
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
              💡 {t('notifications.hint') || 'Enable notifications for prayer time alerts'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-4 sm:mt-6 border-t border-gray-200 pt-3 sm:pt-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] dark:border-gray-700 shrink-0">
          <button
            onClick={onClose}
            className="w-full rounded-lg bg-emerald-500 px-4 py-2 font-medium text-white hover:bg-emerald-600 transition"
          >
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
