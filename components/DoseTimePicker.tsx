/**
 * DoseTimePicker
 *
 * Sets a dose's start time by one of three anchors:
 *   Start at: the clock time the dose starts
 *   Peak at:  the clock time its peak begins
 *   Comedown: the clock time it has faded to a chosen % of its peak, set with
 *             the % buttons and wheels or by dragging the curve
 *
 * Used by StartTimePrompt and EditStopwatchStartModal. The caller owns one
 * value, the absolute start time. The anchors' clock times are always derived
 * from it, so switching tabs re-describes the same dose instead of moving
 * it, and an anchor that falls after midnight lands on the right day.
 *
 * Mount it when the picker opens: the anchor resets to the start and the
 * meaning of "Today" is fixed at mount.
 */

import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { DoseCurve } from '@/components/DoseCurve';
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

type AnchorMode = 'start' | 'peak' | 'comedown';
type ComedownInput = 'wheels' | 'curve';

const DAY_MS = 86_400_000;
const MODES: { key: AnchorMode; label: string }[] = [
  { key: 'start',    label: 'Start at' },
  { key: 'peak',     label: 'Peak at'  },
  { key: 'comedown', label: 'Comedown' },
];
const COMEDOWN_INPUTS: { key: ComedownInput; label: string }[] = [
  { key: 'wheels', label: 'Set numbers' },
  { key: 'curve',  label: 'Drag curve'  },
];

/**
 * How long after the start `mode`'s anchor falls. Whole ms, so converting
 * start -> anchor -> start is exact and never drifts by a minute.
 */
function anchorLag(type: StopwatchType, mode: AnchorMode, value: number): number {
  switch (mode) {
    case 'start':    return 0;
    case 'peak':     return Math.round(-solveStartForPeakAt(type, 0));
    case 'comedown': return Math.round(-(solveStartForOffsetValue(type, value, 0) ?? 0));
  }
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
  /**
   * The dose has not been taken yet. Aiming for a peak that is too soon then
   * needs a start in the past, which would log it as taken, so say so.
   */
  notTakenYet?: boolean;
}

