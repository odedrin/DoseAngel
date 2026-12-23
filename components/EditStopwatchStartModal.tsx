import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { DoseTimePicker, type DoseTimePickerHandle } from '@/components/DoseTimePicker';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';
import { formatClock } from '@/utils/formatClock';
import { InteractionWarningModal } from '@/components/InteractionWarningModal';
import { RedoseWarningModal } from '@/components/RedoseWarningModal';
import { useInteractionGuard } from '@/hooks/use-interaction-guard';

interface Props {
  visible: boolean;
  stopwatch: ActiveStopwatch | null;
  type: StopwatchType | null;
  /** Current wall-clock time in ms */
  currentTime: number;
  isDark: boolean;
  onSave: (id: string, newStartTime: number, keepScheduled?: boolean) => void;
  onClose: () => void;
}

export function EditStopwatchStartModal({
  visible, stopwatch, type, currentTime, isDark, onSave, onClose,
}: Props) {
  const [startMs, setStartMs] = useState(0);
  const pickerRef = useRef<DoseTimePickerHandle>(null);
  const guard = useInteractionGuard();
  // Set when an edit moves a planned dose into the past or present: only the
  // user knows whether that means "I took it" or "I am moving the plan".
  const [takenCheckTime, setTakenCheckTime] = useState<number | null>(null);

  // Drop any pending warning when the sheet closes.
  useEffect(() => {
    if (!visible) guard.onCancel();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!visible || !stopwatch) { setStartMs(0); return; }
    setStartMs(stopwatch.startTime);
    setTakenCheckTime(null); // clear any stale confirm from a previous open
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!stopwatch || !type) return null;

  const bgColor   = isDark ? '#111' : '#fff';
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const handleBg  = isDark ? '#444' : '#DDD';
  const dividerBg = isDark ? '#222' : '#F0F0F0';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={[StyleSheet.absoluteFill, styles.backdrop]} activeOpacity={1} onPress={onClose} />

      <KeyboardAvoidingView style={styles.sheetWrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, { backgroundColor: bgColor }]}>
          <View style={[styles.handle, { backgroundColor: handleBg }]} />

          {/* Header */}
          <View style={styles.entryHeader}>
            <View style={[styles.dot, { backgroundColor: type.color }]} />
            <Text style={[styles.entryName, { color: textColor }]}>Edit Time: {type.name}</Text>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Waits for the seeding effect so the wheels mount at the right time */}
            {startMs > 0 && (
              <DoseTimePicker
                ref={pickerRef}
                type={type}
                startMs={startMs}
                onChange={setStartMs}
                now={currentTime}
                isDark={isDark}
                notTakenYet={!!stopwatch.scheduled}
                excludeId={stopwatch.id}
              />
            )}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: dividerBg }]}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={[styles.cancelText, { color: subColor }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: type.color }]}
              onPress={() => {
                const effStartTime = pickerRef.current?.getStartMs() ?? startMs;
                const apply = () => { onSave(stopwatch.id, effStartTime); onClose(); };
                // Ambiguous: a plan dragged back to now or earlier could mean
                // either "I took it then" or "I am rescheduling". Ask.
                if (stopwatch.scheduled && effStartTime <= Date.now()) {
                  setTakenCheckTime(effStartTime);
                  return;
                }
                // Scheduling (future start) or moving an already-scheduled
                // dose: check interactions and redose timing against every
                // other stopwatch at the new time. Retro-editing a running
                // dose's past start time stays unchecked.
                const now = Date.now();
                const wasScheduled = stopwatch.startTime + (stopwatch.totalPausedMs ?? 0) > now;
                if (effStartTime > now || wasScheduled) {
                  guard.guardDose(type.id, effStartTime, stopwatch.id, apply);
                } else {
                  apply();
                }
              }}
            >
              <Text style={styles.saveBtnText}>Update</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* "Did you take it?" for a plan edited into the past */}
      {takenCheckTime !== null && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <View style={styles.confirmOverlay}>
            <View style={[styles.confirmDialog, { backgroundColor: bgColor, borderColor: dividerBg }]}>
              <Text style={[styles.confirmTitle, { color: textColor }]}>
                {`Did you take it at ${formatClock(takenCheckTime, currentTime)}?`}
              </Text>
              <Text style={[styles.confirmBody, { color: subColor }]}>
                That time has already passed, so this can either record the dose
                as taken or just move when it is planned for.
              </Text>
              <TouchableOpacity
                style={[styles.confirmPrimary, { backgroundColor: type.color }]}
                onPress={() => {
                  const t = takenCheckTime;
                  setTakenCheckTime(null);
                  guard.guardDose(type.id, t, stopwatch.id, () => {
                    onSave(stopwatch.id, t);
                    onClose();
                  });
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmPrimaryText}>Yes, I took it</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmSecondary, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }]}
                onPress={() => {
                  const t = takenCheckTime;
                  setTakenCheckTime(null);
                  onSave(stopwatch.id, t, true); // still only planned
                  onClose();
                }}
                activeOpacity={0.7}
              >
                <Text style={[styles.confirmSecondaryText, { color: textColor }]}>No, still planned</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmCancel} onPress={() => setTakenCheckTime(null)} activeOpacity={0.6}>
                <Text style={[styles.cancelText, { color: subColor }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Warnings render as overlays inside this Modal (iOS can't stack two). */}
      <RedoseWarningModal
        modal={false}
        visible={guard.redosePendingType !== null}
        isDark={isDark}
        typeName={guard.redosePendingType?.name ?? ''}
        remainingMs={guard.redoseRemainingMs}
        info={guard.redoseInfo}
        onConfirm={guard.onConfirm}
        onCancel={guard.onCancel}
      />
      <InteractionWarningModal
        modal={false}
        visible={guard.pendingType !== null}
        isDark={isDark}
        newSubstanceName={guard.pendingType?.name ?? ''}
        pairs={guard.warningPairs}
        confirmLabel={guard.isScheduling ? 'Schedule anyway' : 'Start anyway'}
        onConfirm={guard.onConfirm}
        onCancel={guard.onCancel}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  // The height cap belongs here, not on the sheet: a % on the sheet would be
  // of this wrapper's own content height, leaving a gap below the sheet.
  sheetWrap: { marginTop: 'auto', maxHeight: '85%' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 12, flexShrink: 1 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  entryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, marginBottom: 14 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  entryName: { fontSize: 17, fontWeight: '600' },
  scroll: { flexShrink: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 20 },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
  confirmDialog: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 10 },
  confirmTitle: { fontSize: 18, fontWeight: '700' },
  confirmBody: { fontSize: 15, lineHeight: 20, marginBottom: 4 },
  confirmPrimary: { paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  confirmPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  confirmSecondary: { paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  confirmSecondaryText: { fontSize: 16, fontWeight: '600' },
  confirmCancel: { paddingVertical: 8, alignItems: 'center' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 36, gap: 10 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: 'rgba(128,128,128,0.1)' },
  cancelText: { fontSize: 15, fontWeight: '600' },
  saveBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
