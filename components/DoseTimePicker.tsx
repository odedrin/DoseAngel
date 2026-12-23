/**
 * DoseTimePicker
 *
 * Sets a dose's start time by one of three anchors, matching Plan mode:
 *   Start at: the clock time the dose starts
 *   Peak at:  the clock time its peak begins
 *   Comedown: the clock time it has faded to a chosen % of its peak
 *
 * Used by StartTimePrompt and EditStopwatchStartModal. The caller owns one
 * value, the absolute start time. The anchor's clock time is always derived
 * from it, so switching tabs re-describes the same dose instead of moving
 * it, and an anchor that falls after midnight lands on the right day.
 *
 * Mount it when the picker opens: the anchor resets to "Start at" and the
 * meaning of "Today" is fixed at mount.
 */

import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ClockPicker,
  type ClockPickerHandle,
  TimelineSummary,
  ValueStepper,
  type ValueStepperHandle,
} from '@/components/TimePickers';
import { solveStartForOffsetValue, solveStartForPeakAt, totalDuration } from '@/engine/curveEngine';
import type { StopwatchType } from '@/types/models';
import { formatClock } from '@/utils/formatClock';
import { formatOffset } from '@/utils/formatOffset';

export type AnchorMode = 'start' | 'peak' | 'comedown';

const DAY_MS = 86_400_000;
const MODES: { key: AnchorMode; label: string }[] = [
  { key: 'start',    label: 'Start at' },
  { key: 'peak',     label: 'Peak at'  },
  { key: 'comedown', label: 'Comedown' },
];

/** Start time that puts `mode`'s anchor at `anchorMs`. `value` is only used by comedown. */
function startFromAnchor(type: StopwatchType, mode: AnchorMode, value: number, anchorMs: number): number {
  switch (mode) {
    case 'start':    return anchorMs;
    case 'peak':     return solveStartForPeakAt(type, anchorMs);
    case 'comedown': return Math.round(solveStartForOffsetValue(type, value, anchorMs) ?? anchorMs);
  }
}

/** Inverse of startFromAnchor. */
function anchorFromStart(type: StopwatchType, mode: AnchorMode, value: number, startMs: number): number {
  return startMs + (0 - startFromAnchor(type, mode, value, 0));
}

