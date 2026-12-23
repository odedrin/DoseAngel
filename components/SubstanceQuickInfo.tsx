/**
 * SubstanceQuickInfo
 *
 * The inline detail under an expanded row in the Add sheet: how long each
 * phase lasts, how it mixes with alcohol and cannabis (tracked or not, as set
 * in Settings), and how it interacts with everything else that is running,
 * scheduled, or still inside its interaction window.
 *
 * Shown regardless of state.showInteractionBadges, for the same reason as the
 * Combos tab: the user opened this row specifically to find out.
 *
 * Tracked substances we have no data for are named explicitly. Leaving them
 * out would read as "nothing to worry about", which is not what missing data
 * means.
 */

import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { interactionWindowEnd, totalDuration } from '@/engine/curveEngine';
import { PhaseTimings } from '@/components/PhaseTimings';
import { effectiveElapsed, useStopwatch } from '@/store/StopwatchContext';
import { getInteraction, INTERACTION_COLOR, INTERACTION_SEVERITY, type InteractionStatus } from '@/constants/interactions';
import { formatClock } from '@/utils/formatClock';
import type { ActiveStopwatch, StopwatchType } from '@/types/models';

const ALCOHOL  = { name: 'alcohol',  variants: [{ id: 'substance-alcohol', label: '' }] };
const CANNABIS = {
  name: 'cannabis',
  variants: [
    { id: 'substance-cannabis-smoked', label: 'Smoked' },
    { id: 'substance-cannabis-edible', label: 'Edible' },
  ],
};

/**
 * How `type` interacts with alcohol or cannabis, for the always-shown lines.
 * Smoked and edible cannabis share one line: the more severe status, with
 * both notes when they differ. `status` is undefined when there is no data.
 */
function commonInteraction(
  type: StopwatchType,
  { name, variants }: typeof ALCOHOL,
  allTypes: StopwatchType[],
): { name: string; status?: InteractionStatus; note?: string } {
  const found = variants.flatMap(v => {
    const other = allTypes.find(t => t.id === v.id);
    const interaction = other && getInteraction(type, other);
    return interaction ? [{ ...interaction, label: v.label }] : [];
  });
  if (found.length === 0) return { name };
  const worst = found.reduce((a, b) =>
    INTERACTION_SEVERITY[b.status] < INTERACTION_SEVERITY[a.status] ? b : a);
  const sameNote = found.every(f => f.note === found[0].note);
  return {
    name,
    status: worst.status,
    note: sameNote ? worst.note : found.map(f => `${f.label}: ${f.note}`).join('\n\n'),
  };
}

interface Props {
  type: StopwatchType;
  activeStopwatches: ActiveStopwatch[];
  allTypes: StopwatchType[];
  now: number;
  isDark: boolean;
  /** Opens the substance's own page. */
  onOpenPage: () => void;
}

/** Every other tracked substance that still matters at `now`, once each. */
function otherTrackedSubstances(
  type: StopwatchType,
  activeStopwatches: ActiveStopwatch[],
  allTypes: StopwatchType[],
  now: number,
): { type: StopwatchType; when: string }[] {
  return allTypes
    .filter(t => t.isSubstance && t.id !== type.id)
    .flatMap(t => {
      const doses = activeStopwatches
        .filter(sw => sw.typeId === t.id)
        .map(sw => ({ scheduled: !!sw.scheduled, start: now - effectiveElapsed(sw, now) }))
        .filter(d => interactionWindowEnd(t, d.start) > now);
      if (doses.length === 0) return [];

      const taken = doses.filter(d => !d.scheduled);
      const when =
        taken.some(d => d.start + totalDuration(t) > now) ? 'running'
        : taken.length > 0 ? 'effects over, likely still in your system'
        : `scheduled for ${formatClock(Math.min(...doses.map(d => d.start)), now)}`;
      return [{ type: t, when }];
    });
}

