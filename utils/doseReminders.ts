import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { ActiveStopwatch } from '@/types/models';

/**
 * Local "a scheduled dose is due" notifications. Everything is scheduled on
 * the device; no push service or server is involved.
 *
 * The text never names the substance: it can show on a lock screen where
 * anyone nearby can read it. It also must not read as an instruction to take
 * anything. The phone already shows the app name above it.
 */
const TITLE = 'Something you scheduled is due';
const BODY = 'Tap to review.';

const ID_PREFIX = 'dose-reminder-';
const CHANNEL_ID = 'dose-reminders';

/** Local notifications can't be scheduled on web. */
export const DOSE_REMINDERS_SUPPORTED = Platform.OS !== 'web';

/** Whether a notification is one of ours, by its request identifier. */
export function isDoseReminder(identifier: string): boolean {
  return identifier.startsWith(ID_PREFIX);
}

let channelReady: Promise<unknown> | undefined;

/**
 * Android needs a channel; HIGH importance is what makes the banner drop down.
 * A failure is only logged, because Android then uses the library's fallback
 * channel. Seen in Expo Go for SDK 58 (expo/expo#53907).
 */
function ensureChannel(): Promise<unknown> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.HIGH,
    enableVibrate: true,
  }).catch(e => console.log('Reminder channel not set up, using the fallback', e));
  return channelReady;
}

export async function hasReminderPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Shows the system prompt if it can still be shown. Resolves to whether notifications are allowed. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  if (await hasReminderPermission()) return true;
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return result.granted;
}

async function sync(enabled: boolean, stopwatches: ActiveStopwatch[]): Promise<void> {
  // Unconfirmed plans only, by notification id. Empty when switched off, so
  // everything below then only clears.
  const plans = new Map(
    (enabled ? stopwatches : [])
      .filter(sw => sw.scheduled)
      .map(sw => [ID_PREFIX + sw.id, Math.round(sw.startTime)]),
  );
  // True when a notification no longer matches a plan at that exact time:
  // the dose was confirmed, removed or moved.
  const isStale = ({ identifier, content }: Notifications.NotificationRequest) =>
    isDoseReminder(identifier) && plans.get(identifier) !== content.data?.startTime;

  // Clear delivered ones too, so the notification center doesn't keep saying
  // a dose is due after it was dealt with.
  for (const { request } of await Notifications.getPresentedNotificationsAsync()) {
    if (isStale(request)) await Notifications.dismissNotificationAsync(request.identifier);
  }

  const upToDate = new Set<string>();
  for (const request of await Notifications.getAllScheduledNotificationsAsync()) {
    if (isStale(request)) await Notifications.cancelScheduledNotificationAsync(request.identifier);
    else upToDate.add(request.identifier);
  }

  if (plans.size === 0 || !(await hasReminderPermission())) return;
  await ensureChannel();
  for (const [identifier, startTime] of plans) {
    // A plan already past its time was either notified or set in the past.
    if (upToDate.has(identifier) || startTime <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: TITLE, body: BODY, sound: true, data: { startTime } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: startTime,
        channelId: CHANNEL_ID,
      },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/**
 * Makes the phone's pending reminders match the scheduled doses. Safe to call
 * at any time. Calls run one after another, so a slow earlier one can't undo
 * a later one.
 */
export function syncDoseReminders(enabled: boolean, stopwatches: ActiveStopwatch[]): Promise<void> {
  queue = queue
    .then(() => sync(enabled, stopwatches))
    .catch(e => console.warn('Could not update dose reminders', e));
  return queue;
}
