/**
 * One substance's page, opened from the Substances tab or from an expanded
 * row in the Add sheet. Ordered by what matters before taking it: timing,
 * what to avoid, then every known interaction, then sources. Editing sits
 * behind the "⋯" menu, since most visits are to read.
 */

import React, { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { InteractionWarningModal } from '@/components/InteractionWarningModal';
import { PhaseTimings } from '@/components/PhaseTimings';
import { RedoseWarningModal } from '@/components/RedoseWarningModal';
import { StartTimePrompt } from '@/components/StartTimePrompt';
import { SubstanceDurationEditorModal } from '@/components/SubstanceDurationEditorModal';
import { TypeEditorModal } from '@/components/TypeEditorModal';
import { getInteractionsForSubstance, INTERACTION_COLOR, INTERACTION_SEVERITY, type Interaction } from '@/constants/interactions';
import { SUBSTANCE_FACTS } from '@/constants/substanceFacts';
import { evaluate, formatDuration, totalDuration } from '@/engine/curveEngine';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useInteractionGuard } from '@/hooks/use-interaction-guard';
import { useStopwatch } from '@/store/StopwatchContext';
import type { StopwatchType } from '@/types/models';
import { psychonautWikiUrl } from '@/utils/psychonautWikiUrl';

const CURVE_H = 110;
const ALCOHOL_ID = 'substance-alcohol';

// Below this, "wait until it peaks" is not useful advice: smoked substances
// peak within seconds to a couple of minutes.
const MIN_REDOSE_ADVICE_MS = 5 * 60_000;