export function SubstanceQuickInfo({ type, activeStopwatches, allTypes, now, isDark, onOpenPage }: Props) {
  const { state } = useStopwatch();
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const borderCol = isDark ? '#2A2D2F' : '#E5E5EA';

  const others = type.isSubstance
    ? otherTrackedSubstances(type, activeStopwatches, allTypes, now)
    : [];
  const known = others
    .flatMap(o => {
      const interaction = getInteraction(type, o.type);
      return interaction ? [{ ...o, interaction }] : [];
    })
    .sort((a, b) =>
      INTERACTION_SEVERITY[a.interaction.status] - INTERACTION_SEVERITY[b.interaction.status]);
  const unknown = others.filter(o => !getInteraction(type, o.type));

  // Left out when this is the substance itself, or when it is tracked and so
  // already in the list below.
  const common = [
    ...(state.alwaysShowAlcohol ? [ALCOHOL] : []),
    ...(state.alwaysShowCannabis ? [CANNABIS] : []),
  ]
    .filter(c => !c.variants.some(v => v.id === type.id || others.some(o => o.type.id === v.id)))
    .map(c => commonInteraction(type, c, allTypes));

  return (
    <View style={[styles.root, { borderTopColor: borderCol }]}>
      <PhaseTimings type={type} isDark={isDark} />

      {common.length > 0 && (
        <View style={styles.interactions}>
          {common.map(({ name, status, note }) => {
            const open = openNoteId === name;
            return (
              <TouchableOpacity
                key={name}
                onPress={() => setOpenNoteId(open ? null : name)}
                disabled={!note}
                activeOpacity={0.6}
                style={styles.pair}
                accessibilityRole={note ? 'button' : undefined}
                accessibilityState={note ? { expanded: open } : undefined}
              >
                <View style={[styles.pairDot, { backgroundColor: status ? INTERACTION_COLOR[status] : subColor }]} />
                <View style={styles.pairBody}>
                  <Text style={[styles.body, { color: textColor }]}>
                    <Text style={styles.bold}>{`With ${name}`}</Text>
                    {`  ${status ?? 'No data. This does not mean it is safe.'}`}
                  </Text>
                  {open && <Text style={[styles.body, styles.note, { color: textColor }]}>{note}</Text>}
                </View>
                {note && <Text style={[styles.pairChevron, { color: subColor }]}>{open ? '▴' : '▾'}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {type.isSubstance && (
        <View style={styles.interactions}>
          <Text style={[styles.sectionLabel, { color: subColor }]}>With what you are tracking</Text>

          {others.length === 0 && (
            <Text style={[styles.body, { color: subColor }]}>
              No other substances are running or scheduled.
            </Text>
          )}

          {known.map(({ type: other, when, interaction }) => {
            const open = openNoteId === other.id;
            return (
              <TouchableOpacity
                key={other.id}
                onPress={() => setOpenNoteId(open ? null : other.id)}
                activeOpacity={0.6}
                style={styles.pair}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
              >
                <View style={[styles.pairDot, { backgroundColor: INTERACTION_COLOR[interaction.status] }]} />
                <View style={styles.pairBody}>
                  <Text style={[styles.body, { color: textColor }]}>
                    <Text style={styles.bold}>{other.name}</Text>
                    {`  ${interaction.status}`}
                  </Text>
                  <Text style={[styles.when, { color: subColor }]}>{when}</Text>
                  {open && (
                    <Text style={[styles.body, styles.note, { color: textColor }]}>{interaction.note}</Text>
                  )}
                </View>
                <Text style={[styles.pairChevron, { color: subColor }]}>{open ? '▴' : '▾'}</Text>
              </TouchableOpacity>
            );
          })}

          {unknown.length > 0 && (
            <Text style={[styles.body, { color: subColor }]}>
              {`No interaction data with ${unknown.map(o => o.type.name).join(', ')}. This does not mean it is safe.`}
            </Text>
          )}
        </View>
      )}

      <TouchableOpacity onPress={onOpenPage} accessibilityRole="link">
        <Text style={[styles.body, styles.bold, { color: isDark ? '#4ECDC4' : '#0a7ea4' }]}>
          {`More about ${type.name} ›`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 14 },
  interactions: { gap: 8 },
  sectionLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  body: { fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: '600' },
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 2 },
  pairDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  pairBody: { flex: 1 },
  when: { fontSize: 13, lineHeight: 18 },
  note: { marginTop: 4 },
  pairChevron: { fontSize: 14, lineHeight: 21 },
});
