import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { NotificationPreferences } from '../types/api';

const REMINDER_IDS = {
  budgetAlerts: 'nemo-budget-alerts',
  goalReminders: 'nemo-goal-reminders',
  monthlySummary: 'nemo-monthly-summary',
} as const;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    if (window.Notification.permission === 'granted') return true;
    if (window.Notification.permission === 'denied') return false;
    try {
      const result = await window.Notification.requestPermission();
      return result === 'granted';
    } catch {
      return false;
    }
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('nemo-alerts', {
        name: 'Nemo AI Alerts',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;

    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function syncScheduledReminders(
  prefs: NotificationPreferences
): Promise<void> {
  if (Platform.OS === 'web') {
    // Web does not support persistent background local notification scheduling.
    return;
  }

  try {
    await Promise.all([
      Notifications.cancelScheduledNotificationAsync(REMINDER_IDS.budgetAlerts).catch(() => {}),
      Notifications.cancelScheduledNotificationAsync(REMINDER_IDS.goalReminders).catch(() => {}),
      Notifications.cancelScheduledNotificationAsync(REMINDER_IDS.monthlySummary).catch(() => {}),
    ]);

    const needsAny =
      prefs.budgetAlerts || prefs.goalReminders || prefs.monthlySummary;
    if (!needsAny) return;

    const granted = await requestNotificationPermissions();
    if (!granted) return;

    if (prefs.budgetAlerts) {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_IDS.budgetAlerts,
        content: {
          title: 'Daily Budget Check-in',
          body: 'Tap to review today’s spending against your monthly category limits.',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 18,
          minute: 0,
        },
      });
    }

    if (prefs.goalReminders) {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_IDS.goalReminders,
        content: {
          title: 'Weekly Savings Goal Nudge',
          body: 'Keep your momentum going—check how close you are to your next milestone!',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1,
          hour: 10,
          minute: 0,
        },
      });
    }

    if (prefs.monthlySummary) {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_IDS.monthlySummary,
        content: {
          title: 'Monthly Cash-Flow Recap',
          body: 'Your Nemo AI monthly summary is ready. See what you saved this month!',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: 1,
          hour: 9,
          minute: 0,
        },
      });
    }
  } catch {
    // Gracefully ignore scheduling failures on unsupported simulators
  }
}

export async function sendTestNotification(): Promise<{
  sent: boolean;
  message: string;
}> {
  const title = 'Nemo AI Budget Alert';
  const body = 'Your Food & Dining budget is at 82% ($492 / $600) this month.';

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return {
        sent: false,
        message: 'Browser notifications are not supported in this environment.',
      };
    }
    const granted = await requestNotificationPermissions();
    if (!granted) {
      return {
        sent: false,
        message: 'Notification permission was denied in your browser.',
      };
    }
    new window.Notification(title, { body });
    return { sent: true, message: 'Test browser notification sent!' };
  }

  const granted = await requestNotificationPermissions();
  if (!granted) {
    return {
      sent: false,
      message: 'Notification permission is disabled. Enable it in device settings.',
    };
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
    },
    trigger: null,
  });

  return { sent: true, message: 'Test local notification triggered!' };
}
