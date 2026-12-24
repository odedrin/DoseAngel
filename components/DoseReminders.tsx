import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useStopwatch } from '@/store/StopwatchContext';
import { DOSE_REMINDERS_SUPPORTED, isDoseReminder, syncDoseReminders } from '@/utils/doseReminders';

/**
 * Renders nothing. Keeps the phone's pending reminders in step with the
 * scheduled doses, and opens Live when one is tapped.
 */
export function DoseReminders() {
  return DOSE_REMINDERS_SUPPORTED ? <DoseRemindersNative /> : null;
}

function DoseRemindersNative() {
  const { state } = useStopwatch();
  const { doseReminders, activeStopwatches } = state;
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    syncDoseReminders(doseReminders, activeStopwatches);
    // Again on return to the app: notifications may have been allowed in the
    // phone's settings in the meantime.
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') syncDoseReminders(doseReminders, activeStopwatches);
    });
    return () => sub.remove();
  }, [doseReminders, activeStopwatches]);

  // Only opens Live, where the dose waits under Scheduled. It never confirms
  // it: a tap is not evidence the dose was taken.
  useEffect(() => {
    if (!response || !isDoseReminder(response.notification.request.identifier)) return;
    // Cleared so the same dose, rescheduled, is seen as a new tap.
    Notifications.clearLastNotificationResponse();
    router.dismissTo('/explore');
  }, [response, router]);

  return null;
}
