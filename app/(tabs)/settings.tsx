import React, { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useColorSchemePreference } from '@/store/ColorSchemeContext';
import type { ColorSchemePreference } from '@/store/ColorSchemeContext';
import { useStopwatch } from '@/store/StopwatchContext';
import { DisclosureModal } from '@/components/DisclosureModal';
import { PLANS_ENABLED } from '@/constants/features';
import { useTour } from '@/store/TourContext';
import { DOSE_REMINDERS_SUPPORTED, hasReminderPermission, requestReminderPermission } from '@/utils/doseReminders';
import { SimpleModeBanner, confirmExitSimpleMode } from '@/components/SimpleMode';

const SCHEME_OPTIONS: { label: string; value: ColorSchemePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light',  value: 'light' },
  { label: 'Dark',   value: 'dark' },
];

export default function SettingsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const { state, toggleInteractionWarnings, toggleInteractionBadges, toggleRedoseWarnings, toggleAlwaysShowAlcohol, toggleAlwaysShowCannabis, setDoseReminders, setPlanOverlayMode, setSimpleMode } = useStopwatch();
  const { colorSchemePreference, setColorScheme } = useColorSchemePreference();
  const [disclosureVisible, setDisclosureVisible] = useState(false);
  const tour = useTour();

  // The switch can be on while the phone blocks our notifications (turned off
  // later in its settings). Re-checked on every return to the app.
  const [remindersBlocked, setRemindersBlocked] = useState(false);
  useEffect(() => {
    if (!DOSE_REMINDERS_SUPPORTED || !state.doseReminders) return;
    const check = () => {
      hasReminderPermission().then(ok => setRemindersBlocked(!ok)).catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') check();
    });
    return () => sub.remove();
  }, [state.doseReminders]);

  async function changeDoseReminders(on: boolean) {
    if (on && !(await requestReminderPermission())) {
      Alert.alert(
        'Notifications are off',
        'Your phone is blocking notifications from DoseAngel. Allow them in your phone settings, then turn this on again.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ],
      );
      return;
    }
    setDoseReminders(on);
  }

  const bgColor   = isDark ? '#000' : '#F2F2F7';
  const cardBg    = isDark ? '#1E2022' : '#fff';
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const sepColor  = isDark ? '#2A2D2F' : '#E5E5EA';

  const blocks: React.ReactNode[] = [];

  blocks.push(
    <View key="header" style={styles.header}>
      <Text style={[styles.screenTitle, { color: subColor }]}>SETTINGS</Text>
    </View>,
  );

  // Simple mode (also toggled from the Live headline pill and the banner)
  blocks.push(
    <View key="simple-mode">
      <Text style={[styles.groupLabel, { color: subColor }]}>Simple Mode</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Simple mode</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Bigger buttons and fewer options, for when you{"'"}re under the influence. You can also turn it on from the Live screen.
            </Text>
          </View>
          <Switch
            value={state.simpleMode}
            onValueChange={on => (on ? setSimpleMode(true) : confirmExitSimpleMode(() => setSimpleMode(false)))}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
          />
        </View>
      </View>
    </View>,
  );

  if (DOSE_REMINDERS_SUPPORTED) blocks.push(
    <View key="notifications">
      <Text style={[styles.groupLabel, { color: subColor }]}>Notifications</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Scheduled Dose Reminders</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Get a notification when the time you scheduled arrives. It never names the substance. It may come a few minutes late on some phones.
            </Text>
            {state.doseReminders && remindersBlocked && (
              <TouchableOpacity onPress={() => Linking.openSettings()} activeOpacity={0.6} accessibilityRole="button">
                <Text style={[styles.rowSub, { color: '#FF3B30' }]}>
                  Your phone is blocking these notifications. Tap to open settings.
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <Switch
            value={state.doseReminders}
            onValueChange={changeDoseReminders}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
            accessibilityLabel="Scheduled dose reminders"
          />
        </View>
      </View>
    </View>,
  );

  // Appearance
  blocks.push(
    <View key="appearance">
      <Text style={[styles.groupLabel, { color: subColor }]}>Appearance</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Color Scheme</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Override the system appearance or follow it automatically.
            </Text>
          </View>
        </View>
        <View style={[
          styles.segmentRow,
          { backgroundColor: isDark ? '#2c2c2e' : '#e5e5ea' },
        ]}>
          {SCHEME_OPTIONS.map(opt => {
            const active = colorSchemePreference === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.segment,
                  active && { backgroundColor: isDark ? '#48484a' : '#fff' },
                  active && styles.segmentActive,
                ]}
                onPress={() => setColorScheme(opt.value)}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.segmentText,
                  { color: active ? (isDark ? '#ECEDEE' : '#11181C') : subColor },
                  active && styles.segmentTextActive,
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>,
  );

  // Harm Reduction
  blocks.push(
    <View key="harm-reduction">
      <Text style={[styles.groupLabel, { color: subColor }]}>Harm Reduction</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomColor: sepColor }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Interaction Badges</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Show ⚠ badges in the type list when adding a substance that interacts with an active one.
            </Text>
          </View>
          <Switch
            value={state.showInteractionBadges}
            onValueChange={toggleInteractionBadges}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
          />
        </View>
        <View style={[styles.row, { borderBottomColor: sepColor }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Warning Popups</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Show a confirmation dialog when starting a substance that has known interactions with active ones.
            </Text>
          </View>
          <Switch
            value={state.showInteractionWarnings}
            onValueChange={toggleInteractionWarnings}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
          />
        </View>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Redose Warnings</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              Show a confirmation dialog when starting a type that's already active and hasn't peaked yet.
            </Text>
          </View>
          <Switch
            value={state.showRedoseWarnings}
            onValueChange={toggleRedoseWarnings}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
          />
        </View>
      </View>
      <View style={[styles.card, styles.secondCard, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomColor: sepColor }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Always Mention Alcohol</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              When you tap + and open a substance{"'"}s details, show how it interacts with alcohol, even if you are not tracking alcohol.
            </Text>
          </View>
          <Switch
            value={state.alwaysShowAlcohol}
            onValueChange={toggleAlwaysShowAlcohol}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
            accessibilityLabel="Always mention alcohol"
          />
        </View>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Always Mention Cannabis</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              The same for cannabis, smoked or edible.
            </Text>
          </View>
          <Switch
            value={state.alwaysShowCannabis}
            onValueChange={toggleAlwaysShowCannabis}
            trackColor={{ false: isDark ? '#3a3a3c' : '#E5E5EA', true: '#30D158' }}
            thumbColor="#fff"
            accessibilityLabel="Always mention cannabis"
          />
        </View>
      </View>
    </View>,
  );

  // Graph (only holds the plan overlay setting)
  if (PLANS_ENABLED) blocks.push(
    <View key="graph">
      <Text style={[styles.groupLabel, { color: subColor }]}>Graph</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: textColor }]}>Plan overlay</Text>
            <Text style={[styles.rowSub, { color: subColor }]}>
              How toggled plans appear on the live graph.
            </Text>
          </View>
        </View>
        <View style={[
          styles.segmentRow,
          { backgroundColor: isDark ? '#2c2c2e' : '#e5e5ea' },
        ]}>
          {([
            { label: 'Start time', value: 'markers' },
            { label: 'Full curve',  value: 'curves'  },
          ] as const).map(opt => {
            const active = state.planOverlayMode === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.segment,
                  active && { backgroundColor: isDark ? '#48484a' : '#fff' },
                  active && styles.segmentActive,
                ]}
                onPress={() => setPlanOverlayMode(opt.value)}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.segmentText,
                  { color: active ? (isDark ? '#ECEDEE' : '#11181C') : subColor },
                  active && styles.segmentTextActive,
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>,
  );

  // About
  blocks.push(
    <View key="about">
      <Text style={[styles.groupLabel, { color: subColor }]}>About</Text>
      <View style={[styles.card, { backgroundColor: cardBg }]}>
        <TouchableOpacity
          style={styles.infoRow}
          onPress={() => Linking.openURL('https://psychonautwiki.org')}
          activeOpacity={0.6}
        >
          <Text style={[styles.infoLabel, { color: subColor }]}>PK data source</Text>
          <Text style={[styles.infoValue, { color: textColor }]}>PsychonautWiki ↗</Text>
        </TouchableOpacity>
        <View style={[styles.sep, { backgroundColor: sepColor }]} />
        <TouchableOpacity
          style={styles.infoRow}
          onPress={() => Linking.openURL('https://tripsit.me')}
          activeOpacity={0.6}
        >
          <Text style={[styles.infoLabel, { color: subColor }]}>Interaction data</Text>
          <Text style={[styles.infoValue, { color: textColor }]}>TripSit combos ↗</Text>
        </TouchableOpacity>
        <View style={[styles.sep, { backgroundColor: sepColor }]} />
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, { color: subColor }]}>Substances</Text>
          <Text style={[styles.infoValue, { color: textColor }]}>18 bundled</Text>
        </View>
        <View style={[styles.sep, { backgroundColor: sepColor }]} />
        <TouchableOpacity
          style={styles.infoRow}
          onPress={() => setDisclosureVisible(true)}
          activeOpacity={0.6}
        >
          <Text style={[styles.infoLabel, { color: subColor }]}>Privacy & disclosure</Text>
          <Text style={[styles.infoValue, { color: textColor }]}>View ↗</Text>
        </TouchableOpacity>
        <View style={[styles.sep, { backgroundColor: sepColor }]} />
        <TouchableOpacity
          style={styles.infoRow}
          onPress={() => tour.start({ simpleMode: state.simpleMode })}
          activeOpacity={0.6}
        >
          <Text style={[styles.infoLabel, { color: subColor }]}>Interactive tour</Text>
          <Text style={[styles.infoValue, { color: textColor }]}>Replay ↗</Text>
        </TouchableOpacity>
      </View>
    </View>,
  );

  // Developer-only: reset all local data. __DEV__ is false in any release
  // build (TestFlight/App Store/Play Store), so this never ships - it only
  // exists to re-test the Disclosure -> ConsentGate -> Tour first-launch
  // flow repeatedly without deleting and reinstalling the app.
  if (__DEV__) {
    blocks.push(
      <View key="dev-tools">
        <Text style={[styles.groupLabel, { color: subColor }]}>Developer</Text>
        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => {
              Alert.alert(
                'Reset all local data?',
                'Clears everything stored on-device: tracked doses, custom types, plans, and the disclosure/consent/tour first-launch flags. Close and reopen the app afterward to see the fresh-install flow.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: async () => {
                      await AsyncStorage.clear();
                      Alert.alert('Done', 'Now close and reopen the app (reloading alone may not re-run first-launch checks).');
                    },
                  },
                ],
              );
            }}
            activeOpacity={0.6}
          >
            <Text style={[styles.infoLabel, { color: '#FF3B30' }]}>Reset all local data</Text>
            <Text style={[styles.infoValue, { color: subColor }]}>Dev only</Text>
          </TouchableOpacity>
        </View>
      </View>,
    );
  }

  // Disclaimer
  blocks.push(
    <Text key="disclaimer" style={[styles.disclaimer, { color: subColor }]}>
      DoseAngel provides pharmacokinetic reference data for harm reduction purposes only.
      Duration estimates are population midpoints. Individual responses vary significantly
      with dose, bodyweight, tolerance, and co-administration. Always consult a medical
      professional if in doubt.
    </Text>,
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bgColor }]}>
      <SimpleModeBanner />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {blocks}
      </ScrollView>

      <DisclosureModal
        visible={disclosureVisible}
        onDismiss={() => setDisclosureVisible(false)}
        onResetLaunch={() => {
          AsyncStorage.removeItem('disclosure:dismissed');
          setDisclosureVisible(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingBottom: 60 },

  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
  screenTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.2,
  },

  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginHorizontal: 20,
    marginTop: 20,
    marginBottom: 6,
  },
  card: {
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  secondCard: { marginTop: 12 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '500', marginBottom: 3 },
  rowSub: { fontSize: 13.5, lineHeight: 19 },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  infoLabel: { fontSize: 13 },
  infoValue: { fontSize: 13, fontWeight: '500' },
  sep: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },

  segmentRow: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
  },
  segmentTextActive: {
    fontWeight: '600',
  },

  disclaimer: {
    fontSize: 15,
    lineHeight: 21,
    marginHorizontal: 20,
    marginTop: 20,
    textAlign: 'center',
    opacity: 0.7,
  },
});
