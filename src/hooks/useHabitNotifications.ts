import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getExactAlarmStatus,
  getNotificationPermissionStatus,
  openExactAlarmSettings,
  registerNotificationListeners,
  requestNotificationPermission,
  sendTestNotification,
  syncNotifications,
  type AppNotificationPermission,
  type ExactAlarmStatus,
} from '@/lib/notifications';
import { countActiveNotificationRules } from '@/lib/notificationsPlan';
import type { TKey } from '@/lib/i18n';
import type { ActiveTimerState, AppSettings, Habit, NavTab } from '@/types/habit';

export interface UseHabitNotificationsParams {
  ready: boolean;
  habits: Habit[];
  activeTimer: ActiveTimerState | null;
  settings: AppSettings;
  settingsOpen: boolean;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
  handleUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  setDetailHabitId: (id: string | null) => void;
}

/**
 * Real OS/browser notifications: permission + exact-alarm status, keeping scheduled
 * notifications in sync with habit reminders / quit milestones / running countdowns,
 * opening a habit when its notification is tapped, and the Settings handlers.
 */
export function useHabitNotifications({
  ready,
  habits,
  activeTimer,
  settings,
  settingsOpen,
  showToast,
  t,
  handleUpdateSettings,
  setActiveTab,
  setDetailHabitId,
}: UseHabitNotificationsParams) {
  const [notificationPermission, setNotificationPermission] =
    useState<AppNotificationPermission>('prompt');
  const [exactAlarmStatus, setExactAlarmStatus] =
    useState<ExactAlarmStatus>('not_applicable');

  const refreshNotificationPermission = useCallback(async () => {
    const [perm, exact] = await Promise.all([
      getNotificationPermissionStatus(),
      getExactAlarmStatus(),
    ]);
    setNotificationPermission(perm);
    setExactAlarmStatus(exact);
    return perm;
  }, []);

  useEffect(() => {
    void refreshNotificationPermission();
    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        void refreshNotificationPermission();
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, [refreshNotificationPermission]);

  useEffect(() => {
    if (settingsOpen) {
      void refreshNotificationPermission();
    }
  }, [settingsOpen, refreshNotificationPermission]);

  const activeReminderCount = useMemo(
    () => countActiveNotificationRules(habits),
    [habits],
  );

  // Keep real OS/browser notifications synced with habit reminders, quit milestones, and running countdowns.
  useEffect(() => {
    if (!ready) return;
    void syncNotifications({
      habits,
      activeTimer,
      notificationsEnabled: settings.notificationsEnabled !== false,
      lang: settings.language,
    }).then((res) => {
      setNotificationPermission(res.permission);
    });
  }, [
    ready,
    habits,
    activeTimer?.habitId,
    activeTimer?.mode,
    activeTimer?.startedAtMs,
    activeTimer?.targetSeconds,
    activeTimer?.accumulatedSeconds,
    settings.notificationsEnabled,
    settings.language,
    notificationPermission,
  ]);

  // Handle tapping a notification (open that habit) and foreground receipt (show subtle toast).
  const habitsRef = useRef<Habit[]>(habits);
  habitsRef.current = habits;
  useEffect(() => {
    return registerNotificationListeners({
      onTapHabit: ({ habitId }) => {
        if (!habitId) return;
        const target = habitsRef.current.find((h) => h.id === habitId && !h.deletedAt);
        if (!target) return;
        setActiveTab('habits');
        setDetailHabitId(target.id);
      },
      onForegroundReceive: ({ title, body }) => {
        showToast(body ? `${title} · ${body}` : title);
      },
    });
  }, [showToast]);

  const handleToggleNotifications = async (enabled: boolean) => {
    let nextPerm = notificationPermission;
    if (enabled && nextPerm === 'prompt') {
      nextPerm = await requestNotificationPermission();
      setNotificationPermission(nextPerm);
    }
    await handleUpdateSettings({ notificationsEnabled: enabled });
    if (enabled && nextPerm === 'denied') {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  const handleRequestNotificationPermission = async () => {
    const perm = await requestNotificationPermission();
    setNotificationPermission(perm);
    const exact = await getExactAlarmStatus();
    setExactAlarmStatus(exact);
    if (perm === 'granted') {
      await syncNotifications(
        {
          habits,
          activeTimer,
          notificationsEnabled: settings.notificationsEnabled !== false,
          lang: settings.language,
        },
        { force: true },
      );
    } else if (perm === 'denied') {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  const handleOpenExactAlarmSettings = async () => {
    const status = await openExactAlarmSettings();
    setExactAlarmStatus(status);
  };

  const handleSendTestNotification = async () => {
    const res = await sendTestNotification(settings.language);
    setNotificationPermission(res.permission);
    if (res.ok) {
      showToast(t('toastNotificationTestSent'));
    } else {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  return {
    notificationPermission,
    setNotificationPermission,
    exactAlarmStatus,
    activeReminderCount,
    handleToggleNotifications,
    handleRequestNotificationPermission,
    handleOpenExactAlarmSettings,
    handleSendTestNotification,
  };
}
