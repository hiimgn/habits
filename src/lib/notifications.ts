import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import type { Lang } from '@/lib/i18n';
import {
  HABITS_REMINDER_CHANNEL_ID,
  HABITS_TIMER_CHANNEL_ID,
  TEST_NOTIFICATION_ID,
  buildNotificationPlan,
  computeNextReminderOccurrenceMs,
  type BuildNotificationPlanInput,
  type PlannedNotification,
} from '@/lib/notificationsPlan';

export type AppNotificationPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';
export type ExactAlarmStatus = 'granted' | 'denied' | 'not_applicable';

export interface NotificationTapPayload {
  habitId: string | null;
  category: string | null;
}

export interface ForegroundNotificationPayload {
  title: string;
  body: string;
  habitId: string | null;
}

export interface SyncNotificationsResult {
  permission: AppNotificationPermission;
  scheduledCount: number;
}

const WEB_MAX_SCHEDULE_WINDOW_MS = 24 * 60 * 60 * 1000;
const ALL_WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6];

let channelsReady = false;
let lastNativeSignature: string | null = null;
let syncQueue: Promise<SyncNotificationsResult> = Promise.resolve({
  permission: 'prompt',
  scheduledCount: 0,
});

// Web scheduler state
const webTimeouts = new Map<string, number>();
const firedWebSlots = new Set<string>();
let lastWebPlan: PlannedNotification[] = [];
let webVisibilityListenerAttached = false;
const webTapListeners = new Set<(payload: NotificationTapPayload) => void>();
const webForegroundListeners = new Set<(payload: ForegroundNotificationPayload) => void>();

export function isNativeNotificationsPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

function mapCapacitorPermission(display: string | undefined): AppNotificationPermission {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'prompt';
}

function mapWebPermission(): AppNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') return 'granted';
  if (window.Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function getNotificationPermissionStatus(): Promise<AppNotificationPermission> {
  if (isNativeNotificationsPlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return mapCapacitorPermission(res.display);
    } catch {
      return 'denied';
    }
  }
  return mapWebPermission();
}

export async function requestNotificationPermission(): Promise<AppNotificationPermission> {
  if (isNativeNotificationsPlatform()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return mapCapacitorPermission(res.display);
    } catch {
      return 'denied';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await window.Notification.requestPermission();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return mapWebPermission();
  }
}

export async function getExactAlarmStatus(): Promise<ExactAlarmStatus> {
  if (!isNativeNotificationsPlatform()) return 'not_applicable';
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'not_applicable';
  }
}

export async function openExactAlarmSettings(): Promise<ExactAlarmStatus> {
  if (!isNativeNotificationsPlatform()) return 'not_applicable';
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'not_applicable';
  }
}

async function ensureAndroidChannels(lang: Lang): Promise<void> {
  if (!isNativeNotificationsPlatform() || channelsReady) return;
  try {
    await LocalNotifications.createChannel({
      id: HABITS_REMINDER_CHANNEL_ID,
      name: lang === 'vi' ? 'Lời nhắc thói quen' : 'Habit reminders',
      description:
        lang === 'vi'
          ? 'Thông báo nhắc nhở thói quen hằng ngày và cột mốc'
          : 'Daily habit reminders and milestone celebrations',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
    });
    await LocalNotifications.createChannel({
      id: HABITS_TIMER_CHANNEL_ID,
      name: lang === 'vi' ? 'Bộ hẹn giờ' : 'Countdown timers',
      description:
        lang === 'vi'
          ? 'Thông báo khi đồng hồ đếm ngược hoàn tất'
          : 'Alerts when countdown timers finish',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
    });
    channelsReady = true;
  } catch {
    // Ignore channel creation error on platforms without channels.
  }
}

function clearWebTimers(): void {
  for (const id of webTimeouts.values()) {
    window.clearTimeout(id);
  }
  webTimeouts.clear();
}