function Curve({ type }: { type: StopwatchType }) {
  const [width, setWidth] = useState(0);
  const total = totalDuration(type);
  const points = Array.from({ length: 101 }, (_, i) => {
    const y = CURVE_H - 2 - (evaluate(type, (i / 100) * total) / type.peakValue) * (CURVE_H - 8);
    return `${((i / 100) * width).toFixed(1)},${y.toFixed(1)}`;
  });
  const line = `M${points.join(' L')}`;
  return (
    <View style={{ height: CURVE_H }} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={CURVE_H}>
          <Path d={`${line} L${width},${CURVE_H} L0,${CURVE_H} Z`} fill={type.color} fillOpacity={0.16} />
          <Path d={line} stroke={type.color} strokeWidth={3} fill="none" strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}

/** An interaction's note, with its highlighted part in bold. */
function Note({ interaction, style }: { interaction: Interaction; style: StyleProp<TextStyle> }) {
  const { note, highlight } = interaction;
  const at = highlight ? note.indexOf(highlight) : -1;
  if (!highlight || at < 0) return <Text style={style}>{note}</Text>;
  return (
    <Text style={style}>
      {note.slice(0, at)}
      <Text style={styles.highlight}>{highlight}</Text>
      {note.slice(at + highlight.length)}
    </Text>
  );
}

export default function SubstancePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const {
    state, addType, updateType, deleteType, hideType, unhideType,
    setSubstanceDurations, resetSubstanceDurations,
  } = useStopwatch();
  const guard = useInteractionGuard();

  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState<'type' | 'timing' | null>(null);
  const [timePromptOpen, setTimePromptOpen] = useState(false);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const bgColor   = isDark ? '#000' : '#F2F2F7';
  const cardBg    = isDark ? '#1E2022' : '#fff';
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const border    = isDark ? '#2A2D2F' : '#E5E5EA';
  const neutralPill = isDark ? '#4A4E51' : '#D5D5DA';
  const neutralBg = isDark ? '#2A2D2F' : '#F0F0F2';
  const accent    = isDark ? '#4ECDC4' : '#0a7ea4';

  const type = state.types.find(t => t.id === id);
  if (!type) {
    return (
      <View style={[styles.root, { backgroundColor: bgColor }]}>
        <Stack.Screen options={{ title: '', headerBackTitle: 'Back' }} />
        <Text style={[styles.body, styles.missing, { color: subColor }]}>This substance is no longer here.</Text>
      </View>
    );
  }

  const facts = SUBSTANCE_FACTS[type.id];
  const isTimingEdited = !!state.durationOverrides?.[type.id];
  const toPeak = type.onsetDuration + type.comeupDuration;

  const interactionSource = state.types.find(t => t.id === type.interactionsLikeId);
  const interactions = getInteractionsForSubstance(type, state.types)
    .sort((a, b) =>
      INTERACTION_SEVERITY[a.interaction.status] - INTERACTION_SEVERITY[b.interaction.status]
      || a.other.name.localeCompare(b.other.name));
  const worst = interactions.filter(i => i.interaction.status === 'Dangerous' || i.interaction.status === 'Unsafe');
  // Alcohol is listed even below Unsafe: it is legal, common and easy to add
  // without thinking of it as a combination. Cannabis is the exception, the
  // only pair rated Low Risk & Synergy, which reads wrong under this title.
  const alcohol = interactions.find(i => i.other.id === ALCOHOL_ID);
  const toAvoid = alcohol && !worst.includes(alcohol) && alcohol.interaction.status !== 'Low Risk & Synergy'
    ? [...worst, alcohol]
    : worst;
  const unknown = state.types.filter(t =>
    SUBSTANCE_FACTS[t.id] && t.id !== type.id && !interactions.some(i => i.other.id === t.id));

  const showRedoseAdvice = toPeak >= MIN_REDOSE_ADVICE_MS;

  // ── Starting a dose, same steps as the Add sheet ────────────────────────
  const goToLive = () => router.dismissTo('/explore');
  const startNow = () => { if (!guard.handleStart(type.id)) goToLive(); };
  const startAt = (time: number) => { if (!guard.handleStartAt(type.id, time)) goToLive(); };
  const confirmWarning = () => { if (guard.onConfirm()) goToLive(); };

  // ── Menu ────────────────────────────────────────────────────────────────
  function confirmDelete(target: StopwatchType) {
    Alert.alert(`Delete "${target.name}"?`, 'This also removes any doses of it you are tracking.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { router.back(); deleteType(target.id); } },
    ]);
  }

  const menu: { label: string; danger?: boolean; run: () => void }[] = type.isBuiltIn
    ? [
        { label: 'Edit timing', run: () => setEditing('timing') },
        { label: 'Make a custom copy', run: () => setEditing('type') },
      ]
    : [{ label: 'Edit', run: () => setEditing('type') }];
  menu.push(type.hidden
    ? { label: 'Unhide', run: () => unhideType(type.id) }
    : { label: 'Hide', run: () => hideType(type.id) });
  if (!type.isBuiltIn) menu.push({ label: 'Delete', danger: true, run: () => confirmDelete(type) });

  const card = [styles.card, { backgroundColor: cardBg, borderColor: border }];
  const sectionTitle = [styles.sectionTitle, { color: textColor }];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: bgColor }]}>
      <Stack.Screen
        options={{
          title: type.name,
          headerBackTitle: 'Back',
          headerRight: () => (
            <TouchableOpacity
              onPress={() => setMenuOpen(o => !o)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.menuBtn}
              accessibilityRole="button"
              accessibilityLabel="Edit or hide"
            >
              <Text style={[styles.menuBtnText, { color: accent }]}>⋯</Text>
            </TouchableOpacity>
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* ── Timing ── */}
        <View style={card}>
          <Text style={sectionTitle}>{`Lasts about ${formatDuration(totalDuration(type))}`}</Text>
          <Curve type={type} />
          <PhaseTimings type={type} isDark={isDark} />
          <Text style={[styles.body, { color: subColor }]}>
            {isTimingEdited ? 'You edited these timings. '
              : facts ? `Typical timing ${facts.basis}. Taken another way, it will be different. `
              : 'These are the timings you entered. '}
            Your dose, body and tolerance change it too.
          </Text>
        </View>

        {/* ── What to avoid ── */}
        {(toAvoid.length > 0 || showRedoseAdvice) && (
          <View style={card}>
            <Text style={sectionTitle}>What to avoid</Text>
            {toAvoid.map(({ other, interaction }) => {
              // Green here would read as a go-ahead, so low risk stays neutral.
              const color = interaction.status.startsWith('Low Risk') ? null : INTERACTION_COLOR[interaction.status];
              return (
                <View key={other.id} style={[styles.avoid, { backgroundColor: color ? color + '1F' : neutralBg }]}>
                  <View style={styles.avoidHead}>
                    <Text style={[styles.avoidTitle, { color: textColor }]} accessibilityRole="header">
                      {`Mixing with ${other.id === ALCOHOL_ID ? 'alcohol' : other.name}`}
                    </Text>
                    <View style={[styles.pill, { backgroundColor: color ?? neutralPill }]}>
                      <Text style={[styles.pillText, { color: color ? '#11181C' : textColor }]}>{interaction.status}</Text>
                    </View>
                  </View>
                  <Note interaction={interaction} style={[styles.body, { color: textColor }]} />
                </View>
              );
            })}
            {showRedoseAdvice && (
              <View style={[styles.avoid, { backgroundColor: INTERACTION_COLOR.Caution + '1F' }]}>
                <View style={styles.avoidHead}>
                  <Text style={[styles.avoidTitle, { color: textColor }]} accessibilityRole="header">
                    Redosing before it peaks
                  </Text>
                  <View style={[styles.pill, { backgroundColor: INTERACTION_COLOR.Caution }]}>
                    <Text style={[styles.pillText, { color: '#11181C' }]}>Caution</Text>
                  </View>
                </View>
                <Text style={[styles.body, { color: textColor }]}>
                  {`It can take about ${formatDuration(toPeak)} to reach full strength. Wait at least until the peak before taking more, even if it feels weak. It might still be building.`}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── Interactions ── */}
        <View style={card}>
          <Text style={sectionTitle}>Interactions</Text>
          {interactionSource && (
            <Text style={[styles.body, { color: textColor }]}>
              {`You chose to use the interactions of ${interactionSource.name}. The real risks of ${type.name} may be different.`}
            </Text>
          )}
          {interactions.map(({ other, interaction }) => {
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
                  <Text style={[styles.body, styles.bold, { color: textColor }]}>{other.name}</Text>
                  <Text style={[styles.status, { color: subColor }]}>{interaction.status}</Text>
                  {open && <Note interaction={interaction} style={[styles.body, styles.note, { color: textColor }]} />}
                </View>
                <Text style={[styles.chevron, { color: subColor }]}>{open ? '▴' : '▾'}</Text>
              </TouchableOpacity>
            );
          })}
          <Text style={[styles.body, { color: subColor }]}>
            {interactions.length === 0
              ? `DoseAngel has no interaction data for ${type.name} and will not warn you about combinations. This does not mean they are safe.`
              : `No data with ${unknown.map(t => t.name).join(', ')}, or with anything not in DoseAngel. This does not mean they are safe.`}
          </Text>
          {!type.isBuiltIn && (
            <TouchableOpacity onPress={() => setEditing('type')} accessibilityRole="button">
              <Text style={[styles.link, { color: accent }]}>
                {interactionSource ? 'Change' : 'Use the interactions of a similar substance'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Sources ── */}
        {facts && (
          <View style={card}>
            <Text style={sectionTitle}>Sources</Text>
            <TouchableOpacity onPress={() => Linking.openURL(psychonautWikiUrl(type.name))} accessibilityRole="link">
              <Text style={[styles.link, { color: accent }]}>PsychonautWiki: timing and effects ↗</Text>
            </TouchableOpacity>
            {interactions.length > 0 && (
              <TouchableOpacity onPress={() => Linking.openURL('https://tripsit.me')} accessibilityRole="link">
                <Text style={[styles.link, { color: accent }]}>TripSit: interactions ↗</Text>
              </TouchableOpacity>
            )}
            <Text style={[styles.body, { color: subColor }]}>
              Quick reference only, not medical advice.
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: border }]}>
        <TouchableOpacity
          style={[styles.startBtn, { backgroundColor: type.color }]}
          onPress={() => (state.simpleMode ? startNow() : setTimePromptOpen(true))}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={styles.startText}>▶ Start</Text>
        </TouchableOpacity>
      </View>

      {menuOpen && (
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menu, { backgroundColor: cardBg, borderColor: border }]}>
            {menu.map(item => (
              <TouchableOpacity
                key={item.label}
                style={styles.menuItem}
                onPress={() => { setMenuOpen(false); item.run(); }}
                accessibilityRole="menuitem"
              >
                <Text style={[styles.menuItemText, { color: item.danger ? '#FF3B30' : textColor }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      )}

      <TypeEditorModal
        visible={editing === 'type'}
        initial={type}
        onSave={saved => {
          if ('id' in saved) {
            // The editor returns only the fields it edits, so merge: a plain
            // replace would drop flags like isSubstance and hidden.
            updateType({ ...type, ...saved });
          } else {
            addType(saved);
            router.dismissTo('/substances');
          }
        }}
        onClose={() => setEditing(null)}
        isDark={isDark}
      />
      <SubstanceDurationEditorModal
        visible={editing === 'timing'}
        type={type}
        hasOverride={isTimingEdited}
        onSave={durations => { setSubstanceDurations(type.id, durations); setEditing(null); }}
        onReset={() => { resetSubstanceDurations(type.id); setEditing(null); }}
        onClose={() => setEditing(null)}
        isDark={isDark}
      />
      <StartTimePrompt
        type={timePromptOpen ? type : null}
        isDark={isDark}
        onStartNow={() => { setTimePromptOpen(false); startNow(); }}
        onStartAt={time => { setTimePromptOpen(false); startAt(time); }}
        onCancel={() => setTimePromptOpen(false)}
      />
      <InteractionWarningModal
        visible={guard.pendingType !== null}
        isDark={isDark}
        newSubstanceName={guard.pendingType?.name ?? ''}
        pairs={guard.warningPairs}
        confirmLabel={guard.isScheduling ? 'Schedule anyway' : 'Start anyway'}
        onConfirm={confirmWarning}
        onCancel={guard.onCancel}
      />
      <RedoseWarningModal
        visible={guard.redosePendingType !== null}
        isDark={isDark}
        typeName={guard.redosePendingType?.name ?? ''}
        remainingMs={guard.redoseRemainingMs}
        info={guard.redoseInfo}
        onConfirm={confirmWarning}
        onCancel={guard.onCancel}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  missing: { padding: 32, textAlign: 'center' },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: '600' },
  highlight: { fontWeight: '700' },
  avoid: { borderRadius: 12, padding: 12, gap: 6 },
  avoidHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  avoidTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  pill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 13, fontWeight: '700' },
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pairDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  pairBody: { flex: 1 },
  status: { fontSize: 13, lineHeight: 18 },
  note: { marginTop: 4 },
  chevron: { fontSize: 14, lineHeight: 21 },
  link: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  footer: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  startBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  startText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  menuBtn: { paddingHorizontal: 8 },
  menuBtnText: { fontSize: 24, fontWeight: '700', lineHeight: 28 },
  menu: {
    position: 'absolute', top: 6, right: 12, minWidth: 200,
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 8,
  },
  menuItem: { paddingHorizontal: 16, paddingVertical: 13 },
  menuItemText: { fontSize: 16, fontWeight: '500' },
});
