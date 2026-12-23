/**
 * DoseDetail
 *
 * The inline, collapsible detail for one dose on the Live screen. Rendered
 * directly in the row rather than in a Modal: this app already works around
 * an Android hang when two native Modals overlap (see AddStopwatchModal),
 * and an expanding row reuses the same vocabulary as the Running now and
 * Scheduled cards, which collapse in place with the same LayoutAnimation.
 *
 * Keeping it inline also leaves the graph visible, which is the thing most
 * worth looking at while reading a dose's timing.
 *
 * Infrequent actions (edit the time, remove the dose) live here rather than
 * in the row, so the row itself carries a single large target.
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  currentPhase,
  formatDuration,
  interactionWindowEnd,
  phaseRemainingMs,
  progressFraction,
  totalDuration,
} from '@/engine/curveEngine';
import { effectiveElapsed } from '@/store/StopwatchContext';
import { getInteraction, INTERACTION_COLOR, INTERACTION_SEVERITY } from '@/constants/interactions';
import { formatClock } from '@/utils/formatClock';
import { formatOffset } from '@/utils/formatOffset';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';

const PHASE_LABELS: Record<string, string> = {
  pending: 'Not started',
  onset:   'Onset',
  comeup:  'Comeup',
  peak:    'Peak',
  offset:  'Fading',
  done:    'Finished',
};

interface Props {
  stopwatch: ActiveStopwatch;
  type: StopwatchType;
  /** Every tracked dose, for the interactions line. */
  allStopwatches: ActiveStopwatch[];
  allTypes: StopwatchType[];
  now: number;
  isDark: boolean;
  onEditTime: () => void;
  onRemove: () => void;
}

export function DoseDetail({
  stopwatch, type, allStopwatches, allTypes, now, isDark, onEditTime, onRemove,
}: Props) {
  const textColor  = isDark ? '#ECEDEE' : '#11181C';
  const subColor   = isDark ? '#9BA1A6' : '#687076';
  const borderCol  = isDark ? '#2A2D2F' : '#E5E5EA';
  const btnBg      = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';

  const startAt = now - effectiveElapsed(stopwatch, now);
  const elapsed = effectiveElapsed(stopwatch, now);
  const phase   = currentPhase(type, elapsed);
  const total   = totalDuration(type);

  const peakAt = startAt + type.onsetDuration + type.comeupDuration;
  const fadeAt = peakAt + type.peakDuration;
  const doneAt = fadeAt + type.offsetDuration;

  // ── Heading line ────────────────────────────────────────────────────────
  const offsetLabel = formatOffset(Math.abs(startAt - now)).replace(/^\+/, '');
  let heading: string;
  if (stopwatch.scheduled) {
    heading = startAt > now
      ? `Scheduled for ${formatClock(startAt, now)}, in ${offsetLabel}`
      : `Was scheduled for ${formatClock(startAt, now)}, ${offsetLabel} ago. Not confirmed.`;
  } else {
    heading = offsetLabel === 'now'
      ? `Taken just now, at ${formatClock(startAt, now)}`
      : `Taken at ${formatClock(startAt, now)}, ${offsetLabel} ago`;
  }

  // ── Status line ─────────────────────────────────────────────────────────
  let status: string | null = null;
  if (!stopwatch.scheduled) {
    const remaining = phaseRemainingMs(type, elapsed);
    const pct = Math.round(progressFraction(type, elapsed) * 100);
    status = phase === 'done'
      ? `Finished. Effects lasted about ${formatDuration(total)}.`
      : `${PHASE_LABELS[phase] ?? phase}, about ${formatDuration(remaining)} left in this phase. ${pct}% through overall.`;
  }

  // ── Interactions with everything else still being tracked ───────────────
  const pairs = allStopwatches
    .filter(o => o.id !== stopwatch.id)
    .flatMap(o => {
      const t = allTypes.find(x => x.id === o.typeId);
      if (!t || !t.isSubstance || !type.isSubstance || t.id === type.id) return [];
      const oStart = now - effectiveElapsed(o, now);
      if (interactionWindowEnd(t, oStart) <= now) return []; // already cleared
      const interaction = getInteraction(type.id, t.id);
      return interaction ? [{ name: t.name, interaction }] : [];
    })
    .filter((p, i, arr) => arr.findIndex(q => q.name === p.name) === i)
    .sort((a, b) =>
      INTERACTION_SEVERITY[a.interaction.status] - INTERACTION_SEVERITY[b.interaction.status]);

  return (
    <View style={[styles.root, { borderTopColor: borderCol }]}>
      <Text style={[styles.heading, { color: textColor }]}>{heading}</Text>
      {status && <Text style={[styles.body, { color: subColor }]}>{status}</Text>}

      {/* Timeline */}
      <View style={styles.timeline}>
        {[
          { label: 'Onset', ms: startAt },
          { label: 'Peak',  ms: peakAt },
          { label: 'Fades', ms: fadeAt },
          { label: 'Done',  ms: doneAt },
        ].map(pt => (
          <View key={pt.label} style={styles.tlItem}>
            <Text style={[styles.tlLabel, { color: subColor }]}>{pt.label}</Text>
            <Text style={[styles.tlTime, { color: textColor }]}>{formatClock(pt.ms, now)}</Text>
          </View>
        ))}
      </View>

      {/* Interactions */}
      {pairs.length > 0 && (
        <View style={styles.interactions}>
          <Text style={[styles.sectionLabel, { color: subColor }]}>With what else is active</Text>
          {pairs.slice(0, 4).map(p => (
            <View key={p.name} style={styles.interRow}>
              <View style={[styles.interDot, { backgroundColor: INTERACTION_COLOR[p.interaction.status] }]} />
              <Text style={[styles.interText, { color: textColor }]} numberOfLines={2}>
                <Text style={{ fontWeight: '600' }}>{p.name}</Text>
                {`  ${p.interaction.status}`}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Infrequent actions, moved out of the row */}
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.btn, { backgroundColor: btnBg }]} onPress={onEditTime} activeOpacity={0.7}>
          <Text style={[styles.btnText, { color: textColor }]}>Edit time</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: btnBg }]} onPress={onRemove} activeOpacity={0.7}>
          <Text style={[styles.btnText, { color: '#FF6B6B' }]}>Remove</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, paddingBottom: 4, gap: 10 },
  heading: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 20 },
  timeline: { flexDirection: 'row', justifyContent: 'space-between' },
  tlItem: { alignItems: 'center', flex: 1 },
  tlLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  tlTime: { fontSize: 15, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  interactions: { gap: 6 },
  sectionLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  interRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  interDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  interText: { fontSize: 15, lineHeight: 20, flex: 1 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  btnText: { fontSize: 15, fontWeight: '600' },
});