function fireWebNotification(item: PlannedNotification, slotKey: string): void {
  if (firedWebSlots.has(slotKey)) return;
  firedWebSlots.add(slotKey);
  if (firedWebSlots.size > 200) {
    const first = firedWebSlots.values().next().value;
    if (first) firedWebSlots.delete(first);
  }

  for (const listener of webForegroundListeners) {
    listener({ title: item.title, body: item.body, habitId: item.habitId });
  }

  if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
    try {
      const notif = new window.Notification(item.title, {
        body: item.body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: item.key,
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
        for (const listener of webTapListeners) {
          listener({ habitId: item.habitId, category: item.category });
        }
      };
    } catch {
      // Ignore browser notification constructor failures in restricted contexts.
    }
  }
}

function scheduleWebPlan(plan: PlannedNotification[]): number {
  clearWebTimers();
  lastWebPlan = plan;
  if (typeof window === 'undefined' || plan.length === 0) return 0;

  const nowMs = Date.now();
  let activeCount = 0;

  const scheduleItem = (item: PlannedNotification, referenceNowMs: number) => {
    const fireAtMs =
      item.schedule.kind === 'once'
        ? item.schedule.atMs
        : computeNextReminderOccurrenceMs(
            item.schedule.hour,
            item.schedule.minute,
            item.schedule.jsDay === null ? ALL_WEEK_DAYS : [item.schedule.jsDay],
            referenceNowMs,
          );

    if (fireAtMs === null) return;
    const delayMs = fireAtMs - referenceNowMs;
    if (delayMs <= 0 || delayMs > WEB_MAX_SCHEDULE_WINDOW_MS) return;

    activeCount += 1;
    const slotKey = `${item.key}:${Math.floor(fireAtMs / 60_000)}`;
    const timeoutId = window.setTimeout(() => {
      webTimeouts.delete(item.key);
      if (mapWebPermission() === 'granted') {
        fireWebNotification(item, slotKey);
      }
      if (item.schedule.kind === 'repeating') {
        scheduleItem(item, Date.now() + 1_000);
      }
    }, delayMs);

    webTimeouts.set(item.key, timeoutId);
  };

  for (const item of plan) {
    scheduleItem(item, nowMs);
  }

  if (!webVisibilityListenerAttached && typeof document !== 'undefined') {
    webVisibilityListenerAttached = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && lastWebPlan.length > 0) {
        if (mapWebPermission() === 'granted') {
          scheduleWebPlan(lastWebPlan);
        }
      }
    });
  }

  return activeCount;
}

function toCapacitorNotification(item: PlannedNotification): LocalNotificationSchema {
  const base: LocalNotificationSchema = {
    id: item.id,
    title: item.title,
    body: item.body,
    channelId: item.channelId,
    smallIcon: 'ic_stat_habits',
    iconColor: '#0A0A0A',
    autoCancel: true,
    extra: {
      habitId: item.habitId,
      category: item.category,
    },
  };

  if (item.schedule.kind === 'once') {
    return {
      ...base,
      schedule: {
        at: new Date(item.schedule.atMs),
        allowWhileIdle: true,
      },
    };
  }

  return {
    ...base,
    schedule: {
      on:
        item.schedule.capacitorWeekday !== null
          ? {
              weekday: item.schedule.capacitorWeekday,
              hour: item.schedule.hour,
              minute: item.schedule.minute,
            }
          : {
              hour: item.schedule.hour,
              minute: item.schedule.minute,
            },
      repeats: true,
      allowWhileIdle: true,
    },
  };
}

async function runSyncNotifications(
  input: Omit<BuildNotificationPlanInput, 'nowMs'>,
  options?: { force?: boolean },
): Promise<SyncNotificationsResult> {
  const permission = await getNotificationPermissionStatus();
  const nowMs = Date.now();
  const plan =
    permission === 'granted'
      ? buildNotificationPlan({ ...input, nowMs })
      : [];

  if (!isNativeNotificationsPlatform()) {
    if (permission !== 'granted' || !input.notificationsEnabled) {
      clearWebTimers();
      lastWebPlan = [];
      return { permission, scheduledCount: 0 };
    }
    scheduleWebPlan(plan);
    return { permission, scheduledCount: plan.length };
  }

  // Native Android (Capacitor LocalNotifications)
  const signature = JSON.stringify(
    plan.map((p) => [p.id, p.title, p.body, p.channelId, p.schedule]),
  );

  if (!options?.force && signature === lastNativeSignature) {
    return { permission, scheduledCount: plan.length };
  }

  try {
    const pending = await LocalNotifications.getPending();
    const toCancel = pending.notifications
      .filter((n) => n.id !== TEST_NOTIFICATION_ID)
      .map((n) => ({ id: n.id }));
    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }

    if (permission === 'granted' && plan.length > 0) {
      await ensureAndroidChannels(input.lang);
      await LocalNotifications.schedule({
        notifications: plan.map(toCapacitorNotification),
      });
    }

    lastNativeSignature = signature;
    return { permission, scheduledCount: permission === 'granted' ? plan.length : 0 };
  } catch {
    return { permission, scheduledCount: 0 };
  }
}