function midnight(ms: number): Date {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Whole calendar days from `baseMs` to `ms` (rounding absorbs DST shifts). */
function daysBetween(baseMs: number, ms: number): number {
  return Math.round((midnight(ms).getTime() - midnight(baseMs).getTime()) / DAY_MS);
}

export interface DoseTimePickerHandle {
  /** Current start time, including keyboard input that has not been committed yet. */
  getStartMs: () => number;
}

interface Props {
  type: StopwatchType;
  startMs: number;
  onChange: React.Dispatch<React.SetStateAction<number>>;
  /** Current wall-clock time in ms */
  now: number;
  isDark: boolean;
}

export const DoseTimePicker = forwardRef<DoseTimePickerHandle, Props>(function DoseTimePicker(
  { type, startMs, onChange, now, isDark },
  ref,
) {
  const [mode, setMode]   = useState<AnchorMode>('start');
  const [value, setValue] = useState(type.peakValue * 0.25);
  const [baseMs]          = useState(now);
  // Leaves room for a peak or comedown that falls on a later day than the start.
  const [baseRange] = useState(() =>
    Math.max(3, Math.abs(daysBetween(now, startMs))) + Math.ceil(totalDuration(type) / DAY_MS));
  const clockRef = useRef<ClockPickerHandle>(null);
  const valueRef = useRef<ValueStepperHandle>(null);

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const dividerBg = isDark ? '#333' : '#E5E5EA';

  const anchorMs  = anchorFromStart(type, mode, value, startMs);
  const anchor    = new Date(anchorMs);
  const dayOffset = daysBetween(baseMs, anchorMs);

  /**
   * Move the anchor to a new clock time and return the resulting start time.
   * A no-op edit returns `start` untouched: the wheels also report back after
   * scrolling themselves into place, which must not shave off its seconds.
   */
  function withAnchor(start: number, edit: { day?: number; hour?: number; minute?: number }): number {
    const from = anchorFromStart(type, mode, value, start);
    const d    = new Date(from);
    const day    = edit.day    ?? daysBetween(baseMs, from);
    const hour   = edit.hour   ?? d.getHours();
    const minute = edit.minute ?? d.getMinutes();
    if (day === daysBetween(baseMs, from) && hour === d.getHours() && minute === d.getMinutes()) return start;
    const to = midnight(baseMs);
    to.setDate(to.getDate() + day);
    to.setHours(hour, minute, 0, 0);
    return startFromAnchor(type, mode, value, to.getTime());
  }

  /** Changing the % keeps the chosen clock time and moves the dose instead. */
  function changeValue(next: number) {
    onChange(prev => startFromAnchor(type, mode, next, anchorFromStart(type, mode, value, prev)));
    setValue(next);
  }

  useImperativeHandle(ref, () => ({
    getStartMs: () => {
      const start = withAnchor(startMs, {
        hour:   clockRef.current?.getHour(),
        minute: clockRef.current?.getMinute(),
      });
      const pending = mode === 'comedown' ? valueRef.current?.getPendingValue() ?? null : null;
      return pending === null
        ? start
        : startFromAnchor(type, mode, pending, anchorFromStart(type, mode, value, start));
    },
  }));

  const diffMin = Math.round((startMs - now) / 60_000);
  const isPast  = diffMin < 0;
  const offsetLabel =
    diffMin === 0 ? 'Starts now'
    : isPast ? `Started ${formatOffset(-diffMin * 60_000).slice(1)} ago`
    : `Starts in ${formatOffset(diffMin * 60_000).slice(1)}`;

  return (
    <View style={styles.root}>
      <View style={[styles.segmented, { backgroundColor: isDark ? '#2A2D2F' : '#E5E5EA' }]}>
        {MODES.map(m => (
          <TouchableOpacity
            key={m.key}
            style={[styles.segment, mode === m.key && { backgroundColor: type.color }]}
            onPress={() => setMode(m.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === m.key }}
          >
            <Text style={[styles.segmentText, { color: mode === m.key ? '#fff' : subColor }]}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode === 'comedown' && (
        <ValueStepper
          ref={valueRef}
          value={value}
          max={type.peakValue}
          isDark={isDark}
          onChange={changeValue}
          steps={[5, 20]}
        />
      )}

      {/* One always-mounted ClockPicker: remounting its wheels on every tab is slow */}
      <ClockPicker
        ref={clockRef}
        hour={anchor.getHours()}
        minute={anchor.getMinutes()}
        isDark={isDark}
        label={mode === 'start' ? 'Starts at' : mode === 'peak' ? 'Peak begins at' : 'At this clock time'}
        onHour={hour => onChange(prev => withAnchor(prev, { hour }))}
        onMinute={minute => onChange(prev => withAnchor(prev, { minute }))}
        dayOffset={dayOffset}
        onDayOffset={day => onChange(prev => withAnchor(prev, { day }))}
        dayRange={Math.max(baseRange, Math.abs(dayOffset))}
      />

      <View style={[styles.timeline, { borderTopColor: dividerBg }]}>
        <TimelineSummary type={type} startMs={startMs} isDark={isDark} />
        <Text style={[styles.offsetLabel, { color: subColor }]}>{offsetLabel}</Text>
        {/* A future peak can still need a start that has already gone by */}
        {mode !== 'start' && isPast && anchorMs > now && (
          <Text style={[styles.note, { color: textColor }]}>
            {`This only works if the dose was taken at ${formatClock(startMs, now)}. Pick a later time if you haven't taken it yet.`}
          </Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 16 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segmentText: { fontSize: 13, fontWeight: '600' },
  timeline: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, gap: 8 },
  offsetLabel: { fontSize: 15, textAlign: 'center' },
  note: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
});
