/**
 * StartTimePrompt
 *
 * Shown when the user starts a new stopwatch outside Simple mode: asks
 * whether to start it now or at another time. "Pick a time" swaps the dialog
 * to DoseTimePicker, which sets the time by start, peak or comedown and
 * accepts past times (logging a dose taken earlier) and future ones
 * (scheduling one).
 *
 * In Simple mode callers skip this entirely and start immediately.
 *
 * Like the warning modals, `modal={false}` renders it as an absoluteFill
 * overlay so it can live inside another native Modal (iOS can only present
 * one at a time).
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { DoseTimePicker, type DoseTimePickerHandle } from '@/components/DoseTimePicker';
import { formatClock } from '@/utils/formatClock';
import type { StopwatchType } from '@/types/models';

interface Props {
  /** Type being started; null hides the prompt. */
  type: StopwatchType | null;
  /**
   * Set when confirming a dose that was already scheduled. Adds a third
   * option, "Took it at HH:MM", and switches the copy from starting a dose
   * to confirming one. Whether the dose was taken at the planned time or
   * just now is something only the user knows, and the gap shifts every
   * downstream curve and warning, so it is worth one extra tap.
   */
  scheduledFor?: number | null;
  /** The scheduled dose being confirmed, so the graph doesn't count it twice. */
  excludeId?: string;
  isDark: boolean;
  onStartNow: () => void;
  /** Start at an absolute time (ms), past or future. */
  onStartAt: (startTime: number) => void;
  onCancel: () => void;
  /** When false, renders as an absoluteFill overlay instead of a native Modal. */
  modal?: boolean;
}

export function StartTimePrompt({ type, scheduledFor, excludeId, isDark, onStartNow, onStartAt, onCancel, modal = true }: Props) {
  const [picking, setPicking]     = useState(false);
  const [pickedMs, setPickedMs]   = useState(Date.now);
  const [now, setNow]             = useState(Date.now);
  const pickerRef = useRef<DoseTimePickerHandle>(null);

  // Reset to the "choose" step, with the picker preset to the current time,
  // every time the prompt opens for a type.
  useEffect(() => {
    if (!type) return;
    const t = Date.now();
    setPicking(false);
    setPickedMs(t);
    setNow(t);
  }, [type]);

  // Keep the "starts in / started ago" label fresh while picking.
  useEffect(() => {
    if (!type || !picking) return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [type, picking]);

  if (!type) return null;

  const bgColor     = isDark ? '#1E2022' : '#fff';
  const textColor   = isDark ? '#ECEDEE' : '#11181C';
  const subColor    = isDark ? '#9BA1A6' : '#687076';
  const borderColor = isDark ? '#333' : '#E0E0E0';
  const secondaryBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';

  const isConfirming = scheduledFor != null;
  const isFuture = Math.round((pickedMs - now) / 60_000) > 0;

  const confirmPicked = () => onStartAt(pickerRef.current?.getStartMs() ?? pickedMs);

  const dialog = (
    <View style={styles.overlay}>
      <View style={[styles.dialog, { backgroundColor: bgColor, borderColor }]}>
        <View style={styles.header}>
          <View style={[styles.dot, { backgroundColor: type.color }]} />
          <Text style={[styles.title, { color: textColor }]} numberOfLines={1}>
            {type.name}
          </Text>
        </View>

        {!picking ? (
          <>
            <Text style={[styles.body, { color: subColor }]}>
              {isConfirming ? 'When did you take it?' : 'When are you taking it?'}
            </Text>
            {isConfirming && (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: type.color }]}
                onPress={() => onStartAt(scheduledFor as number)}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryText}>
                  {`Took it at ${formatClock(scheduledFor as number, now)}`}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={isConfirming
                ? [styles.secondaryBtn, { backgroundColor: secondaryBg }]
                : [styles.primaryBtn, { backgroundColor: type.color }]}
              onPress={onStartNow}
              activeOpacity={0.8}
            >
              <Text style={isConfirming
                ? [styles.secondaryText, { color: textColor }]
                : styles.primaryText}>
                {isConfirming ? 'Took it just now' : 'Start now'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { backgroundColor: secondaryBg }]}
              onPress={() => setPicking(true)}
              activeOpacity={0.7}
            >
              <Text style={[styles.secondaryText, { color: textColor }]}>Pick a time</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} activeOpacity={0.6}>
              <Text style={[styles.cancelText, { color: subColor }]}>Cancel</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <ScrollView
              style={styles.pickerScroll}
              contentContainerStyle={styles.pickerContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <DoseTimePicker
                ref={pickerRef}
                type={type}
                startMs={pickedMs}
                onChange={setPickedMs}
                now={now}
                isDark={isDark}
                notTakenYet={!isConfirming}
                excludeId={excludeId}
              />
            </ScrollView>
            <View style={styles.row}>
              <TouchableOpacity
                style={[styles.rowBtn, { backgroundColor: secondaryBg }]}
                onPress={() => setPicking(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.secondaryText, { color: subColor }]}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rowBtn, styles.rowBtnWide, { backgroundColor: type.color }]}
                onPress={confirmPicked}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryText}>
                  {isConfirming ? 'Confirm' : isFuture ? 'Schedule' : 'Start'}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
  );

  if (!modal) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {dialog}
      </View>
    );
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      {dialog}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 10,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 21, marginBottom: 4 },
  primaryBtn: { paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryBtn: { paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  secondaryText: { fontSize: 16, fontWeight: '600' },
  cancelBtn: { paddingVertical: 8, alignItems: 'center' },
  cancelText: { fontSize: 15, fontWeight: '500' },
  pickerScroll: { flexGrow: 0 },
  pickerContent: { paddingVertical: 4 },
  row: { flexDirection: 'row', gap: 10, marginTop: 4 },
  rowBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  rowBtnWide: { flex: 2 },
});