/**
 * Synchronize all scheduled local notifications (reminders, quit milestones, countdown)
 * with the OS / browser scheduler. Calls are serialized to avoid race conditions.
 */
export function syncNotifications(
  input: Omit<BuildNotificationPlanInput, 'nowMs'>,
  options?: { force?: boolean },
): Promise<SyncNotificationsResult> {
  syncQueue = syncQueue
    .catch(() => ({ permission: 'prompt' as AppNotificationPermission, scheduledCount: 0 }))
    .then(() => runSyncNotifications(input, options));
  return syncQueue;
}

/**
 * Send an immediate test notification so the user can verify real OS/browser delivery.
 */
export async function sendTestNotification(lang: Lang): Promise<{
  ok: boolean;
  permission: AppNotificationPermission;
}> {
  let permission = await getNotificationPermissionStatus();
  if (permission === 'prompt') {
    permission = await requestNotificationPermission();
  }
  if (permission !== 'granted') {
    return { ok: false, permission };
  }

  const title = 'Habits';
  const body =
    lang === 'vi'
      ? 'Thông báo đang hoạt động bình thường trên thiết bị này.'
      : 'Notifications are working properly on this device.';

  if (isNativeNotificationsPlatform()) {
    try {
      await ensureAndroidChannels(lang);
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title,
            body,
            channelId: HABITS_REMINDER_CHANNEL_ID,
            smallIcon: 'ic_stat_habits',
            iconColor: '#0A0A0A',
            autoCancel: true,
            schedule: {
              at: new Date(Date.now() + 1_200),
              allowWhileIdle: true,
            },
          },
        ],
      });
      return { ok: true, permission };
    } catch {
      return { ok: false, permission };
    }
  }

  try {
    const notif = new window.Notification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'habits-test-notification',
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return { ok: true, permission };
  } catch {
    return { ok: false, permission };
  }
}

/**
 * Register listeners for notification tap (deep-link to habit) and foreground receipt.
 */
export function registerNotificationListeners(handlers: {
  onTapHabit?: (payload: NotificationTapPayload) => void;
  onForegroundReceive?: (payload: ForegroundNotificationPayload) => void;
}): () => void {
  const tapHandler = handlers.onTapHabit;
  const fgHandler = handlers.onForegroundReceive;

  if (!isNativeNotificationsPlatform()) {
    if (tapHandler) webTapListeners.add(tapHandler);
    if (fgHandler) webForegroundListeners.add(fgHandler);
    return () => {
      if (tapHandler) webTapListeners.delete(tapHandler);
      if (fgHandler) webForegroundListeners.delete(fgHandler);
    };
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  if (tapHandler) {
    void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const extra = event.notification?.extra as Record<string, unknown> | undefined;
      tapHandler({
        habitId: typeof extra?.habitId === 'string' ? extra.habitId : null,
        category: typeof extra?.category === 'string' ? extra.category : null,
      });
    }).then((h) => {
      if (disposed) {
        void h.remove();
      } else {
        handles.push(h);
      }
    });
  }

  if (fgHandler) {
    void LocalNotifications.addListener('localNotificationReceived', (notification) => {
      const extra = notification?.extra as Record<string, unknown> | undefined;
      fgHandler({
        title: notification.title || 'Habits',
        body: notification.body || '',
        habitId: typeof extra?.habitId === 'string' ? extra.habitId : null,
      });
    }).then((h) => {
      if (disposed) {
        void h.remove();
      } else {
        handles.push(h);
      }
    });
  }

  return () => {
    disposed = true;
    for (const h of handles) {
      void h.remove();
    }
  };
}
