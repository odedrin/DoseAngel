/**
 * DoseRow: the face of one running dose (name, phase, elapsed time, progress,
 * eye button). Used by the Live screen's list and by the onboarding tour, so
 * the tour always shows the row as it really looks.
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { TapDot } from '@/components/TapDot';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { currentPhase, formatElapsed, progressFraction, totalDuration } from '@/engine/curveEngine';
import { effectiveElapsed } from '@/store/StopwatchContext';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';

interface Props {
  stopwatch: ActiveStopwatch;
  type: StopwatchType;
  now: number;
  isDark: boolean;
  hiddenFromGraph: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onToggleGraph?: () => void;
  selectMode?: boolean;
  selected?: boolean;
  /** Tour only: shows a fingertip tapping the eye. */
  tapEye?: boolean;
}

export function DoseRow({
  stopwatch, type, now, isDark, hiddenFromGraph, onPress, onLongPress, onToggleGraph,
  selectMode = false, selected = false, tapEye = false,
}: Props) {
  const accent     = isDark ? '#4ECDC4' : Colors.light.tint;
  const textColor  = isDark ? '#ECEDEE' : '#11181C';
  const subColor   = isDark ? '#9BA1A6' : '#687076';
  const cardBorder = isDark ? '#2A2D2F' : '#E5E5EA';

  const elapsed  = effectiveElapsed(stopwatch, now);
  const total    = totalDuration(type);
  const phase    = currentPhase(type, elapsed);
  const progress = progressFraction(type, elapsed);
  const onsetW   = type.onsetDuration  / total;
  const comeupW  = type.comeupDuration / total;
  const peakW    = type.peakDuration   / total;
  const dimmed   = !selectMode && hiddenFromGraph;

  return (
    <TouchableOpacity
      style={[styles.row, dimmed && styles.dimmed]}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.6}
    >
      {/* Color stripe, greyed out when excluded from the graph */}
      <View style={[styles.colorStripe, { backgroundColor: dimmed ? cardBorder : type.color }]} />

      <View style={styles.info}>
        <View style={styles.topLine}>
          <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>
            {type.name}
          </Text>
          {dimmed && (
            <View style={[styles.pill, { borderColor: cardBorder }]}>
              <Text style={[styles.pillText, { color: subColor }]}>hidden</Text>
            </View>
          )}
          <View style={[styles.pill, { borderColor: type.color }]}>
            <Text style={[styles.pillText, { color: type.color }]}>{phase}</Text>
          </View>
        </View>
        <Text style={[styles.time, { color: subColor }]}>
          {formatElapsed(elapsed)} / {formatElapsed(total)}
        </Text>
        {/* Phase progress bar */}
        <View style={styles.track}>
          <View style={{ width: `${onsetW * 100}%`, height: '100%', backgroundColor: type.color, opacity: 0.3 }} />
          <View style={{ width: `${comeupW * 100}%`, height: '100%', backgroundColor: type.color, opacity: 0.6 }} />
          <View style={{ width: `${peakW * 100}%`, height: '100%', backgroundColor: type.color, opacity: 1 }} />
          <View style={{ flex: 1, height: '100%', backgroundColor: type.color, opacity: 0.35 }} />
          <View style={[styles.cursor, { left: `${progress * 100}%`, backgroundColor: isDark ? '#fff' : '#000' }]} />
        </View>
      </View>

      {selectMode ? (
        <View style={[
          styles.checkbox,
          { borderColor: selected ? accent : cardBorder },
          selected && { backgroundColor: accent },
        ]}>
          {selected && <Text style={styles.checkmark}>✓</Text>}
        </View>
      ) : (
        /* One large target. Edit and Remove live in the row's detail, since
           they are far less frequent than hiding. */
        <TouchableOpacity
          style={[styles.eyeBtn, { borderColor: cardBorder }]}
          onPress={onToggleGraph}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={hiddenFromGraph ? 'Show on graph' : 'Hide from graph'}
        >
          <IconSymbol
            name={hiddenFromGraph ? 'eye.slash' : 'eye'}
            size={20}
            color={hiddenFromGraph ? subColor : accent}
          />
          {tapEye && <TapDot isDark={isDark} />}
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 12, gap: 10 },
  dimmed: { opacity: 0.45 },
  colorStripe: { width: 4, alignSelf: 'stretch' },
  info: { flex: 1, paddingVertical: 10 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'nowrap' },
  name: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  pill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, flexShrink: 0 },
  pillText: { fontSize: 10, fontWeight: '600', letterSpacing: 0.2 },
  time: { fontSize: 12, fontVariant: ['tabular-nums'], marginBottom: 5 },
  track: { height: 5, borderRadius: 3, flexDirection: 'row', overflow: 'hidden', position: 'relative' },
  cursor: { position: 'absolute', top: -2, width: 2, height: 9, borderRadius: 1, marginLeft: -1 },
  eyeBtn: {
    width: 40, height: 40, borderRadius: 10, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  checkbox: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  checkmark: { color: '#000', fontSize: 12, fontWeight: '800' },
});