export const DoseTimePicker = forwardRef<DoseTimePickerHandle, Props>(function DoseTimePicker(
  { type, startMs, onChange, now, isDark, notTakenYet = false },
  ref,
) {
  const [mode, setMode]     = useState<AnchorMode>('start');
  const [input, setInput]   = useState<ComedownInput>('wheels');
  const [value, setValue]   = useState(type.peakValue * 0.25);
  const [baseMs]            = useState(now);
  // Leaves room for a peak or comedown that falls on a later day than the start.
  const [baseRange] = useState(() =>
    Math.max(3, Math.abs(daysBetween(now, startMs))) + Math.ceil(totalDuration(type) / DAY_MS));
  // Bumped to drop the wheels' half-typed digits once they have been applied.
  const [clockKey, setClockKey] = useState(0);
  const clockRef = useRef<ClockPickerHandle>(null);
  const valueRef = useRef<ValueStepperHandle>(null);

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const dividerBg = isDark ? '#333' : '#E5E5EA';
  const trackBg   = isDark ? '#2A2D2F' : '#E5E5EA';
  const thumbBg   = isDark ? '#4A4E51' : '#fff';

  const lag       = anchorLag(type, mode, value);
  const anchorMs  = startMs + lag;
  const anchor    = new Date(anchorMs);
  const dayOffset = daysBetween(baseMs, anchorMs);
  const percent   = Math.round((value / type.peakValue) * 100);

  /**
   * Move the anchor to a new clock time and return the resulting start time.
   * A no-op edit returns `start` untouched: the wheels also report back after
   * scrolling themselves into place, which must not shave off its seconds.
   */
  function withAnchor(start: number, edit: { day?: number; hour?: number; minute?: number }): number {
    const from = start + lag;
    const d    = new Date(from);
    const day    = edit.day    ?? daysBetween(baseMs, from);
    const hour   = edit.hour   ?? d.getHours();
    const minute = edit.minute ?? d.getMinutes();
    if (day === daysBetween(baseMs, from) && hour === d.getHours() && minute === d.getMinutes()) return start;
    const to = midnight(baseMs);
    to.setDate(to.getDate() + day);
    to.setHours(hour, minute, 0, 0);
    return to.getTime() - lag;
  }

  /** Changing the % by number keeps the chosen clock time and moves the dose instead. */
  function changeValue(next: number) {
    const shift = lag - anchorLag(type, mode, next);
    onChange(prev => prev + shift);
    setValue(next);
  }

  /** The start time with any half-typed time or % applied. */
  function pendingStart(): { start: number; value: number } {
    const start = withAnchor(startMs, {
      hour:   clockRef.current?.getHour(),
      minute: clockRef.current?.getMinute(),
    });
    const typed = mode === 'comedown' ? valueRef.current?.getPendingValue() ?? null : null;
    return typed === null
      ? { start, value }
      : { start: start + lag - anchorLag(type, mode, typed), value: typed };
  }

  /** Keep half-typed input before the wheels go away or change meaning. */
  function commitPending() {
    const pending = pendingStart();
    onChange(pending.start);
    setValue(pending.value);
    if (clockRef.current?.isEditing()) setClockKey(k => k + 1);
  }

  useImperativeHandle(ref, () => ({ getStartMs: () => pendingStart().start }));

  const diffMin = Math.round((startMs - now) / 60_000);
  const isPast  = diffMin < 0;
  const offsetLabel =
    diffMin === 0 ? 'Starts now'
    : isPast ? `Started ${formatOffset(-diffMin * 60_000).slice(1)} ago`
    : `Starts in ${formatOffset(diffMin * 60_000).slice(1)}`;

  const useCurve = mode === 'comedown' && input === 'curve';

  return (
    <View style={styles.root}>
      <View style={[styles.segmented, { backgroundColor: trackBg }]}>
        {MODES.map(m => (
          <TouchableOpacity
            key={m.key}
            style={[styles.segment, mode === m.key && { backgroundColor: type.color }]}
            onPress={() => { commitPending(); setMode(m.key); }}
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
        <View style={[styles.segmented, { backgroundColor: trackBg }]}>
          {COMEDOWN_INPUTS.map(c => (
            <TouchableOpacity
              key={c.key}
              style={[styles.segment, input === c.key && { backgroundColor: thumbBg }]}
              onPress={() => { commitPending(); setInput(c.key); }}
              accessibilityRole="button"
              accessibilityState={{ selected: input === c.key }}
            >
              <Text style={[styles.segmentText, { color: input === c.key ? textColor : subColor }]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {useCurve ? (
        <>
          {/* Above the curve, so the dragging finger never covers it */}
          <Text style={[styles.readout, { color: textColor }]}>
            {`${percent}% left at ${formatClock(anchorMs, now)}`}
          </Text>
          <DoseCurve
            type={type}
            startMs={startMs}
            onChangeStart={onChange}
            lag={lag}
            value={value}
            onChangeValue={setValue}
            now={now}
            isDark={isDark}
          />
          <Text style={[styles.hint, { color: subColor }]}>
            Drag the curve to change the time, or the dot to change the %
          </Text>
        </>
      ) : (
        <>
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
          {/* One ClockPicker across tabs: remounting its wheels every time is slow */}
          <ClockPicker
            key={clockKey}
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
        </>
      )}

      <View style={[styles.timeline, { borderTopColor: dividerBg }]}>
        <TimelineSummary type={type} startMs={startMs} isDark={isDark} />
        <Text style={[styles.offsetLabel, { color: subColor }]}>{offsetLabel}</Text>
        {/* A future peak can still need a start that has already gone by */}
        {notTakenYet && mode !== 'start' && isPast && anchorMs > now && (
          <Text style={[styles.note, { color: textColor }]}>
            {`This only works if the dose was taken at ${formatClock(startMs, now)}. Pick a later time if you haven't taken it yet.`}
          </Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 14 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segmentText: { fontSize: 13, fontWeight: '600' },
  readout: { fontSize: 20, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  hint: { fontSize: 15, lineHeight: 20, textAlign: 'center' },
  timeline: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, gap: 8 },
  offsetLabel: { fontSize: 15, textAlign: 'center' },
  note: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
});
