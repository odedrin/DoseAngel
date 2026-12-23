/**
 * PhaseTimings: the four phase durations over a bar showing their relative
 * length. Used by the expanded rows in the Add sheet and the substance page.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDuration } from '@/engine/curveEngine';
import type { StopwatchType } from '@/types/models';

export function PhaseTimings({ type, isDark }: { type: StopwatchType; isDark: boolean }) {
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const phases = [
    { label: 'Onset',  ms: type.onsetDuration,  opacity: 0.3 },
    { label: 'Comeup', ms: type.comeupDuration, opacity: 0.6 },
    { label: 'Peak',   ms: type.peakDuration,   opacity: 1 },
    { label: 'Offset', ms: type.offsetDuration, opacity: 0.35 },
  ];
  return (
    <View>
      <View style={styles.track}>
        {phases.map(p => (
          <View key={p.label} style={{ flex: p.ms, backgroundColor: type.color, opacity: p.opacity }} />
        ))}
      </View>
      <View style={styles.phases}>
        {phases.map(p => (
          <View key={p.label} style={styles.phaseItem}>
            <Text style={[styles.phaseLabel, { color: subColor }]}>{p.label}</Text>
            {/* Smoked substances have phases of seconds, which would read "0m" */}
            <Text style={[styles.phaseDur, { color: textColor }]}>
              {p.ms < 60_000 ? '<1m' : formatDuration(p.ms)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, flexDirection: 'row', overflow: 'hidden', marginBottom: 8 },
  phases: { flexDirection: 'row', gap: 4 },
  phaseItem: { flex: 1 },
  phaseLabel: { fontSize: 12, fontWeight: '600' },
  phaseDur: { fontSize: 15, fontWeight: '600', marginTop: 1, fontVariant: ['tabular-nums'] },
});
