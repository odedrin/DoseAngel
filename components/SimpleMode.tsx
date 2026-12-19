/**
 * Simple mode UI pieces: a pared-down app for use while under the influence.
 *
 * - SimpleModeBanner: slim bar shown at the top of every tab screen while the
 *   mode is on, so the user always knows which mode they're in, with an Exit.
 * - SimpleModePill: on/off pill for the Live screen headline (main entry point).
 * - SimpleModePrompt: suggestion shown right after the first dose of a session
 *   is logged. Mounted once in app/(tabs)/_layout.tsx.
 * - confirmExitSimpleMode: shared confirmation used by every "exit" path.
 *   Turning the mode ON never asks; turning it OFF always confirms, so a
 *   stray tap can't drop an impaired user back into the full UI.
 *
 * The prompt is an in-tree overlay, not a native <Modal>: it appears right
 * after AddStopwatchModal (and possibly a warning modal) closes, and two
 * native Modals overlapping hangs Android (see MODAL_TRANSITION_DELAY_MS in
 * app/_layout.tsx).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { useStopwatch } from '@/store/StopwatchContext';
import { useTour } from '@/store/TourContext';

// Let the add/warning modal finish closing before the suggestion appears.
const PROMPT_DELAY_MS = 600;

function useAccent() {
  const scheme = useColorScheme() ?? 'light';
  const isDark = scheme === 'dark';
  return { isDark, accent: isDark ? '#4ECDC4' : Colors[scheme].tint };
}

export function confirmExitSimpleMode(onExit: () => void) {
  Alert.alert(
    'Exit Simple mode?',
    "You'll see all of DoseAngel's options again.",
    [
      { text: 'Stay in Simple mode', style: 'cancel' },
      { text: 'Exit', style: 'destructive', onPress: onExit },
    ],
  );
}

export function SimpleModeBanner() {
  const { state, setSimpleMode } = useStopwatch();
  const { isDark, accent } = useAccent();
  if (!state.simpleMode) return null;
  return (
    <View
      style={[styles.banner, { backgroundColor: isDark ? '#12302E' : '#E3F2F7', borderBottomColor: accent }]}
      accessibilityRole="summary"
    >
      <Text style={[styles.bannerText, { color: isDark ? '#ECEDEE' : '#11181C' }]}>
        Simple mode is on
      </Text>
      <TouchableOpacity
        onPress={() => confirmExitSimpleMode(() => setSimpleMode(false))}
        style={[styles.bannerBtn, { borderColor: accent }]}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel="Exit Simple mode"
      >
        <Text style={[styles.bannerBtnText, { color: accent }]}>Exit</Text>
      </TouchableOpacity>
    </View>
  );
}

export function SimpleModePill() {
  const { state, setSimpleMode } = useStopwatch();
  const { isDark, accent } = useAccent();
  const on = state.simpleMode;
  return (
    <TouchableOpacity
      onPress={() => (on ? confirmExitSimpleMode(() => setSimpleMode(false)) : setSimpleMode(true))}
      style={[
        styles.pill,
        on
          ? { backgroundColor: accent, borderColor: accent }
          : { backgroundColor: 'transparent', borderColor: isDark ? '#3a3a3c' : '#C7C7CC' },
      ]}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel="Simple mode"
    >
      <Text style={[styles.pillText, { color: on ? (isDark ? '#000' : '#fff') : (isDark ? '#ECEDEE' : '#11181C') }]}>
        {on ? '✓ Simple mode' : 'Simple mode'}
      </Text>
    </TouchableOpacity>
  );
}

export function SimpleModePrompt() {
  const { state, setSimpleMode, dismissSimpleModePrompt } = useStopwatch();
  const tour = useTour();
  const { isDark, accent } = useAccent();
  const [visible, setVisible] = useState(false);

  // "First dose of a session" = the active list goes from empty to non-empty.
  // Seeded with the current count, so doses restored on launch don't trigger it.
  const count = state.activeStopwatches.length;
  const prevCount = useRef(count);
  useEffect(() => {
    const prev = prevCount.current;
    prevCount.current = count;
    if (prev === 0 && count > 0 && !state.simpleMode && !state.simpleModePromptDismissed && !tour.active) {
      const t = setTimeout(() => setVisible(true), PROMPT_DELAY_MS);
      return () => clearTimeout(t);
    }
  }, [count, state.simpleMode, state.simpleModePromptDismissed, tour.active]);

  // If the mode gets turned on some other way, drop the suggestion.
  useEffect(() => {
    if (state.simpleMode) setVisible(false);
  }, [state.simpleMode]);

  if (!visible) return null;

  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor = isDark ? '#9BA1A6' : '#687076';

  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <View style={[styles.card, { backgroundColor: isDark ? '#1E2022' : '#fff' }]}>
        <Text style={[styles.cardTitle, { color: textColor }]}>Switch to Simple mode?</Text>
        <Text style={[styles.cardBody, { color: subColor }]}>
          Bigger buttons and fewer options, so DoseAngel is easier to use while you{'\''}re under the
          influence. You can exit any time.
        </Text>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: accent }]}
          onPress={() => { setSimpleMode(true); setVisible(false); }}
          accessibilityRole="button"
        >
          <Text style={[styles.primaryBtnText, { color: isDark ? '#000' : '#fff' }]}>Turn on Simple mode</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setVisible(false)} accessibilityRole="button">
          <Text style={[styles.secondaryBtnText, { color: textColor }]}>Not now</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => { dismissSimpleModePrompt(); setVisible(false); }}
          accessibilityRole="button"
        >
          <Text style={[styles.tertiaryBtnText, { color: subColor }]}>{"Don't ask again"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 2,
  },
  bannerText: { fontSize: 15, fontWeight: '600' },
  bannerBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  bannerBtnText: { fontSize: 15, fontWeight: '700' },

  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  pillText: { fontSize: 14, fontWeight: '700' },

  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    padding: 22,
    gap: 10,
  },
  cardTitle: { fontSize: 22, fontWeight: '800' },
  cardBody: { fontSize: 16, lineHeight: 22, marginBottom: 6 },
  primaryBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  primaryBtnText: { fontSize: 17, fontWeight: '700' },
  secondaryBtn: { paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { fontSize: 16, fontWeight: '600' },
  tertiaryBtnText: { fontSize: 15, fontWeight: '500' },
});
